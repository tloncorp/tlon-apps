"""Stateless Streamable HTTP MCP server for inspecting large documents."""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import multiprocessing
import os
import pickle
import re
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Awaitable, Callable

import anyio
import httpx
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse, Response
from starlette.routing import Route

from . import __version__
from .extract import (
    DEFAULT_READ_BYTES,
    DEFAULT_SEARCH_HITS,
    DocumentCache,
    ExtractedDoc,
    ExtractError,
    MAX_READ_BYTES,
    MAX_SEARCH_HITS,
    extract_document,
    inspect_doc,
    read_doc,
    search_doc,
)
from .fetch import FetchError, download_url_async

SERVER_NAME = "doc-inspector-mcp"
PROTOCOL_VERSION = "2025-03-26"
MAX_CONCURRENCY = max(1, int(os.getenv("DOC_INSPECTOR_MAX_CONCURRENCY", "4")))
REQUEST_TIMEOUT_SECONDS = float(os.getenv("DOC_INSPECTOR_REQUEST_TIMEOUT_SECONDS", "60"))
EXTRACT_TIMEOUT_SECONDS = float(os.getenv("DOC_INSPECTOR_EXTRACT_TIMEOUT_SECONDS", "30"))
WORKER_MAX_MEM_BYTES = int(
    os.getenv("DOC_INSPECTOR_WORKER_MAX_MEM_BYTES", str(512 * 1024 * 1024))
)
MAX_TOOL_RESPONSE_BYTES = max(
    4096, int(os.getenv("DOC_INSPECTOR_MAX_RESPONSE_BYTES", "32768"))
)
MAX_ERROR_BYTES = 1024

cache = DocumentCache()
_worker_limiter = anyio.CapacityLimiter(MAX_CONCURRENCY)


def _extract_worker(
    path_str: str,
    url: str,
    filename: str,
    content_type: str,
    size: int,
    out_path_str: str,
    max_mem_bytes: int,
) -> None:
    """Isolated child-process entry point for document extraction."""
    if sys.platform == "linux" and max_mem_bytes > 0:
        try:
            import resource

            resource.setrlimit(resource.RLIMIT_AS, (max_mem_bytes, max_mem_bytes))
        except (OSError, ValueError):
            pass

    try:
        doc = extract_document(Path(path_str), url, filename, content_type, size)
        payload: tuple[str, Any] = ("ok", doc)
    except ExtractError as exc:
        payload = ("err", str(exc))
    except Exception as exc:
        payload = ("err", f"failed to extract document: {exc}")

    with open(out_path_str, "wb") as out:
        pickle.dump(payload, out, protocol=pickle.HIGHEST_PROTOCOL)


async def _extract_isolated(
    path: Path,
    url: str,
    filename: str,
    content_type: str,
    size: int,
    *,
    timeout_seconds: float | None = None,
    worker_fn: Callable[..., None] = _extract_worker,
) -> ExtractedDoc:
    """Run extraction in a killable, memory-bounded child process."""
    limit = EXTRACT_TIMEOUT_SECONDS if timeout_seconds is None else timeout_seconds
    fd, out_name = tempfile.mkstemp(prefix="doc-inspector-res-")
    os.close(fd)
    out_path = Path(out_name)

    ctx = multiprocessing.get_context("spawn")
    proc = ctx.Process(
        target=worker_fn,
        args=(
            str(path),
            url,
            filename,
            content_type,
            size,
            str(out_path),
            WORKER_MAX_MEM_BYTES,
        ),
    )
    try:
        try:
            proc.start()
        except OSError as exc:
            raise ExtractError(f"failed to start document parser worker: {exc}") from exc

        deadline = time.monotonic() + limit
        while proc.is_alive():
            if time.monotonic() >= deadline:
                proc.kill()
                await anyio.to_thread.run_sync(proc.join, 2.0)
                raise TimeoutError("document extraction timed out")
            await asyncio.sleep(0.05)

        await anyio.to_thread.run_sync(proc.join, 1.0)
        if proc.exitcode != 0 or not out_path.exists() or out_path.stat().st_size == 0:
            raise ExtractError(
                "document parser terminated unexpectedly (memory or format limit exceeded)"
            )

        status, payload = pickle.loads(out_path.read_bytes())
        if status == "err":
            raise ExtractError(str(payload))
        return payload
    except BaseException:
        if proc.is_alive():
            proc.kill()
            proc.join(2.0)
        raise
    finally:
        out_path.unlink(missing_ok=True)


@dataclass(frozen=True)
class Tool:
    name: str
    description: str
    input_schema: dict[str, Any]
    handler: Callable[[str, dict[str, Any]], Awaitable[dict[str, Any]]]

    def spec(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "description": self.description,
            "inputSchema": self.input_schema,
        }


def _configured_tokens() -> list[str]:
    raw = os.getenv("DOC_INSPECTOR_TOKENS") or os.getenv("DOC_INSPECTOR_TOKEN") or ""
    return [t.strip() for t in raw.split(",") if t.strip()]


def _allow_unauth() -> bool:
    return os.getenv("DOC_INSPECTOR_ALLOW_UNAUTH", "").lower() in ("1", "true", "yes")


def _authenticate(request: Request) -> str | None:
    """Return caller cache key if authorized, or None if unauthorized."""
    tokens = _configured_tokens()
    if not tokens:
        if _allow_unauth():
            return "unauth"
        return None

    auth = request.headers.get("authorization", "")
    if not auth.lower().startswith("bearer "):
        return None
    presented = auth[7:].strip()
    if not presented:
        return None
    for expected in tokens:
        if hmac.compare_digest(presented, expected):
            return hashlib.sha256(expected.encode("utf-8")).hexdigest()[:16]
    return None


_verification_slots = anyio.CapacityLimiter(16)


async def _hosted_caller(request: Request, zone: str, verifier: str) -> str | None:
    parent = request.headers.get("x-tlon-parent-ship", "")
    moon = request.headers.get("x-tlon-ship", "")
    key = request.headers.get("x-api-key", "")
    # The parent names a ship on the hosting API.
    if not (re.fullmatch(r"[a-z]{3}|[a-z]{6}(?:-[a-z]{6})?", parent)
            and re.fullmatch(r"[a-z-]{1,60}", moon)
            and re.fullmatch(r"[0-9a-f]{64}", key)):
        return None
    host = {"internal.tlon.network": "tlon.network",
            "internal.test.tlon.systems": "internal.test.tlon.systems"}.get(zone)
    if host is None:
        raise ValueError("Unknown hosting zone")
    url = f"https://{host}/v1/tlawn/ships/{parent}/verify-moon-key"
    credential = hmac.new(verifier.encode(), parent.encode(), "sha256").hexdigest()
    _verification_slots.acquire_nowait()
    try:
        async with asyncio.timeout(8), httpx.AsyncClient(trust_env=False, follow_redirects=False) as client:
            async with client.stream(
                "POST",
                url, json={"moon": moon, "key": key},
                headers={"Authorization": f"Basic {credential}", "Accept-Encoding": "identity"},
            ) as response:
                if response.status_code != 200:
                    return None
                body = bytearray()
                async for chunk in response.aiter_raw():
                    if len(body) + len(chunk) > 1024:
                        return None
                    body.extend(chunk)
        if json.loads(body) == {"parent": parent, "moon": moon}:
            return f"{parent}/{moon}/" + hashlib.sha256(key.encode()).hexdigest()
        return None
    finally:
        _verification_slots.release()


async def _load_doc(caller_key: str, url: str) -> ExtractedDoc:
    cached = cache.get(caller_key, url)
    if cached is not None:
        return cached
    downloaded = await download_url_async(url)
    try:
        doc = await _extract_isolated(
            downloaded.path,
            url,
            downloaded.filename,
            downloaded.content_type,
            downloaded.size,
        )
    finally:
        downloaded.cleanup()
    cache.put(caller_key, url, doc)
    return doc


def _require_url(args: dict[str, Any]) -> str:
    url = args.get("url")
    if not isinstance(url, str) or not url.strip():
        raise ExtractError("url is required and must be a non-empty string")
    return url.strip()


async def _handle_inspect(caller_key: str, args: dict[str, Any]) -> dict[str, Any]:
    url = _require_url(args)
    doc = await _load_doc(caller_key, url)
    return inspect_doc(doc)


async def _handle_search(caller_key: str, args: dict[str, Any]) -> dict[str, Any]:
    url = _require_url(args)
    query = args.get("query")
    if not isinstance(query, str) or not query.strip():
        raise ExtractError("query is required and must be a non-empty string")
    max_hits = DEFAULT_SEARCH_HITS if args.get("max_hits") is None else args["max_hits"]
    case_sensitive = bool(args.get("case_sensitive", False))
    doc = await _load_doc(caller_key, url)
    return await anyio.to_thread.run_sync(
        lambda: search_doc(doc, query, max_hits=max_hits, case_sensitive=case_sensitive)
    )


async def _handle_read(caller_key: str, args: dict[str, Any]) -> dict[str, Any]:
    url = _require_url(args)
    section = args.get("section")
    if section is not None and not isinstance(section, str):
        raise ExtractError("section must be a string")
    page_start = args.get("page_start")
    page_end = args.get("page_end")
    offset = 0 if args.get("offset") is None else args["offset"]
    limit = DEFAULT_READ_BYTES if args.get("limit") is None else args["limit"]
    doc = await _load_doc(caller_key, url)
    return read_doc(
        doc,
        section=section,
        page_start=page_start,
        page_end=page_end,
        offset=offset,
        limit=limit,
    )


def _clip_utf8(text: str, max_bytes: int) -> str:
    raw = text.encode("utf-8")
    if len(raw) <= max_bytes:
        return text
    end = max_bytes
    while end > 0 and (raw[end] & 0xC0) == 0x80:
        end -= 1
    return raw[:end].decode("utf-8", errors="replace")


def _serialize_bounded(data: dict[str, Any], max_bytes: int = MAX_TOOL_RESPONSE_BYTES) -> str:
    """Serialize tool output and guarantee the JSON payload stays <= max_bytes."""
    encoded = json.dumps(data, ensure_ascii=False)
    if len(encoded.encode("utf-8")) <= max_bytes:
        return encoded

    trimmed = dict(data)
    trimmed["response_truncated"] = True

    for list_field in ("outline", "sections", "hits", "warnings"):
        if isinstance(trimmed.get(list_field), list):
            items = list(trimmed[list_field])
            while items and len(json.dumps(trimmed, ensure_ascii=False).encode("utf-8")) > max_bytes:
                items = items[: len(items) // 2]
                trimmed[list_field] = items

    for text_field in ("preview", "text"):
        if isinstance(trimmed.get(text_field), str):
            encoded = json.dumps(trimmed, ensure_ascii=False)
            if len(encoded.encode("utf-8")) > max_bytes:
                overflow = len(encoded.encode("utf-8")) - max_bytes + 64
                current_bytes = len(trimmed[text_field].encode("utf-8"))
                trimmed[text_field] = _clip_utf8(
                    trimmed[text_field], max(0, current_bytes - overflow)
                )

    encoded = json.dumps(trimmed, ensure_ascii=False)
    if len(encoded.encode("utf-8")) <= max_bytes:
        return encoded

    fallback = {
        "doc_id": data.get("doc_id", ""),
        "filename": _clip_utf8(str(data.get("filename", "")), 128),
        "response_truncated": True,
        "error": "tool response exceeded maximum size budget",
    }
    return json.dumps(fallback, ensure_ascii=False)


TOOLS: dict[str, Tool] = {
    t.name: t
    for t in (
        Tool(
            name="doc_inspect",
            description=(
                "Download and inspect a remote HTTPS document (PDF, DOCX, XLSX, ZIP, CSV, Markdown, JSON, or plain text, up to 100 MB). "
                "Returns format, size, page/sheet/section list, outline/headings, and a short preview."
            ),
            input_schema={
                "type": "object",
                "required": ["url"],
                "properties": {
                    "url": {
                        "type": "string",
                        "description": "Public HTTPS URL of the document to inspect.",
                    }
                },
            },
            handler=_handle_inspect,
        ),
        Tool(
            name="doc_search",
            description=(
                "Search extracted text across all pages, sheets, or archive entries of a remote HTTPS document. "
                "Returns matching section keys, line numbers, byte offsets, and short snippets."
            ),
            input_schema={
                "type": "object",
                "required": ["url", "query"],
                "properties": {
                    "url": {
                        "type": "string",
                        "description": "Public HTTPS URL of the document.",
                    },
                    "query": {
                        "type": "string",
                        "description": "Text to search for.",
                    },
                    "max_hits": {
                        "type": "integer",
                        "description": f"Maximum hits to return (1-{MAX_SEARCH_HITS}, default {DEFAULT_SEARCH_HITS}).",
                    },
                    "case_sensitive": {
                        "type": "boolean",
                        "description": "Whether search is case-sensitive (default false).",
                    },
                },
            },
            handler=_handle_search,
        ),
        Tool(
            name="doc_read",
            description=(
                "Read a bounded UTF-8 slice of a remote HTTPS document. "
                "Supports PDF page ranges (page_start/page_end), specific sections/sheets/zip entries (section), "
                "and byte-offset pagination (offset/limit, up to 16 KB per call)."
            ),
            input_schema={
                "type": "object",
                "required": ["url"],
                "properties": {
                    "url": {
                        "type": "string",
                        "description": "Public HTTPS URL of the document.",
                    },
                    "section": {
                        "type": "string",
                        "description": "Section key from doc_inspect or doc_search (e.g. 'page:3', 'sheet:Summary', 'entry:notes.txt').",
                    },
                    "page_start": {
                        "type": "integer",
                        "description": "1-based start page for PDFs.",
                    },
                    "page_end": {
                        "type": "integer",
                        "description": "1-based inclusive end page for PDFs (defaults to page_start).",
                    },
                    "offset": {
                        "type": "integer",
                        "description": "UTF-8 byte offset within the selected section or range (default 0).",
                    },
                    "limit": {
                        "type": "integer",
                        "description": f"Maximum UTF-8 bytes to return (256-{MAX_READ_BYTES}, default {DEFAULT_READ_BYTES}).",
                    },
                },
            },
            handler=_handle_read,
        ),
    )
}


def _rpc_result(req_id: Any, result: dict[str, Any]) -> JSONResponse:
    return JSONResponse({"jsonrpc": "2.0", "id": req_id, "result": result})


def _rpc_error(req_id: Any, code: int, message: str, status_code: int = 200) -> JSONResponse:
    return JSONResponse(
        {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}},
        status_code=status_code,
    )


async def healthz(request: Request) -> JSONResponse:
    return JSONResponse({"ok": True, "service": SERVER_NAME, "version": __version__})


async def mcp_endpoint(request: Request) -> Response:
    zone = os.getenv("DOC_INSPECTOR_PIONEER_ZONE")
    verifier = os.getenv("DOC_INSPECTOR_VERIFIER_TOKEN")
    if zone is not None or verifier is not None:
        if not zone or not verifier:
            return _rpc_error(None, -32000, "server authentication is not configured", status_code=503)
        try:
            caller_key = await _hosted_caller(request, zone, verifier)
        except (httpx.HTTPError, TimeoutError, ValueError, anyio.WouldBlock):
            return _rpc_error(None, -32000, "ship verification unavailable", status_code=503)
    else:
        if not _configured_tokens() and not _allow_unauth():
            return _rpc_error(None, -32000, "server authentication is not configured", status_code=503)
        caller_key = _authenticate(request)
    if caller_key is None:
        return _rpc_error(None, -32001, "unauthorized", status_code=401)

    try:
        payload = await request.json()
    except Exception:
        return _rpc_error(None, -32700, "parse error", status_code=400)

    if not isinstance(payload, dict) or payload.get("jsonrpc") != "2.0":
        return _rpc_error(None, -32600, "invalid JSON-RPC 2.0 request", status_code=400)

    method = payload.get("method")
    req_id = payload.get("id")
    params = payload.get("params") or {}

    if not isinstance(method, str):
        return _rpc_error(req_id, -32600, "method must be a string", status_code=400)

    if method == "notifications/initialized":
        return Response(status_code=202)

    if method == "initialize":
        return _rpc_result(
            req_id,
            {
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {"tools": {}},
                "serverInfo": {"name": SERVER_NAME, "version": __version__},
            },
        )

    if method == "ping":
        return _rpc_result(req_id, {})

    if method == "tools/list":
        return _rpc_result(req_id, {"tools": [t.spec() for t in TOOLS.values()]})

    if method == "tools/call":
        if not isinstance(params, dict):
            return _rpc_error(req_id, -32602, "params must be an object")
        name = params.get("name")
        arguments = params.get("arguments") or {}
        if not isinstance(name, str) or name not in TOOLS:
            return _rpc_error(req_id, -32602, f"unknown tool: {name!r}")
        if not isinstance(arguments, dict):
            return _rpc_error(req_id, -32602, "arguments must be an object")

        try:
            async with _worker_limiter:
                data = await asyncio.wait_for(
                    TOOLS[name].handler(caller_key, arguments),
                    timeout=REQUEST_TIMEOUT_SECONDS,
                )
            return _rpc_result(
                req_id,
                {
                    "content": [{"type": "text", "text": _serialize_bounded(data)}],
                    "isError": False,
                },
            )
        except TimeoutError:
            return _rpc_result(
                req_id,
                {
                    "content": [{"type": "text", "text": "error: document request timed out"}],
                    "isError": True,
                },
            )
        except (FetchError, ExtractError, ValueError, TypeError) as exc:
            msg = _clip_utf8(f"error: {exc}", MAX_ERROR_BYTES)
            return _rpc_result(
                req_id,
                {
                    "content": [{"type": "text", "text": msg}],
                    "isError": True,
                },
            )

    return _rpc_error(req_id, -32601, f"method not found: {method!r}")


app = Starlette(
    routes=[
        Route("/healthz", healthz, methods=["GET"]),
        Route("/mcp", mcp_endpoint, methods=["POST"]),
        Route("/", mcp_endpoint, methods=["POST"]),
    ],
)
