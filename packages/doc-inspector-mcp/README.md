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
| `DOC_INSPECTOR_PIONEER_ZONE` | unset | Hosting DNS zone used to select the Solaris verifier. Hosted requests use `X-Api-Key`, `X-Tlon-Ship` and `X-Tlon-Parent-Ship`. |
| `DOC_INSPECTOR_VERIFIER_TOKEN` | unset | Server-only key for authenticating moon verification requests to Solaris. Configure together with the zone. |
| `DOC_INSPECTOR_TOKEN` | unset | Standalone bearer token for `POST /mcp` (or comma-separated `DOC_INSPECTOR_TOKENS`). Each distinct token gets an isolated cache namespace. |
| `DOC_INSPECTOR_ALLOW_UNAUTH` | `false` | Set `1` for local unauthenticated development only. **Must stay unset in production.** |
| `DOC_INSPECTOR_ALLOW_HTTP` | `false` | Allow plaintext `http://` URLs. Disables HTTPS-only check; **must stay unset in production.** |
| `DOC_INSPECTOR_ALLOW_PRIVATE` | `false` | Allow private/loopback/link-local/CGNAT IPs. Disables SSRF address checks; **must stay unset in production.** |
| `DOC_INSPECTOR_MAX_BYTES` | `104857600` (100 MiB) | Hard streaming download cap. |
| `DOC_INSPECTOR_TIMEOUT_SECONDS` | `30` | Overall upstream download deadline. |
| `DOC_INSPECTOR_EXTRACT_TIMEOUT_SECONDS` | `30` | Per-document extraction subprocess deadline (killed on expiry). |
| `DOC_INSPECTOR_REQUEST_TIMEOUT_SECONDS` | `60` | Overall MCP tool call deadline. |
| `DOC_INSPECTOR_MAX_CONCURRENCY` | `4` | Maximum concurrent extraction workers. |
| `DOC_INSPECTOR_WORKER_MAX_MEM_BYTES` | `536870912` (512 MiB) | `RLIMIT_AS` virtual memory cap per extraction subprocess (Linux only). |
| `DOC_INSPECTOR_MAX_RESPONSE_BYTES` | `32768` (32 KiB) | Hard UTF-8 byte cap on serialized MCP tool responses. |
| `DOC_INSPECTOR_MAX_TEXT_BYTES` | `20971520` (20 MiB) | Hard extracted text cap per document. |
| `DOC_INSPECTOR_MAX_PDF_PAGES` | `1000` | Maximum PDF pages extracted per document. |
| `DOC_INSPECTOR_MAX_XLSX_ROWS` | `50000` | Maximum rows extracted per worksheet. |
| `DOC_INSPECTOR_MAX_OOXML_MEMBER_BYTES` | `52428800` (50 MiB) | Maximum uncompressed size of a single DOCX/XLSX archive member. |
| `DOC_INSPECTOR_MAX_OOXML_TOTAL_BYTES` | `157286400` (150 MiB) | Maximum total uncompressed size of a DOCX/XLSX archive. |
| `DOC_INSPECTOR_CACHE_TTL_SECONDS` | `900` | Per-caller extracted document cache TTL. |
| `DOC_INSPECTOR_CACHE_MAX_ENTRIES` | `64` | Maximum cached documents in memory. |
| `DOC_INSPECTOR_CACHE_MAX_BYTES` | `268435456` (256 MiB) | Maximum total extracted bytes held in cache. |

> **Container memory sizing:** `DOC_INSPECTOR_WORKER_MAX_MEM_BYTES` applies `RLIMIT_AS` on Linux only (ignored on other platforms), so the container cgroup is the primary memory boundary. With the defaults (`4` concurrent workers × `512 MiB` + `256 MiB` cache), size the container memory limit to at least **2.5 GiB** (or lower `DOC_INSPECTOR_MAX_CONCURRENCY`).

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
