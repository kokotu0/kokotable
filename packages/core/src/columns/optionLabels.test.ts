// 코어가 열 정의에 써넣는 선택지 문구("참"·"거짓"·"전체") — 정의에는 기본 문구, 그릴 때 문구 꾸러미로 바꾼다
import { describe, expect, it } from "vitest";
import { defineColumns } from "./defineColumns";
import { selectOptionsOf } from "./read";
import { DEFAULT_OPTION_LABELS, localizeOptions } from "./optionLabels";
import { ALL_FILTER_VALUE } from "../filters/list";

type Row = { done: boolean; status: string };

describe("선택지 문구 자리 (labelKey)", () => {
  it("불리언 열의 참·거짓과 '전체' 항목은 기본 한국어 문구와 자리를 함께 쓴다", () => {
    const flag = defineColumns<Row>([{ type: "boolean", key: "done", header: "완료" }])[0]!;
    expect(selectOptionsOf(flag)).toEqual([
      { label: "전체", value: ALL_FILTER_VALUE, labelKey: "allOption" },
      { label: "참", value: "true", labelKey: "booleanTrue" },
      { label: "거짓", value: "false", labelKey: "booleanFalse" },
    ]);
    const status = defineColumns<Row>([{ type: "text", key: "status", header: "상태", options: [{ label: "대기", value: "wait" }] }])[0]!;
    expect(selectOptionsOf(status)?.[0]).toEqual({ label: "전체", value: ALL_FILTER_VALUE, labelKey: "allOption" });
    expect(DEFAULT_OPTION_LABELS).toEqual({ booleanTrue: "참", booleanFalse: "거짓", allOption: "전체" });
  });

  it("localizeOptions 는 자리가 있는 선택지만 바꾸고, 바꿀 것이 없으면 같은 배열을 돌려준다", () => {
    const options = [
      { label: "전체", value: ALL_FILTER_VALUE, labelKey: "allOption" as const },
      { label: "대기", value: "wait" },
    ];
    expect(localizeOptions(options, { allOption: "All" })).toEqual([
      { label: "All", value: ALL_FILTER_VALUE, labelKey: "allOption" },
      { label: "대기", value: "wait" },
    ]);
    expect(localizeOptions(options, undefined)).toBe(options);
    expect(localizeOptions(options, { booleanTrue: "True" })).toBe(options);
    expect(localizeOptions(undefined, { allOption: "All" })).toBeUndefined();
  });
});
