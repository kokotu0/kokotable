"""The schema this package exports must equal the one the ``kokotable`` package ships.

저장소의 contract/table-request.schema.json과 대조할 때 출처 표시인 $comment는 제외한다.
"""

from __future__ import annotations

import json


from koko_table_server import CONTRACT_VERSION, __version__, export_table_request_schema
from koko_table_server.contract import export_table_request_schema_json

from .conftest import CONTRACT_SCHEMA, FRONTEND_ROOT, require_frontend_fixtures

require_frontend_fixtures()


def _without_comment(schema: dict) -> dict:
    schema = dict(schema)
    schema.pop("$comment", None)
    return schema


def test_exported_schema_equals_frontend_schema() -> None:
    frontend = json.loads(CONTRACT_SCHEMA.read_text(encoding="utf-8"))
    ours = export_table_request_schema()
    assert _without_comment(ours) == _without_comment(frontend)


def test_exported_schema_root_markers() -> None:
    schema = export_table_request_schema("provenance note")
    assert schema["$schema"] == "https://json-schema.org/draft/2020-12/schema"
    assert schema["$id"].endswith("/contract/table-request.schema.json")
    assert schema["title"] == "TableRequest"
    assert schema["$comment"] == "provenance note"
    assert schema["additionalProperties"] is False
    assert schema["$defs"]["StrictGroupExpansion"]["additionalProperties"] is False
    assert schema["$defs"]["StrictGroupPathItem"]["additionalProperties"] is False
    assert schema["$defs"]["StrictVirtualColumnDef"]["additionalProperties"] is False


def test_json_export_round_trips() -> None:
    text = export_table_request_schema_json()
    assert _without_comment(json.loads(text)) == _without_comment(export_table_request_schema())


def test_contract_version_is_the_one_the_frontend_carries() -> None:
    """계약 버전은 프론트 `package.json` 의 `koko.contractVersion` 과 같아야 한다.

    패키지 버전(`__version__`)과는 다른 수다 — wire 스키마는 코드보다 훨씬 덜 바뀐다.
    이 단언이 두 쪽을 묶어 두므로 한쪽만 올리면 빨간불이다.
    """
    frontend = json.loads((FRONTEND_ROOT / "package.json").read_text(encoding="utf-8"))
    assert CONTRACT_VERSION == frontend["koko"]["contractVersion"]


def test_release_versions_are_semver_and_not_tied() -> None:
    """두 배포의 릴리스 번호는 따로 간다 — 호환을 묶는 것은 위의 계약 번호다.

    프론트 1.0 은 공개 API 만 정리하고 요청 모양(계약)이 그대로라, 서버 판을 같이 올릴 까닭이 없다.
    major.minor 까지 묶어 두면 그런 프론트 판 하나가 서버 시험을 빨갛게 만든다.
    어느 서버 태그가 어느 프론트와 맞는지는 demo-site/docs/backend-contract.md '버전' 의 검증한 조합 표에 적는다.
    """
    frontend = json.loads((FRONTEND_ROOT / "package.json").read_text(encoding="utf-8"))

    def parts(v: str) -> tuple[int, ...]:
        core = v.split("-", 1)[0].split("+", 1)[0]
        numbers = tuple(int(x) for x in core.split("."))
        assert len(numbers) == 3, f"{v} 은 major.minor.patch 꼴이 아니다"
        return numbers

    parts(__version__)
    parts(frontend["version"])
