# 문서 놀이터의 데모 백엔드 — Cloud Run 이미지. 빌드 맥락은 저장소 루트다.
#   docker build -f servers/python/examples/demo_shop/Dockerfile -t koko-table-demo .      # 저장소 맨 위에서
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    DEMO_DATA_DIR=/srv/data

WORKDIR /srv/servers/python

# 엔진 패키지를 먼저 깐다 — 데모 파일만 바뀌면 이 층은 캐시를 탄다
COPY servers/python/setup.py servers/python/pyproject.toml servers/python/LICENSE demo-site/docs/server/README.md ./
COPY servers/python/src ./src
RUN pip install ".[fastapi]" "uvicorn>=0.30"

COPY scripts/real-data /srv/scripts/real-data
COPY demo-site/public/real-data /srv/demo-site/public/real-data
COPY scripts/demo_db.py /srv/scripts/
COPY servers/python/examples/demo_shop ./examples/demo_shop
# 시드 DB 와 /all 응답(gzip)을 이미지에 굽는다 — 기동이 곧바로 끝난다
RUN python -m examples.demo_shop.build && chmod a+r /srv/data/*

USER nobody
# Cloud Run 이 PORT 를 준다. 컨테이너 안에서는 모든 주소로 받아야 Cloud Run 이 닿는다
CMD exec uvicorn examples.demo_shop.app:app --host 0.0.0.0 --port "${PORT:-8080}" --proxy-headers --no-server-header
