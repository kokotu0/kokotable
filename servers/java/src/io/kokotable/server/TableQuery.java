package io.kokotable.server;

import com.fasterxml.jackson.databind.JsonNode;
import io.kokotable.server.pivot.Builder.DimensionAttributesLoader;
import io.kokotable.server.query.Builder;
import java.sql.Connection;
import java.sql.SQLException;

public final class TableQuery {
    private TableQuery() {}

    public static Object run(Connection db, Table table, JsonNode request, Options options) throws SQLException {
        return Builder.run(db,table,Request.validate(request,options,false),options);
    }

    public static Object pivot(Connection db, Table table, JsonNode body, Options options) throws SQLException {
        return pivot(db, table, body, options, null);
    }

    /** 집계가 끝난 뒤 앱이 허용한 표시 속성을 차원 값에 붙인다. */
    public static Object pivot(Connection db, Table table, JsonNode body, Options options,
            DimensionAttributesLoader loader) throws SQLException {
        JsonNode request = Request.pivotSource(body, options);
        return io.kokotable.server.pivot.Builder.run(Builder.prepare(db,table,request,options,true),body.path("spec"),loader);
    }
}
