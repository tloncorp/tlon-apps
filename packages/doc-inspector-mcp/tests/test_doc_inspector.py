"""Unit and HTTP contract tests for doc-inspector-mcp."""

from __future__ import annotations

import asyncio
import json
import os
import socket
import time
import zipfile
from pathlib import Path
from typing import Any

import docx
import httpx
import openpyxl
import pytest
from starlette.testclient import TestClient

from doc_inspector_mcp import extract, fetch, server


def _hanging_worker(*_args: Any) -> None:
    time.sleep(30)


def _crashing_worker(*_args: Any) -> None:
    os._exit(137)


def _make_pdf(path: Path, page_count: int = 4) -> Path:
    """Build a minimal valid multi-page PDF with title metadata and outline."""
    objs: list[bytes] = []

    def add_obj(body: bytes) -> int:
        objs.append(body)
        return len(objs)

    def pdf_esc(s: str) -> str:
        return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

    font_id = add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    pages_id = add_obj(b"")  # placeholder
    page_ids: list[int] = []
    for i in range(1, page_count + 1):
        stream = (
            f"BT /F1 12 Tf 72 720 Td "
            f"({pdf_esc(f'Chapter {i}')}) Tj 0 -16 Td "
            f"({pdf_esc(f'Body text on page {i}. Needle-{i} is here.')}) Tj ET"
        ).encode("ascii")
        content_id = add_obj(
            f"<< /Length {len(stream)} >>\nstream\n".encode("ascii") + stream + b"\nendstream"
        )
        pid = add_obj(
            f"<< /Type /Page /Parent {pages_id} 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 {font_id} 0 R >> >> /Contents {content_id} 0 R >>".encode("ascii")
        )
        page_ids.append(pid)

    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objs[pages_id - 1] = f"<< /Type /Pages /Count {len(page_ids)} /Kids [{kids}] >>".encode("ascii")

    outlines_id = add_obj(b"")  # placeholder
    toc_titles = [("Chapter 1", 0), ("Chapter 2", min(1, page_count - 1)), ("Deep Dive", min(2, page_count - 1))]
    outline_ids = [add_obj(b"") for _ in toc_titles]
    for idx, ((label, p_idx), oid) in enumerate(zip(toc_titles, outline_ids)):
        prev_part = f" /Prev {outline_ids[idx - 1]} 0 R" if idx > 0 else ""
        next_part = f" /Next {outline_ids[idx + 1]} 0 R" if idx + 1 < len(outline_ids) else ""
        objs[oid - 1] = (
            f"<< /Title ({pdf_esc(label)}) /Parent {outlines_id} 0 R "
            f"/Dest [{page_ids[p_idx]} 0 R /Fit]{prev_part}{next_part} >>"
        ).encode("ascii")
    objs[outlines_id - 1] = (
        f"<< /Type /Outlines /First {outline_ids[0]} 0 R /Last {outline_ids[-1]} 0 R /Count {len(outline_ids)} >>"
    ).encode("ascii")

    catalog_id = add_obj(
        f"<< /Type /Catalog /Pages {pages_id} 0 R /Outlines {outlines_id} 0 R >>".encode("ascii")
    )
    info_id = add_obj(b"<< /Title (Quarterly Report) >>")

    buf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for idx, body in enumerate(objs, start=1):
        offsets.append(len(buf))
        buf.extend(f"{idx} 0 obj\n".encode("ascii"))
        buf.extend(body)
        buf.extend(b"\nendobj\n")
    xref_pos = len(buf)
    buf.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets[1:]:
        buf.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    buf.extend(
        f"trailer\n<< /Size {len(objs) + 1} /Root {catalog_id} 0 R /Info {info_id} 0 R >>\n"
        f"startxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    path.write_bytes(bytes(buf))
    return path


def _make_docx(path: Path) -> Path:
    d = docx.Document()
    d.core_properties.title = "Design Spec"
    d.add_heading("Overview", level=1)
    d.add_paragraph("Harness keeps large documents off the Urbit loom.")
    table = d.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "Metric"
    table.cell(0, 1).text = "Value"
    table.cell(1, 0).text = "Limit"
    table.cell(1, 1).text = "100 MB"
    d.save(str(path))
    return path


def _make_xlsx(path: Path) -> Path:
    wb = openpyxl.Workbook()
    ws1 = wb.active
    ws1.title = "Summary"
    ws1.append(["Region", "Revenue"])
    ws1.append(["North", 42000])
    ws2 = wb.create_sheet("Notes")
    ws2.append(["Author", "Comment"])
    ws2.append(["~zod", "Revenue beat forecast"])
    wb.save(str(path))
    return path


def _make_zip(path: Path) -> Path:
    with zipfile.ZipFile(path, "w") as zf:
        zf.writestr("readme.md", "# Archive\nHello from inside the zip.\n")
        zf.writestr("data/items.csv", "id,name\n1,alpha\n2,beta\n")
        zf.writestr("bin/blob.bin", b"\x00\x01\x02\x03binary")
    return path


class TestSSRFValidation:
    def test_rejects_non_https_and_credentials_and_control_chars(self) -> None:
        with pytest.raises(fetch.FetchError, match="https"):
            fetch.validate_url("http://example.com/file.pdf", allow_http=False)
        with pytest.raises(fetch.FetchError, match="credentials"):
            fetch.validate_url("https://user:secret@example.com/file.pdf")
        with pytest.raises(fetch.FetchError, match="whitespace"):
            fetch.validate_url("https://example.com/my file.pdf")
        with pytest.raises(fetch.FetchError, match="2048"):
            fetch.validate_url("https://example.com/" + "a" * 2050)

    @pytest.mark.parametrize(
        "ip",
        [
            "127.0.0.1",
            "10.0.0.5",
            "100.64.0.1",
            "172.16.0.1",
            "192.168.1.1",
            "169.254.169.254",
            "::1",
        ],
    )
    def test_rejects_non_public_resolved_ips(
        self, monkeypatch: pytest.MonkeyPatch, ip: str
    ) -> None:
        family = socket.AF_INET6 if ":" in ip else socket.AF_INET
        sockaddr = (ip, 443, 0, 0) if ":" in ip else (ip, 443)
        monkeypatch.setattr(
            socket,
            "getaddrinfo",
            lambda host, port, type=0: [(family, socket.SOCK_STREAM, 6, "", sockaddr)],
        )
        with pytest.raises(fetch.FetchError, match="non-public"):
            fetch.validate_url("https://internal.example/secret.pdf", allow_private=False)

    def test_enforces_max_bytes_during_streaming_download(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(
            socket,
            "getaddrinfo",
            lambda host, port, type=0: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))],
        )

        async def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                200,
                stream=httpx.ByteStream(b"x" * 2048),
                headers={"content-type": "text/plain"},
            )

        async def run() -> None:
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                with pytest.raises(fetch.FetchError, match="byte limit"):
                    await fetch.download_url_async(
                        "https://example.com/big.txt",
                        max_bytes=1024,
                        client=client,
                    )

        asyncio.run(run())

    def test_pins_validated_ip_and_preserves_host_and_sni(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(
            socket,
            "getaddrinfo",
            lambda host, port, type=0: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))],
        )
        seen: dict[str, Any] = {}

        async def handler(request: httpx.Request) -> httpx.Response:
            seen["url_host"] = request.url.host
            seen["host_header"] = request.headers.get("host")
            seen["accept_encoding"] = request.headers.get("accept-encoding")
            seen["sni"] = request.extensions.get("sni_hostname")
            return httpx.Response(
                200,
                stream=httpx.ByteStream(b"hello"),
                headers={"content-type": "text/plain"},
            )

        async def run() -> None:
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                dl = await fetch.download_url_async("https://example.com/hello.txt", client=client)
                try:
                    assert seen["url_host"] == "93.184.216.34"
                    assert seen["host_header"] == "example.com"
                    assert seen["accept_encoding"] == "identity"
                    assert seen["sni"] == "example.com"
                    assert dl.size == 5
                finally:
                    dl.cleanup()

        asyncio.run(run())

    def test_rejects_compressed_content_encoding(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(
            socket,
            "getaddrinfo",
            lambda host, port, type=0: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))],
        )

        async def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(
                200,
                stream=httpx.ByteStream(b"\x1f\x8b\x08\x00fake-gzip"),
                headers={"content-type": "text/plain", "content-encoding": "gzip"},
            )

        async def run() -> None:
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                with pytest.raises(fetch.FetchError, match="compressed"):
                    await fetch.download_url_async("https://example.com/bomb.txt", client=client)

        asyncio.run(run())

    def test_refuses_redirect_to_private_ip(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        def fake_dns(host: str, port: int, type: int = 0):
            ip = "10.0.0.5" if host == "internal.example" else "93.184.216.34"
            return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, port))]

        monkeypatch.setattr(socket, "getaddrinfo", fake_dns)

        async def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(302, headers={"location": "https://internal.example/secret.pdf"})

        async def run() -> None:
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                with pytest.raises(fetch.FetchError, match="non-public"):
                    await fetch.download_url_async("https://public.example/start.pdf", client=client)

        asyncio.run(run())

    def test_async_download_cancels_trickle_stream_at_deadline(
        self, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.setattr(
            socket,
            "getaddrinfo",
            lambda host, port, type=0: [(socket.AF_INET, socket.SOCK_STREAM, 6, "", ("93.184.216.34", 443))],
        )

        class TrickleStream(httpx.AsyncByteStream):
            async def __aiter__(self):
                for _ in range(20):
                    yield b"a" * 10
                    await asyncio.sleep(0.05)

        async def handler(request: httpx.Request) -> httpx.Response:
            return httpx.Response(200, stream=TrickleStream(), headers={"content-type": "text/plain"})

        async def run() -> None:
            async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
                with pytest.raises(fetch.FetchError, match="timed out"):
                    await fetch.download_url_async(
                        "https://example.com/slow.txt",
                        timeout_seconds=0.12,
                        client=client,
                    )

        asyncio.run(run())


class TestExtractionAndTools:
    def test_pdf_inspect_search_and_page_read(self, tmp_path: Path) -> None:
        pdf_path = _make_pdf(tmp_path / "report.pdf")
        doc = extract.extract_document(
            pdf_path, "https://example.com/report.pdf", "report.pdf", "application/pdf", pdf_path.stat().st_size
        )
        info = extract.inspect_doc(doc)
        assert info["format"] == "pdf"
        assert info["page_count"] == 4
        assert info["title"] == "Quarterly Report"
        assert any("Deep Dive (p.3)" in item for item in info["outline"])

        found = extract.search_doc(doc, "Needle-3")
        assert found["returned"] == 1
        assert found["has_more_matches"] is False
        assert found["hits"][0]["section"] == "page:3"

        pages = extract.read_doc(doc, page_start=2, page_end=3)
        assert "Page 2" in pages["text"]
        assert "Needle-3" in pages["text"]
        assert "Needle-4" not in pages["text"]

    def test_docx_extracts_headings_paragraphs_and_tables(self, tmp_path: Path) -> None:
        docx_path = _make_docx(tmp_path / "spec.docx")
        doc = extract.extract_document(
            docx_path, "https://example.com/spec.docx", "spec.docx", "application/octet-stream", docx_path.stat().st_size
        )
        info = extract.inspect_doc(doc)
        assert info["format"] == "docx"
        assert info["title"] == "Design Spec"
        assert "Overview" in info["outline"]
        found = extract.search_doc(doc, "100 MB")
        assert found["returned"] == 1

    def test_xlsx_extracts_sheets_and_supports_section_read(self, tmp_path: Path) -> None:
        xlsx_path = _make_xlsx(tmp_path / "fin.xlsx")
        doc = extract.extract_document(
            xlsx_path, "https://example.com/fin.xlsx", "fin.xlsx", "application/octet-stream", xlsx_path.stat().st_size
        )
        info = extract.inspect_doc(doc)
        assert info["format"] == "xlsx"
        assert info["outline"] == ["Summary", "Notes"]
        sheet = extract.read_doc(doc, section="sheet:Notes")
        assert sheet["text"] == "Author\tComment\n~zod\tRevenue beat forecast"
        assert "42000" not in sheet["text"]

    def test_zip_lists_entries_skips_binary_and_reads_member(self, tmp_path: Path) -> None:
        zip_path = _make_zip(tmp_path / "bundle.zip")
        doc = extract.extract_document(
            zip_path, "https://example.com/bundle.zip", "bundle.zip", "application/zip", zip_path.stat().st_size
        )
        info = extract.inspect_doc(doc)
        assert info["format"] == "zip"
        keys = [s["key"] for s in info["sections"]]
        assert "entry:readme.md" in keys
        assert "entry:data/items.csv" in keys
        assert "entry:bin/blob.bin" not in keys
        member = extract.read_doc(doc, section="entry:data/items.csv")
        assert "alpha" in member["text"]

    def test_utf8_paging_never_splits_multibyte_codepoints(self, tmp_path: Path) -> None:
        text_path = tmp_path / "notes.md"
        content = "# Title\n" + ("héllo 🌍 " * 200)
        text_path.write_text(content, encoding="utf-8")
        doc = extract.extract_document(
            text_path, "https://example.com/notes.md", "notes.md", "text/markdown", text_path.stat().st_size
        )
        reassembled = []
        offset = 0
        while True:
            page = extract.read_doc(doc, offset=offset, limit=512)
            reassembled.append(page["text"])
            if not page["has_more"]:
                break
            assert page["next_offset"] is not None
            offset = page["next_offset"]
        assert "".join(reassembled) == content

    def test_docx_preserves_interleaved_heading_and_table_order(self, tmp_path: Path) -> None:
        p = tmp_path / "ordered.docx"
        d = docx.Document()
        d.add_heading("Actuals", level=1)
        t1 = d.add_table(rows=1, cols=2)
        t1.cell(0, 0).text = "Q1"
        t1.cell(0, 1).text = "100"
        d.add_heading("Forecast", level=1)
        t2 = d.add_table(rows=1, cols=2)
        t2.cell(0, 0).text = "Q2"
        t2.cell(0, 1).text = "200"
        d.save(str(p))

        doc = extract.extract_document(p, "https://example.com/ordered.docx", "ordered.docx", "application/octet-stream", p.stat().st_size)
        body = doc.sections[0].text
        assert body.index("Actuals") < body.index("Q1 | 100") < body.index("Forecast") < body.index("Q2 | 200")

    def test_ooxml_expansion_limit_blocks_oversized_archive(
        self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        docx_path = _make_docx(tmp_path / "spec.docx")
        monkeypatch.setattr(extract, "MAX_OOXML_TOTAL_BYTES", 64)
        with pytest.raises(extract.ExtractError, match="uncompressed limit"):
            extract.extract_document(
                docx_path, "https://example.com/spec.docx", "spec.docx", "application/octet-stream", docx_path.stat().st_size
            )

    def test_unicode_case_insensitive_search_keeps_exact_offset(self, tmp_path: Path) -> None:
        text_path = tmp_path / "tr.txt"
        text_path.write_text("İstanbul\nTotal: 42\n", encoding="utf-8")
        doc = extract.extract_document(
            text_path, "https://example.com/tr.txt", "tr.txt", "text/plain", text_path.stat().st_size
        )
        found = extract.search_doc(doc, "total")
        assert found["returned"] == 1
        hit = found["hits"][0]
        assert hit["line"] == 2
        sliced = extract.read_doc(doc, offset=hit["offset"], limit=256)
        assert sliced["text"].startswith("Total: 42")

    def test_zip_disambiguates_duplicate_names_and_caps_long_names(self, tmp_path: Path) -> None:
        zpath = tmp_path / "dup.zip"
        long_name = "a" * 500 + ".txt"
        with zipfile.ZipFile(zpath, "w") as zf:
            zf.writestr("notes.txt", "first copy")
            zf.writestr("notes.txt", "second copy")
            zf.writestr(long_name, "long entry")
        doc = extract.extract_document(
            zpath, "https://example.com/dup.zip", "dup.zip", "application/zip", zpath.stat().st_size
        )
        found = extract.search_doc(doc, "second copy")
        assert found["hits"][0]["section"] == "entry:notes.txt#2"
        second = extract.read_doc(doc, section="entry:notes.txt#2")
        assert second["text"] == "second copy"
        info = extract.inspect_doc(doc)
        assert all(len(s["key"]) <= extract.MAX_META_CHARS + 16 for s in info["sections"])

    def test_pdf_reports_real_page_count_after_truncation(
        self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        pdf_path = _make_pdf(tmp_path / "report.pdf")
        monkeypatch.setattr(extract, "MAX_EXTRACTED_TEXT_BYTES", 80)
        doc = extract.extract_document(
            pdf_path, "https://example.com/report.pdf", "report.pdf", "application/pdf", pdf_path.stat().st_size
        )
        info = extract.inspect_doc(doc)
        assert info["truncated"] is True
        assert info["page_count"] == 4
        assert info["section_count"] < 4

    def test_pdf_enforces_max_pages_cap(
        self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        pdf_path = _make_pdf(tmp_path / "many.pdf", page_count=5)
        monkeypatch.setattr(extract, "MAX_PDF_PAGES", 2)
        doc = extract.extract_document(
            pdf_path, "https://example.com/many.pdf", "many.pdf", "application/pdf", pdf_path.stat().st_size
        )
        info = extract.inspect_doc(doc)
        assert info["truncated"] is True
        assert info["page_count"] == 5
        assert info["section_count"] == 2

    def test_serialize_bounded_enforces_total_response_cap(self) -> None:
        oversized = {
            "doc_id": "abc",
            "filename": "huge.zip",
            "sections": [{"key": f"entry:{i}", "label": "x" * 180, "bytes": 10} for i in range(100)],
            "outline": ["y" * 180 for _ in range(100)],
            "preview": "z" * 1500,
        }
        serialized = server._serialize_bounded(oversized, max_bytes=4096)
        assert len(serialized.encode("utf-8")) <= 4096
        parsed = json.loads(serialized)
        assert parsed["response_truncated"] is True


class TestMCPEndpoint:
    def test_healthz_and_auth_boundaries(self, monkeypatch: pytest.MonkeyPatch) -> None:
        client = TestClient(server.app)
        assert client.get("/healthz").json()["ok"] is True

        monkeypatch.delenv("DOC_INSPECTOR_TOKEN", raising=False)
        monkeypatch.delenv("DOC_INSPECTOR_TOKENS", raising=False)
        monkeypatch.delenv("DOC_INSPECTOR_ALLOW_UNAUTH", raising=False)
        resp = client.post("/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"})
        assert resp.status_code == 503

        monkeypatch.setenv("DOC_INSPECTOR_TOKEN", "top-secret")
        resp = client.post("/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"})
        assert resp.status_code == 401

        resp = client.post(
            "/mcp",
            headers={"Authorization": "Bearer top-secret"},
            json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"},
        )
        assert resp.status_code == 200
        tools = [t["name"] for t in resp.json()["result"]["tools"]]
        assert tools == ["doc_inspect", "doc_search", "doc_read"]

    def test_tools_call_end_to_end_and_cache_isolation(
        self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        pdf_path = _make_pdf(tmp_path / "report.pdf")
        calls = {"count": 0}

        async def fake_download(url: str) -> fetch.DownloadedFile:
            calls["count"] += 1
            copy = tmp_path / f"dl-{calls['count']}.pdf"
            copy.write_bytes(pdf_path.read_bytes())
            return fetch.DownloadedFile(
                path=copy,
                final_url=url,
                content_type="application/pdf",
                filename="report.pdf",
                size=copy.stat().st_size,
            )

        monkeypatch.setenv("DOC_INSPECTOR_TOKENS", "token-a,token-b")
        monkeypatch.setattr(server, "download_url_async", fake_download)
        server.cache = extract.DocumentCache()

        client = TestClient(server.app)
        url = "https://cdn.example.com/report.pdf"

        def rpc(token: str, name: str, arguments: dict[str, Any]) -> dict[str, Any]:
            r = client.post(
                "/mcp",
                headers={"Authorization": f"Bearer {token}"},
                json={
                    "jsonrpc": "2.0",
                    "id": 1,
                    "method": "tools/call",
                    "params": {"name": name, "arguments": arguments},
                },
            )
            assert r.status_code == 200
            return r.json()["result"]

        res1 = rpc("token-a", "doc_inspect", {"url": url})
        assert res1["isError"] is False
        assert json.loads(res1["content"][0]["text"])["page_count"] == 4
        assert calls["count"] == 1

        # Second call from same caller hits cache; explicit null optional args are treated as absent.
        res2 = rpc("token-a", "doc_search", {"url": url, "query": "Needle-2", "max_hits": None})
        assert res2["isError"] is False
        assert json.loads(res2["content"][0]["text"])["hits"][0]["section"] == "page:2"
        assert calls["count"] == 1

        # Different token must not share token-a's cache entry.
        res3 = rpc(
            "token-b",
            "doc_read",
            {"url": url, "page_start": 4, "page_end": 4, "offset": None, "limit": None},
        )
        assert res3["isError"] is False
        assert "Needle-4" in json.loads(res3["content"][0]["text"])["text"]
        assert calls["count"] == 2

    def test_xlsx_from_extensionless_temp_file_via_mcp(
        self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        xlsx_path = _make_xlsx(tmp_path / "fin.xlsx")
        raw_xlsx = xlsx_path.read_bytes()

        async def fake_download(url: str) -> fetch.DownloadedFile:
            # Mirror real download_url: extensionless temporary file.
            extless = tmp_path / "doc-inspector-noext"
            extless.write_bytes(raw_xlsx)
            return fetch.DownloadedFile(
                path=extless,
                final_url=url,
                content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                filename="fin.xlsx",
                size=len(raw_xlsx),
            )

        monkeypatch.setenv("DOC_INSPECTOR_TOKEN", "tok")
        monkeypatch.setattr(server, "download_url_async", fake_download)
        server.cache = extract.DocumentCache()

        client = TestClient(server.app)
        resp = client.post(
            "/mcp",
            headers={"Authorization": "Bearer tok"},
            json={
                "jsonrpc": "2.0",
                "id": 1,
                "method": "tools/call",
                "params": {"name": "doc_inspect", "arguments": {"url": "https://cdn.example.com/fin.xlsx"}},
            },
        )
        assert resp.status_code == 200
        result = resp.json()["result"]
        assert result["isError"] is False
        assert json.loads(result["content"][0]["text"])["outline"] == ["Summary", "Notes"]

    def test_corrupt_zip_returns_mcp_tool_error_not_500(
        self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        async def fake_download(url: str) -> fetch.DownloadedFile:
            bad = tmp_path / "doc-inspector-corrupt"
            bad.write_bytes(b"PK\x03\x04corrupt-not-a-valid-zip")
            return fetch.DownloadedFile(
                path=bad,
                final_url=url,
                content_type="application/zip",
                filename="bad.zip",
                size=bad.stat().st_size,
            )

        monkeypatch.setenv("DOC_INSPECTOR_TOKEN", "tok")
        monkeypatch.setattr(server, "download_url_async", fake_download)
        server.cache = extract.DocumentCache()

        client = TestClient(server.app)
        resp = client.post(
            "/mcp",
            headers={"Authorization": "Bearer tok"},
            json={
                "jsonrpc": "2.0",
                "id": 1,
                "method": "tools/call",
                "params": {"name": "doc_inspect", "arguments": {"url": "https://cdn.example.com/bad.zip"}},
            },
        )
        assert resp.status_code == 200
        assert resp.json()["result"]["isError"] is True

    def test_killed_or_timed_out_worker_recovers_cleanly(self, tmp_path: Path) -> None:
        sample = tmp_path / "ok.txt"
        sample.write_text("hello world", encoding="utf-8")

        async def run() -> None:
            with pytest.raises(TimeoutError):
                await server._extract_isolated(
                    sample,
                    "https://example.com/hang.txt",
                    "hang.txt",
                    "text/plain",
                    11,
                    timeout_seconds=0.15,
                    worker_fn=_hanging_worker,
                )

            with pytest.raises(extract.ExtractError, match="terminated unexpectedly"):
                await server._extract_isolated(
                    sample,
                    "https://example.com/oom.txt",
                    "oom.txt",
                    "text/plain",
                    11,
                    timeout_seconds=5.0,
                    worker_fn=_crashing_worker,
                )

            # Subsequent normal extraction still succeeds.
            doc = await server._extract_isolated(
                sample,
                "https://example.com/ok.txt",
                "ok.txt",
                "text/plain",
                11,
                timeout_seconds=10.0,
            )
            assert doc.sections[0].text == "hello world"

        asyncio.run(run())


def test_hosted_auth_checks_per_moon_proof(monkeypatch: pytest.MonkeyPatch) -> None:
    import hashlib
    import hmac

    root = hashlib.sha256(b"tlon/doc-inspector-verifier:fixture-token").hexdigest()
    monkeypatch.setenv("DOC_INSPECTOR_VERIFIER_TOKEN", root)
    monkeypatch.setenv("DOC_INSPECTOR_PIONEER_ZONE", "internal.test.tlon.systems")
    monkeypatch.setenv("DOC_INSPECTOR_TOKEN", "shared")
    owner = "sampel-palnet"
    codes = {f"pinser-botter-{owner}": "fixture-code", f"latter-bolden-{owner}": "other-code"}
    calls = []
    client_type = httpx.AsyncClient

    def proof(moon: str) -> str:
        return hashlib.sha256(f"tlon/browser-mcp\0{codes[moon]}".encode()).hexdigest()

    def verify(req: httpx.Request) -> httpx.Response:
        assert str(req.url) == f"https://internal.test.tlon.systems/v1/tlawn/ships/{owner}/verify-moon-key"
        assert req.headers["authorization"] == "Basic eb8b2f68d3692b2ac5c836cc56564b1f910cd6eede63cdcc39f5a7843bd0a8ba"
        body = json.loads(req.content)
        calls.append(body)
        if not hmac.compare_digest(body["key"], proof(body["moon"])):
            return httpx.Response(403)
        return httpx.Response(200, stream=httpx.ByteStream(json.dumps(
            {"parent": owner, "moon": body["moon"]},
        ).encode()))

    monkeypatch.setattr(server.httpx, "AsyncClient", lambda **kw: client_type(transport=httpx.MockTransport(verify), **kw))
    client = TestClient(server.app)
    rpc = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}
    a, b = codes
    assert proof(a) == "519a5a50d87d394167e839d65e0443fa418926d7d1c2dc8b5bcbbff1ff3b759d"
    for moon in codes:
        headers = {"X-Tlon-Parent-Ship": owner, "X-Tlon-Ship": moon, "X-Api-Key": proof(moon)}
        assert client.post("/mcp", headers=headers, json=rpc).status_code == 200
    headers = {"X-Tlon-Parent-Ship": owner, "X-Tlon-Ship": b, "X-Api-Key": proof(a)}
    assert client.post("/mcp", headers=headers, json=rpc).status_code == 401
    assert client.post("/mcp", headers={"Authorization": "Bearer shared"}, json=rpc).status_code == 401
    headers["X-Tlon-Parent-Ship"] = "attacker.example"
    assert client.post("/mcp", headers=headers, json=rpc).status_code == 401
    assert len(calls) == 3
