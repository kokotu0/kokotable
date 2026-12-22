"""주문 표에서 사용할 그룹 집계."""

from koko_table_server import GroupAggregation


def percentile90(values):
    numbers = sorted(value for value in values if value is not None)
    return numbers[len(numbers) * 9 // 10] if numbers else None


p90 = GroupAggregation(id="p90", types={"number"}, compute=percentile90)
