package io.kokotable.server.query;

import com.fasterxml.jackson.databind.JsonNode;
import io.kokotable.server.Options;
import io.kokotable.server.Errors;
import io.kokotable.server.Table;
import io.kokotable.server.Table.Relation;

import java.math.BigDecimal;
import java.sql.*;
import java.time.LocalDateTime;
import java.util.*;
import java.util.regex.Pattern;

public final class Scope {
    public record Field(String sql, String type, Relation relation, Relation child) {}

    private final Connection db;
    private final Options options;
    public final boolean pg;
    public final LocalDateTime now;
    public final Table table;
    final Map<String,Field> virtuals = new LinkedHashMap<>();
    private final Set<Relation> joins = new LinkedHashSet<>();
    // 서버가 거는 조건(권한 범위 · 삭제 제외)과 요청이 거는 조건(열 · 전체 · 단계 필터, 펼친 그룹)을 나눠 둔다
    private final List<String> serverConditions = new ArrayList<>();
    private final List<String> conditions = new ArrayList<>();
    private final List<Object> parameters = new ArrayList<>();
    /** 요청이 globalFilterFields 를 보냈을 때 전역 검색이 실제로 본 칸 — 응답 meta.globalFilterFields. */
    public List<String> globalFilterFields;
    private static final Pattern PARAM = Pattern.compile("@(\\d+)@");

    public IllegalArgumentException invalidPath(String detail) {
        return new IllegalArgumentException(table.name() + ": 해석할 수 없는 컬럼 경로 — " + detail);
    }

    public Scope(Connection db, Table table, Options options) throws SQLException {
        this.db = db;
        this.table = table;
        this.options = options;
        now = options.now();
        pg = switch (db.getMetaData().getDatabaseProductName()) {
            case "PostgreSQL" -> true;
            case "SQLite" -> false;
            default -> throw new IllegalArgumentException("SQLite 또는 PostgreSQL 연결이 필요합니다");
        };
        options.scope().forEach((name,value) -> {
            table.requirePhysical(name);
            serverWhere(ref("t",name) + " = " + bind(value));
        });
        if (!options.loadDeleted() && table.softDelete() != null)
            serverWhere(ref("t",table.softDelete()) + " = FALSE");
    }

    public static String quote(String key) { return "\"" + key.replace("\"", "\"\"") + "\""; }
    public static String ref(String alias, String key) { return quote(alias) + "." + quote(key); }

    public void authorize(String path, String origin) {
        if (path == null || path.isEmpty()) throw new IllegalArgumentException(origin + ": 컬럼 경로가 비어 있다");
        String[] p = path.split("\\.", -1);
        Relation r = table.relations().get(p[0]);
        if (p.length == 1 && (r != null || table.exposed(path) || virtuals.containsKey(path))) return;
        if (p.length >= 2 && r != null && r.columns().contains(p[1])) {
            if (p.length == 2 && r.table().exposed(p[1])) return;
            Relation nested = r.table().relations().get(p[1]);
            if (p.length == 3 && nested != null && nested.columns().contains(p[2]) && nested.table().exposed(p[2])) return;
        }
        throw Errors.denied(origin,path);
    }

    public Field column(Table source, String alias, String name) {
        var c = source.columns().get(name);
        String sql = ref(alias,name);
        if (c.expression() != null) {
            sql = Expression.number(this, c.expression(), false, key -> {
                source.requirePhysical(key);
                return column(source,alias,key);
            });
        } else if (!pg && c.type().equals("datetime")) {
            // SQLAlchemy가 붙이는 0 마이크로초를 지워 초 단위 필터 경계와 맞춘다.
            sql = "replace(" + sql + ", '.000000', '')";
        }
        return new Field(sql,c.type(),null,null);
    }

    public Field field(String path) { return field(path,"columnFilters"); }
    public Field field(String path, String origin) {
        authorize(path, origin);
        String[] p = path.split("\\.");
        Relation r = table.relations().get(p[0]);
        if (p.length == 1) {
            if (r != null) return new Field(null,null,r,null);
            if (virtuals.containsKey(path)) return virtuals.get(path);
            return column(table,"t",path);
        }
        if (!r.many()) {
            joins.add(r);
            return column(r.table(),"j_" + r.name(),p[1]);
        }
        String alias = "c_" + r.name();
        if (p.length == 2) {
            var f = column(r.table(),alias,p[1]);
            return new Field(f.sql,f.type,null,r);
        }
        var target = r.table().relations().get(p[1]);
        var f = column(target.table(),"n",p[2]);
        return new Field("(SELECT " + f.sql + " FROM " + quote(target.table().name()) + " n WHERE "
            + ref("n",target.remoteKey()) + " = " + ref(alias,target.localKey()) + ")", f.type,null,r);
    }

    public Map<String,Field> virtuals() { return Collections.unmodifiableMap(virtuals); }

    public void virtualColumns(JsonNode definitions) {
        definitions.fields().forEachRemaining(entry -> {
            String name = entry.getKey();
            JsonNode def = entry.getValue();
            if (name.isBlank() || name.contains(".") || table.columns().containsKey(name) || table.relations().containsKey(name))
                throw new IllegalArgumentException("virtualColumns: '" + name + "': 표의 열 이름과 겹친다");
            virtuals.put(name,Expression.virtual(this,name,def.path("expr").asText(),def.path("type").asText("number")));
        });
    }

    public String wrap(Field f, String condition) {
        return f.child == null ? condition : exists(f.child,condition);
    }

    public String live(Relation r, String alias) {
        return r.many() && !options.loadDeleted() && r.table().softDelete() != null
            ? " AND " + ref(alias,r.table().softDelete()) + " = FALSE" : "";
    }

    public String exists(Relation r,String condition) {
        String alias = "c_" + r.name();
        return "EXISTS (SELECT 1 FROM " + quote(r.table().name()) + " AS " + quote(alias) + " WHERE "
            + ref(alias,r.remoteKey()) + " = " + ref("t",r.localKey()) + live(r,alias)
            + (condition == null ? "" : " AND (" + condition + ")") + ")";
    }

    public void where(String condition) { conditions.add("(" + condition + ")"); }

    /** 응답 meta — 요청이 globalFilterFields 를 보냈으면 실제로 본 칸을 함께 싣는다. */
    public Map<String,Object> meta(Object total) {
        Map<String,Object> meta = new LinkedHashMap<>();
        meta.put("total_count", total);
        meta.put("failed_count", 0);
        meta.put("success_count", 0);
        if (globalFilterFields != null) meta.put("globalFilterFields", globalFilterFields);
        return meta;
    }
    private void serverWhere(String condition) { serverConditions.add("(" + condition + ")"); }

    public String base(String projection) {
        StringBuilder sql = new StringBuilder("SELECT ").append(projection).append(" FROM ").append(quote(table.name())).append(" t");
        for (var r : joins) {
            String alias = "j_" + r.name();
            sql.append(" LEFT JOIN ").append(quote(r.table().name())).append(" AS ").append(quote(alias))
                .append(" ON ").append(ref(alias,r.remoteKey())).append(" = ").append(ref("t",r.localKey()));
        }
        List<String> where = new ArrayList<>(serverConditions);
        where.addAll(conditions);
        if (!where.isEmpty()) sql.append(" WHERE ").append(String.join(" AND ",where));
        return sql.toString();
    }

    public List<Map<String,Object>> select(String projection,String suffix) throws SQLException {
        return query(base(projection) + " " + suffix);
    }

    // 같은 식을 SELECT와 WHERE에서 다시 쓰므로 완성한 SQL에 나타난 순서대로 바인딩한다.
    public String bind(Object value) {
        parameters.add(value);
        return "@" + (parameters.size() - 1) + "@";
    }

    public List<Map<String,Object>> query(String sql) throws SQLException {
        List<Object> values = new ArrayList<>();
        String prepared = PARAM.matcher(sql).replaceAll(m -> {
            values.add(parameters.get(Integer.parseInt(m.group(1))));
            return "?";
        });
        if (options.statements() != null) options.statements().add(prepared);
        try (PreparedStatement stmt = db.prepareStatement(prepared)) {
            for (int i = 0; i < values.size(); i++) stmt.setObject(i+1,values.get(i));
            try (ResultSet rows = stmt.executeQuery()) {
                var meta = rows.getMetaData();
                var result = new ArrayList<Map<String,Object>>();
                while (rows.next()) {
                    var row = new LinkedHashMap<String,Object>();
                    for (int i = 1; i <= meta.getColumnCount(); i++) row.put(meta.getColumnLabel(i),rows.getObject(i));
                    result.add(row);
                }
                return result;
            }
        }
    }

    // PostgreSQL은 정수 평균을 NUMERIC으로 준다. 공통 실수 계약은 이 평균에만 적용한다.
    public static Object average(Object raw, String type) {
        if (!"integer".equals(type) || !(raw instanceof BigDecimal decimal)) return raw;
        if (decimal.stripTrailingZeros().scale() <= 0) return raw;
        double value = decimal.doubleValue();
        // 실수 간격이 1전 이상인 큰 금액이나 소수부가 사라지는 값은 원래 정밀도를 지킨다.
        return Math.ulp(value) >= 0.01 || Math.rint(value) == value ? raw : value;
    }

    public static Object convert(Object value, String type) {
        if (value == null) return null;
        return switch (type) {
            case "boolean" -> value instanceof Boolean b ? b : ((Number)value).intValue() != 0;
            case "datetime" -> value.toString().replace(' ','T').replaceFirst("\\.0+$","");
            case "date" -> value.toString().substring(0,10);
            case "number", "integer" -> value instanceof Number ? value : Double.valueOf(value.toString());
            default -> value.toString();
        };
    }
}
