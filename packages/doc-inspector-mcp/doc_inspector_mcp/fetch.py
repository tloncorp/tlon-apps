"""SSRF-guarded streaming HTTP(S) downloader for remote document URLs."""

from __future__ import annotations

import asyncio
import ipaddress
import os
import socket
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urljoin, urlparse, urlunparse

import anyio
import httpx

MAX_URL_BYTES = 2048
MAX_REDIRECTS = 5
DEFAULT_MAX_BYTES = int(os.getenv("DOC_INSPECTOR_MAX_BYTES", str(100 * 1024 * 1024)))
DEFAULT_TIMEOUT_SECONDS = float(os.getenv("DOC_INSPECTOR_TIMEOUT_SECONDS", "30"))
CHUNK_SIZE = 65536
USER_AGENT = "tlon-doc-inspector-mcp/0.1"


class FetchError(Exception):
    """Raised when a URL is rejected or cannot be downloaded safely."""


@dataclass(frozen=True)
class DownloadedFile:
    path: Path
    final_url: str
    content_type: str
    filename: str
    size: int

    def cleanup(self) -> None:
        try:
            self.path.unlink(missing_ok=True)
        except OSError:
            pass


def _allow_http() -> bool:
    return os.getenv("DOC_INSPECTOR_ALLOW_HTTP", "").lower() in ("1", "true", "yes")


def _allow_private() -> bool:
    return os.getenv("DOC_INSPECTOR_ALLOW_PRIVATE", "").lower() in ("1", "true", "yes")


_CGNAT_NET = ipaddress.ip_network("100.64.0.0/10")


def _is_forbidden_ip(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    if isinstance(ip, ipaddress.IPv4Address) and ip in _CGNAT_NET:
        return True
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def validate_url(
    url: str,
    *,
    allow_http: bool | None = None,
    allow_private: bool | None = None,
) -> tuple[str, list[str]]:
    """Validate URL syntax, scheme, credentials, and resolved IPs.

    Returns (normalized_url, resolved_ips).
    """
    if not isinstance(url, str) or not url.strip():
        raise FetchError("url must be a non-empty string")
    if len(url.encode("utf-8")) > MAX_URL_BYTES:
        raise FetchError(f"url exceeds {MAX_URL_BYTES} bytes")
    if any(ord(ch) <= 32 or ord(ch) == 127 for ch in url):
        raise FetchError("url contains whitespace or control characters")

    parsed = urlparse(url)
    http_ok = _allow_http() if allow_http is None else allow_http
    allowed_schemes = ("https", "http") if http_ok else ("https",)
    if parsed.scheme.lower() not in allowed_schemes:
        raise FetchError("only https URLs are allowed")
    if parsed.username is not None or parsed.password is not None:
        raise FetchError("URLs with embedded credentials are not allowed")
    host = parsed.hostname
    if not host:
        raise FetchError("url must include a hostname")

    private_ok = _allow_private() if allow_private is None else allow_private
    port = parsed.port or (443 if parsed.scheme.lower() == "https" else 80)

    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except OSError as exc:
        raise FetchError(f"could not resolve host {host!r}") from exc

    resolved: list[str] = []
    for _family, _type, _proto, _canon, sockaddr in infos:
        ip_str = sockaddr[0]
        try:
            ip_obj = ipaddress.ip_address(ip_str)
        except ValueError:
            continue
        if not private_ok and _is_forbidden_ip(ip_obj):
            raise FetchError(f"refusing to connect to non-public address for host {host!r}")
        if ip_str not in resolved:
            resolved.append(ip_str)

    if not resolved:
        raise FetchError(f"no usable addresses resolved for host {host!r}")

    return url, resolved


def _filename_from_url(url: str) -> str:
    path = urlparse(url).path
    name = path.rsplit("/", 1)[-1] if "/" in path else path
    return name or "document"


def _base_mime(raw: str | None) -> str:
    if not raw:
        return "application/octet-stream"
    return raw.split(";", 1)[0].strip().lower() or "application/octet-stream"


def _build_pinned_request(
    url: str, resolved_ips: list[str]
) -> tuple[str, dict[str, str], dict[str, bytes]]:
    parsed = urlparse(url)
    orig_host = parsed.hostname or ""
    ascii_host = orig_host.encode("idna").decode("ascii")
    pinned_ip = resolved_ips[0]
    ip_host = f"[{pinned_ip}]" if ":" in pinned_ip else pinned_ip
    pinned_netloc = f"{ip_host}:{parsed.port}" if parsed.port else ip_host
    host_header = f"{ascii_host}:{parsed.port}" if parsed.port else ascii_host
    pinned_url = urlunparse(
        (
            parsed.scheme,
            pinned_netloc,
            parsed.path or "/",
            parsed.params,
            parsed.query,
            "",
        )
    )
    req_headers = {
        "Host": host_header,
        "Accept-Encoding": "identity",
        "Connection": "close",
    }
    req_extensions: dict[str, str] = {}
    if parsed.scheme.lower() == "https":
        req_extensions["sni_hostname"] = ascii_host
    return pinned_url, req_headers, req_extensions


def _check_response_headers(response: httpx.Response, max_bytes: int) -> None:
    if response.status_code != 200:
        raise FetchError(f"remote server returned HTTP {response.status_code}")

    encoding = (response.headers.get("content-encoding") or "").strip().lower()
    if encoding and encoding != "identity":
        raise FetchError(f"refusing compressed response (content-encoding: {encoding})")

    declared = response.headers.get("content-length")
    if declared is not None:
        try:
            declared_bytes = int(declared)
        except ValueError:
            declared_bytes = -1
        if declared_bytes > max_bytes:
            raise FetchError(
                f"file exceeds {max_bytes} byte limit (declared {declared_bytes} bytes)"
            )


def download_url(
    url: str,
    *,
    max_bytes: int = DEFAULT_MAX_BYTES,
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
    allow_http: bool | None = None,
    allow_private: bool | None = None,
    client: httpx.Client | None = None,
) -> DownloadedFile:
    """Synchronously stream a remote document to a temp file with SSRF and size guards."""
    current = url
    deadline = time.monotonic() + timeout_seconds
    timeout = httpx.Timeout(timeout_seconds, connect=min(10.0, timeout_seconds))
    owns_client = client is None
    http = client or httpx.Client(
        timeout=timeout,
        follow_redirects=False,
        trust_env=False,
        headers={
            "User-Agent": USER_AGENT,
            "Accept-Encoding": "identity",
        },
    )

    try:
        for _hop in range(MAX_REDIRECTS + 1):
            if time.monotonic() > deadline:
                raise FetchError("timed out downloading document")
            _, resolved_ips = validate_url(
                current, allow_http=allow_http, allow_private=allow_private
            )
            pinned_url, req_headers, req_extensions = _build_pinned_request(
                current, resolved_ips
            )

            with http.stream(
                "GET",
                pinned_url,
                headers=req_headers,
                extensions=req_extensions,
            ) as response:
                if response.status_code in (301, 302, 303, 307, 308):
                    location = response.headers.get("location")
                    if not location:
                        raise FetchError(f"redirect {response.status_code} missing Location header")
                    current = urljoin(current, location)
                    continue

                _check_response_headers(response, max_bytes)

                fd, tmp_name = tempfile.mkstemp(prefix="doc-inspector-")
                tmp_path = Path(tmp_name)
                total = 0
                try:
                    with os.fdopen(fd, "wb") as out:
                        for chunk in response.iter_raw(CHUNK_SIZE):
                            if time.monotonic() > deadline:
                                raise FetchError("timed out downloading document")
                            if not chunk:
                                continue
                            total += len(chunk)
                            if total > max_bytes:
                                raise FetchError(f"file exceeds {max_bytes} byte limit")
                            out.write(chunk)
                except BaseException:
                    tmp_path.unlink(missing_ok=True)
                    raise

                return DownloadedFile(
                    path=tmp_path,
                    final_url=current,
                    content_type=_base_mime(response.headers.get("content-type")),
                    filename=_filename_from_url(current),
                    size=total,
                )

        raise FetchError(f"too many redirects (max {MAX_REDIRECTS})")
    except FetchError:
        raise
    except httpx.TimeoutException as exc:
        raise FetchError("timed out downloading document") from exc
    except httpx.HTTPError as exc:
        raise FetchError(f"HTTP error downloading document: {exc}") from exc
    finally:
        if owns_client:
            http.close()


async def download_url_async(
    url: str,
    *,
    max_bytes: int = DEFAULT_MAX_BYTES,
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
    allow_http: bool | None = None,
    allow_private: bool | None = None,
    client: httpx.AsyncClient | None = None,
) -> DownloadedFile:
    """Asynchronously stream a remote document with a cancellable overall deadline."""

    async def _run() -> DownloadedFile:
        current = url
        timeout = httpx.Timeout(timeout_seconds, connect=min(10.0, timeout_seconds))
        owns_client = client is None
        http = client or httpx.AsyncClient(
            timeout=timeout,
            follow_redirects=False,
            trust_env=False,
            headers={
                "User-Agent": USER_AGENT,
                "Accept-Encoding": "identity",
            },
        )
        try:
            for _hop in range(MAX_REDIRECTS + 1):
                _, resolved_ips = await anyio.to_thread.run_sync(
                    lambda u=current: validate_url(
                        u, allow_http=allow_http, allow_private=allow_private
                    )
                )
                pinned_url, req_headers, req_extensions = _build_pinned_request(
                    current, resolved_ips
                )

                async with http.stream(
                    "GET",
                    pinned_url,
                    headers=req_headers,
                    extensions=req_extensions,
                ) as response:
                    if response.status_code in (301, 302, 303, 307, 308):
                        location = response.headers.get("location")
                        if not location:
                            raise FetchError(
                                f"redirect {response.status_code} missing Location header"
                            )
                        current = urljoin(current, location)
                        continue

                    _check_response_headers(response, max_bytes)

                    fd, tmp_name = tempfile.mkstemp(prefix="doc-inspector-")
                    tmp_path = Path(tmp_name)
                    total = 0
                    try:
                        with os.fdopen(fd, "wb") as out:
                            async for chunk in response.aiter_raw(CHUNK_SIZE):
                                if not chunk:
                                    continue
                                total += len(chunk)
                                if total > max_bytes:
                                    raise FetchError(f"file exceeds {max_bytes} byte limit")
                                out.write(chunk)
                    except BaseException:
                        tmp_path.unlink(missing_ok=True)
                        raise

                    return DownloadedFile(
                        path=tmp_path,
                        final_url=current,
                        content_type=_base_mime(response.headers.get("content-type")),
                        filename=_filename_from_url(current),
                        size=total,
                    )

            raise FetchError(f"too many redirects (max {MAX_REDIRECTS})")
        finally:
            if owns_client:
                await http.aclose()

    try:
        return await asyncio.wait_for(_run(), timeout=timeout_seconds)
    except TimeoutError as exc:
        raise FetchError("timed out downloading document") from exc
    except FetchError:
        raise
    except httpx.TimeoutException as exc:
        raise FetchError("timed out downloading document") from exc
    except httpx.HTTPError as exc:
        raise FetchError(f"HTTP error downloading document: {exc}") from exc
