package io.kokotable.server;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.networknt.schema.*;
import java.util.Objects;
import java.util.StringJoiner;

final class Request {
    private static final JsonSchema CONTRACT = JsonSchemaFactory.getInstance(SpecVersion.VersionFlag.V202012)
        .getSchema(Objects.requireNonNull(Request.class.getResourceAsStream("/table-request.schema.json")));

    static JsonNode validate(JsonNode request, Options options, boolean pivot) {
        if (request == null) throw new IllegalArgumentException("request: 요청이 없습니다");
        var errors = CONTRACT.validate(request);
        if (!errors.isEmpty()) {
            // 검사기의 문구는 다른 세 서버와 다르다
            for (var error : errors) {
                if (!"additionalProperties".equals(error.getType())) continue;
                var where = error.getInstanceLocation();
                var path = new StringJoiner("/", "/", "");
                for (int i = 0; i < where.getNameCount(); i++) path.add(where.getName(i));
                throw Errors.contract(path + " must NOT have additional properties ('" + error.getProperty() + "')");
            }
            for (var error : errors) {
                String path = error.getInstanceLocation().toString();
                if (path.startsWith("$.columnFilterFns") || path.equals("$.globalfilterFns")
                        || (path.startsWith("$.filterStages[") && path.contains("].columnFilterFns"))) {
                    throw new IllegalArgumentException("지원하지 않는 필터 연산자입니다");
                }
            }
            checkNumbers(request.path("pagination"), "pagination", "pageIndex", "pageSize");
            checkSorting(request.path("sorting"));
            if (!request.path("groupExpansion").isNull())
                checkNumbers(request.path("groupExpansion"), "groupExpansion", "offset", "limit");
            throw Errors.contract(errors.iterator().next().getMessage());
        }
        return Limits.check(request,options,pivot);
    }

    private static void checkSorting(JsonNode sorting) {
        if (sorting.isMissingNode()) return;
        if (!sorting.isArray()) throw Errors.contract("/sorting must be array");
        int index = 0;
        for (var item : sorting) {
            String path = "/sorting/" + index++;
            if (!item.isObject()) throw Errors.contract(path + " must be object");
            if (!item.path("id").isTextual()) throw Errors.contract(path + "/id must be string");
            if (item.has("desc") && !item.get("desc").isBoolean())
                throw Errors.contract(path + "/desc must be boolean");
            if (item.hasNonNull("key") && !item.get("key").isTextual())
                throw Errors.contract(path + "/key must be string or null");
        }
    }

    private static void checkNumbers(JsonNode object, String path, String... fields) {
        if (object.isMissingNode()) return;
        if (!object.isObject()) throw Errors.contract("/" + path + " must be object");
        for (String field : fields) {
            var value = object.path(field);
            if (value.isMissingNode()) continue;
            String location = "/" + path + "/" + field;
            if (!value.isNumber() || !Double.isFinite(value.asDouble()) || value.decimalValue().stripTrailingZeros().scale() > 0)
                throw Errors.contract(location + " must be integer");
            if (value.decimalValue().signum() < 0) throw Errors.contract(location + " must be >= 0");
        }
    }

    static JsonNode pivotSource(JsonNode body, Options options) {
        if (body == null || !body.isObject()) throw new IllegalArgumentException("spec: 피벗 스펙이 올바르지 않습니다");
        Limits.pivot(body.path("spec"));
        JsonNode request = body.get("request");
        if (request == null || request.isNull()) request = JsonNodeFactory.instance.objectNode();
        return validate(request, options, true);
    }
}
