// 공통 화면에서 렌더러가 바꿔 끼울 수 있는 구역 부품 — 각 파일이 replaceable("이름", 구현)으로 내보낸 것.
// 새 부품을 replaceable 로 내보내면 여기에도 적는다(tests/table 의 시험이 빠진 것을 잡는다).
// 표 단위로 바꾸던 부품(KokoTableComponents)과 이름이 겹치면 그쪽 타입을 쓴다.
type TableParts = Pick<import("./kit").KokoTableComponents,
  "EmptyState" | "LoadingFallback" | "GroupRow" | "DetailPanelRow" | "ErrorFallback" | "EditCell" | "AggregateChip"> & {
  /** 단추가 아닌 요소를 단추처럼 보이게 하는 class. */
  buttonVariants: typeof import("../renderers/core/src/elements/controls").buttonVariants;
  /** 배지처럼 보이게 하는 class. */
  badgeVariants: typeof import("../renderers/core/src/elements/controls").badgeVariants;
};
export type ViewParts = TableParts & Omit<Replaceable, keyof TableParts>;
type Replaceable =
  Omit<typeof import("./ui"), "useVariants"> &
  Pick<typeof import("./TableLayout"), "ToolbarRow" | "TopFilterLayout" | "SideFilterLayout"> &
  Pick<typeof import("./KokoTable"), "KokoTableScreen" | "KokoTable"> &
  Pick<typeof import("./addons/FilterModal"), "FilterModal" | "FilterModalButton"> &
  Pick<typeof import("./addons/FilterStatusModal"), "FilterStatusContent" | "AppliedFiltersButton" | "FilterStatusModal"> &
  Pick<typeof import("./addons/PresetBar"), "PresetBar"> &
  Pick<typeof import("./addons/ShareMenu"), "ShareMenu"> &
  Pick<typeof import("./content/BodyCell"), "PadCell" | "BodyCell"> &
  Pick<typeof import("./content/CardContent"), "CardContent"> &
  Pick<typeof import("./content/ColumnVisibilityMenu"), "ColumnVisibilityMenu"> &
  Pick<typeof import("./content/EditCell"), "EditCell"> &
  Pick<typeof import("./content/EditFormDialog"), "EditFormDialog" | "DeleteConfirmDialog" | "AddRowButton"> &
  Pick<typeof import("./content/LeafRow"), "LeafRow"> &
  Pick<typeof import("./content/SelectionBar"), "SelectionBar"> &
  Pick<typeof import("./content/SortControl"), "SortControl"> &
  Pick<typeof import("./content/TableContent"), "TableContent" | "TableContentBase"> &
  Pick<typeof import("./content/TableErrorFallback"), "TableEmptyState" | "TableErrorState" | "SkeletonCell"> &
  Pick<typeof import("./content/menuItems"), "MenuEntryList" | "PointMenu" | "ContextMenu" | "MenuItemList"> &
  Pick<typeof import("./exporters/ExportButtons"), "ExportButtons"> &
  Pick<typeof import("./filter/CompactFilterField"), "CompactFilterField"> &
  Pick<typeof import("./filter/FilterArea"), "FilterArea"> &
  Pick<typeof import("./filter/FilterInput"), "FilterInput"> &
  Pick<typeof import("./filter/inputs/DateFilterInput"), "DateFilterInput"> &
  Pick<typeof import("./filter/inputs/DateInput"), "MonthCalendar" | "DateText" | "DateField" | "DateRangeField"> &
  Pick<typeof import("./filter/inputs/LinearFilterInput"), "LinearFilterInput"> &
  Pick<typeof import("./filter/inputs/NumberFilterInput"), "NumberFilterInput"> &
  Pick<typeof import("./filter/inputs/OperatorMenu"), "OperatorMenu"> &
  Pick<typeof import("./filter/inputs/RangeCalendar"), "RangeCalendar"> &
  Pick<typeof import("./filter/inputs/RelationFilterInput"), "RelationFilterInput"> &
  Pick<typeof import("./filter/inputs/SelectFilterInput"), "SelectFilterInput" | "MultiSelectFilterInput" | "BooleanFilterInput"> &
  Pick<typeof import("./filter/inputs/TextFilterInput"), "TextFilterInput"> &
  Pick<typeof import("./filter/inputs/TreeFilterInput"), "TreeFilterInput" | "TreePicker"> &
  Pick<typeof import("./grouping/AggregateChip"), "AggregateChip"> &
  Pick<typeof import("./grouping/AggregationChips"), "AggregationChips"> &
  Pick<typeof import("./grouping/GroupingBar"), "GroupingBar"> &
  Pick<typeof import("./grouping/GroupingSettingsButton"), "GroupingSettingsButton"> &
  Pick<typeof import("./grouping/StepExpandButton"), "StepExpandButton"> &
  Pick<typeof import("./headers/defaultHeader"), "SortIndicator"> &
  Pick<typeof import("./icons"), "ChevronDownIcon" | "ChevronUpIcon" | "ChevronRightIcon" | "ChevronLeftIcon" | "ChevronsLeftIcon" | "ChevronsRightIcon" | "ChevronsUpDownIcon" | "ArrowUpIcon" | "ArrowDownIcon" | "ArrowUpDownIcon" | "XIcon" | "CheckIcon" | "PlusIcon" | "MinusIcon" | "SearchIcon" | "ZoomInIcon" | "FilterIcon" | "EllipsisIcon" | "EllipsisVerticalIcon" | "SlidersIcon" | "ColumnsIcon" | "EyeIcon" | "EyeOffIcon" | "PinIcon" | "GripVerticalIcon" | "CalendarIcon" | "CopyIcon" | "DownloadIcon" | "TrashIcon" | "PencilIcon" | "RotateCcwIcon" | "LoaderIcon" | "AlertCircleIcon" | "LayersIcon" | "SigmaIcon" | "BookmarkIcon" | "FunctionIcon" | "ShareIcon" | "PlayIcon" | "TableIcon" | "ChartBarIcon"> &
  Pick<typeof import("./kit"), "SingleSelect" | "NativeSelect" | "NativeCheckbox" | "Spinner" | "ProgressBar"> &
  Pick<typeof import("./layout/ResizeHandle"), "ResizeHandle"> &
  Pick<typeof import("./pagination/Pagination"), "Pagination"> &
  Pick<typeof import("./pivot/PivotTable"), "PivotTable"> &
  Pick<typeof import("./pivot/PivotChart"), "PivotChart"> &
  Pick<typeof import("./pivot/PivotConfigPanel"), "PivotConfigPanel"> &
  Pick<typeof import("./pivot/PivotView"), "PivotView"> &
  Pick<typeof import("./toolbar/SearchField"), "SearchField" | "SearchBar"> &
  Pick<typeof import("./virtual/VirtualPivotTable"), "VirtualPivotTable"> &
  Pick<typeof import("./virtual/VirtualTableContent"), "VirtualTableContent"> &
  Pick<typeof import("./virtual/VirtualKokoTable"), "VirtualKokoTable"> &
  Pick<typeof import("./formulaColumns/FormulaColumnCard"), "FormulaColumnCard"> &
  Pick<typeof import("./formulaColumns/FormulaColumnDialog"), "FormulaColumnDialog"> &
  Pick<typeof import("./formulaColumns/FormulaColumnSection"), "FormulaColumnSection">;
