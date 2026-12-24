/** 백엔드 `GroupPathItem` — 그룹 경로의 한 단계 */
export interface GroupPathItem {
  /** 그룹 컬럼명 (요청 `grouping` 의 키, dot-notation 가능) */
  key: string;
  /** 경로의 이 단계에서 일치시킬 그룹 값. */
  value: unknown;
}

/** 백엔드 `GroupExpansion` 과 1:1 */
export interface GroupExpansionRequest {
  /** 펼칠 그룹까지의 열·값 경로. */
  path: GroupPathItem[];
  /** 이미 받은 행 다음의 시작 위치. */
  offset: number;
  /** 추가로 받을 행 수. */
  limit: number;
}

/**
 * 백엔드 `servers/python/src/kokotable_server/serialize.py` 의 `GroupsResult` 와 1:1.
 */
export interface GroupsResult {
  /** 요청한 경로의 다음 레벨 그룹 노드 (한 레벨, 페이지 단위) */
  nodes?: GroupNode[] | null;
}

/** 백엔드 `GroupNode` 와 1:1 — 한 레벨의 그룹 하나 */
export interface GroupNode {
  /** 이 노드를 만든 그룹 컬럼 (요청 `grouping` 의 키) */
  group_key: string;
  /** 서버가 반환한 그룹 기준 값. */
  group_value: unknown;
  /** 하위 말단 행 수 */
  count: number;
  /** `{ 컬럼: { 함수: 값 } }` — 서버는 항상 싣는다(기본 `{}`) */
  aggregates?: Record<string, Record<string, unknown>>;
}
