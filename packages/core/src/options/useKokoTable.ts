'use client';
import { useId, useRef } from "react";
import type { RowData } from "@tanstack/react-table";
import { useClientTable, useValidatedOptions } from "../definition/useDefinition";
import { useKokoApp } from "./appDefaults";
import { useSameList, useTableInstance } from "./instance";
import { LOADING_STATUS, toDefinition, type ResolvedSource } from "./normalize";
import type { GetRows, KokoTableInstance, KokoTableOptions } from "./types";
import type { TableServerOptions } from "../definition/types";
import { useServerTable } from "../server/useServerTable";
import { toTableResponse } from "../server/wire";
import { useInvalidationTarget } from "../server/invalidate";

/** 자료 칸 — 마운트 동안 바뀌면 훅 순서가 어긋난다 */
type SourceKind = "rows" | "getRows";

function kindOf<T extends RowData>(options: KokoTableOptions<T>): SourceKind {
  const { rows, getRows } = options as { rows?: unknown; getRows?: unknown };
  if (getRows !== undefined && rows !== undefined) {
    throw new Error("[koko-table] useKokoTable: rows 와 getRows 는 둘 중 하나만 줍니다 — 행 배열이면 rows, 조건마다 부르는 함수면 getRows.");
  }
  if (getRows !== undefined) {
    if (typeof getRows !== "function") throw new Error("[koko-table] useKokoTable: getRows 는 (request, { signal }) => Promise<결과> 함수여야 합니다.");
    return "getRows";
  }
  if (!("rows" in options)) {
    throw new Error("[koko-table] useKokoTable: 자료 칸이 없습니다 — rows(행 배열, 받는 중이면 undefined)나 getRows(조건마다 부르는 함수)를 주세요.");
  }
  if (rows !== undefined && !Array.isArray(rows)) throw new Error("[koko-table] useKokoTable: rows 는 행 배열(받는 중이면 undefined)이어야 합니다.");
  return "rows";
}

const NO_ROWS: never[] = [];

/**
 * 표 하나를 만든다 — `rows` 면 클라이언트, `getRows` 면 서버.
 *
 * ```tsx
 * const table = useKokoTable({ rows: orders, columns });                                  // 브라우저가 거르고 정렬한다
 * const table = useKokoTable({ getRows: fetchOrders, columns, initial: { pageSize: 50 } }); // 조건마다 서버에 묻는다
 * return <KokoTable table={table} />;
 * ```
 *
 * 옵션 객체는 렌더마다 새로 만들어도 된다. 열 배열은 모듈 상수로 두거나 메모한다(TanStack 과 같은 규칙).
 * `getRows` 가 렌더마다 새로 만들어져도 다시 부르지 않는다 — 다시 부르는 기준은 조건과 `table.refetch()` 다.
 * 자료 칸(`rows` / `getRows`)은 마운트 동안 바꿀 수 없다 — 다른 자료면 React key 로 다시 마운트한다.
 */
export function useKokoTable<T extends RowData>(options: KokoTableOptions<T>): KokoTableInstance<T> {
  const { defaults } = useKokoApp();
  const fallbackKey = useId();
  const key = options.key ?? fallbackKey;
  const kind = kindOf(options);
  const mounted = useRef(kind);
  if (mounted.current !== kind) {
    throw new Error(
      `[koko-table] useKokoTable("${key}"): 마운트된 뒤 자료 칸이 ${mounted.current} → ${kind} 로 바뀌었습니다 — ` +
        "칸마다 조립 훅이 달라 이어 쓸 수 없습니다. React key 를 바꿔 컴포넌트를 새로 마운트하세요.",
    );
  }
  const tableRef = useRef<KokoTableInstance<T>>(undefined);

  // 위에서 자료 칸을 고정했으므로 갈래마다 같은 훅이 같은 순서로 불린다
  let source: ResolvedSource<T>;
  if (kind === "rows") {
    const rows = options.rows;
    source = rows === undefined ? { mode: "client", data: NO_ROWS, status: LOADING_STATUS } : { mode: "client", data: rows };
  } else {
    // 이 렌더의 함수를 쥔다 — 나눠 받는 `fetchAll()` 이 도중에 다른 자료를 주는 함수로 넘어가지 않게
    const getRows = options.getRows as GetRows<T>;
    const server: TableServerOptions<T> = {
      // 짧은 결과 꼴은 여기서 계약 꼴로 바꾼다 — 행 · 묶음 펼치기 · 내보내기가 같은 함수를 거친다
      queryFn: async (request, ctx) => toTableResponse(await getRows(request, ctx)),
      keepPreviousData: true,
    };
    source = { mode: "server", server };
  }

  const searchIn = useSameList(options.searchIn);
  const definition = toDefinition({ ...options, searchIn }, { key, app: defaults, source, table: () => tableRef.current! });
  useValidatedOptions(definition);
  const bundle = kind === "getRows" ? useServerTable(definition) : useClientTable(definition);
  const table = useTableInstance(bundle);
  tableRef.current = table;
  // 클라이언트 모드는 앱이 행을 넘기므로 다시 받을 것이 없다 — invalidateTables 의 대상에 넣지 않는다
  useInvalidationTarget(options.key, table.refetch, kind === "getRows");
  return table;
}
