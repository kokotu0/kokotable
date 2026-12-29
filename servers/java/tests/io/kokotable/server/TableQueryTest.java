package io.kokotable.server;

import com.fasterxml.jackson.databind.*;
import java.sql.*;
import java.time.LocalDateTime;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;

class TableQueryTest {
    private final ObjectMapper json = new ObjectMapper();
    private final Table orders = Table.builder("orders").column("idx","integer")
        .hidden("tenant","integer").column("amount","integer").column("name","text")
        .column("created","datetime").hidden("deleted","boolean").softDelete("deleted").build();
    private final Options options = new Options(LocalDateTime.now(),20,false,Map.of("tenant",2),new ArrayList<>());
    private Connection db;

    @BeforeEach void setup() throws SQLException {
        db = DriverManager.getConnection("jdbc:sqlite::memory:");
        try (var stmt = db.createStatement()) {
            stmt.execute("CREATE TABLE orders(idx INTEGER,tenant INTEGER,amount INTEGER,name TEXT,created TEXT,deleted BOOLEAN)");
            stmt.execute("INSERT INTO orders VALUES(1,2,10,'a','2026-02-10 01:00:00',0),(2,2,50,'a',NULL,1),(3,3,100,'b',NULL,0)");
        }
    }
    @AfterEach void close() throws SQLException { db.close(); }

    private JsonNode run(String request) throws Exception {
        return json.valueToTree(TableQuery.run(db,orders,json.readTree(request),options));
    }

    @Test void theJarCarriesTheLicense() {
        assertNotNull(TableQuery.class.getResource("/META-INF/LICENSE"));
    }

    @Test void directBuilderRejectsUnsupportedOperators() throws Exception {
        for (String operator : List.of("topPercent", "bottomPercent", "unknownOperator")) {
            var batch = json.readTree("""
                {"columnFilters":[{"id":"amount","value":10}],"columnFilterFns":{"amount":"%s"}}
                """.formatted(operator));
            var stages = json.createObjectNode();
            stages.putArray("filterStages").add(batch);
            for (var request : List.of(batch, stages)) {
                var error = assertThrows(IllegalArgumentException.class,
                    () -> io.kokotable.server.query.Builder.run(db, orders, request, options));
                assertEquals("지원하지 않는 필터 연산자입니다", error.getMessage());
            }
        }
    }

    @Test void integerAverageUsesCommonRealWithoutConvertingMoneyOrLargeIntegers() {
        var avg = new java.math.BigDecimal("2333.3333333333333333");
        assertEquals(2333.3333333333335, io.kokotable.server.query.Scope.average(avg, "integer"));
        assertSame(avg, io.kokotable.server.query.Scope.average(avg, "number"));
        for (String text : List.of("9007199254740993", "9007199254740993.5", "1000000000000000.3750", "7.0000")) {
            var exact = new java.math.BigDecimal(text);
            assertSame(exact, io.kokotable.server.query.Scope.average(exact, "integer"));
        }
    }

    @Test void scopeAppliesToFiltersGroupingAndPivot() throws Exception {
        var rows = run("""
            {"columnFilters":[{"id":"amount","value":10}],"columnFilterFns":{"amount":"greaterThanOrEqualTo"}}
            """);
        assertEquals(1,rows.at("/meta/total_count").asInt());
        assertEquals(1,rows.at("/data/0/idx").asInt());
        assertFalse(rows.at("/data/0").has("tenant"));
        var groups = run("""
            {"grouping":["name"],"aggregation":{"amount":["sum"]}}
            """);
        assertEquals(10,groups.at("/groups/nodes/0/aggregates/amount/sum").asInt());
        var body = json.readTree("""
            {"spec":{"axes":[[{"source":"name"}],[{"source":"idx"}]],"values":[{"source":"amount","agg":"SUM"}]}}
            """);
        JsonNode pivot = json.valueToTree(TableQuery.pivot(db,orders,body,options));
        assertEquals(1,pivot.get("total_source_rows").asInt());
        assertEquals(10,pivot.at("/facts/0/values/amount@@SUM").asInt());
    }

    @Test void pivotWithTooManyLinesIsRejectedBeforeReadingThemAll() throws Exception {
        try (var stmt = db.createStatement()) {
            stmt.execute("WITH RECURSIVE n(i) AS (SELECT 10 UNION ALL SELECT i+1 FROM n WHERE i<100000) "
                + "INSERT INTO orders SELECT i,2,i,'a',NULL,0 FROM n");
        }
        var axis = "[" + String.join(",", Collections.nCopies(5, "{\"source\":\"idx\"}")) + "]";
        var body = json.readTree("{\"spec\":{\"axes\":[" + axis + "," + axis + "],\"subtotals\":true,"
            + "\"values\":[{\"source\":\"amount\",\"agg\":\"SUM\",\"aggs\":[\"SUM\"]}]}}");
        var error = assertThrows(IllegalArgumentException.class, () -> TableQuery.pivot(db,orders,body,options));
        assertTrue(error.getMessage().contains("최대 454545줄"), error.getMessage());
    }

    @Test void pivotAttributesUseScopedPageKeysAndKeepTheWireResult() throws Exception {
        try (var stmt = db.createStatement()) {
            stmt.execute("INSERT INTO orders VALUES(4,2,20,'a',NULL,0),(5,2,30,'b',NULL,0)");
        }
        var body = json.readTree("""
            {"spec":{"axes":[[{"source":"idx"}],[{"source":"created","transform":"month","alias":"period"}]],
            "values":[{"source":"amount","agg":"SUM"}],"subtotals":true,
            "group_pagination":{"enabled":true,"page":1,"page_size":2}}}
            """);
        JsonNode plain = json.valueToTree(TableQuery.pivot(db,orders,body,options));
        assertEquals(json.readTree("[{\"raw\":1,\"label\":\"1\"},{\"raw\":4,\"label\":\"4\"}]"), plain.at("/dimensions/0/values"));
        List<String> calls = new ArrayList<>();
        JsonNode wire = json.valueToTree(TableQuery.pivot(db,orders,body,options,(source,transform,keys) -> {
            calls.add(source + ":" + transform);
            if (source.equals("idx")) {
                assertEquals(List.of(1,4), keys);
                return Map.of(1, Map.of("active",false,"rank",0.5), 5, Map.of("code","제외"));
            }
            assertEquals(Arrays.asList(2L,null), keys);
            Map<String,Object> fields = new LinkedHashMap<>();
            fields.put("code","겨울");
            fields.put("note",null);
            return Map.of(2L,fields);
        }));
        assertEquals(List.of("idx:none","created:month"), calls);
        var row = (com.fasterxml.jackson.databind.node.ObjectNode) wire.at("/dimensions/0/values/0");
        var column = (com.fasterxml.jackson.databind.node.ObjectNode) wire.at("/dimensions/1/values/0");
        assertEquals(json.readTree("{\"active\":false,\"rank\":0.5}"), row.remove("attributes"));
        assertEquals(json.readTree("{\"code\":\"겨울\",\"note\":null}"), column.remove("attributes"));
        assertEquals(plain,wire);
    }

    @Test void pivotAttributesSkipAmbiguousKeysAndRejectNonScalars() throws Exception {
        var body = json.readTree("""
            {"spec":{"axes":[[{"source":"idx","alias":"name"}],[{"source":"name"}]],
            "values":[{"source":"amount","agg":"SUM"}]}}
            """);
        TableQuery.pivot(db,orders,body,options,(source,transform,keys) -> fail("겹친 축 이름"));
        ((com.fasterxml.jackson.databind.node.ObjectNode) body.at("/spec/axes/0/0")).remove("alias");
        for (Object bad : List.of(List.of(1), Map.of("nested",true), Double.NaN, Double.POSITIVE_INFINITY)) {
            assertThrows(IllegalStateException.class, () -> TableQuery.pivot(db,orders,body,options,
                (source,transform,keys) -> Map.of(keys.get(0),Map.of("bad",bad))));
        }
    }

    @Test void pivotYearMonthAndYearQuarterCarryTheYear() throws Exception {
        var body = json.readTree("""
            {"spec":{"axes":[[{"source":"created","transform":"year_month"}],[{"source":"created","transform":"year_quarter"}]],
             "values":[{"source":"amount","agg":"SUM"}]}}
            """);
        JsonNode pivot = json.valueToTree(TableQuery.pivot(db,orders,body,options));
        assertEquals(202602,pivot.at("/facts/0/dim_values/created_year_month").asLong());
        assertEquals(20261,pivot.at("/facts/0/dim_values/created_year_quarter").asLong());
        assertEquals("2026년 2월",pivot.at("/dimensions/0/values/0/label").asText());
        assertEquals("2026년 1분기",pivot.at("/dimensions/1/values/0/label").asText());
    }

    @Test void conditionalSubtotalsSkipOnlyScalarAdditiveAxes() throws Exception {
        var table = Table.builder("orders").column("idx","integer").hidden("tenant","integer").column("amount","integer")
            .relation("customer",false,orders,"idx","idx","name")
            .relation("items",true,orders,"idx","idx","amount").build();
        var body = json.createObjectNode();
        var spec = body.putObject("spec").put("subtotals",true).put("subtotals_if_many",true);
        var axes = spec.putArray("axes");
        for (int n : List.of(6,5)) {
            var axis = axes.addArray();
            for (int i = 0; i < n; i++) axis.addObject().put("source","customer.name").put("alias","a" + n + i);
        }
        var value = spec.putArray("values").addObject().put("source","amount").put("agg","SUM");
        JsonNode facts = json.valueToTree(TableQuery.pivot(db,table,body,options)).get("facts");
        assertFalse(facts.isEmpty());
        for (var fact : facts) assertFalse(fact.has("rolled_up"));
        value.put("agg", "AVG");
        var aggs = value.putArray("aggs").add("AVG");
        assertThrows(IllegalArgumentException.class, () -> TableQuery.pivot(db,table,body,options));
        aggs.add("SUM").add("COUNT");
        assertDoesNotThrow(() -> TableQuery.pivot(db,table,body,options));
        value.remove("aggs");
        for (boolean conditional : List.of(false,true)) {
            spec.put("subtotals_if_many",conditional);
            value.put("agg",conditional ? "COUNT_DISTINCT" : "SUM");
            var error = assertThrows(IllegalArgumentException.class, () -> TableQuery.pivot(db,table,body,options));
            assertTrue(error.getMessage().contains("41개, 최대 35"));
        }
        value.put("agg","SUM");
        ((com.fasterxml.jackson.databind.node.ObjectNode) axes.at("/0/0")).put("source","items.amount");
        var error = assertThrows(IllegalArgumentException.class, () -> TableQuery.pivot(db,table,body,options));
        assertTrue(error.getMessage().contains("items.amount"));
    }

    private JsonNode pivot(Table table, String axes, String values, String more) throws Exception {
        var body = json.readTree("{\"spec\":{\"axes\":" + axes + ",\"values\":" + values + more + "}}");
        return json.valueToTree(TableQuery.pivot(db,table,body,options));
    }

    @Test void pivotCountsWhatEveryDeclarationOfOneSourceNeeds() throws Exception {
        try (var stmt = db.createStatement()) {
            stmt.execute("INSERT INTO orders VALUES(4,2,NULL,'n',NULL,0),(5,2,0,'z',NULL,0),(6,2,5,'b',NULL,0)");
        }
        String axes = "[[{\"source\":\"name\"}],[]]", sum = "{\"source\":\"amount\",\"agg\":\"SUM\",\"aggs\":[\"SUM\"]}";
        JsonNode merged = pivot(orders, axes, """
            [{"source":"amount","agg":"SUM","aggs":["SUM","AVG"],"alias":"금액"},{"source":"amount","agg":"AVG","aggs":["AVG"]}]
            """, "");
        assertEquals(json.readTree("[{\"source\":\"amount\",\"label\":\"금액\",\"available_aggs\":[\"SUM\",\"AVG\",\"COUNT\"]}]"),
            merged.get("values_meta"));
        assertEquals(3, merged.at("/facts/0/values").size());
        assertEquals(6, pivot(orders, axes, "[" + sum + ",{\"source\":\"amount\",\"agg\":\"MAX\"}]", "")
            .at("/values_meta/0/available_aggs").size());
        assertEquals("[\"SUM\",\"MIN\"]", pivot(orders, axes, "[" + sum + "]", """
            ,"having":[{"source":"amount","agg":"MIN","operator":"gt","value":0},{"source":"idx","agg":"MIN","operator":"gt","value":0}]
            """).at("/values_meta/0/available_aggs").toString());
        // 정렬이 쓰는 집계가 칸에 없으면 모두 0 으로 같아져 축 값 순서(a 먼저)가 됐다
        assertEquals("a", pivot(orders, axes, "[" + sum + "]", ",\"sort\":{\"value\":\"amount\",\"agg\":\"MAX\",\"direction\":\"asc\"}")
            .at("/facts/3/dim_values/name").asText());
        // n 은 모두 NULL, z 는 실제 0
        JsonNode average = pivot(orders, axes, "[{\"source\":\"amount\",\"agg\":\"AVG\",\"aggs\":[\"AVG\"]}]", "").get("facts");
        for (int i : List.of(2,3)) {
            assertEquals(0, average.get(i).at("/values/amount@@AVG").asDouble());
            assertEquals(i - 2, average.get(i).at("/values/amount@@COUNT").asInt());
        }
    }

    @Test void conditionalSubtotalsUseTheWeightsOfTheWholeSource() throws Exception {
        var table = Table.builder("orders").column("idx","integer").hidden("tenant","integer").column("amount","integer")
            .relation("customer",false,orders,"idx","idx","name").build();
        List<String> sides = new ArrayList<>();
        for (int n : List.of(6,5)) {
            List<String> axis = new ArrayList<>();
            for (int i = 0; i < n; i++) axis.add("{\"source\":\"customer.name\",\"alias\":\"a" + n + i + "\"}");
            sides.add(axis.toString());
        }
        String axes = sides.toString(), hint = ",\"subtotals\":true,\"subtotals_if_many\":true";
        String having = hint + ",\"having\":[{\"source\":\"amount\",\"agg\":\"AVG\",\"operator\":\"gt\",\"value\":0}]";
        String open = "{\"source\":\"amount\",\"agg\":\"SUM\"}", only = "{\"source\":\"amount\",\"agg\":\"%s\",\"aggs\":[\"%s\"]}";
        String sum = only.formatted("SUM","SUM"), avg = only.formatted("AVG","AVG"), max = only.formatted("MAX","MAX");
        for (var spec : List.of(List.of(open + "," + avg,hint), List.of(avg + "," + sum,hint), List.of(sum,having))) {
            JsonNode facts = pivot(table, axes, "[" + spec.get(0) + "]", spec.get(1)).get("facts");
            assertFalse(facts.isEmpty());
            for (var fact : facts) assertFalse(fact.has("rolled_up"));
        }
        for (var spec : List.of(List.of(avg + "," + max,hint), List.of(max,having),
                List.of(open + "," + only.formatted("SUM","COUNT_DISTINCT"),hint))) {
            var error = assertThrows(IllegalArgumentException.class,
                () -> pivot(table, axes, "[" + spec.get(0) + "]", spec.get(1)));
            assertTrue(error.getMessage().contains("41개, 최대 35"));
        }
    }

    @Test void pivotSubtotalsRecountEachVertexFromSourceRows() throws Exception {
        try (var stmt = db.createStatement()) {
            stmt.execute("INSERT INTO orders VALUES(4,2,10,'a',NULL,0),(5,2,20,'c',NULL,0)");
        }
        var body = json.readTree("""
            {"spec":{"axes":[[{"source":"name"}],[{"source":"idx"}]],
             "values":[{"source":"amount","agg":"COUNT_DISTINCT","aggs":["COUNT_DISTINCT"]}],"subtotals":true}}
            """);
        JsonNode facts = json.valueToTree(TableQuery.pivot(db,orders,body,options)).get("facts");
        // 맨 아래 칸 셋(a/1 · a/4 · c/5) 뒤에 (1,0) 행 합계 → (0,1) 열 합계 → (0,0) 총계
        assertEquals(3 + 2 + 3 + 1, facts.size());
        assertFalse(facts.get(0).has("rolled_up"));
        var row = facts.get(3);
        assertEquals("{\"name\":\"a\"}", row.get("dim_values").toString());
        assertEquals(1, row.at("/values/amount@@COUNT_DISTINCT").asInt());  // 칸 둘을 더하면 2
        assertEquals("[\"idx\"]", row.get("rolled_up").toString());
        var grand = facts.get(facts.size() - 1);
        assertEquals("{}", grand.get("dim_values").toString());
        assertEquals(2, grand.at("/values/amount@@COUNT_DISTINCT").asInt());  // 칸 셋을 더하면 3
        assertEquals("[\"name\",\"idx\"]", grand.get("rolled_up").toString());
        var bad = json.readTree("""
            {"spec":{"axes":[[{"source":"name"}],[{"source":"idx"}]],"values":[{"source":"amount","agg":"SUM"}],"subtotals":1}}
            """);
        assertThrows(IllegalArgumentException.class, () -> TableQuery.pivot(db, orders, bad, options));
    }

    @Test void textFilterListsAreLiteral() throws Exception {
        var rows = run("""
            {"columnFilters":[{"id":"name","value":["zzq"]}],"columnFilterFns":{"name":"contains"}}
            """);
        assertEquals(0, rows.at("/meta/total_count").asInt());
        try (var stmt = db.prepareStatement("UPDATE orders SET name = ? WHERE idx = 1")) {
            stmt.setString(1, "['a∨b']");
            stmt.executeUpdate();
        }
        var literal = run("""
            {"columnFilters":[{"id":"name","value":["a∨b"]}],"columnFilterFns":{"name":"equals"}}
            """);
        assertEquals(1, literal.at("/meta/total_count").asInt());
    }

    @Test void searchWithoutSearchableColumnsFindsNothing() throws Exception {
        var numbers = Table.builder("orders").column("idx","integer").column("amount","integer");
        var emptyList = Table.builder("orders").column("idx","integer").column("name","text").globalSearch();
        for (var table : List.of(numbers.build(), emptyList.build())) {
            JsonNode rows = json.valueToTree(TableQuery.run(db, table, json.readTree("{\"globalFilter\":\"zzz\"}"), new Options()));
            assertEquals(0, rows.at("/meta/total_count").asInt());
        }
    }

    @Test void searchPathsAreCheckedWhenTheTableIsDeclared() {
        for (String path : List.of("nope", "tenant", "customer.name")) {
            var table = Table.builder("orders").column("idx","integer").hidden("tenant","integer").globalSearch(path);
            assertTrue(assertThrows(IllegalArgumentException.class, table::build).getMessage().contains(path));
        }
    }

    @Test void nullInRelationConditionIsRejected() throws Exception {
        var lines = Table.builder("lines").column("idx","integer").column("order_idx","integer").column("sku","text").build();
        var table = Table.builder("orders").column("idx","integer").relation("items",true,lines,"idx","order_idx","sku").build();
        for (String operator : List.of("equals", "notEquals", "greaterThan", "contains", "notContains")) {
            var request = json.readTree("""
                {"columnFilters":[{"id":"items","value":{"groups":[{"conditions":[{"column":"sku","operator":"%s","value":null}]}]}}],
                 "columnFilterFns":{"items":"hasAny"}}
                """.formatted(operator));
            var error = assertThrows(IllegalArgumentException.class, () -> TableQuery.run(db, table, request, new Options()));
            assertTrue(error.getMessage().contains("비교 값이 비어 있다"), error.getMessage());
        }
    }

    @Test void aggregationThroughRelationIsRejected() throws Exception {
        var other = Table.builder("lines").column("idx","integer").column("order_idx","integer").build();
        var table = Table.builder("orders").column("idx","integer").column("name","text")
            .relation("items",true,other,"idx","order_idx","idx").relation("owner",false,other,"idx","idx","idx").build();
        for (String column : List.of("items.idx", "items", "owner.idx", "owner")) {
            for (String grouping : List.of("[\"name\"]", "[]")) {
                var request = json.readTree("{\"grouping\":" + grouping + ",\"aggregation\":{\"" + column + "\":[\"count\"]}}");
                var error = assertThrows(IllegalArgumentException.class, () -> TableQuery.run(db, table, request, new Options()));
                assertEquals("집계할 수 없는 열 — '" + column + "'", error.getMessage());
            }
        }
    }

    @Test void groupPathOnChildColumnIsRejected() throws Exception {
        var items = Table.builder("items").column("idx","integer").column("order_idx","integer").column("sku","text").build();
        var parent = Table.builder("orders").column("idx","integer").column("name","text")
            .relation("items",true,items,"idx","order_idx","sku").build();
        var request = json.readTree("""
            {"grouping":["name","idx"],"groupExpansion":{"path":[{"key":"items.sku","value":"A"}],"offset":0,"limit":10}}
            """);
        var error = assertThrows(IllegalArgumentException.class,
            () -> TableQuery.run(db, parent, request, new Options(LocalDateTime.now(), 20, false, Map.of())));
        assertEquals("groupExpansion.path: 1:N 관계의 열로는 묶을 수 없다", error.getMessage());
    }

    @Test void fuzzyIgnoresWideSpacesInTheCellToo() throws Exception {
        try (var stmt = db.prepareStatement("UPDATE orders SET name = ? WHERE idx = 1")) {
            stmt.setString(1, "하늘\u2003주\u00A0문\uFEFF서");
            stmt.executeUpdate();
        }
        var rows = run("""
            {"columnFilters":[{"id":"name","value":"늘 주문서"}],"columnFilterFns":{"name":"fuzzy"}}
            """);
        assertEquals(1, rows.at("/meta/total_count").asInt());
    }

    @Test void independentRequestLimits() throws Exception {
        var limits = new Options(options.now(), 20, false, options.scope(), options.statements(), 30, 1, 2);
        Request.validate(json.readTree("""
            {"groupExpansion":{"limit":30},"globalFilter":"😀😀","columnFilters":[{"id":"name","value":["a"]}]}
            """), limits, false);
        for (String request : List.of(
                "{\"groupExpansion\":{\"limit\":31}}",
                "{\"pagination\":{\"pageSize\":21}}",
                "{\"globalFilter\":\"😀😀a\"}",
                "{\"virtualColumns\":{\"label\":{\"expr\":\"idx\"}}}",
                "{\"columnFilters\":[{\"id\":\"name\",\"value\":[\"a\",\"b\"]}]}",
                "{\"filterStages\":[{\"columnFilters\":[{\"id\":\"name\",\"value\":\"abc\"}]}]}")) {
            assertThrows(IllegalArgumentException.class, () -> Request.validate(json.readTree(request), limits, false), request);
        }
        var body = json.readTree("""
            {"request":{"columnFilters":[{"id":"name","value":["a","b"]}]},
             "spec":{"axes":[[{"source":"name"}],[{"source":"idx"}]],"values":[{"source":"amount","agg":"SUM"}]}}
            """);
        assertThrows(IllegalArgumentException.class, () -> TableQuery.pivot(db, orders, body, limits));
        assertTrue(options.statements().isEmpty());
    }

    // PostgreSQL 은 이런 글자를 날짜로 바꾸다 500 이었다
    @Test void unreadableDatesAreRejectedBeforeTheDatabase() throws Exception {
        assertThrows(IllegalArgumentException.class, () -> run(
            "{\"columnFilters\":[{\"id\":\"created\",\"value\":\"0000-01-01\"}],\"columnFilterFns\":{\"created\":\"equals\"}}"));
        var body = json.readTree("""
            {"spec":{"axes":[[{"source":"name"}],[{"source":"created"}]],"values":[{"source":"amount","agg":"SUM"}],
             "sort":{"value":"amount","column":{"created":"abc"}}}}
            """);
        assertThrows(IllegalArgumentException.class, () -> TableQuery.pivot(db, orders, body, options));
    }

    @Test void scopeWithoutValueIsRejectedByName() {
        var scope = new HashMap<String,Object>();
        scope.put("tenant", null);
        var none = assertThrows(NullPointerException.class, () -> new Options(LocalDateTime.now(), null, false, null));
        assertTrue(none.getMessage().contains("모든 행"), none.getMessage());
        var error = assertThrows(IllegalArgumentException.class, () -> new Options(LocalDateTime.now(), null, false, scope));
        assertTrue(error.getMessage().contains("tenant"));
    }

    @Test void valuesAreBound() throws Exception {
        var rows = run("""
            {"virtualColumns":{"label":{"expr":"@0@' OR 1=1 {name}","type":"string"},
              "month":{"expr":"EXTRACT('month', DATE_TRUNC('month',created))"},
              "zero":{"expr":"amount / 0"}}}
            """);
        assertEquals("@0@' OR 1=1 a",rows.at("/data/0/label").asText());
        assertTrue(rows.at("/data/0/zero").isNull());
        assertEquals(2,rows.at("/data/0/month").asInt());
        assertTrue(options.statements().stream().noneMatch(sql -> sql.contains("OR 1=1")));
    }

    @Test void unknownKeyIsNamedWithItsPlace() throws Exception {
        for (var entry : Map.of(
                "{\"a.b\":1}", "/ must NOT have additional properties ('a.b')",
                "{\"wher\":1,\"columnFilterFns\":{\"name\":\"nope\"}}", "/ must NOT have additional properties ('wher')",
                "{\"wher\":1,\"pagination\":{\"pageSize\":-1}}", "/ must NOT have additional properties ('wher')",
                "{\"filterStages\":[{\"columnFilters\":[{\"id\":\"name\",\"value\":\"a\",\"op\":1}]}]}",
                "/filterStages/0/columnFilters/0 must NOT have additional properties ('op')").entrySet()) {
            var error = assertThrows(IllegalArgumentException.class, () -> run(entry.getKey()));
            assertEquals("request: 계약(table-request.schema.json)에 맞지 않는다 — " + entry.getValue(), error.getMessage());
        }
    }

    @Test void rejectBeforeSql() {
        for (String invalid : List.of(
            "{\"unknown\":true}", "{\"pagination\":{\"pageSize\":21}}",
            "{\"groupExpansion\":{\"limit\":21}}", "{\"sorting\":[{\"id\":\"idx; DROP TABLE orders\"}]}",
            "{\"virtualColumns\":{\"x\":{\"expr\":\"{tenant}\"}}}",
            "{\"virtualColumns\":{\"x\":{\"expr\":\"idx + 1; SELECT tenant\"}}}",
            "{\"filterStages\":[{\"columnFilters\":[{\"id\":\"idx\",\"value\":1},{\"id\":\"idx\",\"value\":1}]}]}",
            "{\"globalFilter\":\"" + "a".repeat(1001) + "\"}"))
            assertThrows(IllegalArgumentException.class, () -> run(invalid),invalid);
        assertTrue(options.statements().isEmpty());
        assertThrows(IllegalArgumentException.class, () -> Table.builder("orders; --"));
        assertThrows(IllegalArgumentException.class, () -> Table.builder("parent").column("idx","integer")
            .relation("orders",true,orders,"idx","tenant","tenant").build());
    }
}
