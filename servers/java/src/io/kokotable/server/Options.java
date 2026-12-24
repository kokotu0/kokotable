package io.kokotable.server;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Objects;

public record Options(LocalDateTime now, Integer maxPageSize, boolean loadDeleted,
                      Map<String,Object> scope, List<String> statements,
                      Integer maxGroupExpansionLimit, int maxInList, int maxTextLength) {
    public Options {
        Objects.requireNonNull(now);
        Objects.requireNonNull(scope, "scope 가 null 이다. 조건을 만드는 함수를 확인한다. 모든 행을 보여 줄 때는 Map.of() 를 적는다");
        // 값이 없는 범위는 조회하기 전에 거절한다. `= NULL` 은 0건이고 `IS NULL` 은 주인 없는 행을 내준다
        scope.forEach((name, value) -> {
            if (value == null) throw new IllegalArgumentException("scope 의 '" + name + "' 값이 null 이다");
        });
        scope = Map.copyOf(scope);
        if (maxPageSize != null && maxPageSize < 0) throw new IllegalArgumentException("잘못된 쪽 크기");
        if ((maxGroupExpansionLimit != null && maxGroupExpansionLimit < 0) || maxInList < 0 || maxTextLength < 0)
            throw new IllegalArgumentException("요청 상한은 0 이상이어야 한다");
    }

    public Options(LocalDateTime now, Integer maxPageSize, boolean loadDeleted,
                   Map<String,Object> scope, List<String> statements) {
        this(now, maxPageSize, loadDeleted, scope, statements, null, 10_000, 1_000);
    }

    public Options(LocalDateTime now, Integer maxPageSize, boolean loadDeleted, Map<String,Object> scope) {
        this(now, maxPageSize, loadDeleted, scope, null);
    }

    public Options() {
        this(LocalDateTime.now(), null, false, Map.of());
    }
}
