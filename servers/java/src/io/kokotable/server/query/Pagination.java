package io.kokotable.server.query;

import com.fasterxml.jackson.databind.JsonNode;
import java.sql.SQLException;
import io.kokotable.server.Serialize;
import java.util.*;

public final class Pagination {
    public static Object run(Scope s,JsonNode request,boolean leaf) throws SQLException {
        String suffix = Sorting.order(s,request.path("sorting"));
        var expansion = request.path("groupExpansion");
        var page = request.path("pagination");
        long size = leaf ? expansion.path("limit").asLong(250) : page.path("pageSize").asLong(10);
        long offset = leaf ? expansion.path("offset").asLong() : page.path("pageIndex").asLong() * size;
        if (leaf || size < 999999) suffix += " LIMIT " + s.bind(size) + " OFFSET " + s.bind(offset);
        Object count = s.select("COUNT(*) AS n","").get(0).get("n");
        var projection = Serialize.root(s);
        var data = projection.materialize(s.select(projection.sql(),suffix));
        Map<String,Object> result = new LinkedHashMap<>();
        result.put("success",true);
        result.put("message","Success");
        result.put("meta",s.meta(count));
        result.put("data",data);
        result.put("groups",null);
        return result;
    }
}
