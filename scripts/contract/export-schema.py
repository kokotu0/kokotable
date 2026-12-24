#!/usr/bin/env python3
"""계약 스키마(`contract/table-request.schema.json`)를 백엔드 pydantic 에서 다시 뽑는다.

구현은 **하나뿐이다** — `servers/python/src/kokotable_server/contract.py` 의
`export_table_request_schema()`. 이 스크립트는 그걸 불러 파일로 쓰는 껍데기다. 예전에는
이 파일이 `extra="forbid"` 서브클래스를 따로 만들어 같은 일을 두 번 구현했고, 한쪽만
고치면 어긋나는 통로였다(백엔드가 별 저장소에 있던 동안 실제로 어긋났다).

    python scripts/contract/export-schema.py            # 제자리에 다시 쓴다
    python scripts/contract/export-schema.py --check     # 다르면 1 로 종료 (CI)
    python scripts/contract/export-schema.py -           # stdout 으로

파이썬은 `servers/python/` 의 의존(pydantic·sqlmodel)이 깔린 인터프리터여야 한다 —
`servers/python/.venv/bin/python` 이면 된다. `npm run contract:schema` 가 그걸 찾아 쓴다.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
SCHEMA = REPO / "contract/table-request.schema.json"

sys.dont_write_bytecode = True

try:
    from kokotable_server import contract
    if Path(contract.__file__).resolve() != REPO / "servers/python/src/kokotable_server/contract.py":
        raise ImportError(f"다른 설치본을 읽었습니다: {contract.__file__}")
    from kokotable_server.contract import CONTRACT_VERSION, export_table_request_schema_json
except ImportError as exc:  # pragma: no cover - 환경 문제를 그대로 말해 준다
    sys.exit(
        f"kokotable_server 를 못 불렀다: {exc}\n"
        f"  찾은 경로: {REPO / 'servers/python'}\n"
        "  servers/python/ 의 의존이 깔린 파이썬으로 실행해야 한다:\n"
        "    cd servers/python && uv venv --python 3.13 .venv && uv pip install -e '.[dev]' --python .venv/bin/python\n"
        "  또는 `npm run contract:schema` (그 venv 를 찾아 쓴다)"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", nargs="?", default=str(SCHEMA), help="쓸 경로, `-` 면 stdout (기본: 계약 파일 제자리)")
    parser.add_argument("--check", action="store_true", help="쓰지 않고 비교만 — 다르면 1")
    parser.add_argument("--provenance", default=None, help="$comment 에 넣을 출처 메모")
    args = parser.parse_args()

    provenance = args.provenance or (
        f"servers/python/src/kokotable_server/contract.py 의 pydantic TableRequest 에 extra=forbid 를 씌워 생성 "
        f"(계약 {CONTRACT_VERSION}). 재생성: npm run contract:schema"
    )
    text = export_table_request_schema_json(provenance) + "\n"

    if args.check:
        if not SCHEMA.exists():
            print(f"계약 파일이 없다: {SCHEMA}", file=sys.stderr)
            return 1
        current = SCHEMA.read_text(encoding="utf-8")
        # $comment 는 출처 메모라 비교에서 뺀다 — 계약의 일부가 아니다
        import json

        if _without_comment(json.loads(current)) == _without_comment(json.loads(text)):
            print(f"계약 스키마가 백엔드 pydantic 과 같다 ({SCHEMA.relative_to(REPO)})")
            return 0
        print(
            f"계약 스키마가 백엔드 pydantic 과 다르다: {SCHEMA.relative_to(REPO)}\n"
            "  `npm run contract:schema` 로 다시 뽑고, 계약이 바뀐 것이면\n"
            "  양쪽 CONTRACT_VERSION(packages/core/src/contract.ts · servers/python/src/kokotable_server/contract.py)\n"
            "  과 package.json 의 koko.contractVersion 을 함께 올린다.",
            file=sys.stderr,
        )
        return 1

    if args.output == "-":
        sys.stdout.write(text)
        return 0
    Path(args.output).write_text(text, encoding="utf-8")
    print(f"썼다: {Path(args.output).relative_to(REPO) if Path(args.output).is_relative_to(REPO) else args.output}")
    return 0


def _without_comment(schema: dict) -> dict:
    schema = dict(schema)
    schema.pop("$comment", None)
    return schema


if __name__ == "__main__":
    sys.exit(main())
