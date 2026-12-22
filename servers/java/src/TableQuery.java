package koko;

import com.fasterxml.jackson.databind.JsonNode;
import koko.query.Builder;
import java.sql.Connection;
import java.sql.SQLException;

public final class TableQuery {
    private TableQuery() {}

    public static Object run(Connection db, Table table, JsonNode request, Options options) throws SQLException {
        return Builder.run(db,table,Request.validate(request,options,false),options);
    }

    public static Object pivot(Connection db, Table table, JsonNode body, Options options) throws SQLException {
        JsonNode request = Request.pivotSource(body, options);
        return koko.pivot.Builder.run(Builder.prepare(db,table,request,options,true),body.path("spec"));
    }
}
