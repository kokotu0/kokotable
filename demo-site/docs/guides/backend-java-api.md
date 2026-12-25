# Java 백엔드 API

`kokotable-server`에서 앱이 쓰는 클래스와 메서드의 목록입니다. 인자의 순서와 기본값을 찾거나, 하려는 일에 맞는 메서드를 고를 때 씁니다. 설치와 첫 연결은 [Java 백엔드](backend-java.md)에 있습니다.

```java
import io.kokotable.server.Options;
import io.kokotable.server.Table;
import io.kokotable.server.TableQuery;
```

앱에서 쓸 클래스는 `io.kokotable.server` 패키지의 이 셋입니다. `io.kokotable.server.query`와 `io.kokotable.server.pivot` 패키지는 모듈 내부에서 쓰므로 직접 호출하지 마세요.

## 무엇을 호출할지 고르기

| 하고 싶은 일 | 호출할 것 |
|---|---|
| 표에 줄 응답 만들기 | [`TableQuery.run`](#tablequery) |
| 행만 받기 | 결과 `Map`에서 `data` 읽기 |
| 건수만 구하기 | `pageSize: 0`을 보내고 `meta`의 `total_count` 읽기 |
| 전체 행 받기 | `pageSize: 999999` 보내기. `maxPageSize`를 정했으면 거절합니다. |
| 피벗 | [`TableQuery.pivot`](#tablequery) |
| 실행한 SQL 보기 | [`Options`의 `statements`](#실행한-sql-보기) |
| 내가 쓴 `SELECT`를 표로 보여 주기 | 데이터베이스 뷰를 만들고 `Table.builder`에 뷰 이름 넘기기 |
| 계산 열 추가하기 | [`Table.Builder`의 `computed`](#table과-tablebuilder) |
| 집계 함수 추가하기 | [`Table.Builder`의 `aggregation`](#table과-tablebuilder) |

요청의 필터만 적용한 쿼리를 돌려주는 메서드는 없습니다. 대신 쓸 방법은 [필터만 가져다 내 쿼리에 쓰기](backend-modules.md#필터만-가져다-내-쿼리에-쓰기)에 있습니다.

## TableQuery

```java
static Object run(Connection db, Table table, JsonNode request, Options options) throws SQLException
static Object pivot(Connection db, Table table, JsonNode body, Options options) throws SQLException
```

| 인자 | 뜻 |
|---|---|
| `db` | JDBC 연결. SQLite와 PostgreSQL만 됩니다. 모듈은 이 연결을 닫거나 커밋하지 않습니다. |
| `table` | `Table.builder`로 만든 표 선언 |
| `request` | 표가 보낸 JSON. Jackson의 `JsonNode`로 넘깁니다. |
| `body` | `{ "request": …, "spec": … }`. `request`가 없거나 `null`이면 전체 행을 집계합니다. |
| `options` | [서버 쪽 설정](#options). `null`은 넘길 수 없습니다. |

- 결과의 타입은 `Object`입니다. Jackson의 `ObjectMapper`로 바꾸면 표가 읽는 JSON이 됩니다.
- `run`의 결과는 `Map`입니다. 코드에서 값을 꺼내려면 `((Map<?, ?>) result).get("data")`처럼 읽습니다. `pivot`의 결과는 `Map`이 아니므로 JSON으로 바꿔 쓰세요.
- 자동 커밋을 끈 연결을 넘기면 앱의 트랜잭션 안에서 조회합니다. 방금 저장한 행도 보입니다.

| 예외 | 원인 | 보낼 상태 코드 |
|---|---|---|
| `IllegalArgumentException` | 잘못된 요청. 메시지를 화면에 보여 줘도 됩니다. | 400 |
| `SQLException` | 데이터베이스 오류. 메시지는 로그에만 남기세요. | 500 |

SQLite나 PostgreSQL이 아닌 연결을 넘겨도 `IllegalArgumentException`이 납니다.

## Options

요청마다 새로 만드는 서버 쪽 설정입니다. 인자의 뜻과 순서는 [조회 범위와 상한](backend-java.md#5-조회-범위와-상한)의 표에 있습니다.

| 생성자 | 나머지 값 |
|---|---|
| `new Options()` | 모두 기본값 |
| `new Options(now, maxPageSize, loadDeleted, scope)` | `statements`는 `null`, 상한은 기본값 |
| `new Options(now, maxPageSize, loadDeleted, scope, statements)` | 상한은 기본값 |
| `new Options(now, maxPageSize, loadDeleted, scope, statements, maxGroupExpansionLimit, maxInList, maxTextLength)` | 없음 |

- **한 번 만든 `Options`를 계속 쓰지 마세요.** `new Options()`는 만든 순간의 시각을 기억합니다. 며칠 뒤에도 "최근 7일"을 그 시각부터 계산합니다.
- **`scope`에 `null`을 넣지 마세요.** `Map.of`는 `null`을 받으면 바로 `NullPointerException`을 냅니다. `HashMap`처럼 `null`을 담을 수 있는 맵이면 어느 조건이 비었는지 알려 주는 `IllegalArgumentException`이 납니다. 로그인 정보가 없으면 조회하기 전에 요청을 거절하세요.
- 조건이 없으면 `scope`에 `Map.of()`를 넘깁니다.

### 실행한 SQL 보기

다섯 번째 인자로 넘긴 목록에 실행한 SQL이 차례로 쌓입니다. 값은 `?`로 남습니다.

```java
var statements = new ArrayList<String>();
var options = new Options(LocalDateTime.now(), null, false, Map.of(), statements);
var result = TableQuery.run(db, Tables.orders, body, options);
statements.forEach(System.out::println);
```

## Table과 Table.Builder

`Table.builder(name)`으로 시작해 메서드를 이어 쓰고 `build()`로 끝냅니다. 선언이 잘못되면 `IllegalArgumentException`이 납니다. 만든 `Table`은 바뀌지 않으므로 한 번 만들어 모든 요청에 씁니다.

| 메서드 | 뜻 |
|---|---|
| `Table.builder(name)` | 테이블이나 뷰의 이름으로 시작 |
| `column(key, type)` | 조회할 수 있는 열 |
| `hidden(key, type)` | 응답에 없고 요청에 쓰면 400인 열 |
| `computed(key, type, expr)` | 계산 열. 같은 표의 열, 숫자, `+ - * /`, 괄호로 적습니다. |
| `primaryKey(key)` | 기본 키. 생략하면 `idx` |
| `softDelete(key)` | 삭제 표시 열 |
| `globalSearch(paths...)` | 전역 검색에서 찾을 열. 생략하면 허용한 `text` · `enum` 열 |
| `relation(key, many, table, local, remote, fields...)` | 연결된 테이블. 여러 개 연결되면 `many`가 `true`입니다. |
| `filterRelation(key, table, local, remote, fields...)` | 필터에만 쓰는 관계 |
| `aggregation(id, applies, compute)` | [직접 만든 집계](backend-java.md#직접-만든-집계) |
| `build()` | `Table` 만들기 |

`type`은 `text` · `enum` · `integer` · `number` · `date` · `datetime` · `boolean` 중 하나입니다. 이름에는 영문자, 숫자, `_`만 쓸 수 있고 숫자로 시작할 수 없습니다.

`aggregation`의 `compute`는 그룹에 속한 값을 모두 받습니다. `null`도 들어오며 순서는 정해져 있지 않습니다.

만든 `Table`에서는 선언한 내용을 읽을 수 있습니다.

| 메서드 | 돌려주는 값 |
|---|---|
| `name()` · `primaryKey()` · `softDelete()` | 이름, 기본 키, 삭제 표시 열. 없으면 `softDelete()`는 `null` |
| `columns()` | 열 이름과 `Table.Column(type, hidden, expression)` |
| `relations()` | 관계 이름과 `Table.Relation(name, many, table, localKey, remoteKey, columns, filterOnly)` |
| `aggregations()` | 집계 이름과 `Table.Aggregation(applies, compute)` |
| `globalSearch()` | 전역 검색에서 찾을 열 |
| `exposed(key)` | 조회를 허용한 열이면 `true` |
| `requirePhysical(key)` | 테이블에 있는 열이 아니면 `IllegalArgumentException` |
