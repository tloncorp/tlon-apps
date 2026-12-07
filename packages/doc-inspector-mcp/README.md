# doc-inspector-mcp

Stateless Streamable HTTP MCP server for inspecting, searching, and paging large remote documents off-ship (keeping heavy downloads and binary parsing off Urbit's loom).

## Supported formats

- **PDF** (`pypdfium2`, Apache-2.0/BSD): page-indexed text, metadata title, and table of contents.
- **DOCX** (`python-docx`): paragraphs, headings outline, and tables.
- **XLSX** (`openpyxl`): per-sheet tab-separated rows.
- **ZIP**: safe entry listing and text extraction with per-entry and total size limits.
- **Plain text / structured**: `.txt`, `.md`, `.csv`, `.tsv`, `.json`, `.xml`, `.yaml`, source files.

## Tools

- `doc_inspect({ url })` — download, extract, and return format, size, section/page list, outline, and preview.
- `doc_search({ url, query, max_hits?, case_sensitive? })` — search across pages/sheets/entries and return section coordinates + snippets.
- `doc_read({ url, section?, page_start?, page_end?, offset?, limit? })` — read a bounded UTF-8 slice (default 8 KiB, max 16 KiB) with `next_offset` pagination.

## Configuration

| Env var | Default | Purpose |
|---|---|---|
| `DOC_INSPECTOR_TOKEN` | *(required)* | Bearer token required on `POST /mcp` (or comma-separated `DOC_INSPECTOR_TOKENS`). |
| `DOC_INSPECTOR_ALLOW_UNAUTH` | `false` | Set `1` for local unauthenticated development only. |
| `DOC_INSPECTOR_MAX_BYTES` | `104857600` (100 MiB) | Hard streaming download cap. |
| `DOC_INSPECTOR_MAX_TEXT_BYTES` | `20971520` (20 MiB) | Hard extracted text cap per document. |
| `DOC_INSPECTOR_TIMEOUT_SECONDS` | `30` | Upstream download timeout. |
| `DOC_INSPECTOR_CACHE_TTL_SECONDS` | `900` | Per-caller extracted document cache TTL. |

## Run with Docker

```sh
docker build -t doc-inspector-mcp packages/doc-inspector-mcp
docker run --rm -p 8080:8080 -e DOC_INSPECTOR_TOKEN=dev-secret doc-inspector-mcp
```

## Register with Harness

```sh
printf '{"url":"http://127.0.0.1:8080/mcp","headers":[{"name":"Authorization","value":"Bearer dev-secret"}]}\n' \
  | CLICK=packages/harness/scripts/click packages/harness/scripts/harness/doc-inspector.sh /path/to/pier
```

## Local tests

```sh
cd packages/doc-inspector-mcp
uv run --group dev pytest
```
