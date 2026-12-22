package koko.examples;

import java.util.Comparator;
import java.util.List;

public final class P90 {
    public static boolean applies(String type) {
        return type.equals("integer") || type.equals("number");
    }

    public static Object compute(List<Object> values) {
        var numbers = values.stream().filter(Number.class::isInstance).map(Number.class::cast)
                .sorted(Comparator.comparingDouble(Number::doubleValue)).toList();
        return numbers.isEmpty() ? null : numbers.get((int) (numbers.size() * 0.9));
    }
}
