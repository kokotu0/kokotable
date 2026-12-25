# 공통 시험 묶음 (conformance)

`TableRequest` 를 받는 백엔드가 **같은 요청에 같은 답**을 내는지 보는 언어 무관한 시험 묶음입니다. 같은 씨앗 행을 넣은 DB 에 같은 요청을 보내 남는 행 · 순서 · 총 건수 · 그룹 · 집계 · 피벗 값 · 400 문구를 기대값과 견줍니다. Python(`kokotable-server`) · Node · Rust · Java 서버가 676건을, 클라이언트 모드 엔진이 그중 487건을 검사합니다. 목록 기능(`needs: "lists"`)이 없는 Node · Rust · Java 는 그 29건에 400 으로 답하면 통과합니다. 클라이언트는 `knownClientGap` 2건(해석할 수 없는 날짜, 모르는 기간 이름)에 한해 서버 기대값과 **다른지** 봅니다.

계약(요청 모양)은 [`contract/table-request.schema.json`](../../contract/table-request.schema.json) 이고, 이 묶음은 그 계약의 **뜻**을 못 박습니다. 두 모드가 어디까지 같은지는 [클라이언트 / 서버 의미 일치](../../demo-site/docs/client-server-parity.md), 백엔드 배포 쪽은 [koko 백엔드와 계약](../../demo-site/docs/backend-contract.md) 에 있습니다.

## 무작위 비교

저장소 루트에서 Linux, Node, npm, uv, Rust, PostgreSQL 도구로 실행합니다. `--full`은 Chromium도 설치합니다. PostgreSQL 도구가 없으면 준비 스크립트가 sudo와 apt를 시도합니다.

```bash
bash tests/conformance/random-conformance.sh                 # 두 DB, 일반 표와 피벗, 잘못된 식
bash tests/conformance/random-conformance.sh --kind table    # 목록과 그룹
bash tests/conformance/random-conformance.sh --kind pivot    # 피벗만
bash tests/conformance/random-conformance.sh --kind reject   # 텍스트 논리식 거절만
bash tests/conformance/random-conformance.sh --full          # 고정 시험과 쇼핑몰 화면까지
```

- `random/filterArb.ts`는 계약의 연산자와 실제 열 타입, 씨앗 값에서 조건을 만듭니다. `tableArb.ts`는 정렬·쪽과 그룹 상태를, `pivot.ts`는 별도의 축과 측정값을 고릅니다. AJV가 요청을 보낼 때마다 계약을 확인합니다. 상대 기간의 기준 시각은 2026년 2월 15일 정오입니다.
- DB마다 서버별로 새 자료를 준비하고 127.0.0.1에서만 엽니다. `random/run.ts`가 각 요청을 세 HTTP 서버와 실제 클라이언트 엔진에 보냅니다. 값과 순서를 서로 대조합니다. 기본 일꾼 8개는 서로 다른 시드를 맡습니다. `--workers 2`처럼 수를 바꿔도 같은 입력을 씁니다.
- 목록은 정렬이 없어도 행 순서, 모든 열과 관계 값, 전체 행 수를 봅니다. 그룹은 펼친 경로의 다음 단계와 노드 순서·건수·집계, 마지막 단계라면 그 안의 행을 봅니다. `orders`와 `percentile_rows`에는 [앱 집계 p90](../../demo-site/docs/guides/aggregation.md)을 등록합니다. NULL을 빼고 정렬한 뒤 0부터 세어 `floor(n × 0.9)`번째를 고릅니다.
- 피벗은 원본 필터만 공유합니다. `/pivot`의 long 응답과 `runClientPivot`에서 모든 축 좌표와 측정값을 대조합니다. 서로 다른 칸의 고유 개수를 더할 수 없어 그런 합계는 서버에서 공란인지 검사합니다. wide 응답, HAVING, 축 페이지는 범위 밖입니다.
- 1:N 자식 열에 직접 건 `items.*` 필터는 서버끼리만 비교합니다. 관계 조건을 담은 `hasAny`·`hasAll`은 클라이언트도 검사합니다. 문자열 정렬 규칙이 다른 열은 전체 페이지에서 클라이언트의 순서만 제외하고 행 집합과 총 건수를 봅니다. 서버끼리는 순서도 봅니다. 1:N 묶기와 피벗 축, 가상 열은 생성하지 않습니다(가상 열은 고정 케이스가 두 모드를 봅니다).
- 실패하면 종료 코드가 0이 아닙니다. fast-check가 같은 생성 규칙 안에서 반례를 줄입니다. 출력의 `replay`를 명령 뒤에 그대로 붙이세요. `--kind table --seed 71001`은 시드 전체, `--kind table --seed 71001 --path 0`은 첫 입력만 실행합니다. 경로는 생성기와 fast-check 버전이 같을 때 유효합니다. `--runs 100`은 선택한 종류마다 시드당 100번 실행합니다.

### 실행 결과

시드 71001~71032를 두 DB에 똑같이 사용했습니다. 시드마다 일반 표 320건, 피벗 64건, 거절 8건입니다. **SQLite와 PostgreSQL 각각** 아래 횟수만큼 비교 범위 안에서 일치했고 불일치와 실행 오류는 0건이었습니다.

| 종류 | 실행 | 서로 다른 요청 | 결과 있음 | 네 구현 전체 | 클라이언트 순서 제외 | 서버 셋만 |
|---|---:|---:|---:|---:|---:|---:|
| 목록 | 6,173 | 6,029 | 2,603 | 4,999 | 540 | 634 |
| 그룹 | 4,067 | 4,066 | 1,567 | 3,717 | 0 | 350 |
| 목록과 그룹 합계 | 10,240 | 10,095 | 4,170 | 8,716 | 540 | 984 |
| 그룹 중 p90 | 1,025 | 1,024 | 806 | 1,025 | 0 | 0 |
| 피벗 | 2,048 | 2,047 | 1,556 | 2,048 | 0 | 0 |
| 잘못된 식 거절 | 256 | 134 | 해당 없음 | 256 | 0 | 0 |

- 실행 수에는 반복 요청도 포함합니다. 종류별로 표·본문·피벗 명세를 직렬화한 뒤 중복을 뺀 수와 SHA-256을 출력합니다. 두 DB의 요청 목록 해시와 통계가 달라도 실패합니다. ‘결과 있음’은 페이지의 행·그룹 또는 피벗 셀이 하나 이상인 요청입니다.
- 출력의 `빈도/비지 않음`은 연산자와 기능별 실행 수와 결과가 있는 횟수입니다. 한 요청에 여러 조건이 들어갈 수 있습니다. 일반 표에서 여러 열을 함께 거른 경우는 3,597/726, 한 칸 안에서 AND는 493/40, OR는 521/196, 부정은 1,267/330, 중첩 관계 조건은 142/21이었습니다.
- 그룹에서 다음 단계는 3,059/1,395, 말단 행은 1,008/172였습니다. 사용자 집계 요청 중 751건은 실제 숫자 p90이 나왔습니다. 55건은 표시된 그룹의 p90이 모두 NULL이고 219건은 표시할 그룹이 없었습니다. 고정 사례에서는 금액 10개로 p90이 99, 합계가 126인지도 확인합니다.
- 피벗에서 원본 필터는 1,653/1,161, 여러 값 열은 1,325/1,005, 실제 NULL 좌표는 861/861입니다. long 응답에서 해당 값 열의 COUNT가 0이면 SUM·AVG·MIN·MAX의 0은 빈 값입니다. 고유 개수는 말단 셀마다 비교합니다. 원본 좌표가 정확히 하나가 아닌 총계 1,681건(그중 셀이 있는 요청 1,189건)은 서버가 공란을 반환해야 합니다. 행·열 소계에도 같은 규칙을 적용합니다. 숫자 오차는 `1e-9 × max(1, |a|, |b|)`까지 허용합니다.
- 고정 피벗 22건은 `pivot.json` 13건, 계약 요청 1건, 전역 검색 열 1건, 회귀 7건입니다. 그룹 회귀는 `query-regressions.json`에 분리했습니다.

### 줄인 입력 재현

```bash
bash tests/conformance/random-conformance.sh --kind table --seed 71029 --path 52:0:2:1:1:1:1:1:1:1
bash tests/conformance/random-conformance.sh --kind pivot --seed 71001 --path 4:2:2:2:1:1
bash tests/conformance/random-conformance.sh --kind table --seed 71032 --path 107:1
```

각각 시각으로 묶은 그룹 펼치기, SQLite 피벗 구간, 비율 상한 1인 조회입니다. 마지막 명령은 입력 한 건을 재현합니다. 이전 요청이 영향을 주던 Rust의 PostgreSQL 오류는 같은 연결에서 실수 상한 뒤 정수 상한을 보내는 회귀 시험으로 확인합니다.

## 피벗 HTTP 응답 전체 대조

저장소 루트에서 `bash tests/conformance/random-conformance.sh --pivot-full`을 실행합니다. 이 옵션은 단독으로 사용합니다. SQLite와 PostgreSQL 각각에서 Python·Node·Rust 서버를 띄운 뒤 같은 요청을 보냅니다. 기존 씨앗의 임시 복사본에 주문 40건을 추가해 음수와 구간 경계 전후, 연말·연초와 윤일을 확인합니다.

[전체 응답 비교기](pivot-full.mjs)는 14가지 변환을 포함한 요청의 차원·라벨·자료형, 집계 목록, 모든 칸과 건수, HTTP 상태와 오류 본문을 비교합니다. 배열 순서, 숫자 값, 그 밖의 내용 차이는 각각 실패로 셉니다. `1`과 `1.0`처럼 값이 같은 숫자의 표기 차이는 별도로 보고합니다. `KOKO_PIVOT_OUTPUT=/tmp/pivot`을 지정하면 요청과 응답 원문, 차이 목록을 `/tmp/pivot.sqlite.json`과 `/tmp/pivot.postgres.json`에 남깁니다.

Java를 추가로 대조할 때는 `node tests/conformance/pivot-seed.mjs "$ROOT"`로 새 임시 루트에 씨앗을 만들고, 네 서버에 같은 `$ROOT/tests/conformance/seed`를 넣습니다. Python과 Rust에는 `KOKO_FRONTEND_ROOT="$ROOT"`, Node에는 `KOKO_PIVOT_ROWS="$ROOT/tests/conformance/seed/rows.json"`을 지정합니다. 각 DB에서 `node tests/conformance/pivot-full.mjs python="$PYTHON_URL" node="$NODE_URL" rust="$RUST_URL" java="$JAVA_URL"`로 실행합니다.

## 폴더

| 파일 | 무엇 |
|---|---|
| `seed/schema.sqlite.sql` · `seed/schema.postgres.sql` | 씨앗 테이블 열(같은 테이블 · 같은 열, 방언만 다름) |
| `seed/rows.json` | 씨앗 행 — 테이블 이름 → 행 배열 |
| `seed/tables.json` | 서버 표 선언 — 백엔드마다 이것을 자기 코드로 옮긴다. 클라이언트 실행기도 이 파일로 열 정의를 만든다 |
| `cases/*.json` | 케이스 — 영역마다 한 파일(파일 이름이 영역) |
| `schema/case.schema.json` | 케이스 파일의 JSON Schema(draft 2020-12) — 다른 언어의 실행기가 파일을 검증할 때 |
| `compare.mjs` (+ `compare.d.mts`) | 케이스 읽기와 비교 규칙 — vitest · HTTP 실행기가 함께 쓴다. pytest 실행기는 같은 규칙을 파이썬으로 둔다 |

실행기와 스크립트:

| 무엇 | 어디 | 도는 케이스 |
|---|---|---|
| 클라이언트 모드 엔진(vitest) | `packages/core/src/conformance.test.ts` (풀이: `packages/core/src/__tests__/conformanceClient.ts`) | `modes` 에 `client` |
| Python 서버(pytest) | `servers/python/tests/test_conformance.py` — SQLite 는 늘, Postgres 는 `KOKO_CONFORMANCE_PG_URL` 이 있을 때 | `modes` 에 `server` |
| HTTP(아무 백엔드) | `npm run conformance -- <주소>` = `tests/conformance/conformance.mjs` | `modes` 에 `server` |
| Python 기준 백엔드(HTTP) | `servers/python/examples/conformance/app.py` — 씨앗 DB 위의 FastAPI 앱 | — |
| HTTP 실행기를 Python 에 | `sh servers/python/scripts/conformance-http.sh` (127.0.0.1 빈 포트에 위 앱을 띄우고 HTTP 실행기를 돌리고 멈춘다) | — |
| Postgres 준비 | `sh tests/conformance/conformance-pg.sh [-- <명령>]` (버리는 Postgres 를 /tmp 에 띄워 `KOKO_CONFORMANCE_PG_URL` 을 넘긴다. 명령이 없으면 pytest) | — |

## 씨앗

테이블 열입니다. 열 종류는 `seed/tables.json` 의 `type` 이고, 저장 꼴은 방언마다 아래와 같습니다. **SQLite 는 날짜 · 시각을 글자로 견주므로 모든 백엔드가 같은 꼴로 넣고, 같은 꼴로 값을 묶어(bind) 견줘야 합니다.**

| `type` | SQLite | PostgreSQL | rows.json |
|---|---|---|---|
| `integer` | `INTEGER` | `INTEGER` | 정수 |
| `number` | `REAL` | `DOUBLE PRECISION` | 실수 |
| `text` · `enum` | `TEXT` (enum 은 `CHECK`) | `TEXT COLLATE "C"` | 글자 |
| `boolean` | `INTEGER` 1 · 0 | `BOOLEAN` | `true` · `false` |
| `datetime` | `TEXT 'YYYY-MM-DD HH:MM:SS'` | `TIMESTAMP WITHOUT TIME ZONE` | `"2026-01-31T23:59:59"` |
| `date` | `TEXT 'YYYY-MM-DD'` | `DATE` | `"2026-02-01"` |

- 시각은 **시간대 없는 벽시계 값(Asia/Seoul)** 입니다. 넣을 때도 꺼낼 때도 시간대를 옮기지 않습니다. `2026-01-31 23:59:59` 는 1월이고 `2025-12-31 23:30:00` 은 12월입니다(UTC 로 옮기면 틀립니다).
- 글자 순서는 코드 포인트 순(SQLite `BINARY`, Postgres `COLLATE "C"`)입니다 — DB 를 만든 로캘에 매이지 않게. 영문이 한글 앞입니다. 대소문자만 다른 글자의 순서는 클라이언트 모드(소문자로 견줌)와 다를 수 있어(문서에 적힌 차이) 케이스가 다루지 않습니다.
- SQLite 에는 `regexp_replace(text, pattern, replacement, flags)` 가 없어 백엔드가 연결마다 등록합니다(공백을 지우는 `fuzzy` · 전역 검색이 씁니다. Python 은 `kokotable_server.sqlite_compat`). 다른 방법으로 같은 뜻을 내도 됩니다.
- 행: 고객 5 · 주문 16(그중 soft delete 2) · 품목 15(그중 soft delete 1) · 예전 케이스 파일의 행(`parity_rows` 6 · `stage_rows` 12) · 사용자 집계용 `percentile_rows` 12 · 상대 기간의 경계(지금 2026-02-15 12:00)마다 1초 전과 그 시각을 둔 `period_rows` 30 · 목록 안의 목록을 보는 출고 4 · 줄 6(그중 soft delete 1) · 부품 8(그중 soft delete 2). 주문 · 품목 · 출고의 줄 · 부품의 1번은 `deleted` 가 NULL 이고 지우지 않은 행입니다. NULL · 동점 · 한글 · 대소문자 섞인 영문 · `%` · `_` · 빈 글자 · 공백만 · 달을 넘는 시각 · 자정 경계가 들어 있습니다.

## 서버 표 선언

백엔드는 프론트 열 정의를 믿지 않고 **서버 코드에** 어느 테이블의 어느 열을 열지 적습니다(Python 은 `TableQuery(select(Order), request=OrderRow, response=OrderRow, …)`, 예: `servers/python/examples/conformance/app.py` 의 `TABLES`). 이 묶음이 기대하는 선언은 `seed/tables.json` 과 같습니다.

| 표 | 연 열 | 관계 | soft delete | 계산 필드 | 전역 검색 칸 |
|---|---|---|---|---|---|
| `customers` | `idx` integer · `name` text · `grade` enum(`VIP` `GOLD` `NORMAL`) · `region` text? | — | 없음 | — | `name` `grade` `region` |
| `orders` | `idx` · `order_no` text · `name` text? · `status` enum(`대기` `진행` `완료` `취소`) · `amount` integer? · `rate` number? · `region` text? · `memo` text? · `paid` boolean? · `created_at` datetime · `due_date` date? · `planned_process_date` datetime? | `customer` N:1 → `customers` (`customer_idx` = `idx`, 열 `idx` `name` `grade` `region`) · `items` 1:N → `order_items` (`idx` = `order_idx`, 열 `idx` `sku` `unit_price` `qty`, 자식 soft delete `deleted`) | `deleted` | — | `order_no` `name` `status` `region` `memo` `customer.name` |
| `order_items` | `idx` · `order_idx` integer · `sku` text · `unit_price` integer · `qty` integer | — | `deleted` | `line_total` = `unit_price * qty` (integer) | `sku` |
| `percentile_rows` | `idx` · `name` text · `amount` integer? | — | 없음 | — | `name` |
| `parity_rows` | `idx` · `name` text? · `amount` integer? | — | 없음 | — | `name` |
| `stage_rows` | `idx` · `name` text · `region` text? · `score` integer? · `amount` number? | — | 없음 | — | `name` `region` |
| `period_rows` | `idx` · `name` text · `created_at` datetime | — | 없음 | — | `name` |
| `shipments` | `idx` · `no` text · `status` enum(`대기` `완료`) · `amount` integer | `customer` N:1 → `customers` (`customer_idx`? = `idx`, 열 `idx` `name` `grade` `region`) · `lines` 1:N → `shipment_lines` (`idx` = `shipment_idx`, 열 `idx` `product` `qty`, 자식 soft delete `deleted`) | 없음 | — | `no` `status` |
| `shipment_lines` | `idx` · `shipment_idx` integer · `product` text · `qty` integer | `parts` 1:N → `shipment_parts` (`idx` = `line_idx`, 열 `idx` `part` `qty`, 자식 soft delete `deleted`) | `deleted` | — | `product` |
| `shipment_parts` | `idx` · `line_idx` integer · `part` text · `qty` integer | — | `deleted` | — | `part` |

(`?` 는 NULL 을 허용.) 숨긴 열 — `orders.customer_idx` · `shipments.customer_idx` · `orders.secret` · `deleted` — 은 DB 에는 있지만 응답에 싣지 않고, 요청이 그 열을 필터 · 정렬 · 묶기 · 집계 · 가상 열 식 · 피벗 축에 쓰면 400 입니다. 관계에 적지 않은 자식 열(`items.deleted`)도 400 입니다.

- **1:N 경로**: `items.sku` 같은 열로 일반 필터를 걸면 일치하는 자식이 여럿이어도 부모는 한 번만 남습니다. 부모마다 값이 여럿일 수 있어 정렬 · 가상 열 식에 쓰면 네 백엔드 모두 400 입니다. 묶기는 Python 만 받고 Node · Rust · Java 는 400 입니다.
- **목록 기능**(`needs: "lists"`): 목록의 값을 행마다 하나로 줄인 열(`lines.qty:sum` · `max` · `min` · `count`), 목록의 열로 묶기, 목록 안의 목록(`lines.parts`)에 거는 조건입니다. 줄로 묶어도 출고의 건수와 금액은 출고마다 한 번만 셉니다. 지금은 Python 과 클라이언트 모드가 답합니다. 없는 서버는 조용히 다른 답을 내지 않고 400 이어야 합니다.
- **soft delete**: `deleted` 가 참인 행은 목록 · 총 건수 · 그룹 · 집계 · 피벗에서 기본으로 빠집니다. 1:N 경로(`items.*` 필터, `hasChild`)와 응답의 자식 목록도 지운 자식을 세지 않습니다. 부모가 지워진 품목 자체는 `order_items` 에 남습니다.
- **계산 필드**: DB 에 없는 열을 서버가 식으로 계산해 응답 행에 싣고, 필터 · 정렬 · 묶기 · 집계에 같은 값으로 씁니다.
- **전역 검색 칸**: 적은 칸만 찾습니다. 자동으로 다른 칸을 더하면 클라이언트 모드와 답이 갈립니다.
- **기본 키**는 모두 `idx` 입니다. **정렬이 없거나 동점이면 기본 키 내림차순**입니다(최신순) — 목록 · 그룹 말단 행 모두 정렬 끝에 기본 키 내림차순을 붙입니다. 클라이언트 모드는 그 차례로 받은 행(데모 `/all` 도 그렇게 준다)을 안정 정렬하므로 같은 차례가 됩니다. 정렬이 없는 케이스는 보통 집합으로 견주고, 이 차례를 못 박는 케이스만 `ordered: true` 입니다.

## HTTP 약속

HTTP 실행기(`npm run conformance -- http://127.0.0.1:<포트>`)는 씨앗을 넣은 DB 에 붙어 뜬 백엔드에 이렇게 보냅니다.

| 요청 | 본문 | 응답 |
|---|---|---|
| `POST {base}/{table}/query` | `TableRequest` JSON 그대로 | `200` `TableResponse`: `{ "data": [행…], "meta": { "total_count": n }, "groups": { "nodes": [{ "group_key", "group_value", "count", "aggregates": { 열: { 함수: 값 } } }] } \| null }` |
| `POST {base}/{table}/pivot` | `{ "request": SourceRequest \| null, "spec": PivotSpec }` | `200` `PivotLongResult`: `{ "facts": [{ "dim_values": { 축 이름: 값 }, "values": { "열@@함수": 값 } }], … }` |
| 잘못된 요청 | | `400` `{ "detail": "문구" }` |

- `{table}` 은 위 표 이름입니다. 행의 기본 키 칸은 `idx` 입니다.
- 그룹 요청(`grouping` + `groupExpansion`)에서 path 가 grouping 보다 얕으면 `data` 는 빈 배열 · `groups.nodes` 는 다음 단계 노드 · `total_count` 는 그 단계 그룹 수이고, path 가 grouping 과 같으면 그 그룹의 말단 행이 `data` · `total_count` 는 그 행 수입니다. 둘 다 `groupExpansion.offset` · `limit` 으로 자릅니다.
- 피벗 축 이름은 `alias`, 없으면 변환이 없을 때 `source`, 있으면 `source_transform`(`created_at_month`). 값 키는 `source@@AGG`(`amount@@SUM`).
- Python 과 Rust 의 본보기 서버는 라우터가 422 로 답하는 형식 오류 몇 가지(쪽과 펼친 그룹의 형식, 같은 단계에 겹친 열)를 400 으로 바꿔 내보냅니다. `whole.mjs` 가 네 서버의 상태를 똑같이 견주기 때문입니다. 케이스가 보는 오류는 바꾸지 않습니다 — 라우터의 답 그대로입니다.
- 문구는 프론트가 사용자에게 그대로 보여 주므로, 케이스가 적은 앞부분(또는 포함 글)까지 같아야 합니다.

## 케이스 파일

```json
{
  "$schema": "../schema/case.schema.json",
  "description": "영역 설명",
  "cases": [
    {
      "case": "금액 내림차순 — NULL 은 여전히 맨 뒤",
      "table": "orders",
      "modes": ["client", "server"],
      "request": {
        "sorting": [{ "id": "amount", "desc": true }, { "id": "idx", "desc": false }],
        "pagination": { "pageIndex": 0, "pageSize": 100 }
      },
      "expect": { "ids": [4, 14, 12, 3, 9, 8, 1, 6, 13, 2, 10, 5, 11, 7], "rowCount": 14 }
    }
  ]
}
```

| 칸 | 뜻 |
|---|---|
| `case` | 이름(한국어). 영역 안에서 겹치지 않는다 |
| `table` | 씨앗 표 이름 |
| `modes` | `server`: pytest · HTTP 실행기가 돈다. `client`: 클라이언트 모드 엔진이 돈다. 서버 전용은 클라이언트 모드에 같은 것이 없는 것(1:N 관계, soft delete, 숨긴 열, 경로 경계 400, 값 검사 400) |
| `request` 또는 `requestRef` | 보낼 본문 그대로(실행기는 아무것도 더하지 않는다 — 그래서 케이스마다 `pagination` 을 적는다). `requestRef` 는 `tests/contract/requests/*.json` 의 `request` 를 쓴다(그 파일들은 CI 의 contract 잡이 비교하므로 옮기지 않고 가리킨다) |
| `pivot` | 있으면 피벗 케이스 — `request` 는 소스 필터(SourceRequest), 이 값이 `spec` |
| `expect` | 아래 '비교' |
| `knownClientGap` | 문서에 적힌 두 모드 차이. 기대값은 서버 답이고, 클라이언트 실행기는 답이 **다른지**를 본다(같아지면 빨간불 — 표시를 걷을 때) |
| `needs` | `"lists"` 면 목록 기능이 있어야 답하는 케이스. 그 기능이 없는 서버의 실행기는 `expect` 대신 상태 400 을 기대한다(HTTP 실행기는 `--without lists`, Node · Rust 는 실행기 안에 적혀 있다). 서버가 기능을 갖추면 그 표시만 걷는다 |
| `note` | 사람이 읽는 덧말 |

## 비교

| `expect` | 견주는 것 |
|---|---|
| `ids` | 응답 `data` 의 `idx`. 요청에 `sorting` 이 있으면 **순서까지**(`ordered` 로 바꿀 수 있다), 없으면 집합. 순서를 견주는 케이스는 정렬 끝에 `idx` 를 붙여 동점을 없앤다 |
| `rowCount` | `meta.total_count` |
| `rows` | `idx` 로 행을 찾아 적힌 칸만(계산 필드 · 가상 열 값) |
| `groups` | `groups.nodes` 를 순서대로: `group_value` · `count` · `aggregates`(있으면 열 이름까지 같아야 한다 — 묶은 열을 집계하지 않는다는 규칙이 여기서 걸린다) |
| `pivot` | `facts` 를 집합으로: `dim_values` 가 같은 칸끼리, `values` 는 적힌 키만. 칸 수도 같아야 한다. `ordered: true` 면 행 축 값이 처음 나온 차례까지 |
| `error` | 상태 `400` 과 `detail` 의 전체(`detail`), 앞부분(`detailPrefix`) 또는 포함 글(`detailContains` — 앞에 서버의 표 선언 이름이 붙는 문구) |

- 숫자는 상대 오차 1e-9 까지 같다고 봅니다(AVG 같은 실수 집계). 정수 `1500` 과 실수 `1500.0` 은 같습니다. 참 · 거짓은 숫자 `1` · `0` 과 다릅니다.
- 오류 케이스는 클라이언트 · pytest 실행기가 **행이 없는 표**에서도 한 번 더 돌려 같은 오류인지 봅니다 — 400 은 요청만 보고 냅니다.
- vitest 실행기는 폐지된 분위 묶기 요청과 모르는 칸이 있는 요청이 계약 스키마에서 거절되고 나머지 요청 본문이 스키마를 따르는지, 케이스 파일이 `case.schema.json` 을 따르는지도 봅니다.

## 케이스가 못 박는 뜻(요약)

영역 파일의 `description` 과 케이스 이름이 자세한 규칙입니다. 새 백엔드가 자주 틀리는 것만 모읍니다.

- **차례**: 열 필터 → 전역 검색 → 단계별 필터 → 정렬 → 쪽 · 묶기. `filterStages`에서 같은 단계의 모든 조건은 같은 입력 행을 기준으로 계산하며 교집합만 다음 단계에 넘깁니다.
- **값이 없는 필터는 건너뛴다**: `value` 가 `null` · `""` · `[]` · `"_ALL_SELECTED"` 면 조건 없음. 값 없는 연산자(`empty` · `notEmpty` · `isEmpty` · `hasChild` · `hasNotChild`)는 값이 `true`(또는 `""`)여도 건다.
- **NULL**: 비교 · 범위 · `notEquals` · `notContains` · `notIn` 에 걸리지 않는다(SQL 3값 논리). 정렬에서는 방향과 상관없이 맨 뒤, 그룹에서도 맨 뒤.
- **텍스트**: `contains` · `startsWith` · `endsWith` · `notContains` 는 대소문자 무시, `equals` · `notEquals` 는 글자 그대로. `%` · `_` 는 와일드카드가 아니라 글자. `fuzzy` 와 전역 검색은 칸과 검색어 양쪽 공백을 다 지우고 대소문자 무시 부분 일치. `empty` 는 NULL · 빈 글자 · 공백만.
- **텍스트 논리식**: 글리프 `∨`(U+2228) · `∧`(U+2227) · `¬`(U+00AC)가 든 값만. 한 값에 `∨` 와 `∧` 를 섞으면, 빈 항, `¬` 뒤가 비면, 항 중간의 글리프, 21항 이상이면 400 `"<열>: 텍스트 논리식이 올바르지 않습니다 — <사유>"`. `¬` 항은 NULL 칸을 살리지 않는다.
- **숫자 범위**: `between` 열림 · `betweenInclusive` 닫힘 · `outsideRange` 는 닫힌 범위의 여집합(경계값은 밖이 아님). 한쪽 경계만 주면 열림도 포함 비교(`>= lo`, `<= hi`), `outsideRange` 는 `< lo` · `> hi`. 두 경계가 다 비면 조건 없음. 숫자 글자는 앞뒤 공백을 지운 십진수(`1500` · `-0.5` · `1e3`)만 받고 `1_500` · `1,500` · 전각 숫자는 400.
- **날짜**: 시각 표기(`T` · 공백 · `:`)가 없는 값은 그 날 전체 — `equals` 는 `[그 날, 다음 날)`, `lessThanOrEqualTo` · `betweenInclusive` 상한은 다음 날 00:00 미만, `greaterThan` 은 다음 날 00:00 이상, 열린 `between` 은 양끝 날을 통째로 뺀다. DATE 열도 같은 규칙. 받는 꼴은 `YYYY-MM-DD` 와 그 뒤에 `T`(또는 공백 하나) · 시각 · 시차(`Z` · `+09` · `+09:00`)를 붙인 것이고, 앞뒤 공백이나 `20260115` 처럼 해석할 수 없는 값은 400 `날짜 필터 값을 해석할 수 없습니다`.
- **목록**: 스칼라 값은 한 칸 목록. `EMPTY` 는 NULL · 빈 글자. 참 · 거짓 `equals` 는 `true` · `false` · `"true"` · `"false"` · `"EMPTY"` 와 그 배열(또는), 그 밖의 값은 400.
- **수량 필터**(`linear*`): `match_all` 은 참거짓, `mode` 는 `exact` · `contains` · `exists` 만 받고 `null` 도 400. 적지 않으면 모두 만족 · `contains`. `target_fk` · `quantity_field` 의 빈 글자는 400. N:1 관계에 걸면 이어진 그 행 하나를 본다. id 는 이름일 뿐이라 `a|b` 여도 가르지 않는다.
- **열 id `a|b`**: 두 경로 중 하나라도 맞으면 남긴다. 오류 문구의 열 이름은 그 경로.
- **그룹 · 집계**: 그룹 값 오름차순(그 그룹 열에 내림차순 정렬이 걸려 있으면 내림), NULL 그룹은 뒤. 집계 함수는 `sum avg min max count count_distinct count_true` — `count` 는 NULL 을 세지 않고, `count_true` 는 참이 없으면 0. 그 단계에서 묶은 열과 `idx` · `deleted` 는 집계하지 않고, 윗 단계에서 묶은 열은 집계한다. 서버가 모르는 함수는 400 이 아니라 뺀다.
- **차례**: 정렬이 없거나 동점이면 기본 키 내림차순(목록 · 그룹 말단 행).
- **묶는 열**: 이름이 빈 글자면 400. 묶지 않은 요청에 `groupExpansion.path` 가 있으면 400.
- **쪽**: `pageSize: 0` 은 0건, `999999`(PAGE_SIZE_ALL) 이상은 전부, 넘은 쪽은 빈 쪽 — `total_count` 는 늘 쪽 앞의 건수.

## 새 백엔드를 시험하는 법

1. 씨앗 DB 를 만든다: `seed/schema.<방언>.sql` 을 돌리고 `seed/rows.json` 을 위 저장 꼴로 넣는다.
2. 위 '서버 표 선언' 열 표를 열고 `orders`와 `percentile_rows`에 위 p90을 등록한다. 상대 기간(`inPeriod`)의 지금 시각을 2026-02-15 12:00 으로 고정하고 'HTTP 약속' 의 두 경로로 127.0.0.1 에 띄운다.
3. `npm run conformance -- http://127.0.0.1:<포트>` — 다르면 케이스마다 무엇이 어떻게 다른지와 보낸 요청을 적고 1 로 끝난다. `--area text` · `--case 서울` 로 좁힐 수 있다.
4. Postgres: `sh tests/conformance/conformance-pg.sh -- <백엔드를 띄우고 3 을 돌리는 명령>` — `KOKO_CONFORMANCE_PG_URL=postgresql://postgres@127.0.0.1:<포트>/koko_conformance`(빈 DB)을 받아 씨앗을 넣는다. Python 의 본보기는 `sh tests/conformance/conformance-pg.sh -- sh servers/python/scripts/conformance-http.sh`.

## 케이스 더하기

- 요청은 계약 스키마를 따르고, 기대값은 Python 서버를 기준으로 적습니다. 두 모드가 함께 쓰는 케이스에서 클라이언트 답이 다르면 고치거나 보고하고, 문서([의미 일치](../../demo-site/docs/client-server-parity.md) '여전히 다를 수 있는 지점')에 적힌 차이일 때만 `knownClientGap` 을 붙입니다.
- 순서를 견주려면 정렬을 끝까지 정합니다(마지막에 `idx`). 동점 · 정렬 없음의 기본 차례(기본 키 내림차순)를 보는 케이스만 일부러 빼고 `ordered` 를 씁니다.
- 고정 사례에 없는 것: 피벗 HAVING · 행 축 쪽. `tests/contract/requests/negative/` 는 계약 스키마(`extra="forbid"`) 단계의 거절이라 이 묶음이 아니라 `npm run contract:check` · `servers/python/tests/test_contract_requests.py` 가 봅니다(실행 중인 서버에서 모르는 키를 Python 은 무시하고 Node · Rust · Java 는 400 으로 거절합니다).
