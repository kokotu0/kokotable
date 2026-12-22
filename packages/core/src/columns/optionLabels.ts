import type { OptionLabelKey, SelectOption } from "../types/column";

/** 코어가 열 정의에 써넣는 선택지 문구 — 렌더러 문구 꾸러미(`KokoProvider labels`)가 덮어쓴다 */
export type OptionLabels = Record<OptionLabelKey, string>;

/** 선택지 문구의 기본값 — 참거짓 열의 '참' · '거짓' 과 선택지 앞 '전체' 항목. Provider `labels` 가 그릴 때 덮어쓴다 */
export const DEFAULT_OPTION_LABELS: OptionLabels = {
  booleanTrue: "참",
  booleanFalse: "거짓",
  allOption: "전체",
};

/**
 * `labelKey` 가 붙은 선택지의 라벨을 주어진 문구로 바꾼다. 바꿀 것이 없으면 같은 배열을 돌려준다.
 *
 * 열 정의는 Provider 밖(모듈 첫 줄)에서 만들어지므로 정의에는 기본 문구를 쓰고, 그릴 때 이것으로 바꾼다.
 *
 * @param options - 센티널 표시 문구를 바꿀 선택지 배열.
 * @param labels - 표시 문구를 재정의하는 라벨 묶음.
 */
export function localizeOptions<A extends readonly SelectOption[] | undefined>(
  options: A,
  labels: Partial<OptionLabels> | undefined,
): A {
  if (!options || !labels) return options;
  let changed = false;
  const next = options.map((option) => {
    const label = option.labelKey ? labels[option.labelKey] : undefined;
    if (label === undefined || label === option.label) return option;
    changed = true;
    return { ...option, label };
  });
  return (changed ? next : options) as A;
}
