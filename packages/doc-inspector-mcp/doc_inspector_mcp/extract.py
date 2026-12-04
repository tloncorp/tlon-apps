"""Document format detection, text/table extraction, search, and bounded cache."""

from __future__ import annotations

import hashlib
import os
import re
import threading
import time
import zipfile
from collections import OrderedDict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import docx
import fitz  # pymupdf
import openpyxl

MAX_EXTRACTED_TEXT_BYTES = int(
    os.getenv("DOC_INSPECTOR_MAX_TEXT_BYTES", str(20 * 1024 * 1024))
)
MAX_ZIP_ENTRIES = 500
MAX_ZIP_ENTRY_BYTES = 10 * 1024 * 1024
MAX_OUTLINE_ITEMS = 100
DEFAULT_READ_BYTES = 8000
MAX_READ_BYTES = 16000
MAX_SEARCH_HITS = 30
DEFAULT_SEARCH_HITS = 15
SNIPPET_RADIUS = 100

CACHE_TTL_SECONDS = float(os.getenv("DOC_INSPECTOR_CACHE_TTL_SECONDS", "900"))
CACHE_MAX_ENTRIES = int(os.getenv("DOC_INSPECTOR_CACHE_MAX_ENTRIES", "64"))
CACHE_MAX_BYTES = int(
    os.getenv("DOC_INSPECTOR_CACHE_MAX_BYTES", str(256 * 1024 * 1024))
)

TEXT_EXTENSIONS = {
    ".txt", ".md", ".markdown", ".csv", ".tsv", ".json", ".jsonl",
    ".xml", ".yaml", ".yml", ".toml", ".ini", ".cfg", ".log",
    ".html", ".htm", ".css", ".js", ".ts", ".tsx", ".jsx",
    ".py", ".rs", ".go", ".hs", ".hoon", ".sh", ".sql", ".c", ".h",
    ".cpp", ".java", ".rb", ".php", ".tex", ".rst",
}


class ExtractError(Exception):
    """Raised when a document cannot be parsed or is unsupported."""


@dataclass(frozen=True)
class Section:
    key: str
    label: str
    text: str

    @property
    def byte_len(self) -> int:
        return len(self.text.encode("utf-8"))


@dataclass
class ExtractedDoc:
    doc_id: str
    url: str
    filename: str
    format: str
    content_type: str
    source_bytes: int
    sections: list[Section]
    title: str = ""
    outline: list[str] = field(default_factory=list)
    truncated: bool = False
    warnings: list[str] = field(default_factory=list)

    @property
    def total_text_bytes(self) -> int:
        return sum(s.byte_len for s in self.sections)


def _utf8_slice(text: str, offset: int, limit: int) -> tuple[str, int | None, int]:
    """Slice UTF-8 text cleanly on character boundaries."""
    raw = text.encode("utf-8")
    total = len(raw)
    if offset < 0 or offset > total:
        raise ExtractError(f"offset {offset} out of range (0..{total})")
    if offset == total:
        return "", None, total

    # Back up start if caller landed mid-codepoint.
    start = offset
    while start > 0 and (raw[start] & 0xC0) == 0x80:
        start -= 1

    end = min(total, start + limit)
    while end > start and end < total and (raw[end] & 0xC0) == 0x80:
        end -= 1

    chunk = raw[start:end].decode("utf-8", errors="replace")
    next_offset = end if end < total else None
    return chunk, next_offset, total


def _detect_format(path: Path, content_type: str, filename: str) -> str:
    with path.open("rb") as f:
        head = f.read(16)
    ext = Path(filename).suffix.lower()

    if head.startswith(b"%PDF-") or content_type == "application/pdf" or ext == ".pdf":
        return "pdf"

    is_zip_magic = head.startswith((b"PK\x03\x04", b"PK\x05\x06", b"PK\x07\x08"))
    if ext == ".docx" or content_type == (
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ):
        return "docx"
    if ext == ".xlsx" or content_type == (
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    ):
        return "xlsx"
    if is_zip_magic:
        try:
            with zipfile.ZipFile(path) as zf:
                names = set(zf.namelist())
                if "word/document.xml" in names:
                    return "docx"
                if "xl/workbook.xml" in names:
                    return "xlsx"
        except zipfile.BadZipFile as exc:
            raise ExtractError("file has ZIP signature but is not a valid archive") from exc
        return "zip"

    if content_type.startswith("text/") or content_type in (
        "application/json",
        "application/xml",
        "application/javascript",
        "application/x-yaml",
        "application/yaml",
    ) or ext in TEXT_EXTENSIONS:
        return "text"

    # Fallback: treat as text if the first 8 KiB has no NUL bytes.
    with path.open("rb") as f:
        sample = f.read(8192)
    if b"\x00" not in sample:
        return "text"

    raise ExtractError(f"unsupported binary format ({content_type}, {filename})")


def _extract_pdf(path: Path, doc_id: str, url: str, filename: str, content_type: str, size: int) -> ExtractedDoc:
    sections: list[Section] = []
    outline: list[str] = []
    warnings: list[str] = []
    truncated = False
    total_bytes = 0
    title = ""

    try:
        pdf = fitz.open(path)
    except Exception as exc:
        raise ExtractError(f"could not open PDF: {exc}") from exc

    with pdf:
        meta = pdf.metadata or {}
        title = (meta.get("title") or "").strip()
        for level, heading, page_num in pdf.get_toc(simple=True)[:MAX_OUTLINE_ITEMS]:
            indent = "  " * max(0, level - 1)
            outline.append(f"{indent}{heading} (p.{page_num})")

        for idx, page in enumerate(pdf, start=1):
            text = page.get_text("text") or ""
            encoded_len = len(text.encode("utf-8"))
            if total_bytes + encoded_len > MAX_EXTRACTED_TEXT_BYTES:
                remaining = MAX_EXTRACTED_TEXT_BYTES - total_bytes
                if remaining > 0:
                    text, _, _ = _utf8_slice(text, 0, remaining)
                    sections.append(Section(f"page:{idx}", f"Page {idx}", text))
                truncated = True
                warnings.append(
                    f"Extracted text capped at {MAX_EXTRACTED_TEXT_BYTES} bytes at page {idx}/{len(pdf)}."
                )
                break
            total_bytes += encoded_len
            sections.append(Section(f"page:{idx}", f"Page {idx}", text))

        if sections and all(not s.text.strip() for s in sections):
            warnings.append("PDF contains no extractable text layer (it may be scanned images).")

    return ExtractedDoc(
        doc_id=doc_id,
        url=url,
        filename=filename,
        format="pdf",
        content_type=content_type,
        source_bytes=size,
        sections=sections,
        title=title,
        outline=outline,
        truncated=truncated,
        warnings=warnings,
    )


def _extract_docx(path: Path, doc_id: str, url: str, filename: str, content_type: str, size: int) -> ExtractedDoc:
    try:
        document = docx.Document(str(path))
    except Exception as exc:
        raise ExtractError(f"could not open DOCX: {exc}") from exc

    lines: list[str] = []
    outline: list[str] = []
    total_bytes = 0
    truncated = False
    warnings: list[str] = []

    def append_line(line: str) -> bool:
        nonlocal total_bytes, truncated
        b = len(line.encode("utf-8")) + 1
        if total_bytes + b > MAX_EXTRACTED_TEXT_BYTES:
            truncated = True
            return False
        lines.append(line)
        total_bytes += b
        return True

    for para in document.paragraphs:
        text = para.text.strip()
        if not text:
            continue
        style_name = (para.style.name if para.style else "") or ""
        if style_name.startswith("Heading") and len(outline) < MAX_OUTLINE_ITEMS:
            outline.append(text[:160])
        if not append_line(text):
            break

    if not truncated:
        for t_idx, table in enumerate(document.tables, start=1):
            if not append_line(f"\n[Table {t_idx}]"):
                break
            for row in table.rows:
                cells = [cell.text.strip().replace("\n", " ") for cell in row.cells]
                if not append_line(" | ".join(cells)):
                    break
            if truncated:
                break

    if truncated:
        warnings.append(f"Extracted text capped at {MAX_EXTRACTED_TEXT_BYTES} bytes.")

    title = (document.core_properties.title or "").strip() if document.core_properties else ""
    body = "\n".join(lines)
    return ExtractedDoc(
        doc_id=doc_id,
        url=url,
        filename=filename,
        format="docx",
        content_type=content_type,
        source_bytes=size,
        sections=[Section("body", "Document", body)],
        title=title,
        outline=outline,
        truncated=truncated,
        warnings=warnings,
    )


def _extract_xlsx(path: Path, doc_id: str, url: str, filename: str, content_type: str, size: int) -> ExtractedDoc:
    try:
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    except Exception as exc:
        raise ExtractError(f"could not open XLSX: {exc}") from exc

    sections: list[Section] = []
    outline: list[str] = []
    warnings: list[str] = []
    truncated = False
    total_bytes = 0

    try:
        for sheet_name in wb.sheetnames:
            outline.append(sheet_name)
            ws = wb[sheet_name]
            rows_out: list[str] = []
            sheet_bytes = 0
            for row in ws.iter_rows(values_only=True):
                if all(v is None for v in row):
                    continue
                line = "\t".join("" if v is None else str(v).replace("\t", " ").replace("\n", " ") for v in row)
                b = len(line.encode("utf-8")) + 1
                if total_bytes + sheet_bytes + b > MAX_EXTRACTED_TEXT_BYTES:
                    truncated = True
                    warnings.append(
                        f"Extracted spreadsheet text capped at {MAX_EXTRACTED_TEXT_BYTES} bytes in sheet {sheet_name!r}."
                    )
                    break
                rows_out.append(line)
                sheet_bytes += b
            total_bytes += sheet_bytes
            sections.append(Section(f"sheet:{sheet_name}", f"Sheet: {sheet_name}", "\n".join(rows_out)))
            if truncated:
                break
    finally:
        wb.close()

    return ExtractedDoc(
        doc_id=doc_id,
        url=url,
        filename=filename,
        format="xlsx",
        content_type=content_type,
        source_bytes=size,
        sections=sections,
        outline=outline[:MAX_OUTLINE_ITEMS],
        truncated=truncated,
        warnings=warnings,
    )


def _extract_zip(path: Path, doc_id: str, url: str, filename: str, content_type: str, size: int) -> ExtractedDoc:
    sections: list[Section] = []
    outline: list[str] = []
    warnings: list[str] = []
    truncated = False
    total_bytes = 0

    try:
        zf = zipfile.ZipFile(path)
    except zipfile.BadZipFile as exc:
        raise ExtractError(f"invalid ZIP archive: {exc}") from exc

    with zf:
        infos = [info for info in zf.infolist() if not info.is_dir()]
        if len(infos) > MAX_ZIP_ENTRIES:
            warnings.append(f"ZIP contains {len(infos)} files; only first {MAX_ZIP_ENTRIES} listed.")
            infos = infos[:MAX_ZIP_ENTRIES]

        for info in infos:
            outline.append(f"{info.filename} ({info.file_size} B)")
            if info.file_size > MAX_ZIP_ENTRY_BYTES:
                warnings.append(f"Skipped {info.filename!r}: exceeds {MAX_ZIP_ENTRY_BYTES} byte entry limit.")
                continue
            if total_bytes >= MAX_EXTRACTED_TEXT_BYTES:
                truncated = True
                continue

            # Stream read up to MAX_ZIP_ENTRY_BYTES to guard against spoofed headers / zip bombs.
            chunks: list[bytes] = []
            read_so_far = 0
            limit = min(MAX_ZIP_ENTRY_BYTES, MAX_EXTRACTED_TEXT_BYTES - total_bytes)
            with zf.open(info, "r") as member:
                while True:
                    block = member.read(65536)
                    if not block:
                        break
                    read_so_far += len(block)
                    if read_so_far > limit:
                        truncated = True
                        chunks.append(block[: max(0, limit - (read_so_far - len(block)))])
                        warnings.append(f"Entry {info.filename!r} truncated at extraction limit.")
                        break
                    chunks.append(block)

            raw = b"".join(chunks)
            if b"\x00" in raw[:8192]:
                continue  # Skip binary members cleanly.
            text = raw.decode("utf-8", errors="replace")
            total_bytes += len(text.encode("utf-8"))
            sections.append(Section(f"entry:{info.filename}", info.filename, text))

    return ExtractedDoc(
        doc_id=doc_id,
        url=url,
        filename=filename,
        format="zip",
        content_type=content_type,
        source_bytes=size,
        sections=sections,
        outline=outline[:MAX_OUTLINE_ITEMS],
        truncated=truncated,
        warnings=warnings,
    )


def _extract_text(path: Path, doc_id: str, url: str, filename: str, content_type: str, size: int) -> ExtractedDoc:
    truncated = False
    warnings: list[str] = []
    with path.open("rb") as f:
        raw = f.read(MAX_EXTRACTED_TEXT_BYTES + 1)
    if len(raw) > MAX_EXTRACTED_TEXT_BYTES:
        raw = raw[:MAX_EXTRACTED_TEXT_BYTES]
        truncated = True
        warnings.append(f"Text file capped at {MAX_EXTRACTED_TEXT_BYTES} bytes.")

    text = raw.decode("utf-8", errors="replace")
    outline: list[str] = []
    for line in text.splitlines():
        if line.startswith("#"):
            m = re.match(r"^(#{1,6})\s+(.+)$", line)
            if m:
                outline.append(f"{'  ' * (len(m.group(1)) - 1)}{m.group(2).strip()[:160]}")
                if len(outline) >= MAX_OUTLINE_ITEMS:
                    break

    return ExtractedDoc(
        doc_id=doc_id,
        url=url,
        filename=filename,
        format="text",
        content_type=content_type,
        source_bytes=size,
        sections=[Section("body", filename, text)],
        outline=outline,
        truncated=truncated,
        warnings=warnings,
    )


def extract_document(path: Path, url: str, filename: str, content_type: str, size: int) -> ExtractedDoc:
    doc_id = hashlib.sha256(url.encode("utf-8")).hexdigest()[:16]
    fmt = _detect_format(path, content_type, filename)
    if fmt == "pdf":
        return _extract_pdf(path, doc_id, url, filename, content_type, size)
    if fmt == "docx":
        return _extract_docx(path, doc_id, url, filename, content_type, size)
    if fmt == "xlsx":
        return _extract_xlsx(path, doc_id, url, filename, content_type, size)
    if fmt == "zip":
        return _extract_zip(path, doc_id, url, filename, content_type, size)
    return _extract_text(path, doc_id, url, filename, content_type, size)


def inspect_doc(doc: ExtractedDoc) -> dict[str, Any]:
    preview_source = "\n\n".join(s.text for s in doc.sections[:3] if s.text.strip())
    preview, _, _ = _utf8_slice(preview_source, 0, 1500)
    info: dict[str, Any] = {
        "doc_id": doc.doc_id,
        "filename": doc.filename,
        "format": doc.format,
        "content_type": doc.content_type,
        "source_bytes": doc.source_bytes,
        "extracted_text_bytes": doc.total_text_bytes,
        "section_count": len(doc.sections),
        "sections": [
            {"key": s.key, "label": s.label, "bytes": s.byte_len}
            for s in doc.sections[:50]
        ],
        "truncated": doc.truncated,
        "preview": preview,
    }
    if doc.format == "pdf":
        info["page_count"] = len(doc.sections)
    if doc.title:
        info["title"] = doc.title
    if doc.outline:
        info["outline"] = doc.outline
    if doc.warnings:
        info["warnings"] = doc.warnings
    return info


def search_doc(
    doc: ExtractedDoc,
    query: str,
    *,
    max_hits: int = DEFAULT_SEARCH_HITS,
    case_sensitive: bool = False,
) -> dict[str, Any]:
    if not query or not query.strip():
        raise ExtractError("query must be a non-empty string")
    limit = max(1, min(int(max_hits), MAX_SEARCH_HITS))
    needle = query if case_sensitive else query.lower()

    hits: list[dict[str, Any]] = []
    total_matches = 0
    for section in doc.sections:
        haystack = section.text if case_sensitive else section.text.lower()
        start = 0
        while True:
            idx = haystack.find(needle, start)
            if idx == -1:
                break
            total_matches += 1
            if len(hits) < limit:
                s_start = max(0, idx - SNIPPET_RADIUS)
                s_end = min(len(section.text), idx + len(query) + SNIPPET_RADIUS)
                snippet = section.text[s_start:s_end].replace("\r", "")
                line_num = section.text.count("\n", 0, idx) + 1
                byte_offset = len(section.text[:idx].encode("utf-8"))
                hits.append(
                    {
                        "section": section.key,
                        "label": section.label,
                        "line": line_num,
                        "offset": byte_offset,
                        "snippet": snippet,
                    }
                )
            start = idx + max(1, len(needle))

    return {
        "doc_id": doc.doc_id,
        "filename": doc.filename,
        "query": query,
        "total_matches": total_matches,
        "returned": len(hits),
        "hits": hits,
    }


def read_doc(
    doc: ExtractedDoc,
    *,
    section: str | None = None,
    page_start: int | None = None,
    page_end: int | None = None,
    offset: int = 0,
    limit: int = DEFAULT_READ_BYTES,
) -> dict[str, Any]:
    cap = max(256, min(int(limit), MAX_READ_BYTES))
    off = max(0, int(offset))

    if section is not None:
        matched = [s for s in doc.sections if s.key == section or s.label == section]
        if not matched:
            available = [s.key for s in doc.sections[:20]]
            raise ExtractError(f"unknown section {section!r}; available: {available}")
        selected_label = matched[0].label
        selected_key = matched[0].key
        combined = matched[0].text
    elif page_start is not None or page_end is not None:
        if doc.format != "pdf":
            raise ExtractError("page_start/page_end are only supported for PDF documents")
        total_pages = len(doc.sections)
        p_start = max(1, int(page_start or 1))
        p_end = min(total_pages, int(page_end or p_start))
        if p_start > total_pages or p_start > p_end:
            raise ExtractError(f"invalid page range {p_start}..{p_end} (document has {total_pages} pages)")
        parts = [f"--- {s.label} ---\n{s.text}" for s in doc.sections[p_start - 1 : p_end]]
        selected_key = f"pages:{p_start}-{p_end}"
        selected_label = f"Pages {p_start}-{p_end} of {total_pages}"
        combined = "\n\n".join(parts)
    else:
        if len(doc.sections) == 1:
            selected_key = doc.sections[0].key
            selected_label = doc.sections[0].label
            combined = doc.sections[0].text
        else:
            selected_key = "all"
            selected_label = f"All {len(doc.sections)} sections"
            combined = "\n\n".join(f"--- {s.label} ---\n{s.text}" for s in doc.sections)

    chunk, next_offset, total_bytes = _utf8_slice(combined, off, cap)
    return {
        "doc_id": doc.doc_id,
        "filename": doc.filename,
        "section": selected_key,
        "label": selected_label,
        "offset": off,
        "total_bytes": total_bytes,
        "has_more": next_offset is not None,
        "next_offset": next_offset,
        "text": chunk,
    }


class DocumentCache:
    """Thread-safe per-caller LRU + TTL cache for extracted documents."""

    def __init__(
        self,
        *,
        ttl_seconds: float = CACHE_TTL_SECONDS,
        max_entries: int = CACHE_MAX_ENTRIES,
        max_bytes: int = CACHE_MAX_BYTES,
    ) -> None:
        self._ttl = ttl_seconds
        self._max_entries = max_entries
        self._max_bytes = max_bytes
        self._lock = threading.Lock()
        self._entries: OrderedDict[tuple[str, str], tuple[float, ExtractedDoc]] = OrderedDict()
        self._total_bytes = 0

    def _evict_expired(self, now: float) -> None:
        expired = [k for k, (ts, _) in self._entries.items() if now - ts > self._ttl]
        for k in expired:
            _, doc = self._entries.pop(k)
            self._total_bytes -= doc.total_text_bytes

    def get(self, caller_key: str, url: str) -> ExtractedDoc | None:
        key = (caller_key, url)
        now = time.monotonic()
        with self._lock:
            self._evict_expired(now)
            found = self._entries.get(key)
            if found is None:
                return None
            self._entries.move_to_end(key)
            return found[1]

    def put(self, caller_key: str, url: str, doc: ExtractedDoc) -> None:
        key = (caller_key, url)
        now = time.monotonic()
        with self._lock:
            self._evict_expired(now)
            old = self._entries.pop(key, None)
            if old is not None:
                self._total_bytes -= old[1].total_text_bytes
            self._entries[key] = (now, doc)
            self._total_bytes += doc.total_text_bytes
            while len(self._entries) > self._max_entries or (
                self._total_bytes > self._max_bytes and len(self._entries) > 1
            ):
                _, (_, evicted) = self._entries.popitem(last=False)
                self._total_bytes -= evicted.total_text_bytes
