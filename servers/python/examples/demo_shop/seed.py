"""servers/python에서 python -m examples.demo_shop.seed [demo.db 경로]로 실행한다."""

import runpy
import sys
from pathlib import Path

# 설치한 서버 패키지 밖에 있는 공용 스크립트를 작업 폴더와 무관하게 읽는다.
build_database = runpy.run_path(str(Path(__file__).resolve().parents[4] / "scripts/demo_db.py"))["build_database"]

if __name__ == "__main__":
    print(build_database(Path(sys.argv[1]) if len(sys.argv) > 1 else None))
