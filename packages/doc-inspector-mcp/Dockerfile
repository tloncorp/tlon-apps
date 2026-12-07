FROM python:3.12.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_NO_CACHE=1 \
    UV_COMPILE_BYTECODE=1 \
    PATH="/app/.venv/bin:$PATH"

WORKDIR /app

COPY --from=ghcr.io/astral-sh/uv:0.7.12 /uv /usr/local/bin/uv
COPY pyproject.toml uv.lock ./
COPY doc_inspector_mcp ./doc_inspector_mcp

RUN uv sync --frozen --no-dev \
    && useradd -r -s /usr/sbin/nologin -M appuser

USER appuser

EXPOSE 8080

CMD ["uvicorn", "doc_inspector_mcp.server:app", "--host", "0.0.0.0", "--port", "8080"]
