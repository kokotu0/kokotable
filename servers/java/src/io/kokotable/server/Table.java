package io.kokotable.server;

import java.util.*;
import java.util.function.Function;
import java.util.function.Predicate;

public final class Table {
    public record Column(String type, boolean hidden, String expression) {}
    public record Relation(String name, boolean many, Table table, String localKey,
                           String remoteKey, List<String> columns, boolean filterOnly) {
        public Relation(String name, boolean many, Table table, String localKey,
                        String remoteKey, List<String> columns) {
            this(name, many, table, localKey, remoteKey, columns, false);
        }
    }
    public record Aggregation(Predicate<String> applies, Function<List<Object>,Object> compute) {}

    private final String name, primaryKey, softDelete;
    private final Map<String, Column> columns;
    private final Map<String, Relation> relations;
    private final Map<String, Aggregation> aggregations;
    private final List<String> globalSearch;

    private Table(Builder b) {
        name = b.name;
        primaryKey = b.primaryKey;
        softDelete = b.softDelete;
        columns = Collections.unmodifiableMap(new LinkedHashMap<>(b.columns));
        relations = Map.copyOf(b.relations);
        aggregations = Map.copyOf(b.aggregations);
        globalSearch = b.search != null ? b.search : columns.keySet().stream()
            .filter(k -> exposed(k) && Set.of("text","enum").contains(columns.get(k).type())).toList();
        requirePhysical(primaryKey);
        if (softDelete != null) requirePhysical(softDelete);
        for (Relation r : relations.values()) {
            requirePhysical(r.localKey);
            r.table.requirePhysical(r.remoteKey);
            for (String key : r.columns) {
                Relation nested = r.table.relations.get(key);
                if (!r.table.exposed(key) && !(r.many && nested != null && !nested.many))
                    throw new IllegalArgumentException("열 수 없는 관계 열 " + key);
            }
        }
        // 연 경로 밖의 칸을 전역 검색이 훑으면 검색어가 숨긴 열의 값을 캐는 통로가 된다
        for (String path : globalSearch)
            if (!allows(path) || relations.containsKey(path))
                throw new IllegalArgumentException("globalSearch 가 연 경로 밖이다 " + path);
    }

    public String name() { return name; }
    public String primaryKey() { return primaryKey; }
    public String softDelete() { return softDelete; }
    public Map<String,Column> columns() { return columns; }
    public Map<String,Relation> relations() { return relations; }
    public Map<String,Aggregation> aggregations() { return aggregations; }
    public List<String> globalSearch() { return globalSearch; }
    /** 요청이 이름 댈 수 있는 경로인가 — 드러낸 열 · 관계, 관계에 적은 열. */
    public boolean allows(String path) {
        String[] p = path.split("\\.", -1);
        Relation r = relations.get(p[0]);
        if (p.length == 1) return r != null || exposed(path);
        if (r == null || !r.columns().contains(p[1])) return false;
        if (p.length == 2) return r.table().exposed(p[1]);
        Relation nested = r.table().relations().get(p[1]);
        return p.length == 3 && nested != null && nested.columns().contains(p[2]) && nested.table().exposed(p[2]);
    }
    public boolean exposed(String key) { return columns.containsKey(key) && !columns.get(key).hidden; }

    public void requirePhysical(String key) {
        if (!columns.containsKey(key) || columns.get(key).expression != null)
            throw new IllegalArgumentException("실제 열이 필요합니다 " + key);
    }

    public static Builder builder(String name) { return new Builder(name); }

    public static final class Builder {
        private final String name;
        private String primaryKey = "idx", softDelete;
        private final Map<String,Column> columns = new LinkedHashMap<>();
        private final Map<String,Relation> relations = new LinkedHashMap<>();
        private final Map<String,Aggregation> aggregations = new LinkedHashMap<>();
        private List<String> search;

        private Builder(String name) { this.name = identifier(name); }
        private static String identifier(String key) {
            if (!key.matches("[A-Za-z_][A-Za-z_0-9]*")) throw new IllegalArgumentException("잘못된 이름 " + key);
            return key;
        }
        private String unique(String key) {
            if (columns.containsKey(key) || relations.containsKey(key)) throw new IllegalArgumentException("겹치는 열 " + key);
            return identifier(key);
        }
        private Builder add(String key, String type, boolean hidden, String expr) {
            if (!Set.of("text","enum","integer","number","date","datetime","boolean").contains(type))
                throw new IllegalArgumentException("잘못된 열 종류 " + type);
            columns.put(unique(key), new Column(type, hidden, expr));
            return this;
        }
        public Builder column(String key, String type) { return add(key,type,false,null); }
        public Builder hidden(String key, String type) { return add(key,type,true,null); }
        public Builder computed(String key, String type, String expr) { return add(key,type,false,Objects.requireNonNull(expr)); }
        public Builder primaryKey(String key) { primaryKey = key; return this; }
        public Builder softDelete(String key) { softDelete = key; return this; }
        public Builder globalSearch(String... paths) { search = List.of(paths); return this; }

        public Builder relation(String key, boolean many, Table table, String local, String remote, String... fields) {
            relations.put(unique(key), new Relation(key,many,table,local,remote,List.of(fields)));
            return this;
        }

        /** 부모를 거를 때만 쓰는 1:N 관계는 응답 행마다 자식 목록을 조회하지 않는다. */
        public Builder filterRelation(String key, Table table, String local, String remote, String... fields) {
            relations.put(unique(key), new Relation(key, true, table, local, remote, List.of(fields), true));
            return this;
        }

        public Builder aggregation(String id, Predicate<String> applies, Function<List<Object>,Object> compute) {
            if (Set.of("count","sum","min","max","avg","count_distinct","count_true").contains(id)
                || aggregations.putIfAbsent(identifier(id), new Aggregation(applies,compute)) != null)
                throw new IllegalArgumentException("겹치는 집계 " + id);
            return this;
        }
        public Table build() { return new Table(this); }
    }
}
