import type { GroupAggregation } from "../src/index.js";

export const p90: GroupAggregation = {
  id: "p90",
  applies: (type) => type === "integer" || type === "number",
  compute(values) {
    const numbers = values.filter((value): value is number => typeof value === "number").sort((a, b) => a - b);
    return numbers[Math.floor(numbers.length * 0.9)] ?? null;
  },
};
