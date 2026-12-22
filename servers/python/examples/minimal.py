"""기존 uvicorn examples.minimal.app:app 명령도 같은 앱을 연다."""

import sys

from . import app

sys.modules[f"{__name__}.app"] = app
