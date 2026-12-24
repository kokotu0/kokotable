/**
 * 열 종류의 표 — 종류마다 `defineColumns` 의 열 하나에서 무엇이 기본이고 무엇이 꺼지는지 한 줄로 적는다.
 * 열 정의는 `defineColumns` 가 이 표를 보고 한 번에 만든다. 앱이 적은 칸은 여기의 기본을 이긴다.
 */
import type { RowData } from "@tanstack/react-table";
import type { AggRenderFn, CellAlign, ColumnDataType, ColumnMeta, DateFilterMode, SelectOption } from "../types/column";
import type { FilterSpec } from "../columnFilters/filter";
import type { AnyFilterKind } from "../filters/filterKind";
import type { LinearFilterValue } from "../filters/linear";
import type { FilterOperator, FilterVariant } from "../filters/operators";
import type { AggregationId } from "../grouping/aggregate";
import type { FooterTotalFn } from "../grouping/footerTotal";
import type { ApplyMode } from "../options/types";
import { relationTreeKind, relationTreeLevels } from "../filters/kinds/relation";
import { DEFAULT_OPTION_LABELS } from "./optionLabels";
import { isLoadedOptions } from "./props";
import type { AlignProp, CellProp, EditProp, GroupProp, HeaderProp, OptionItem, Options, SizingProps } from "./props";
import type { SortSpec } from "./ColumnBuilder";
import type { ColumnType, RelationField } from "./defineColumns";
import type { CompositeComponent } from "./presets/composite";
import type { LinearEditorMeta } from "./presets/linear";
import type { RelationInnerColumn, RelationInnerOption } from "./presets/relation";

/** 필터 칸을 객체로 적은 것 — 줄임(`"text"` · `false`)을 푼 뒤의 모양 */
export type FilterInput = Omit<FilterSpec<any>, "kind" | "operators"> & {
  kind?: AnyFilterKind;
  operators?: readonly FilterOperator[] | "all";
  apply?: ApplyMode;
  allOption?: boolean;
  dateMode?: DateFilterMode;
};

/** 종류를 가리지 않고 본 열 하나 — 종류마다 받는 칸은 `KokoColumn` 이 이미 걸렀다 */
export interface AnyColumn extends SizingProps {
  type: ColumnType;
  key?: string;
  id?: string;
  value?: (row: RowData) => unknown;
  header: HeaderProp;
  hidden?: boolean | "always";
  pin?: "left" | "right";
  options?: Options | ReadonlyArray<string | number | boolean>;
  filter?: boolean | FilterVariant | FilterInput;
  sort?: boolean | SortSpec;
  group?: GroupProp;
  agg?: AggregationId | readonly AggregationId[] | false;
  total?: FooterTotalFn;
  custom?: object;
  cell?: CellProp<any, any, any>;
  edit?: EditProp<any>;
  align?: AlignProp;
  props?: { footer?: unknown };
  /** `date` */
  withTime?: boolean;
  /** `relation` */
  fields?: readonly RelationField[];
  /** `linear` */
  config?: Partial<LinearFilterValue>;
  editor?: LinearEditorMeta;
  /** `composite` */
  components?: readonly CompositeComponent[];
  aggRender?: AggRenderFn;
}

/** 열 종류 하나가 정하는 것. 적지 않은 칸은 데이터 종류(`dataType`)의 기본을 따른다 */
export interface ColumnKind {
  /** 정의에 남는 데이터 종류 — 필터 입력과 셀 표기의 기본을 정한다 */
  dataType: ColumnDataType;
  /** 데이터 종류의 기본 필터 대신 쓰는 것 */
  filter?: { kind?: AnyFilterKind; variant: FilterVariant; operators: readonly FilterOperator[] };
  /** 앱이 선택지를 주지 않았을 때의 선택지 */
  options?: Options;
  /** 앱이 정렬을 주지 않았을 때의 칸 정렬 */
  align?: CellAlign;
  /** `false` 면 값을 읽지 않는다 */
  accessor?: false;
  /** `false` 면 필터 구역에서 뺀다 — `hidden: "always"` 인 열만 필터가 남는다 */
  showFilter?: false;
  sort?: false;
  group?: false;
  agg?: false;
  /** 값이 배열 · 객체라 글자로 그릴 수 없다 — 앱의 셀이 없거나 빈 것을 돌려주면 "-" */
  dash?: true;
  /** 이 종류만의 meta */
  meta?: Partial<ColumnMeta>;
  /** 이 열 앞에 딸려 나오는 열 */
  before?: AnyColumn[];
}

const BOOLEAN_OPTIONS: ReadonlyArray<OptionItem & Pick<SelectOption, "labelKey">> = [
  { label: DEFAULT_OPTION_LABELS.booleanTrue, value: "true", labelKey: "booleanTrue" },
  { label: DEFAULT_OPTION_LABELS.booleanFalse, value: "false", labelKey: "booleanFalse" },
];

/** 관계 안쪽 필드를 정의에 남는 모양으로 — 불러오는 선택지는 편집기가 열릴 때 한 번 부르는 `loadOptions` 가 된다 */
function toInnerColumn({ header, type, options, ...field }: RelationField): RelationInnerColumn {
  return {
    ...field, label: header, ...(type ? { type: type === "text" ? "string" : type } : {}),
    ...(isLoadedOptions(options)
      ? { loadOptions: async () => [...await options.load()] as RelationInnerOption[] }
      : options ? { options: [...options as readonly RelationInnerOption[]] } : {}),
  };
}

export const KINDS: Record<ColumnType, (column: AnyColumn) => ColumnKind> = {
  text: () => ({ dataType: "text" }),
  // 선택지가 있는 숫자 열(공통코드 idx 등)은 라벨을 그리므로 글자처럼 왼쪽
  number: ({ options }) => ({ dataType: "number", align: options === undefined ? "right" : undefined }),
  date: ({ withTime }) => ({ dataType: withTime ? "datetime" : "date" }),
  boolean: () => ({ dataType: "boolean", options: BOOLEAN_OPTIONS }),
  relation: ({ fields }) => {
    const relationColumns = fields?.map(toInnerColumn);
    // 나무 필드가 있으면 그 경로 조건을 단계별 조건 묶음으로 펴는 판정을 열마다 만든다
    const trees = relationTreeLevels(relationColumns);
    return {
      dataType: "text", sort: false, dash: true, meta: { relationColumns },
      filter: {
        variant: "relation", operators: ["hasAny", "hasAll", "hasChild", "hasNotChild"],
        ...(trees.size > 0 ? { kind: relationTreeKind(trees) } : {}),
      },
    };
  },
  linear: ({ config, editor }) => ({
    dataType: "text", sort: false, dash: true, meta: { linearConfig: config, ...(editor ? { linearEditor: editor } : {}) },
    filter: { variant: "linear", operators: ["linearContains", "linearExists", "linearExact"] },
  }),
  composite: ({ components = [], aggRender }) => ({
    dataType: "text", sort: false, group: false, showFilter: false, meta: aggRender ? { aggRender } : {},
    // 부품마다 서버에 집계를 묻는 숨은 열 — 보이는 열보다 앞이어야 요청의 `aggregation` 순서가 바뀌지 않는다
    before: components.map(({ key, agg }) => ({ type: "number", key, header: key, hidden: "always", filter: false, agg, align: {} })),
  }),
  display: () => ({ dataType: "text", accessor: false, sort: false, group: false, agg: false, showFilter: false }),
};
