# 백엔드 고르기와 계약

koko 백엔드는 표가 보낸 조회 조건을 SQL로 바꾸고 결과를 돌려주는 서버 패키지입니다. 서버 모드(`getRows`)를 쓰기로 했다면 이 글에서 패키지를 쓸지, 요청을 직접 처리할지 정하세요. 뒤쪽에는 두 방법이 함께 따르는 요청·응답 형식이 있습니다.

## 백엔드가 필요한지 정하기

| 내 상황 | 할 일 |
|---|---|
| 모든 행을 브라우저로 내려받아도 됩니다. | 백엔드가 필요 없습니다. 행 배열을 `rows`에 넘기는 [클라이언트 모드](guides/client-mode.md)를 쓰세요. |
| 행이 많거나 사용자마다 볼 수 있는 행이 다릅니다. 데이터는 SQLite나 PostgreSQL에 있습니다. | [koko 백엔드](#백엔드-선택)를 서버에 추가하세요. 필터, 정렬, 그룹, 집계, 피벗을 모두 처리합니다. |
| 이미 목록 API가 있거나, 다른 데이터베이스나 언어를 씁니다. | [요청을 직접 처리](#요청을-직접-처리할-때)하세요. koko 백엔드는 필요 없습니다. |

<a id="다른-언어의-백엔드--node--rust"></a>

## 백엔드 선택

네 백엔드는 올바른 요청에 같은 결과를 돌려줍니다. 다른 점은 언어별 글에 적었습니다. 지금 서버에서 쓰는 언어로 고르면 됩니다.

| 언어 | 패키지 | 데이터베이스 연결 | HTTP 연결 예제 |
|---|---|---|---|
| [Python](server/README.md) | `kokotable-server` | SQLModel · SQLAlchemy | [FastAPI](server/examples/minimal/README.md) · [GraphQL](graphql.md) |
| [Node](guides/backend-node.md) | `kokotable-server` | Kysely | Express |
| [Rust](guides/backend-rust.md) | `kokotable-server` | SeaQuery · sqlx | axum |
| [Java](guides/backend-java.md) | `kokotable-server` | JDBC | JDK HTTP 서버 |

요청이 어떤 SQL이 되는지, 앱이 직접 할 일은 무엇인지는 [백엔드 모듈이 하는 일](guides/backend-modules.md)에 있습니다. 함수와 기본값은 언어별 API([Python](guides/backend-python-api.md) · [Node](guides/backend-node-api.md) · [Rust](guides/backend-rust-api.md) · [Java](guides/backend-java-api.md))에서 찾으세요.

네 서버 모두 SQLite와 PostgreSQL을 지원합니다. 아직 패키지 저장소(PyPI · npm · crates.io · Maven Central)에는 올리지 않아 소스에서 설치합니다. 방법은 언어별 글에 있습니다.

표의 검색 조건과 화면 설정을 저장하는 [프리셋 API](server/docs/preset-api.md)는 이 패키지에 들어 있지 않습니다.

## 요청과 응답

표는 조회 조건(`TableRequest`)을 JSON으로 보내고, 서버는 결과(`TableResponse`)를 돌려줍니다. 주소는 앱이 정합니다. 완료된 주문 중 금액이 큰 두 건을 조회하는 요청은 다음과 같습니다.

```json
{
  "columnFilters": [{ "id": "status", "value": "완료" }],
  "columnFilterFns": { "status": "equals" },
  "sorting": [{ "id": "amount", "desc": true }],
  "pagination": { "pageIndex": 0, "pageSize": 2 }
}
```

완료된 주문이 모두 세 건이면 첫 페이지의 응답은 다음과 같습니다. `data`는 현재 페이지의 행이고, `meta.total_count`는 페이지로 나누기 전의 건수입니다.

```json
{
  "data": [
    { "idx": 4, "status": "완료", "amount": 12000 },
    { "idx": 9, "status": "완료", "amount": 5000 }
  ],
  "meta": { "total_count": 3 }
}
```

<!-- example: getting-started/basic -->

**해 볼 것**: **데모 설정**에서 서버 모드를 고르세요.

1. **상태**에서 **완료**를 골라 검색하세요. **요청** 탭의 `columnFilters`에 `status` 조건이 생깁니다.
2. **페이지 크기**를 **20**으로 바꾸세요. `pagination.pageSize`와 **응답** 탭의 행 수가 바뀌고 `total_count`는 그대로입니다.

<a id="주문-조건-바꿔-보기"></a>
<a id="두-건씩-조회하는-요청-읽기"></a>
<a id="응답에서-행과-전체-건수-읽기"></a>
<a id="그룹을-펼칠-때-건수-확인하기"></a>

### 그룹 응답

그룹으로 묶은 표는 행 대신 그룹을 받습니다. 이때 `data`는 비고 `groups.nodes`에 그룹마다 값, 건수, 집계가 들어갑니다. `meta.total_count`는 그 단계의 그룹 수입니다. 마지막 단계의 그룹을 펼치면 다시 행을 받습니다. 응답 예와 필드별 설명은 [서버 모드](guides/server-mode.md#koko-응답--tableresponse)에 있습니다.

### 모든 백엔드에 공통인 규칙

- 서버가 공개하기로 선언한 열만 조회할 수 있습니다. 그 밖의 열로 필터나 정렬을 요청하면 400을 돌려줍니다.
- `pagination`을 빼면 첫 페이지 10건만 돌려줍니다. 전체 행은 `pageSize: 999999`(`PAGE_SIZE_ALL`)로 요청합니다.
- 정렬이 없거나 정렬 값이 같은 행은 기본 키(`idx`) 내림차순으로 놓습니다. Python은 모델에 `idx` 열이 있을 때만 그렇습니다.
- 요청이 너무 크면 400을 돌려줍니다. 기본 상한은 다음과 같습니다.

| 대상 | 기본 상한 |
|---|---|
| `columnFilters` | 100개. `filterStages`는 단계마다 100개 |
| `name\|memo`처럼 필터 하나가 함께 보는 열 | 20개 |
| `sorting` · `grouping` | 20개 · 10개. 펼칠 그룹의 경로(`groupExpansion.path`)도 10단계까지입니다. |
| 관계 필터(연결된 테이블의 값으로 거르기) | 조건 그룹 20개, 그룹마다 조건 50개 |
| [선형 필터](guides/filters-structured.md#선형-필터)(항목과 수량으로 거르기) | 필터마다 항목 100개 |
| 연결된 행을 찾는 조건(`items.sku`처럼 점으로 이은 필터, 관계 필터, 선형 필터) | 요청 하나에 30개. 필터마다 하나로 세고, `hasAll`의 조건 그룹과 모두 맞아야 하는 선형 필터의 항목은 하나씩 더 셉니다. Python은 `items.parts`처럼 목록 안의 목록을 찾으면 단계마다 하나로 셉니다. |
| 필터 값에 든 목록 | 목록 하나에 10,000개, 요청 하나의 목록을 모두 더해 30,000개. `name\|memo`처럼 여러 열을 함께 보는 필터의 목록은 열마다 한 번씩 셉니다. |
| 필터 문자열 · 검색어 · [식 열](guides/formula-columns.md)(사용자가 만든 열)의 수식 | 1,000자 |
| 식 열 | 100개 |
| 피벗의 행과 열 | 각각 20단계 |
| 피벗의 값 | 열 20개. 한 열의 합계와 평균은 열 하나로 셉니다. 값 하나의 `aggs`에는 집계를 6개까지 적습니다. 같은 집계를 두 번 적어도 둘로 셉니다. |
| 피벗의 소계 조합 | 35개. `subtotals`를 요청할 때만 (행 단계 + 1) × (열 단계 + 1) − 1로 셉니다. 행과 열이 5단계씩이면 35개입니다. |
| 피벗 응답의 크기 | 5,000,000칸. 소계까지 더한 줄 수 × (행과 열의 단계 수 + 값마다의 집계 수)로 셉니다. 예를 들어 행과 열이 5단계씩이고 집계가 하나면 454,545줄까지입니다. |
| `pageSize` | 없음. 공개 API라면 서버에서 정하세요. |

목록과 글자의 길이 상한은 모든 언어에서 바꿀 수 있습니다. 나머지 개수 상한은 Python에서만 바꿀 수 있습니다. `aggs`의 6개는 Python에서도 바꿀 수 없습니다. 바꾸는 방법은 언어별 글에 있습니다.

상한 안의 요청도 오래 걸릴 수 있습니다. 행이 많을 때뿐 아니라, 연결된 행을 찾는 조건이 많으면 행이 적어도 몇 초가 걸립니다. 공개 API라면 데이터베이스에 SQL 제한 시간도 정하세요. PostgreSQL에서는 `ALTER ROLE 계정 SET statement_timeout = '10s'`를 실행하면 그 계정의 새 연결부터 적용됩니다. 시간을 넘긴 SQL은 데이터베이스가 중단하고, 그 요청은 실패합니다.

## 요청을 직접 처리할 때

`getRows` 함수에서 요청을 내 API에 맞게 바꾸고, 결과를 `{ rows, total }`로 돌려주면 됩니다. 아래는 페이지와 정렬만 지원하는 목록 API를 연결한 예입니다.

```ts no-check
import type { GetRows } from "kokotable";
import type { Order } from "./OrdersPage";

export const fetchOrders: GetRows<Order> = async (request, { signal }) => {
  const { pageIndex, pageSize } = request.pagination ?? { pageIndex: 0, pageSize: 10 };
  const sort = request.sorting?.[0];
  const query = new URLSearchParams({ page: String(pageIndex + 1), size: String(pageSize) });
  if (sort) query.set("sort", `${sort.desc ? "-" : ""}${sort.id}`);

  const res = await fetch(`/api/orders?${query}`, { signal });
  if (!res.ok) throw Object.assign(new Error(await res.text()), { status: res.status });
  const { items, count } = await res.json();
  return { rows: items, total: count };
};
```

요청에는 사용자가 쓴 기능의 필드만 들어옵니다. 처리하지 않는 기능은 화면에서도 끄세요. 끄지 않으면 필터를 골라도 결과가 바뀌지 않습니다.

| 화면 기능 | 처리할 필드 |
|---|---|
| 페이지 · 정렬 | `pagination` · `sorting` |
| 열 필터 | `columnFilters` · `columnFilterFns` |
| 전역 검색 | `globalFilter` · `globalFilterFields` |
| 단계별 필터 | `filterStages` |
| 그룹과 집계 | `grouping` · `groupExpansion` · `groupingTransforms` · `aggregation` |
| 식 열 | `virtualColumns` |

필드의 뜻과 그룹 응답은 [서버 모드](guides/server-mode.md#요청--tablerequest)에, 기능을 끄는 옵션은 [화면 옵션](guides/table-screen.md)에 있습니다. 피벗은 별도 함수 `getPivot`으로 연결합니다([서버 피벗](guides/pivot-server.md)). 클라이언트 모드와 결과를 맞추려면 [두 모드의 차이](client-server-parity.md)도 확인하세요.

Go처럼 koko 백엔드가 없는 언어로 필터, 그룹, 피벗까지 모두 구현한다면, 결과가 맞는지 [공통 시험 묶음](guides/conformance.md#5-새-백엔드가-통과하는-길)으로 검사할 수 있습니다.

## 계약 스키마

요청 형식은 JSON Schema 파일 하나로 정합니다. `kokotable` 패키지에 `kokotable/contract/table-request.schema.json`으로 들어 있어, 직접 만든 서버에서도 요청을 검사할 수 있습니다.

<a id="개발-중-엄격-검증--모르는-키를-400-으로"></a>

스키마에 없는 필드가 있으면 네 백엔드 모두 400을 돌려줍니다. `columnFilter`처럼 철자가 틀리거나 `pagination.pagesize`처럼 안쪽 이름이 틀려도 같습니다. 틀린 필드를 무시하면 필터가 빠진 결과가 나가기 때문입니다.

```json
{ "detail": "request: 계약(table-request.schema.json)에 맞지 않는다 — / must NOT have additional properties ('columnFilter')" }
```

Rust에서 라우터를 쓰지 않고 본문을 직접 읽는다면 `axum::validate_keys`를 먼저 호출해야 합니다([Rust 백엔드](guides/backend-rust.md#다른-웹-프레임워크)).

### 목록을 줄인 열

[`reduce`](guides/computed-columns.md#목록의-값을-하나로-줄이기--reduce)를 적은 열은 경로 뒤에 `:sum`, `:count`, `:max`, `:min`을 붙인 이름으로 보냅니다. 필터, 정렬, 그룹, 집계, 피벗에서 모두 같은 이름입니다. 총 수량이 10개를 넘는 주문을 총 수량이 많은 순서로 요청하는 예입니다.

```json
{
  "columnFilters": [{ "id": "items.quantity:sum", "value": 10 }],
  "columnFilterFns": { "items.quantity:sum": "greaterThan" },
  "sorting": [{ "id": "items.quantity:sum", "desc": true }]
}
```

- 서버는 `items.quantity`를 조회할 수 있을 때만 계산합니다. 값이 없으면 `sum`과 `count`는 0, `max`와 `min`은 `null`입니다.
- **Python만 처리합니다.** Node, Rust, Java는 400을 돌려줍니다.
- 이름만 다르고 요청의 형식은 같으므로 계약 번호는 그대로입니다.

### 단계별 필터

단계별 필터(`filterStages`)는 앞 단계를 통과한 행에만 다음 조건을 적용합니다. 이 기능을 쓸 때만 요청에 들어갑니다.

- 단계는 1~8개입니다. 빈 배열과 `null`은 거절합니다.
- 각 단계의 `columnFilters`에는 `{ id, value }`가 하나 이상 있어야 합니다. 한 단계 안에서 열 ID는 비어 있거나 겹칠 수 없습니다.
- 연산자는 단계 안의 `columnFilterFns`에 열별로 적습니다.

계산 순서와 예제는 [필터](guides/filters.md#단계별-필터)에 있습니다.

<a id="python-소스-설치"></a>
<a id="설치--백엔드는-따로-github-태그로"></a>
<a id="사용자가-볼-수-있는-주문-제한하기"></a>
<a id="식-열을-응답에-담기"></a>

## 버전 — 릴리스 번호와 계약 번호

1.4.0부터 프런트엔드와 네 백엔드를 같은 릴리스 번호로 함께 냅니다. 번호가 다른 것끼리 함께 쓸 수 있는지는 **계약 번호**로 확인합니다. 두 쪽의 계약 번호가 같아야 합니다.

| 패키지 | 릴리스 번호 | 계약 번호 |
|---|---|---|
| `kokotable` | `1.4.0` | `0.102.0` |
| [Python](server/README.md) | `1.4.0` | `0.102.0` |
| [Node](guides/backend-node.md) | `1.4.0` | `0.102.0` |
| [Rust](guides/backend-rust.md) | `1.4.0` | `0.102.0` |
| [Java](guides/backend-java.md) | `1.4.0` | `0.102.0` |

코드에서는 `kokotable`과 `kokotable_server`(Python)의 `CONTRACT_VERSION`으로 확인합니다. 다른 세 패키지는 계약 번호를 내보내지 않으므로 위 표에서 확인하세요.

<a id="양방향-검증--npm-run-contractverify"></a>

### 계약에서 바뀐 점

| 계약 | 바뀐 점 |
|---|---|
| 0.102.0 | 그룹을 분위수로 묶는 단위 `quantile:<Q>`를 없앴습니다. |
| 0.101.0 | 전역 검색의 대상 열을 보내는 `globalFilterFields`를 추가했습니다. |
| 0.100.0 | 그룹의 단위에 숫자 구간 `range:<N>`과 `hour` · `minute` · `second`를 추가했습니다. |
| 0.99.0 | 날짜나 숫자를 구간으로 묶는 `groupingTransforms`를 추가했습니다. 월별로 묶는 값은 `year_month`입니다. |
| 0.98.0 | 숫자 열의 상위·하위 비율 조건 `topPercent` · `bottomPercent`를 없앴습니다. |
| 0.97.0 | 단계별 필터 `filterStages`를 추가했습니다. |
