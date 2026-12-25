"""The schema this package exports must equal the one the ``kokotable`` package ships.

저장소의 contract/table-request.schema.json과 대조할 때 출처 표시인 $comment는 제외한다.
"""

from __future__ import annotations

import json
import re


from kokotable_server import CONTRACT_VERSION, __version__, export_table_request_schema
from kokotable_server.contract import export_table_request_schema_json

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


def test_every_package_has_the_same_release_version() -> None:
    """화면과 네 서버는 같은 번호로 함께 낸다 — 태그 `v<번호>` 하나가 모두를 가리킨다."""
    version = json.loads((FRONTEND_ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    servers = FRONTEND_ROOT / "servers"

    def written(path: str, pattern: str) -> str:
        found = re.search(pattern, (servers / path).read_text(encoding="utf-8"), re.MULTILINE)
        assert found, f"{path} 에 번호가 없다"
        return found[1]

    assert {
        "python": __version__,
        "pyproject": written("python/pyproject.toml", r'^version = "(.+)"'),
        "node": written("node/package.json", r'^  "version": "(.+)"'),
        "rust": written("rust/Cargo.toml", r'^version = "(.+)"'),
        "java": written("java/pom.xml", r"^  <version>(.+)</version>"),
    } == dict.fromkeys(["python", "pyproject", "node", "rust", "java"], version)
