"""이전 공통 시험 실행 명령과 모듈 경로를 유지한다."""

import sys

from examples.conformance import app

if __name__ == "__main__":
    app.main()
else:
    sys.modules[__name__] = app
