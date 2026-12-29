package io.kokotable.server.pivot;

import java.sql.SQLException;
import java.util.List;
import java.util.Map;

/**
 * 원본 열과 변환별로 이번 쪽의 고유 값에 붙일 표시 속성을 읽는다.
 * 키는 rawValues의 값(null 포함), 속성 값은 문자열, 수, 참거짓 또는 null이다.
 * 별도 조회에는 표의 권한 조건이 자동 적용되지 않으므로 앱이 허용한 속성만 돌려준다.
 */
@FunctionalInterface
public interface DimensionAttributesLoader {
    Map<?, ? extends Map<String, ?>> load(String source, String transform, List<Object> rawValues) throws SQLException;
}
