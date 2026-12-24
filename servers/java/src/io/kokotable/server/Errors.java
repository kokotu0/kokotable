package io.kokotable.server;

public final class Errors {
    private Errors() {}

    // 숨긴 열의 존재를 드러내지 않도록 없는 열과 같은 오류로 답한다.
    public static IllegalArgumentException denied(String origin, String path) {
        String shown = path.length() > 80 ? path.substring(0,77) + "..." : path;
        return new IllegalArgumentException(origin + ": 허용되지 않은 컬럼 경로 — '" + shown + "'");
    }

    static IllegalArgumentException contract(String message) {
        return new IllegalArgumentException("request: 계약(table-request.schema.json)에 맞지 않는다 — " + message);
    }
}
