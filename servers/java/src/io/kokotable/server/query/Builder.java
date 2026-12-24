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
            if (!Group.SKIPPED.contains(key)) s.authorize(key,"aggregation");
        });
        Column.apply(s, request);
        return s;
    }

    public static Object run(Connection db, Table table, JsonNode request, Options options) throws SQLException {
        Scope s = prepare(db,table,request,options,false);
        return request.path("grouping").isEmpty() ? Pagination.run(s,request,false) : Group.run(s,request);
    }
}
