# 공통 시험 묶음 (conformance)

공통 시험 묶음은 네 백엔드와 브라우저가 같은 요청에 같은 결과를 내는지 확인하는 시험입니다. 조회 규칙을 바꾸는 기여자와, 요청을 처리하는 서버를 직접 만드는 사람이 씁니다. 제공하는 백엔드를 그대로 쓴다면 읽지 않아도 됩니다.

<a id="같은-요청의-결과를-어떻게-확인하나요"></a>
<a id="비교-방식-고르기"></a>

## 무엇을 비교하나

시험은 두 가지입니다.

| 시험 | 방법 | 찾는 문제 |
|---|---|---|
| 고정 사례 | 요청과 기대값을 미리 적어 두고 비교합니다. | 규칙에서 벗어난 결과. 모든 구현이 똑같이 틀려도 찾습니다. |
| 무작위 비교 | 요청을 자동으로 만들어 구현끼리 비교합니다. | 사람이 떠올리지 못한 조건의 조합 |

두 시험 모두 정해진 시험 데이터를 넣은 SQLite와 PostgreSQL에서 실행합니다. 행과 순서, 전체 건수, 그룹, 집계, 피벗 값, 오류 문구를 비교합니다.

<a id="구현별-실행기-찾기"></a>

고정 사례는 모두 667건입니다. 서버는 667건을 모두, 브라우저는 그중 478건을 검사합니다. 나머지 189건은 숨긴 열이나 삭제 표시처럼 서버에만 있는 규칙입니다.

667건 가운데 29건은 [목록을 줄인 열](computed-columns.md#목록의-값을-하나로-줄이기--reduce)처럼 Python 서버에만 있는 기능을 씁니다. Node, Rust, Java 서버는 이 요청에 400으로 답하면 통과합니다.

| 구현 | 실행하는 곳 | HTTP로도 실행 |
|---|---|---|
| 브라우저(클라이언트 모드) | `packages/core/src/conformance.test.ts` | |
| [Python](../server/README.md) | `servers/python/tests/test_conformance.py` | ✓ |
| [Node](backend-node.md) | `servers/node/tests/` | ✓ |
| [Rust](backend-rust.md) | `servers/rust/tests/conformance.rs` | ✓ |
| [Java](backend-java.md) | `servers/java/scripts/check.sh` | HTTP로만 |

<a id="3-아무-백엔드에-돌리기--http"></a>
<a id="결과-확인하기"></a>

## 고정 사례 실행하기

실행 중인 백엔드의 주소를 넘기면 사례를 하나씩 보내 비교합니다. 저장소 루트에서 실행하세요.

```bash
npm run conformance -- http://127.0.0.1:8791                  # 전체
npm run conformance -- http://127.0.0.1:8791 --area number    # 영역 하나
npm run conformance -- http://127.0.0.1:8791 --case 동점       # 이름에 "동점"이 든 사례만
npm run conformance -- http://127.0.0.1:8791 --without lists   # 목록 기능이 없는 서버. 그 사례에는 400을 기대
```

모두 통과하면 마지막 줄에 통과한 건수가 나오고 종료 코드는 0입니다. 시험 데이터를 넣은 서버를 띄우는 일까지 한 번에 하려면 `servers/python`, `servers/node`, `servers/rust`의 `scripts/conformance-http.sh`를 실행하세요.

<a id="임시-postgresql에서-확인하기"></a>

### PostgreSQL에서 실행하기

`conformance-pg.sh`는 임시 PostgreSQL을 띄우고, `--` 뒤의 명령을 실행한 다음 지웁니다. 데이터베이스 주소는 환경 변수 `KOKO_CONFORMANCE_PG_URL`로 전달합니다. PostgreSQL의 `initdb`가 없으면 `sudo`와 `apt`로 설치를 시도합니다.

```bash
sh tests/conformance/conformance-pg.sh                                                     # Python 시험(저장과 연결 예시까지)
sh tests/conformance/conformance-pg.sh -- sh servers/python/scripts/conformance-http.sh    # Python 서버에 HTTP로
sh tests/conformance/conformance-pg.sh -- sh servers/node/scripts/conformance-http.sh      # Node 서버에 HTTP로
sh tests/conformance/conformance-pg.sh -- sh servers/rust/scripts/conformance-http.sh      # Rust 서버에 HTTP로
```

CI에서는 `conformance`(Python), `server-node`, `server-rust`, `server-java` 작업이 이 시험을 실행합니다.

<a id="4-실패를-읽는-법"></a>

## 실패를 읽는 법

실패한 사례마다 기대값, 받은 값, 요청을 출력합니다. 아래는 참인 행이 없는 그룹에서 `count_true`가 0이 아니라 `null`로 온 경우입니다.

```
✗ [aggregation] 실수 평균 · count_true  (orders)
    groups[0].aggregates: 기대 {"rate":{"avg":0.175,"sum":0.35},"paid":{"count_true":0}} · 받음 {"rate":{"avg":0.175,"sum":0.35},"paid":{"count_true":null}}
    요청: {"grouping":["region"],"groupExpansion":{"path":[],"offset":0,"limit":50},"aggregation":{"rate":["avg","sum"],"paid":["count_true"]},"pagination":{"pageIndex":0,"pageSize":100}}
✗ aggregation: 6 통과 · 1 실패
```

| 줄의 시작 | 확인할 것 |
|---|---|
| `ids (순서까지):` · `ids (집합):` | 남은 행이나 순서가 다릅니다. 필터(빈 값, 경계, 대소문자)나 정렬(빈 값은 맨 뒤, 문자열은 코드 포인트 순)을 보세요. |
| `rowCount:` | `meta.total_count`가 다릅니다. 페이지로 나누기 **전**의 건수여야 합니다. |
| `groups[i]…` | 그룹의 순서(값 오름차순, 빈 값은 뒤), 건수, 집계가 다릅니다. 그 단계에서 묶은 열은 집계하지 않습니다. |
| `pivot:` | 셀의 수나 값이 다릅니다. 축 이름은 `source`이고, 단위를 정했으면 `source_transform`입니다. `alias`가 있으면 그 이름을 씁니다. |
| `오류 상태` · `오류 문구` | 400이 아니거나 `detail`의 앞부분이 다릅니다. 화면에 그대로 나오는 문구라 모든 백엔드가 맞춥니다. |
| `… 에 닿지 못했다` | 서버가 실행 중이 아니거나 주소가 다릅니다. |

<a id="조회-조건과-정렬-검사하기"></a>
<a id="그룹과-집계-검사하기"></a>
<a id="피벗-검사하기"></a>

## 시험 영역 찾기

영역은 `tests/conformance/cases/`의 파일 하나입니다. 파일 이름을 `--area`에 넘깁니다. 건수는 서버 기준이고, 브라우저에서 검사하는 건수가 다르면 괄호에 적었습니다.

| 영역 | 건수 | 확인하는 것 |
|---|---|---|
| `text` | 48 | 텍스트 연산자, `%`와 `_`를 글자로 찾기, 논리식(`∨` `∧` `¬`)과 그 오류 |
| `number` | 28 (23) | 비교와 범위, 한쪽 경계만 있는 범위, 빈 값 |
| `date` | 46 (40) | 날짜만 적은 값은 그날 전체, 시각은 그 순간. 시간대를 옮기지 않음. 상대 기간의 경계 |
| `list` · `boolean` · `empty` | 21 (20) · 15 (12) · 14 | 목록 필터, 참거짓, 빈 값 |
| `filter-stages` | 12 | 단계별 필터의 순서, 동점, 그룹 합계 |
| `filter-regressions` | 60 (55) | 열 타입마다 다른 값의 형식, 정수 범위를 넘는 값, 날짜의 끝 |
| `global` · `global-fields` | 14 · 9 | 전역 검색, 검색할 열 목록 |
| `sorting` · `pagination` | 13 · 7 | 여러 열 정렬, 빈 값과 동점의 순서, 페이지 |
| `relation` | 70 (27) | 1:N 필터에서 부모를 한 번만 세기, `hasChild`, 관계 조건의 연산자, 수량 비교 |
| `relation-regressions` | 34 (21) | 관계 조건의 값 형식, 선형 필터 |
| `lists` | 35 (25) | 목록의 값을 하나로 줄인 열, 목록의 열로 묶기, 목록 안의 목록 |
| `soft-delete` · `computed` | 4 (0) · 4 | 삭제 표시가 있는 행, 계산 열 |
| `virtual` · `virtual-regressions` | 8 (7) · 29 (25) | 식 열의 식, 이름이 겹치는 식 열, 날짜 함수 |
| `grouping` | 45 (33) | 그룹 목록, 펼친 그룹의 행, 묶는 단위, 빈 값 그룹 |
| `aggregation` · `custom-aggregation` | 7 · 4 (3) | 내장 집계, 직접 만든 집계 |
| `pivot` · `pivot-regressions` | 13 (12) · 7 | 평균과 소계, 날짜와 숫자 구간, 빈 축 |
| `contract-requests` · `query-regressions` | 18 (5) · 4 | 프런트엔드가 실제로 만든 요청, 예전에 고친 오류 |
| `invalid` · `limits` | 47 (3) · 37 (14) | 허용하지 않은 열과 단위, 항목 수와 피벗 크기의 상한 |

<a id="2-케이스-꼴"></a>
<a id="6-케이스-더하기"></a>
<a id="숫자-조건으로-조회하기"></a>

## 사례 추가하기

영역에 맞는 파일에 표 이름, 요청, 기대값을 적습니다. 아래는 `number.json`의 첫 사례입니다.

```json
{
  "case": "범위 밖 [20, 40] — 경계값은 범위 밖이 아니고 NULL 은 걸리지 않는다",
  "table": "parity_rows",
  "modes": ["client", "server"],
  "request": {
    "columnFilters": [{ "id": "amount", "value": [20, 40] }],
    "columnFilterFns": { "amount": "outsideRange" },
    "pagination": { "pageIndex": 0, "pageSize": 100 }
  },
  "expect": { "ids": [5, 1], "rowCount": 2 }
}
```

| 필드 | 뜻 |
|---|---|
| `case` | 이름. 영역 안에서 겹치지 않아야 합니다. |
| `table` | 시험 데이터의 표 이름 |
| `modes` | `server`와 `client` 중 검사할 곳. 숨긴 열이나 삭제 표시처럼 서버에만 있는 규칙은 `server`만 적습니다. |
| `request` · `requestRef` | 보낼 요청. `requestRef`는 `tests/contract/requests/`의 파일을 가리킵니다. |
| `pivot` | 피벗 설정. 있으면 `request`는 피벗할 행을 고르는 필터가 됩니다. |
| `expect` | `ids`(정렬했으면 순서까지) · `rowCount` · `rows`(적은 필드만) · `groups` · `pivot` · `error` |
| `knownClientGap` | 브라우저의 결과가 다르다고 문서에 적힌 사례. 브라우저는 결과가 **다른지** 확인합니다. |

<a id="그룹별-집계-확인하기"></a>
<a id="잘못된-요청의-오류-확인하기"></a>

그룹은 `groups`에, 오류는 `error`에 기대값을 적습니다.

```jsonc
"expect": { "rowCount": 4, "groups": [
  { "value": "대구", "count": 2, "aggregates": { "paid": { "count_true": 0 } } }, …
] }

"expect": { "error": { "status": 400, "detailPrefix": "memo: 텍스트 논리식이 올바르지 않습니다" } }
```

- 기대값은 데모 서버의 응답이 아니라 **시험 데이터**를 기준으로 적습니다.
- 순서를 비교하려면 정렬 끝에 `idx`를 넣어 동점을 없앱니다.
- 숫자는 상대 오차 1e-9까지 같다고 봅니다. `1500`과 `1500.0`은 같습니다.
- 오류 사례는 행이 없는 표에서도 한 번 더 실행합니다. 400은 데이터와 상관없이 요청만 보고 돌려줘야 합니다.
- 브라우저의 결과가 다르면 먼저 고치세요. `knownClientGap`은 [두 모드의 차이](../client-server-parity.md)에 적힌 경우에만 붙입니다. 지금은 해석할 수 없는 날짜와 모르는 기간 이름, 두 건입니다.

추가한 뒤에는 `npm test`로 파일 형식과 브라우저를, 백엔드마다 아래 명령으로 서버를 확인합니다.

| 백엔드 | 명령 |
|---|---|
| Python | `npm run server:test` |
| Node | `servers/node`에서 `npx vitest run` |
| Rust | `servers/rust`에서 `cargo test` |
| Java | `servers/java`에서 `mvn package && sh scripts/check.sh` |

<a id="주문-예제의-요청-복사하기"></a>

### 화면에서 요청 만들기

요청을 손으로 쓰기 어려우면 아래 표에서 조건을 만들어 복사하세요.

<!-- example: backends/same-request -->

**해 볼 것**: 금액 필터의 하한을 바꾸거나 **고객별 묶기**를 켜세요. **요청** 탭의 JSON이 사례의 `request`에 들어갈 값입니다.

<a id="무작위-요청을-다시-보내기"></a>

## 무작위 비교

열과 연산자를 섞어 만든 요청을 Python, Node, Rust 서버와 브라우저에 보내 결과를 비교합니다. Java는 고정 사례로만 확인합니다. Linux에서 저장소 루트를 열고 실행하세요. 준비물은 [시험 묶음 README](../../../tests/conformance/README.md#무작위-비교)에 있습니다.

<a id="그룹별-주문과-집계-비교하기"></a>
<a id="피벗에서-월별지역별-금액-비교하기"></a>

```bash
bash tests/conformance/random-conformance.sh --kind table     # 목록과 그룹
bash tests/conformance/random-conformance.sh --kind pivot     # 피벗
bash tests/conformance/random-conformance.sh --kind reject    # 거절해야 하는 텍스트 논리식
```

<a id="실패한-요청만-다시-보내기"></a>

요청은 번호(시드)로 만들어서 같은 번호를 쓰면 같은 요청이 나옵니다. 실패하면 입력을 줄이고 다시 실행할 명령을 `replay`에 남깁니다. `--seed`와 `--path`를 함께 넘기면 그 요청 하나만 다시 보냅니다.

```bash
bash tests/conformance/random-conformance.sh --kind table --seed 71001 --path 0
```

<a id="두-db에서-확인한-결과"></a>

다음은 비교에서 빠지거나 기준이 다릅니다.

- 데이터베이스와 브라우저의 문자열 정렬 기준이 다르면 브라우저는 순서를 비교하지 않습니다.
- 1:N 관계의 열에 직접 적용한 조건은 서버끼리만 비교합니다.
- 피벗의 집계 조건(`having`)과 행 축 페이지는 비교하지 않습니다.

<a id="5-새-백엔드가-통과하는-길"></a>

## 새 백엔드 만들기

1. **시험 데이터를 넣습니다.** `tests/conformance/seed/`의 `schema.<데이터베이스>.sql`로 테이블을 만들고 `rows.json`의 행을 넣습니다. 날짜의 저장 형식은 [시험 묶음 README](../../../tests/conformance/README.md#씨앗)에 있습니다.
2. **표를 선언합니다.** `tables.json`에 적힌 열 표를 백엔드의 코드로 옮깁니다. `orders`와 `percentile_rows`에는 90번째 백분위수를 구하는 집계 `p90`도 등록합니다([집계](aggregation.md)). 상대 기간의 기준 시각은 2026-02-15 12:00으로 고정합니다.
3. **두 주소를 엽니다.**

   | 요청 | 본문 | 응답 |
   |---|---|---|
   | `POST {주소}/{표}/query` | `TableRequest` | 200 `{ data, meta: { total_count }, groups }` |
   | `POST {주소}/{표}/pivot` | `{ "request": 필터 또는 null, "spec": 피벗 설정 }` | 200 `{ facts: [{ dim_values, values }], … }` |

   잘못된 요청에는 400과 `{ "detail": "문구" }`를 돌려줍니다.
   응답에 이 밖의 필드가 있어도 됩니다.
4. **고정 사례를 실행합니다.** 저장소 루트에서 `npm ci`를 한 번 실행한 뒤 `npm run conformance -- <서버 주소>`를 실행하세요. SQLite와 PostgreSQL에서 모두 통과해야 합니다. 목록 기능을 만들지 않았으면 `--without lists`를 붙이세요.
5. **`.github/workflows/ci.yml`에 시험을 등록합니다.**

<a id="시험용-데이터-준비하기"></a>
<a id="시험-서버-실행하기"></a>
<a id="시험-자료-준비하기"></a>
<a id="1-폴더"></a>

## 파일 위치

```
tests/conformance/
  cases/*.json               고정 사례. 영역마다 한 파일
  seed/rows.json             시험 데이터
  seed/schema.*.sql          SQLite와 PostgreSQL의 테이블
  seed/tables.json           백엔드가 선언할 표
  schema/case.schema.json    사례 파일의 JSON Schema
  compare.mjs                비교 규칙
  conformance.mjs            npm run conformance
  conformance-pg.sh          임시 PostgreSQL에서 명령 실행
  random/                    무작위 요청 만들기와 비교
  random-conformance.sh      무작위 비교 실행
```

시험 데이터는 고객 5명, 주문 16건, 품목 15개와 필터·집계용 표 네 개(`parity_rows` 6행, `stage_rows` 12행, `percentile_rows` 12행, `period_rows` 30행), 출고 4건과 그 줄 6개, 줄의 부품 8개입니다. 주문 2건, 품목 1개, 출고의 줄 1개와 부품 2개에는 삭제 표시가 있습니다. 빈 값, 동점, 자정, 월말처럼 구현마다 결과가 갈리기 쉬운 값을 골라 넣었습니다.

## 요청 형식을 바꿀 때

1. Python의 `servers/python/src/kokotable_server/request.py`에서 `TableRequest`를 고칩니다. 이 모델이 [계약 스키마](../backend-contract.md#계약-스키마)의 원본입니다.
2. 계약 번호를 세 곳에서 함께 올립니다. `servers/python/src/kokotable_server/contract.py`와 `packages/core/src/contract.ts`의 `CONTRACT_VERSION`, `package.json`의 `koko.contractVersion`입니다.
3. `npm run contract:schema`로 스키마 파일을 다시 만듭니다.
4. `npm run contract:verify`로 프런트엔드가 만든 요청이 스키마에 맞는지, 스키마가 Pydantic 모델과 같은지 확인하고, `npm run server:test`로 Python 서버가 그 요청에 답하는지 확인합니다.
