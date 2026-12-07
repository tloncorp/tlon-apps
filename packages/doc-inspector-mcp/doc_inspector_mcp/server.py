"""Stateless Streamable HTTP MCP server for inspecting large documents."""

from __future__ import annotations

import hashlib
import hmac
import json
import os
from dataclasses import dataclass
from typing import Any, Callable

import anyio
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
from .fetch import FetchError, download_url

SERVER_NAME = "doc-inspector-mcp"
PROTOCOL_VERSION = "2025-03-26"

cache = DocumentCache()
_worker_limiter = anyio.CapacityLimiter(
    max(1, int(os.getenv("DOC_INSPECTOR_MAX_CONCURRENCY", "4")))
)


@dataclass(frozen=True)
class Tool:
    name: str
    description: str
    input_schema: dict[str, Any]
    handler: Callable[[str, dict[str, Any]], dict[str, Any]]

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


def _load_doc(caller_key: str, url: str) -> ExtractedDoc:
    cached = cache.get(caller_key, url)
    if cached is not None:
        return cached
    downloaded = download_url(url)
    try:
        doc = extract_document(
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


def _handle_inspect(caller_key: str, args: dict[str, Any]) -> dict[str, Any]:
    url = _require_url(args)
    doc = _load_doc(caller_key, url)
    return inspect_doc(doc)


def _handle_search(caller_key: str, args: dict[str, Any]) -> dict[str, Any]:
    url = _require_url(args)
    query = args.get("query")
    if not isinstance(query, str) or not query.strip():
        raise ExtractError("query is required and must be a non-empty string")
    max_hits = args.get("max_hits", DEFAULT_SEARCH_HITS)
    case_sensitive = bool(args.get("case_sensitive", False))
    doc = _load_doc(caller_key, url)
    return search_doc(doc, query, max_hits=max_hits, case_sensitive=case_sensitive)


def _handle_read(caller_key: str, args: dict[str, Any]) -> dict[str, Any]:
    url = _require_url(args)
    section = args.get("section")
    if section is not None and not isinstance(section, str):
        raise ExtractError("section must be a string")
    page_start = args.get("page_start")
    page_end = args.get("page_end")
    offset = args.get("offset", 0)
    limit = args.get("limit", DEFAULT_READ_BYTES)
    doc = _load_doc(caller_key, url)
    return read_doc(
        doc,
        section=section,
        page_start=page_start,
        page_end=page_end,
        offset=offset,
        limit=limit,
    )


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
    caller_key = _authenticate(request)
    if caller_key is None:
        if not _configured_tokens() and not _allow_unauth():
            return _rpc_error(None, -32000, "server authentication is not configured", status_code=503)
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
            data = await anyio.to_thread.run_sync(
                TOOLS[name].handler, caller_key, arguments, limiter=_worker_limiter
            )
            return _rpc_result(
                req_id,
                {
                    "content": [{"type": "text", "text": json.dumps(data, ensure_ascii=False)}],
                    "isError": False,
                },
            )
        except (FetchError, ExtractError, ValueError, TypeError) as exc:
            return _rpc_result(
                req_id,
                {
                    "content": [{"type": "text", "text": f"error: {exc}"}],
                    "isError": True,
                },
            )

    return _rpc_error(req_id, -32601, f"method not found: {method!r}")


app = Starlette(
    routes=[
        Route("/healthz", healthz, methods=["GET"]),
        Route("/mcp", mcp_endpoint, methods=["POST"]),
        Route("/", mcp_endpoint, methods=["POST"]),
    ]
)
