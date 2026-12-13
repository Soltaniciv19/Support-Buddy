FROM ghcr.io/astral-sh/uv:latest AS uv
FROM python:3.12-slim
COPY --from=uv /uv /usr/local/bin/uv
WORKDIR /service
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev && useradd --create-home buddy
COPY app ./app
USER buddy
CMD [".venv/bin/uvicorn", "app.runtime:app", "--host", "0.0.0.0", "--port", "8000"]
