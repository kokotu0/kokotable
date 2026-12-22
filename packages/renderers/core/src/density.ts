/** 행 밀도 단계 — 프리셋의 `density` 값이 그대로 들어온다 */
export type DensityLevel = "compact" | "comfortable" | "spacious";

/**
 * 밀도를 숫자로 직접 정한다 — 렌더러가 자기 모양의 기본 간격을 줄 때 쓴다. 주지 않은 값은 단계를 정하지 않았을 때와 같다.
 * 칸 여백은 8px 단위, 필터 구역 안쪽 여백은 8px 단위 수 또는 CSS 문자열.
 */
export interface DensityValues {
  /** 표 크기. 기본 small */
  size?: "small" | "medium";
  /** 본문 칸 좌우 여백(8px 단위) */
  cellPx?: number;
  /** 본문 칸 위아래 여백(8px 단위) */
  cellPy?: number;
  /** 필터 칸 사이 */
  filterGap?: number;
  /** 필터 구역 안쪽 여백 — 수(8px 단위) 또는 CSS 문자열(`"12px 4px"`) */
  filterPadding?: number | string;
  /** 툴바 항목 사이 */
  toolbarGap?: number;
  /** 툴바가 접힐 때 줄 사이 */
  toolbarRowGap?: number;
  /** 쪽 넘김 줄 위아래 */
  paginationPy?: number;
}

/** 행 밀도 — 단계 이름 또는 숫자 묶음 */
export type Density = DensityLevel | DensityValues;

/** 밀도를 해석한 본문 셀 치수 — MUI 표 `size` 와 셀 세로·가로 여백(theme spacing 단위)이다. `resolveDensity` 가 돌려준다. */
export interface DensitySpec {
  /** MUI 표에 적용할 small·medium 크기. */
  size: "small" | "medium";
  /** 본문 셀 세로 여백(theme spacing 단위). undefined 면 MUI 기본 */
  cellPy?: number;
  /** 밀도에 따라 덮어쓸 셀 좌우 여백(theme spacing 단위). */
  cellPx?: number;
}

/**
 * `density` 가 있으면 그것을, 없으면 `dense` 를 본다.
 * compact = small + 여백 축소, comfortable = small, spacious = medium.
 *
 * @param dense - density가 없을 때 small 크기를 사용할지 여부.
 */
export function resolveDensity(density: Density | undefined, dense: boolean): DensitySpec {
  if (typeof density === "object") return { size: density.size ?? "small", cellPy: density.cellPy, cellPx: density.cellPx };
  // 여백을 sx 로 명시한다 — MUI 의 size 만으로는 테마가 TableCell 패딩을 덮어쓰면(앱 테마·스토리북 프리뷰)
  // compact/comfortable/spacious 가 전부 같아 보인다(실측).
  switch (density) {
    case "compact": return { size: "small", cellPy: 0.25, cellPx: 1 };
    case "comfortable": return { size: "small", cellPy: 0.75, cellPx: 1.5 };
    case "spacious": return { size: "medium", cellPy: 1.5, cellPx: 2 };
    default: return dense ? { size: "small", cellPy: 0.75, cellPx: 1.5 } : { size: "medium", cellPy: 1.5, cellPx: 2 };
  }
}

/** 표 밖(필터 구역·툴바·페이지네이션)의 간격 — 모두 theme spacing 단위 */
export interface SurroundDensitySpec {
  /** 필터 칸 사이, 필터 칸들과 검색 바 사이 */
  filterGap: number;
  /** 필터 구역 틀(`filter` 자리의 `Paper`) 안쪽 여백 — 수 또는 CSS 문자열 */
  filterPadding: number | string;
  /** 툴바 줄의 항목 사이(가로) */
  toolbarGap: number;
  /** 툴바 줄이 넘쳐 접힐 때 줄 사이(세로) */
  toolbarRowGap: number;
  /** 페이지네이션 줄 위아래 */
  paginationPy: number;
}

/**
 * 밀도가 표 밖(필터 · 툴바 · 페이지네이션)까지 정하는 간격. 밀도가 없거나 spacious 면 내장 간격 그대로라,
 * 밀도를 주지 않은 화면은 모양이 바뀌지 않는다.
 */
export function resolveSurroundDensity(density: Density | undefined): SurroundDensitySpec {
  if (typeof density === "object") {
    const { size: _size, cellPx: _px, cellPy: _py, ...surround } = density;
    return { ...resolveSurroundDensity(undefined), ...surround };
  }
  switch (density) {
    case "compact": return { filterGap: 1, filterPadding: 1, toolbarGap: 1, toolbarRowGap: 0.5, paginationPy: 0.5 };
    case "comfortable": return { filterGap: 1.5, filterPadding: 1.5, toolbarGap: 1.5, toolbarRowGap: 0.75, paginationPy: 0.75 };
    default: return { filterGap: 2, filterPadding: 2, toolbarGap: 2, toolbarRowGap: 1, paginationPy: 1 };
  }
}
