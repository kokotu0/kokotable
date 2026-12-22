"""이미지 빌드 때 데이터를 굽는다 — demo.db 와 `/all` 응답(gzip).

DEMO_DATA_DIR=/srv/data python -m examples.demo_shop.build      # servers/python/ 에서
"""

from .app import DB_PATH, bake_all_rows

if __name__ == "__main__":
    print(DB_PATH, DB_PATH.stat().st_size)
    for path in bake_all_rows():
        print(path, path.stat().st_size)
