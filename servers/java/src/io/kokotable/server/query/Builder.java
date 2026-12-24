package io.kokotable.server.query;

import com.fasterxml.jackson.databind.JsonNode;
import io.kokotable.server.Table;
import io.kokotable.server.Options;
import io.kokotable.server.query.filters.Column;
import io.kokotable.server.query.grouping.Group;
import java.sql.Connection;
import java.sql.SQLException;

public final class Builder {
    private Builder() {}

    public static Scope prepare(Connection db, Table table, JsonNode request, Options options, boolean pivot) throws SQLException {
        Scope s = new Scope(db,table,options);
        s.virtualColumns(request.path("virtualColumns"));
        if (!pivot) request.path("aggregation").fieldNames().forEachRemaining(key -> {
            if (Group.SKIPPED.contains(key)) return;
            s.authorize(key,"aggregation");
            // 빼고 답하면 합계가 없는 까닭을 알 수 없다 — 관계를 지나는 집계는 아직 하지 않는다
            if (key.contains(".") || table.relations().containsKey(key))
                throw new IllegalArgumentException("집계할 수 없는 열 — '" + key + "'");
        });
        Column.apply(s, request);
        return s;
    }

    public static Object run(Connection db, Table table, JsonNode request, Options options) throws SQLException {
        Scope s = prepare(db,table,request,options,false);
        if (!request.path("grouping").isEmpty()) return Group.run(s,request);
        // 모르는 척하면 그룹 하나를 물은 자리에 모든 행이 나간다
        if (!request.path("groupExpansion").path("path").isEmpty())
            throw new IllegalArgumentException("groupExpansion.path: 묶지 않은 요청에는 펼칠 그룹이 없다");
        return Pagination.run(s,request,false);
    }
}
