# Java 백엔드 (`kokotable-server`)

`kokotable-server`는 kokotable 표가 보낸 조회 조건을 SQL로 바꾸는 Java 패키지입니다. Java 서버에서 SQLite나 PostgreSQL의 데이터를 서버 모드 표로 보여 줄 때 씁니다. JDBC 연결만 있으면 되고 웹 프레임워크는 가리지 않습니다.

요청이 어떤 SQL이 되는지는 [요청이 SQL이 되는 과정](backend-modules.md)에, 클래스와 메서드의 전체 목록은 [Java 백엔드 API](backend-java-api.md)에 있습니다.

<!-- example: backends/same-request -->

**해 볼 것**: [데모 설정](../features.md#예제-쓰는-법)에서 서버 모드와 **Java**를 고르고 **고객별 묶기**를 켜세요. **요청** 탭에 `grouping`이 생기고, **응답** 탭의 `groups.nodes`에 고객별 건수가 들어옵니다.

## 1. 설치

JDK 17 이상과 Maven이 필요합니다. 아직 Maven Central에 올리지 않아 저장소에서 빌드합니다.

```bash
git clone https://github.com/kokotu0/kokotable.git
cd kokotable/servers/java
mvn install
```

빌드한 패키지가 내 컴퓨터의 Maven 저장소에 들어갑니다. 앱의 `pom.xml`에 의존성을 추가하세요. SQLite와 PostgreSQL의 JDBC 드라이버도 함께 설치됩니다.

```xml
<dependency>
  <groupId>io.kokotable</groupId>
  <artifactId>kokotable-server</artifactId>
  <version>1.10.0</version>
</dependency>
```

<a id="주문-표-만들기"></a>

## 2. 표 선언

서버에서 조회를 허용할 테이블과 열을 `Table`로 적습니다. **여기에 적은 열만 조회할 수 있습니다.** 적지 않은 열을 요청에 쓰면 400을 돌려줍니다.

아래는 고객 한 명과 품목 여러 개가 연결된 주문의 예입니다.

```java
// Tables.java
import io.kokotable.server.Table;

final class Tables {
    static final Table customers = Table.builder("customers")    // 데이터베이스의 테이블 이름
        .column("idx", "integer")
        .column("name", "text")
        .build();

    static final Table orderItems = Table.builder("order_items")
        .column("idx", "integer")
        .column("sku", "text")
        .column("unit_price", "integer")
        .column("qty", "integer")
        .computed("line_total", "integer", "unit_price * qty")    // 테이블에 없는 계산 열
        .hidden("order_idx", "integer")
        .hidden("deleted", "boolean")
        .softDelete("deleted")
        .build();

    static final Table orders = Table.builder("orders")
        .column("idx", "integer")
        .column("order_no", "text")
        .column("status", "enum")
        .column("amount", "integer")
        .hidden("customer_idx", "integer")                        // 서버만 쓰는 열
        .hidden("deleted", "boolean")
        .relation("customer", false, customers, "customer_idx", "idx", "idx", "name")
        .relation("items", true, orderItems, "idx", "order_idx", "idx", "sku", "qty")
        .softDelete("deleted")
        .globalSearch("order_no", "customer.name")
        .build();
}
```

<a id="공개-범위와-관계-정하기"></a>

| 메서드 | 뜻 |
|---|---|
| `column` | 조회할 수 있는 열. 타입은 `text` · `enum` · `integer` · `number` · `date` · `datetime` · `boolean`입니다. |
| `hidden` | 응답에 없고, 요청에 쓰면 400인 열 |
| `primaryKey` | 기본 키. 기본값은 `idx`입니다. |
| `computed` | 사칙연산 식으로 만드는 계산 열. 필터, 정렬, 그룹, 집계에도 쓸 수 있습니다. |
| `relation` | 연결된 테이블([아래](#관계)) |
| `softDelete` | 삭제 표시 열. 참인 행은 모든 조회에서 빠집니다. 빈 값(NULL)은 지우지 않은 행입니다. |
| `globalSearch` | 전역 검색에서 찾을 열. 생략하면 허용한 `text` · `enum` 열을 찾습니다. |
| `aggregation` | [직접 만든 집계](#직접-만든-집계) |

없는 열을 기본 키나 관계에 적으면 표를 만들 때 `IllegalArgumentException`이 납니다.

### 관계

`relation`의 인자는 관계 이름, 여러 개인지 여부, 대상 표, 이 테이블의 열, 대상 테이블의 열, 공개할 열들의 순서입니다. 주문마다 하나인 고객은 `false`, 여러 개인 품목은 `true`입니다. 연결한 열은 `customer.name`이나 `items.sku`처럼 점으로 이어서 조회합니다.

- 응답에 고객은 객체로, 품목은 배열로 들어갑니다.
- 품목으로 필터를 적용하면 조건에 맞는 품목이 하나라도 있는 주문을 찾습니다. 맞는 품목이 여러 개여도 주문은 한 번만 나옵니다.
- 삭제된 품목은 품목 표의 `softDelete`에 따라 빠집니다.
- 품목에 연결된 상품도 조회할 수 있습니다. 품목 표에 `product` 관계가 있다면 `items`의 공개할 열에 `"product"`를 더하세요. `items.product.name`이 열립니다.
- 필터에만 쓰고 응답에는 넣지 않으려면 `relation` 대신 `filterRelation`을 씁니다. 여러 개인지 여부는 적지 않습니다.

<a id="3-연결하고-부르기"></a>
<a id="기존-postgresql에-연결하기"></a>

## 3. HTTP 연결

`TableQuery.run`에 JDBC 연결, 표, 요청 본문, 옵션을 넘기면 응답 객체를 돌려줍니다. 아래는 JDK에 들어 있는 HTTP 서버로 `POST /api/orders/query`를 여는 예입니다.

```java
// Server.java
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.Map;
import io.kokotable.server.Options;
import io.kokotable.server.TableQuery;

public class Server {
    static final ObjectMapper json = new ObjectMapper();

    public static void main(String[] args) throws Exception {
        var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 8080), 0);
        server.createContext("/api/orders/query", exchange -> {
            int status = 200;
            Object result;
            try (var db = DriverManager.getConnection("jdbc:sqlite:app.db")) {
                var body = json.readTree(exchange.getRequestBody());
                result = TableQuery.run(db, Tables.orders, body, new Options());
            } catch (JsonProcessingException e) {
                status = 400;
                result = Map.of("detail", "본문이 JSON이 아닙니다");
            } catch (IllegalArgumentException e) {      // 잘못된 요청
                status = 400;
                result = Map.of("detail", e.getMessage());
            } catch (SQLException e) {                  // 데이터베이스 오류
                e.printStackTrace();
                status = 500;
                result = Map.of("detail", "서버 오류");
            }
            byte[] bytes = json.writeValueAsBytes(result);
            exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
    }
}
```

- 스프링 같은 프레임워크에서는 요청 본문을 Jackson의 `JsonNode`로 받아 같은 메서드를 호출하면 됩니다.
- PostgreSQL이면 앱의 데이터 소스에서 받은 연결을 첫 인자로 넘기세요. 데이터베이스 종류는 연결에서 알아냅니다.
- 연결을 열고 닫는 일은 앱이 맡습니다. 표 선언은 한 번 만들어 계속 쓸 수 있습니다.
- [피벗](pivot-server.md) 주소는 `TableQuery.pivot(db, Tables.orders, body, options)`으로 만듭니다.

그대로 실행할 수 있는 연결 코드는 저장소의 [`examples/connect`](../../../servers/java/examples/connect/)에 있습니다. SQLite와 PostgreSQL 연결, 조회 주소, 로그인한 고객의 주문만 주는 주소가 파일 하나씩입니다.

React 화면을 이 주소에 연결하는 방법은 [서버에 연결하기](server-quickstart.md)에 있습니다.

<a id="5-요청과-응답"></a>
<a id="공통-시험-서버-실행하기"></a>

## 4. 요청과 응답

데이터베이스가 없어도 저장소의 예제 서버로 응답을 볼 수 있습니다. 메모리 SQLite에 주문 16건을 넣고 시작합니다. 이 서버의 주소에는 `/api`가 없습니다. `servers/java`에서 실행하세요.

```bash
java -cp 'target/classes:target/dependency/*' examples.conformance.Main --port 8794
```

<a id="51-목록--필터--정렬--쪽"></a>
<a id="52-그룹--집계"></a>

다른 터미널에서 상태별 주문 건수와 금액 합계를 요청합니다.

```bash
curl -s http://127.0.0.1:8794/orders/query -H 'Content-Type: application/json' -d '{
  "grouping": ["status"],
  "groupExpansion": { "path": [], "offset": 0, "limit": 50 },
  "aggregation": { "amount": ["sum", "count"] }
}'
```

`groups.nodes`에 상태별 그룹 네 개가 들어옵니다. 완료 주문은 6건이고 합계는 19,200원입니다. 그중 한 건은 금액이 비어 있어 `aggregates.amount.count`는 5입니다.

<a id="53-계산-필드"></a>
<a id="54-피벗"></a>
<a id="55-단계별-필터"></a>

목록, 계산 열, 피벗, 단계별 필터의 요청과 응답은 네 백엔드가 같습니다. [Node 백엔드의 예](backend-node.md#4-요청과-응답)에서 포트만 8794로 바꿔 보내면 됩니다.

## 5. 조회 범위와 상한

<a id="sqlite에서-주문-조회하기"></a>
<a id="고객별-조회-권한과-건수-제한-설정하기"></a>
<a id="상대-기간의-기준-시각-확인하기"></a>

사용자마다 볼 수 있는 행이 다르면 `Options`의 `scope`에 열과 값을 넣습니다. 아래는 고객 번호가 7인 주문만, 한 페이지에 최대 500건까지 조회합니다. 고객 번호는 로그인 정보에서 정하세요.

```java
var options = new Options(LocalDateTime.now(), 500, false, Map.of("customer_idx", 7));
var result = TableQuery.run(db, Tables.orders, body, options);
```

- `scope`는 열의 값이 같은지만 비교합니다. 숨긴 열도 쓸 수 있습니다. 여러 개를 넣으면 모두 만족하는 행만 남습니다. 빈 `Map.of()`는 모든 행을 뜻하고, `scope`나 그 안의 값이 `null`이면 오류입니다.
- 피벗에도 같은 `Options`를 넘기세요. 빠뜨리면 다른 사용자의 데이터가 집계에 들어갑니다.
- 조건은 주문에만 적용됩니다. 연결된 고객이나 품목은 다시 검사하지 않습니다.

`Options`의 인자는 아래 순서입니다. 앞의 네 개나 다섯 개만 넘길 수 있고, `new Options()`는 모두 기본값입니다. 요청마다 새로 만드세요. 한 번 만든 `Options`를 계속 쓰면 기준 시각이 처음 만든 때에 머무릅니다.

| 순서 | 이름 | 뜻 | 기본값 |
|---|---|---|---|
| 1 | `now` | "최근 7일" 같은 기간의 기준 시각 | 현재 시각 |
| 2 | `maxPageSize` | `pageSize`의 상한. 정하면 전체 행 조회(`pageSize: 999999`)도 거절합니다. | `null`(없음) |
| 3 | `loadDeleted` | `true`면 삭제된 행도 조회 | `false` |
| 4 | `scope` | 서버가 추가하는 행 조건 | 없음 |
| 5 | `statements` | 실행한 SQL을 받을 목록. 디버깅할 때 씁니다. | `null` |
| 6 | `maxGroupExpansionLimit` | 그룹을 펼칠 때 한 번에 받는 수 | `maxPageSize`와 같음 |
| 7 | `maxInList` | 필터 값에 든 목록의 길이 | 10,000 |
| 8 | `maxTextLength` | 필터 문자열, 검색어, 식 열의 수식 길이 | 1,000자 |

필터나 정렬의 개수에도 [공통 상한](../backend-contract.md#모든-백엔드에-공통인-규칙)이 있습니다. 이 값은 바꿀 수 없습니다.

<a id="6-오류"></a>

### 오류 응답

| 예외 | 뜻 | 상태 코드 |
|---|---|---|
| `IllegalArgumentException` | 허용하지 않은 열, 해석할 수 없는 값, 상한 초과, 계약에 없는 키 | 400 |
| `SQLException` | 데이터베이스 오류 | 500 |

`IllegalArgumentException`의 메시지는 화면에 그대로 보여 줘도 됩니다. 예를 들어 숨긴 열로 정렬하면 `sorting: 허용되지 않은 컬럼 경로 — 'customer_idx'`입니다.

### 직접 만든 집계

합계나 평균으로 부족하면 함수를 만들어 `aggregation`으로 등록합니다. 프런트엔드에도 같은 이름으로 등록해야 합니다([집계](aggregation.md#서버-모드에서-쓰기)).

```java
.aggregation("p90",                                              // 90번째 백분위수
    type -> type.equals("integer") || type.equals("number"),
    values -> {
        var numbers = values.stream().filter(Number.class::isInstance).map(Number.class::cast)
            .sorted(Comparator.comparingDouble(Number::doubleValue)).toList();
        return numbers.isEmpty() ? null : numbers.get((int) (numbers.size() * 0.9));
    })
```

<a id="7-python--node--rust와-다른-점"></a>

## 6. 다른 백엔드와 다른 점

같은 요청에는 같은 결과를 돌려줍니다. 다음 경우만 다릅니다.

- 사용자별 조건은 열의 값이 같은지만 비교합니다. Python과 Node에서는 SQL 조건을 자유롭게 쓸 수 있습니다.
- 사용자별 조건을 빠뜨려도 알려 주지 않고 모든 행을 조회합니다. Node도 같고, Python의 라우터는 조건을 적지 않으면 오류가 납니다.
- 1:N 관계의 열로 그룹이나 피벗을 요청하면 400입니다. Node와 Rust도 같고, Python은 [자식의 값으로 묶고 부모는 그룹마다 한 번만 셉니다](grouping.md#품목의-열로-묶을-때).
- 목록을 [`reduce`](computed-columns.md#목록의-값을-하나로-줄이기--reduce)로 줄인 열과 [목록 안의 목록](filters-structured.md#목록-안의-목록에-조건-걸기)에 거는 필터는 400입니다. Python만 지원합니다.

<a id="4-http-연결"></a>
<a id="쇼핑몰-서버-실행하기"></a>
<a id="8-공통-시험-묶음-돌리기"></a>

## 저장소에서 개발하기

문서 사이트의 예제가 쓰는 쇼핑몰 서버는 다음과 같이 실행합니다. 데이터 파일은 처음 한 번만 만들면 됩니다. `servers/java`에서 `mvn package`를 마친 뒤 실행하세요.

```bash
python3 ../../scripts/demo_db.py shop.db
java -cp 'target/classes:target/dependency/*' examples.demo_shop.Main --db shop.db --port 8768
```

서버는 파일을 읽기 전용으로 열고 이 컴퓨터에서만 접속을 받습니다. 사이트가 다른 주소를 쓰게 하려면 사이트를 실행하기 전에 `VITE_DEMO_JAVA_API`를 지정하세요. 응답의 `meta.debug`는 SQL을 보여 주려고 이 데모에만 넣은 값입니다.

패키지를 고쳤다면 `bash scripts/check.sh`로 SQLite와 PostgreSQL에서 [공통 시험 묶음](conformance.md)을 실행합니다. Node.js와 PostgreSQL의 `initdb` · `pg_ctl`이 필요합니다. 뒤에 `shop.db`를 붙이면 쇼핑몰 서버도 함께 확인합니다.
