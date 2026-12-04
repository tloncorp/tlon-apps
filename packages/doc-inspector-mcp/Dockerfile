FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY pyproject.toml ./
COPY doc_inspector_mcp ./doc_inspector_mcp

RUN pip install --no-cache-dir . \
    && useradd -r -s /usr/sbin/nologin -M appuser

USER appuser

EXPOSE 8080

CMD ["uvicorn", "doc_inspector_mcp.server:app", "--host", "0.0.0.0", "--port", "8080"]
