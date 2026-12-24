# API 목록

kokotable이 내보내는 공개 이름을 하려는 일과 진입점으로 찾는 목록입니다. 이름을 누르면 시그니처, 인자, 반환값, 속성이 있는 참조 글로 가고, '안내' 칸은 그 이름을 다루는 안내서 절로 갑니다. 설명 칸은 그 이름의 JSDoc 첫 문장입니다.

목록에 있는 이름이 공개 약속입니다. 키트마다 하나씩 있는 렌더러(`kokotable/renderers/mui`의 `muiRenderer`, `shadcn`의 `shadcnRenderer`, `tailwind`의 `tailwindRenderer`, `mantine`의 `mantineRenderer`)는 목록에 넣지 않았습니다. 이 글은 `npm run api:surface`가 코드에서 만듭니다.

## 작업별 핵심 API

앱 화면을 만든다면 하려는 일의 줄에서 시작하세요. 확장 구현, 호환 별칭, 전체 타입은 [진입점별 전체 색인](#진입점별-전체-색인)에 있습니다.

| 하려는 일 | 먼저 볼 API | 입력·결과 계약 |
|---|---|---|
| 열을 정의하고 첫 표 그리기 | [`defineColumns`](api-kokotable.md#definecolumns) → [`useKokoTable`](api-table-helpers.md#usekokotable) → [`KokoTable`](api-table-components.md#kokotable) 또는 [`HtmlTable`](api-renderers-core.md#htmltable) | [`KokoColumn`](api-kokotable.md#kokocolumn) · [`KokoTableOptions`](api-kokotable.md#kokotableoptions) · [`KokoTableInstance`](api-kokotable.md#kokotableinstance) · [`KokoTableProps`](api-table-props.md#kokotableprops) · [`HtmlTableProps`](api-renderers-core.md#htmltableprops) |
| 같은 선언으로 서버 조회하기 | [`useKokoTable`](api-kokotable.md#usekokotable) 의 `getRows` | [`TableSource`](api-kokotable.md#tablesource) · [`GetRows`](api-kokotable.md#getrows) · [`GetRowsResult`](api-kokotable.md#getrowsresult) · [`TableRequest`](api-kokotable.md#tablerequest) · [`TableResponse`](api-kokotable.md#tableresponse) |
| 열 필터와 위쪽 검색 놓기 | [`FilterArea`](api-table-components.md#filterarea) · [`SearchField`](api-table-components.md#searchfield) · [`SearchBar`](api-table-components.md#searchbar) | [`TableFilters`](api-kokotable.md#tablefilters) · [`FilterVariant`](api-kokotable.md#filtervariant) · [`FilterOperator`](api-kokotable.md#filteroperator) |
| 식 열 추가하기 | [`FormulaColumnSection`](api-table-components.md#formulacolumnsection) | [`TableFormulaColumns`](api-kokotable.md#tableformulacolumns) |
| 정렬과 페이지 바꾸기 | [`SortControl`](api-table-components.md#sortcontrol) · [`Pagination`](api-table-components.md#pagination) | [`SortKey`](api-kokotable.md#sortkey) · [`TableInitial`](api-kokotable.md#tableinitial) |
| 그룹으로 묶고 원래 행 펼치기 | [`GroupingBar`](api-table-components.md#groupingbar) · [`GroupingSettingsButton`](api-table-components.md#groupingsettingsbutton) | [`TableGroup`](api-kokotable.md#tablegroup) · [`GroupByEntry`](api-kokotable.md#groupbyentry) |
| 피벗 교차표 만들기 | [`usePivot`](api-kokotable.md#usepivot) → [`PivotTable`](api-table-components.md#pivottable) 또는 [`runClientPivot`](api-engine.md#runclientpivot) → [`HtmlPivot`](api-renderers-core.md#htmlpivot) | [`PivotSpec`](api-kokotable.md#pivotspec) · [`PivotResult`](api-kokotable.md#pivotresult) · [`RendererPivotStyles`](api-renderers-core.md#rendererpivotstyles) |
| 선택 행을 파일로 내보내기 | [`ExportButtons`](api-table-components.md#exportbuttons) · [`extractTableData`](api-kokotable.md#extracttabledata) → [`toCsv`](api-kokotable.md#tocsv) | [`TableSelectOption`](api-kokotable.md#tableselectoption) · [`ExportFormatterDef`](api-kokotable.md#exportformatterdef) |
| 셀·행 표시와 편집 설정하기 | [`KokoColumn`](api-kokotable.md#kokocolumn) · [`TableContent`](api-table-components.md#tablecontent) | [`CellProp`](api-kokotable.md#cellprop) · [`TableEdit`](api-kokotable.md#tableedit) · [`TableRowDetail`](api-kokotable.md#tablerowdetail) · [`TableRowActions`](api-kokotable.md#tablerowactions) · [`TableContentProps`](api-table-props.md#tablecontentprops) |
| URL·프리셋·사용자 설정 기억하기 | [`usePresets`](api-kokotable.md#usepresets) · [`PresetBar`](api-table-components.md#presetbar) · [`ShareMenu`](api-table-components.md#sharemenu) | [`TableUrlSyncOptions`](api-kokotable.md#tableurlsyncoptions) · [`TableRememberOption`](api-kokotable.md#tablerememberoption) · [`TablePreset`](api-kokotable.md#tablepreset) · [`PresetStore`](api-kokotable.md#presetstore) |
| HTML과 화면 키트에 같은 스타일과 입력기 적용하기 | [`RendererProvider`](api-renderers-core.md#rendererprovider) · [`defineRenderer`](api-renderers-core.md#definerenderer) | [`RendererStyles`](api-renderers-core.md#rendererstyles) · [`RendererComponents`](api-renderers-core.md#renderercomponents) |
| 앱 전체 기본값 바꾸기 | [`KokoProvider`](api-table-components.md#kokoprovider) | [`KokoProviderDefaults`](api-table-props.md#kokoproviderdefaults) · [`KokoProviderProps`](api-table-props.md#kokoproviderprops) |
| 많은 행·열 가상화하기 | [`VirtualKokoTable`](api-table-virtual.md#virtualkokotable) | [`VirtualKokoTableProps`](api-table-virtual.md#virtualkokotableprops) · [`VirtualTableContentProps`](api-table-virtual.md#virtualtablecontentprops) |

렌더러나 팩을 확장한다면 [엔진 전체 참조](api-engine.md)에서 시작하세요. 여러 진입점이 같은 선언을 내보내면 처음 내보내는 진입점의 절로 연결합니다. 그래서 아래 이름 수는 진입점마다 센 것이고, 같은 선언이 여러 진입점에 함께 들어갈 수 있습니다.

## 진입점별 전체 색인

| 진입점 | 이름 수 | 참조 |
|---|---|---|
| [`kokotable`](#kokotable) | 110 | [api-kokotable.md](api-kokotable.md) |
| [`kokotable/engine`](#kokotableengine) | 551 | [api-engine.md](api-engine.md) |
| [`kokotable/table`](#kokotabletable) | 125 | [api-table.md](api-table.md) |
| [`kokotable/table/virtual`](#kokotabletablevirtual) | 6 | [api-table-virtual.md](api-table-virtual.md) |
| [`kokotable/renderers/core`](#kokotablerendererscore) | 364 | [api-renderers-core.md](api-renderers-core.md) |

쪽 크기(기본 30) · 필터 거는 때 · 칸 정렬(`cellAlign`) · 쪽 크기 목록(`pageSizeOptions`)은 `KokoProvider`의 `defaults`로 바꿉니다([덮어쓰기와 확장](customization.md)).

## kokotable

표를 선언하는 데 쓰는 이름입니다. 표 훅(`useKokoTable` — `rows` 면 클라이언트, `getRows` 면 서버) · 피벗 훅(`usePivot`), 열 정의(`defineColumns`), 옵션 · 표 객체 타입, 계약 타입, 확장(`defineAggregation` · `defineFilterKind` · `defineExportFormatter`), 프리셋, 내보내기가 여기 있습니다. 안내: [컬럼 정의](column-definition.md) · [셀 정의](cell-definition.md) · [행 다루기](guides/rows.md) · [핵심 개념](concepts.md).

| 이름 | 종류 | 설명 | 안내 |
|---|---|---|---|
| [`AggregationDef`](api-kokotable.md#aggregationdef) | 타입 | 집계 정의 — 설계 문서 4절. | [확장 계약 설계 › 집계 함수](extension-design.md#집계-함수) |
| [`AggregationId`](api-kokotable.md#aggregationid) | 타입 | 집계 함수 id — 내장 키는 자동완성되고, 레지스트리에 등록한 사용자 집계(`p90` 등)는 문자열로 들어온다. |  |
| [`ApplyMode`](api-kokotable.md#applymode) | 타입 | 필터를 입력 즉시 걸지, '검색' 버튼으로 걸지 |  |
| [`CONTRACT_VERSION`](api-kokotable.md#contract_version) | 값 | 백엔드 계약 버전. | [Python 백엔드 API › 상한과 설정](guides/backend-python-api.md#상한과-설정) |
| [`CellErrors`](api-kokotable.md#cellerrors) | 타입 | 칸 오류 — 행 id → 열 id → 문구. | [편집 › 서버 검증 오류를 셀에 붙이기](guides/editing.md#서버-검증-오류를-셀에-붙이기) |
| [`CellProp`](api-kokotable.md#cellprop) | 타입 | 셀 쪽 칸 — 셀 정의가 정한다. |  |
| [`CellRenderProps`](api-kokotable.md#cellrenderprops) | 타입 | 셀 렌더러가 받는 값 — table·row 인스턴스가 아니라 순수 값이다. |  |
| [`ColumnCustom`](api-kokotable.md#columncustom) | 타입 | 앱이 열에 싣는 자기 칸(`custom`)의 타입 — 라이브러리는 비워 두고 앱이 한 곳에서 모듈 보강으로 채운다: ```ts import "kokotable"; // 이 줄이 있어야 보강이 된다 | [열 정의 › 앱에서만 쓰는 정보 — custom](column-definition.md#앱에서만-쓰는-정보--custom) |
| [`ColumnType`](api-kokotable.md#columntype) | 타입 | 열 종류 — 값을 읽는 일곱과 그리기만 하는 `display` | [집계와 합계 줄 › 서버 모드에서 쓰기](guides/aggregation.md#서버-모드에서-쓰기) |
| [`EditSpecInput`](api-kokotable.md#editspecinput) | 타입 | 열의 `edit` 에 적는 객체 — `enabled` 는 생략하면 true |  |
| [`ExportFormatterDef`](api-kokotable.md#exportformatterdef) | 타입 | export 포맷터 정의. | [확장 계약 설계 › 내보내기 형식](extension-design.md#내보내기-형식) |
| [`FilterKindRegistry`](api-kokotable.md#filterkindregistry) | 타입 | 문자열 id → kind 타입 맵. | [확장 계약 설계 › 문자열 ID로 등록하기](extension-design.md#문자열-id로-등록하기) |
| [`FilterOperator`](api-kokotable.md#filteroperator) | 타입 | 필터 연산자 이름 전부의 유니온 — 요청 `columnFilters[].operator` 에 실리는 값이며 백엔드 연산자와 1:1 대응한다. | [확장 계약 설계 › 연산자에 적는 항목](extension-design.md#연산자에-적는-항목) |
| [`FilterStage`](api-kokotable.md#filterstage) | 타입 | 같은 입력에서 모든 조건을 계산하고 모두 만족한 행만 다음 단계에 넘긴다. | [Python 백엔드 API › 요청](guides/backend-python-api.md#요청) |
| [`FilterVariant`](api-kokotable.md#filtervariant) | 타입 | 필터 입력 UI 의 종류. |  |
| [`GetRows`](api-kokotable.md#getrows) | 타입 | 서버에 조건마다 | [클라이언트 · 서버 고르기 › 같은 선언, 두 모드](guides/data-modes.md#같은-선언-두-모드) |
| [`GetRowsResult`](api-kokotable.md#getrowsresult) | 타입 | `getRows` 의 결과 — 셋 중 하나. |  |
| [`GroupByEntry`](api-kokotable.md#groupbyentry) | 타입 | 묶기 기준 하나 — 열 id, 또는 묶는 단위 · 단계 방식을 함께 |  |
| [`GroupRow`](api-kokotable.md#grouprow) | 타입 | 묶음 한 줄 — `getRows` 가 묶음 단계(path 깊이 < 묶은 열 수)에서 돌려준다 | [덮어쓰기와 확장 › 컴포넌트 바꾸기 — components](customization.md#컴포넌트-바꾸기--components) |
| [`KokoColumn`](api-kokotable.md#kokocolumn) | 타입 | 열 하나. | [열 정의 › 공통 열 내보내기](column-definition.md#공통-열-내보내기) |
| [`KokoColumnGroup`](api-kokotable.md#kokocolumngroup) | 타입 | 여러 열을 머리글 하나 아래 묶는다(다단 머리글) |  |
| [`KokoColumnInput`](api-kokotable.md#kokocolumninput) | 타입 | `defineColumns` 배열의 한 칸 — 열, 열 묶음, 또는 직접 쓴 TanStack 열 정의 |  |
| [`KokoTableInstance`](api-kokotable.md#kokotableinstance) | 타입 | `useKokoTable` 이 돌려주는 표 — `<KokoTable table={table} />` 에 넘긴다 | [집계와 합계 줄 › 칩 대신 숫자만 보이기](guides/aggregation.md#칩-대신-숫자만-보이기) |
| [`KokoTableOptions`](api-kokotable.md#kokotableoptions) | 타입 | `useKokoTable` 의 옵션 — 자료 자리(`rows` · `getRows` 중 하나)와 나머지. | [Node 백엔드 API › runTableRequest](guides/backend-node-api.md#runtablerequest) |
| [`LoadedOptions`](api-kokotable.md#loadedoptions) | 타입 | `load(fn)` 의 결과 — 표가 처음 그려질 때 한 번 부르고 그 표가 살아 있는 동안 결과를 쓴다. |  |
| [`OptionItem`](api-kokotable.md#optionitem) | 타입 | 선택지 하나 — `value` 는 그 열의 값 타입을 따른다. |  |
| [`PAGE_SIZE_ALL`](api-kokotable.md#page_size_all) | 값 | "전체" 페이지 크기 — 서버가 페이지네이션을 사실상 끄는 값 | [페이지 · 가상화 › 한 페이지에 전체 보기](guides/pagination-virtualization.md#한-페이지에-전체-보기) |
| [`PagedPivotOptions`](api-kokotable.md#pagedpivotoptions) | 타입 | 앱 전용 서버 연동. |  |
| [`Path`](api-kokotable.md#path) | 타입 | 행 타입 `T` 의 키와 **점 경로** (`"customer.id"`). |  |
| [`PivotAction`](api-kokotable.md#pivotaction) | 타입 | 조회와 출력에 각각 적용할 앱 권한. |  |
| [`PivotAggFunc`](api-kokotable.md#pivotaggfunc) | 타입 | 피벗 집계 함수 — 열 `agg` 와 같은 id(`"sum"` · `"count"` · `"avg"` · `"min"` · `"max"` · `"count_distinct"`). |  |
| [`PivotAxisNode`](api-kokotable.md#pivotaxisnode) | 타입 | 피벗 축 트리의 노드 하나 — 축 값과 라벨, 상위 경로를 이은 `key`, 깊이와 하위 노드를 담는다. |  |
| [`PivotChartMark`](api-kokotable.md#pivotchartmark) | 타입 | 차트 모양 — 그리기는 앱의 차트 라이브러리가 한다 |  |
| [`PivotChartOptions`](api-kokotable.md#pivotchartoptions) | 타입 | 차트만 바꾼다 |  |
| [`PivotChartPlan`](api-kokotable.md#pivotchartplan) | 타입 | `planChart` 의 결과 — 그릴 모양과 긴 꼴 자료 |  |
| [`PivotColumnRef`](api-kokotable.md#pivotcolumnref) | 타입 | 축 키마다 |  |
| [`PivotColumnSpec`](api-kokotable.md#pivotcolumnspec) | 타입 | 피벗 축의 한 단계 — 원본 컬럼(`source`)과 값 변환(`transform`, 기본 `"none"`), 키 이름(`alias`)을 정한다. | [Node 백엔드 API › 타입](guides/backend-node-api.md#타입) |
| [`PivotDepth`](api-kokotable.md#pivotdepth) | 타입 | 피벗 축마다 |  |
| [`PivotPage`](api-kokotable.md#pivotpage) | 타입 | 앱이 전체 자료를 집계한 뒤 자른 첫 행 축 그룹과 전체 그룹 수. |  |
| [`PivotPath`](api-kokotable.md#pivotpath) | 타입 | 피벗 축마다 |  |
| [`PivotResult`](api-kokotable.md#pivotresult) | 타입 | `runClientPivot` 의 결과 — 행 트리 · 열 헤더 트리 · leaf 키 · 값 키 · 총계 · 열 합계를 담는다. | [피벗 페이지 나누기 › 서버가 돌려줄 것](guides/pivot-pages.md#서버가-돌려줄-것) |
| [`PivotRowNode`](api-kokotable.md#pivotrownode) | 타입 | 피벗 행 축의 노드 — 축 노드에 열 leaf 별 셀 집계 · 행 합계 · 원본 행 수를 더한다. |  |
| [`PivotServerFn`](api-kokotable.md#pivotserverfn) | 타입 | 서버 피벗을 묻는 함수 — 표와 같은 조건과 피벗 명세를 받아 긴 꼴 응답을 돌려준다 | [서버 피벗 › 2. React에서 연결하기](guides/pivot-server.md#2-react에서-연결하기) |
| [`PivotShowAs`](api-kokotable.md#pivotshowas) | 타입 | 합계 대비 비율 또는 같은 부모 아래 행끼리의 누계 · 차이 · 순위. |  |
| [`PivotSort`](api-kokotable.md#pivotsort) | 타입 | 행 축 또는 집계 값에 적용하는 정렬 기준 한 개. |  |
| [`PivotSpec`](api-kokotable.md#pivotspec) | 타입 | 피벗 명세 — 두 축(`axes`) · 값(`values`) · HAVING · 열 상한을 담고, 공통 서버 요청에는 지원하는 항목만 담는다. | [Node 백엔드 API › 피벗 설정 — PivotSpec](guides/backend-node-api.md#피벗-설정--pivotspec) |
| [`PivotState`](api-kokotable.md#pivotstate) | 타입 | `usePivot` 의 결과 |  |
| [`PivotStep`](api-kokotable.md#pivotstep) | 타입 | 들어간 갈래의 한 단계 — 축 값과 보일 이름 |  |
| [`PivotValueFilter`](api-kokotable.md#pivotvaluefilter) | 타입 | 특정 열이나 합계의 집계 값에 적용하는 수치 또는 비율 조건. |  |
| [`PivotValueFormat`](api-kokotable.md#pivotvalueformat) | 타입 | 피벗 값의 단위 · 소수 자리와 백분율 표시. |  |
| [`PivotValueSpec`](api-kokotable.md#pivotvaluespec) | 타입 | 피벗 셀에 넣을 값 하나 — `source` 컬럼에 집계 함수 `agg` 를 적용하고, 값 키는 `alias` 나 `source_AGG` 다. | [Node 백엔드 API › 타입](guides/backend-node-api.md#타입) |
| [`PresetStore`](api-kokotable.md#presetstore) | 타입 | 프리셋을 어디에 저장할지 정하는 비동기 저장소 인터페이스다 |  |
| [`RelationField`](api-kokotable.md#relationfield) | 타입 | 관계 열이 거를 수 있는 안쪽 필드 — 바깥 열처럼 `key` · `header` · `type` 으로 적는다 |  |
| [`SortKey`](api-kokotable.md#sortkey) | 타입 | 정렬 열 — `"price"` 는 오름차순, `"-price"` 는 내림차순 |  |
| [`SortSpec`](api-kokotable.md#sortspec) | 타입 | 열의 `sort` 에 적는 객체 |  |
| [`TableColumnDefs`](api-kokotable.md#tablecolumndefs) | 타입 | 이종 컬럼 배열. |  |
| [`TableConditions`](api-kokotable.md#tableconditions) | 타입 | 걸린 조건 가운데 행을 거르는 부분과 그 조건이 가리키는 식 열 — 쪽 · 정렬 · 묶기를 뺀 것 |  |
| [`TableEdit`](api-kokotable.md#tableedit) | 타입 | 편집 조정 — 열에 `edit` 가 하나라도 있으면 편집이 켜진다(기본 칸 편집). |  |
| [`TableFeature`](api-kokotable.md#tablefeature) | 타입 | 표 기능 — 기본으로 묶기만 꺼져 있다 |  |
| [`TableFilters`](api-kokotable.md#tablefilters) | 타입 | 필터 — 입력칸이 보이는 값 |  |
| [`TableFormulaColumns`](api-kokotable.md#tableformulacolumns) | 타입 | 사용자가 화면에서 식을 적어 더하는 열 — 서버 모드는 서버가, 클라이언트 모드는 표 엔진이 같은 뜻으로 계산한다 |  |
| [`TableGroup`](api-kokotable.md#tablegroup) | 타입 | 묶기 |  |
| [`TableInitial`](api-kokotable.md#tableinitial) | 타입 | 처음 상태 — 말하듯 적는다. |  |
| [`TableMore`](api-kokotable.md#tablemore) | 타입 | 무한 스크롤(`infinite: true`)의 상태 — `table.more`. |  |
| [`TablePreset`](api-kokotable.md#tablepreset) | 타입 | 저장소에 들어가는 프리셋 한 건이다 |  |
| [`TableRememberField`](api-kokotable.md#tablerememberfield) | 타입 | 기억할 화면 설정 항목 — 표의 `remember: { include }` 에 적는 이름이다 |  |
| [`TableRememberOption`](api-kokotable.md#tablerememberoption) | 타입 | 표 정의의 `remember` — `true` 면 화면 설정을 모두, `{ include }` 면 고른 항목만 표 `key` 별로 localStorage 에 기억한다. |  |
| [`TableRequest`](api-kokotable.md#tablerequest) | 타입 | 표 조회 요청. | [서버 모드 › 요청 — TableRequest](guides/server-mode.md#요청--tablerequest) |
| [`TableResponse`](api-kokotable.md#tableresponse) | 타입 | 서버 응답 봉투 — 백엔드 `StandardResponse` 의 `data`·`meta`·`groups`. | [서버 모드 › koko 응답 — TableResponse](guides/server-mode.md#koko-응답--tableresponse) |
| [`TableResponseMeta`](api-kokotable.md#tableresponsemeta) | 타입 | 서버 응답의 `meta` — 전체 건수 `total_count`(묶은 요청이면 그 레벨의 그룹 수)와 성공 · 실패 건수, 그 밖에 서버가 더 싣는 키를 담는다. | [Python 백엔드 API › 응답](guides/backend-python-api.md#응답) |
| [`TableRowAction`](api-kokotable.md#tablerowaction) | 타입 | 행 작업 하나 — 작업 열의 단추와 오른쪽 클릭 메뉴 항목으로 함께 그려진다 |  |
| [`TableRowActions`](api-kokotable.md#tablerowactions) | 타입 | 행 작업 — 작업 목록 하나가 기본 꼴이다. |  |
| [`TableRowActionsColumn`](api-kokotable.md#tablerowactionscolumn) | 타입 | 작업 열의 자리·머리글·폭 — 목록 꼴과 그리기 꼴이 같이 쓴다 |  |
| [`TableRowContext`](api-kokotable.md#tablerowcontext) | 타입 | 행 쪽 콜백이 행 자료와 함께 받는 것. | [행 다루기 › 함수가 받는 row와 ctx](guides/rows.md#함수가-받는-row와-ctx) |
| [`TableRowDetail`](api-kokotable.md#tablerowdetail) | 타입 | `row.detail` — 펼친 행 아래 그릴 상세 패널(`render`)과 펼칠 수 있는 행 판정, 모두 펼치기 단추, 펼침 열 모양을 정한다. |  |
| [`TableRowNumbers`](api-kokotable.md#tablerownumbers) | 타입 | `row.numbers` 의 객체 꼴 — 행 번호 열의 머리글 · 폭 · 열 id 를 정한다. |  |
| [`TableRowSelect`](api-kokotable.md#tablerowselect) | 타입 | `row.select` 의 객체 꼴 — 다중 · 단일 선택, 행 클릭 토글, 모두 고르기, 고를 수 있는 행 판정, 앱이 쥐는 선택을 정한다. |  |
| [`TableSelectOption`](api-kokotable.md#tableselectoption) | 타입 | 선택 — 켜면 앞에 고르기 칸, 고른 행이 있으면 일괄 작업 막대 |  |
| [`TableSettings`](api-kokotable.md#tablesettings) | 타입 | 표 옵션의 자료 자리를 뺀 나머지 |  |
| [`TableSource`](api-kokotable.md#tablesource) | 타입 | 자료 자리 — 둘 중 하나만. |  |
| [`TableState`](api-kokotable.md#tablestate) | 타입 | 지금 조건 스냅숏 — 속을 들여다보지 않고 저장했다가 `restore` 에 돌려준다 |  |
| [`TableStatus`](api-kokotable.md#tablestatus) | 타입 | 조회 상태 |  |
| [`TableUrlSyncOptions`](api-kokotable.md#tableurlsyncoptions) | 타입 | 표 정의의 `urlSync` 객체 꼴 — 주소창 키(기본 `tp`), 다른 스킴의 폴백 디코더, 공유 링크 값 정규화 옵션을 정한다. |  |
| [`UsePivotOptions`](api-kokotable.md#usepivotoptions) | 타입 | `usePivot` 의 옵션 |  |
| [`cascade`](api-kokotable.md#cascade) | 함수 | 위아래로 이어진 선택지 — `levels`(한 열이 단계 필드마다 | [종속 필터](guides/filters-cascade.md) |
| [`conditions`](api-kokotable.md#conditions) | 함수 | 표의 요청에서 행을 거르는 조건만 꺼낸다 | [구조 값 필터 › 요청에 들어가는 값](guides/filters-structured.md#요청에-들어가는-값) |
| [`createLocalStoragePresetStore`](api-kokotable.md#createlocalstoragepresetstore) | 함수 | localStorage 저장소 — 서버 없이 브라우저에만 남긴다. | [프리셋 · URL · 기억 › 프리셋 — usePresets](guides/presets-url.md#프리셋--usepresets) |
| [`createMemoryPresetStore`](api-kokotable.md#creatememorypresetstore) | 함수 | 메모리 저장소 — 테스트·스토리·"서버가 아직 없는" 화면용. | [프리셋 · URL · 기억 › 서버에 저장하기](guides/presets-url.md#서버에-저장하기) |
| [`customOf`](api-kokotable.md#customof) | 함수 | 소비 앱 확장 슬롯(`meta.custom`) 읽기 — 열의 `custom` 에 적은 것. | [열 정의 › 앱에서만 쓰는 정보 — custom](column-definition.md#앱에서만-쓰는-정보--custom) |
| [`defineAggregation`](api-kokotable.md#defineaggregation) | 함수 | 정의 헬퍼 — 타입만 고정한다 | [집계와 합계 줄 › 직접 만든 함수로 집계하기 — defineAggregation](guides/aggregation.md#직접-만든-함수로-집계하기--defineaggregation) |
| [`defineColumns`](api-kokotable.md#definecolumns) | 함수 | 열 배열을 표 열 정의로 만든다. | [종속 필터 › 분류에 따라 상품 좁히기](guides/filters-cascade.md#분류에-따라-상품-좁히기) |
| [`defineExportFormatter`](api-kokotable.md#defineexportformatter) | 함수 | 정의 헬퍼 — 타입만 고정한다 | [내보내기 › 열마다 값 바꾸기 — defineExportFormatter](guides/export.md#열마다-값-바꾸기--defineexportformatter) |
| [`defineFilterKind`](api-kokotable.md#definefilterkind) | 함수 | 정의 → 브랜드된 kind. | [구조 값 필터 › 직접 만드는 필터](guides/filters-structured.md#직접-만드는-필터) |
| [`describeColumns`](api-kokotable.md#describecolumns) | 함수 | 선언된 컬럼 전부를 요약한다. |  |
| [`extractExportData`](api-kokotable.md#extractexportdata) | 함수 | 인스턴스 없이 컬럼 정의 + 행 배열로 추출한다. | [내보내기 › 파일에 들어가는 값](guides/export.md#파일에-들어가는-값) |
| [`extractTableData`](api-kokotable.md#extracttabledata) | 함수 | TanStack 테이블에서 내보내기용 데이터를 추출한다. | [내보내기 › 파일에 들어가는 값](guides/export.md#파일에-들어가는-값) |
| [`invalidateTables`](api-kokotable.md#invalidatetables) | 함수 | 마운트된 표를 다시 받게 한다 | [서버 모드 › 저장 뒤 다시 받기](guides/server-mode.md#저장-뒤-다시-받기) |
| [`load`](api-kokotable.md#load) | 함수 | 목록을 돌려주는 함수를 선택지로 — 앱이 쓰는 데이터 도구(fetch · react-query)를 그대로 부른다 | [선택 · 목록 필터 › 서버에서 선택지 받기 — load](guides/filters-list.md#서버에서-선택지-받기--load) |
| [`orderPivotColumns`](api-kokotable.md#orderpivotcolumns) | 함수 | 집계·셀·행은 그대로 두고 형제 열만 재배치한다. | [피벗 분석 › 결과 열의 순서 — columnOrder](guides/pivot-analysis.md#결과-열의-순서--columnorder) |
| [`pivotColumnRef`](api-kokotable.md#pivotcolumnref-1) | 함수 | 화면의 열 키에서 저장할 원본 경로를 얻는다. | [피벗 분석 › 특정 열에만 조건 걸기](guides/pivot-analysis.md#특정-열에만-조건-걸기) |
| [`pivotColumnRefs`](api-kokotable.md#pivotcolumnrefs) | 함수 | 전체 머리 메뉴에 사용할 열 경로를 한 번에 만든다. | [피벗 분석 › 결과 열의 순서 — columnOrder](guides/pivot-analysis.md#결과-열의-순서--columnorder) |
| [`planChart`](api-kokotable.md#planchart) | 함수 | 피벗 결과 → 차트 추천 모양 + 긴 꼴 자료. | [피벗 색칠 · 차트 › 차트 라이브러리로 직접 그리기 — pivot.chart()](guides/pivot-visuals.md#차트-라이브러리로-직접-그리기--pivotchart) |
| [`safeLinkHref`](api-kokotable.md#safelinkhref) | 함수 | 링크 셀 href 검사 — 행 값(서버 데이터)으로 만든 주소가 스크립트 실행·외부 이동이 되지 않게 한다. | [셀 정의 › 링크](cell-definition.md#링크) |
| [`sanitizePivotAnalysis`](api-kokotable.md#sanitizepivotanalysis) | 함수 | 주소·프리셋·편집기에서 현재 축이나 값과 맞지 않는 조건을 제거한다. | [피벗 분석 › 결과 열의 순서 — columnOrder](guides/pivot-analysis.md#결과-열의-순서--columnorder) |
| [`toCsv`](api-kokotable.md#tocsv) | 함수 | `ExtractedTableData` → CSV 문자열 | [내보내기 › CSV 옵션 — toCsv](guides/export.md#csv-옵션--tocsv) |
| [`useKokoTable`](api-kokotable.md#usekokotable) | 훅 | 표 하나를 만든다 | [클라이언트 · 서버 고르기 › 같은 선언, 두 모드](guides/data-modes.md#같은-선언-두-모드) |
| [`usePagedPivot`](api-kokotable.md#usepagedpivot) | 훅 | 적용된 명세로만 그룹 페이지를 조회한다. | [피벗 페이지 나누기 › 화면 만들기](guides/pivot-pages.md#화면-만들기) |
| [`usePivot`](api-kokotable.md#usepivot) | 훅 | 표와 같은 조건의 교차표. | [피벗 › usePivot이 돌려주는 값](guides/pivot.md#usepivot이-돌려주는-값) |
| [`usePresets`](api-kokotable.md#usepresets) | 훅 | `PresetStore` 를 붙여 프리셋 목록·저장·적용·기본 지정을 한 곳에서 다루는 훅이다. | [프리셋 · URL · 기억 › 프리셋 — usePresets](guides/presets-url.md#프리셋--usepresets) |
| [`withPivotColumnOrder`](api-kokotable.md#withpivotcolumnorder) | 함수 | 화면에 놓인 잎 열 순서를 명세의 `columnOrder` 로 옮긴다. | [피벗 분석 › 결과 열의 순서 — columnOrder](guides/pivot-analysis.md#결과-열의-순서--columnorder) |

## kokotable/engine

렌더러나 프리셋 팩을 만들거나 표를 손으로 조립할 때 쓰는 이름입니다. 조립 훅(`useTableSearch` · `useTableData` · `useGrouping` · `useUrlSync`), 상태 codec, 필터 엔진, 연산자 표, 클라이언트 파이프라인, 소스 어댑터, meta 접근자(`…Of`), 구조 값 열의 세터가 여기 있습니다. 배열로 [피벗 교차표](guides/pivot.md)를 만들 때는 여기서 `runClientPivot`을 가져옵니다. 안내: [확장 계약 설계](extension-design.md).

| 이름 | 종류 | 설명 | 안내 |
|---|---|---|---|
| [`AGG_FUNCS_BY_TYPE`](api-engine.md#agg_funcs_by_type) | 값 | 컬럼 타입별 사용 가능한 집계(열 `agg` 와 같은 소문자 id) — 백엔드 `COLUMN_TYPE_AGG_FUNCS` |  |
| [`AGG_LABELS`](api-engine.md#agg_labels) | 값 | 내장 집계 키 → 긴 라벨(`sum` → "합계") — 내장 세트 기준, 사용자 집계는 `aggregationLabels(registry)`. |  |
| [`AGG_SHORT_LABELS`](api-engine.md#agg_short_labels) | 값 | 내장 집계 키 → 칩에 쓰는 짧은 라벨(`sum` → "합") — 내장 세트 기준. |  |
| [`ALL_FILTER_VALUE`](api-engine.md#all_filter_value) | 값 | "전체" 선택 — 서버가 필터를 통째로 건너뛴다 |  |
| [`AggFnKey`](api-engine.md#aggfnkey) | 타입 | 내장 집계 함수 키 — 백엔드 `AGG_FUNCS` 와 이름을 맞춘다. |  |
| [`AggProp`](api-engine.md#aggprop) | 타입 | `agg` — 켜고 끄기, 또는 함수 목록. |  |
| [`AggRenderFn`](api-engine.md#aggrenderfn) | 타입 | 커스텀 집계 렌더러 — `(values, column)` 규약. |  |
| [`AggRenderMeta`](api-engine.md#aggrendermeta) | 타입 | 열 meta 의 합성 집계 슬라이스 — 그룹 행 집계 셀을 그리는 `aggRender` 를 담는다. |  |
| [`AggRenderValues`](api-engine.md#aggrendervalues) | 타입 | `meta.aggRender` 가 받는 값 — mui `AggRenderProps` 와 같은 모양 |  |
| [`AggregateContext`](api-engine.md#aggregatecontext) | 타입 | 집계 함수 `compute` 가 받는 둘째 인자 — 전체 건수·대상 컬럼처럼 값 배열 밖의 정보를 담는다. |  |
| [`AggregateResult`](api-engine.md#aggregateresult) | 타입 | `{ 컬럼: { 함수: 값 } }` — 서버 응답 `aggregates` 와 같은 모양 |  |
| [`AggregateValues`](api-engine.md#aggregatevalues) | 타입 | 컬럼 하나의 `{ 함수: 값 }` — 내장 키는 자동완성, 사용자 집계는 문자열 키 |  |
| [`AggregationRegistryContext`](api-engine.md#aggregationregistrycontext) | 컴포넌트 · 값 | 렌더러의 Provider 가 등록한 집계(`p90` 같은 것)를 코어 훅에 건네는 문맥. |  |
| [`AggregationSpec`](api-engine.md#aggregationspec) | 타입 | 컬럼 → 적용할 집계 함수들 (사용자 집계 id 포함) |  |
| [`AiColumnMeta`](api-engine.md#aicolumnmeta) | 타입 | AI 에 전달할 컬럼 메타데이터 |  |
| [`AiColumnType`](api-engine.md#aicolumntype) | 타입 | AI 검색 계약의 컬럼 타입이다 |  |
| [`AiInnerColumnMeta`](api-engine.md#aiinnercolumnmeta) | 타입 | 관계(1:N) 컬럼 안쪽 필드 — 구성품·주문상세처럼 자식 행을 가진 컬럼용 |  |
| [`AlignProp`](api-engine.md#alignprop) | 타입 | 열의 `align` 칸(= `setAlign`) — 글자면 칸 정렬, `{ cell, header }` 면 칸·머리글을 따로 정한다. |  |
| [`AnyContentSource`](api-engine.md#anycontentsource) | 타입 | 본문 영역(`CardContent` 등)이 받는 값 — 내용 소스, TanStack 인스턴스, `DataTable` 가운데 무엇이든 된다. |  |
| [`AnyFilterKind`](api-engine.md#anyfilterkind) | 타입 | 아무 필터 kind — 값 · 연산자 타입을 묻지 않고 kind 객체를 받는 자리에 쓴다. |  |
| [`AnyFilterSource`](api-engine.md#anyfiltersource) | 타입 | `FilterArea` 등이 받는 값. |  |
| [`AnyPaginationSource`](api-engine.md#anypaginationsource) | 타입 | 페이지 영역(`Pagination`)이 받는 값 — 페이지 소스, TanStack 인스턴스, `DataTable` 가운데 무엇이든 된다. |  |
| [`AnySelectionSource`](api-engine.md#anyselectionsource) | 타입 | 선택 영역(`SelectionBar`)이 받는 값 — 선택 소스, TanStack 인스턴스, `DataTable` 가운데 무엇이든 된다. |  |
| [`AnySortSource`](api-engine.md#anysortsource) | 타입 | 정렬 조작(`SortControl`)이 받는 값 — 정렬 소스, TanStack 인스턴스, `DataTable` 가운데 무엇이든 된다. |  |
| [`ApplyPresetHandlers`](api-engine.md#applypresethandlers) | 타입 | `applyPresetState` 가 표 상태 밖의 값을 돌려줄 곳이다 |  |
| [`BOOLEAN_AGG_KEYS`](api-engine.md#boolean_agg_keys) | 값 | boolean 컬럼에 뜨는 집계 (내장 세트 기준) — "참 개수" 가 본래 의미라 앞에 둔다 |  |
| [`BOOLEAN_OPERATORS`](api-engine.md#boolean_operators) | 값 | 참거짓 연산자 목록 — `equals` 하나다. |  |
| [`BUILTIN_AGGREGATIONS`](api-engine.md#builtin_aggregations) | 값 | 내장 집계 정의. |  |
| [`BUILTIN_EXPORT_FORMATTERS`](api-engine.md#builtin_export_formatters) | 값 | 내장 포맷터 — dataType별 기본 문자열 변환. |  |
| [`BUILTIN_FILTER_KINDS`](api-engine.md#builtin_filter_kinds) | 값 | 내장 필터 kind 전부(text · number · date · period · boolean · enum · cascade · relation · linear) — 불러오는 순간 전역 `filterKinds` 에 등록된다. |  |
| [`BUILTIN_KIND_BY_VARIANT`](api-engine.md#builtin_kind_by_variant) | 값 | variant → 내장 kind. |  |
| [`BooleanFilterValue`](api-engine.md#booleanfiltervalue) | 타입 | 참거짓 필터 값 — `true`/`false`(또는 문자열 `"true"`·`"false"`)나 비어 있음 센티널 `EMPTY_FILTER_VALUE`. |  |
| [`BooleanOperator`](api-engine.md#booleanoperator) | 타입 | 참거짓 필터 연산자 — `equals` 하나뿐이다. |  |
| [`BooleanProps`](api-engine.md#booleanprops) | 타입 | `boolean` 열의 props — 공통 칸(`ColumnProps`)을 참거짓 열로 좁힌 것이다. |  |
| [`BucketLabel`](api-engine.md#bucketlabel) | 타입 | 묶은 값의 이름을 짓는 함수 — 화면 문구 `labels.ui.bucketLabel` 의 모양이다. |  |
| [`BuiltinAggFnKey`](api-engine.md#builtinaggfnkey) | 타입 | `AggFnKey` 의 다른 이름 — 사용자 집계와 구분할 때 |  |
| [`BuiltinFilterKindMap`](api-engine.md#builtinfilterkindmap) | 타입 | 내장 kind 맵 — `filters/kinds/index.ts` 가 채운다 |  |
| [`CASCADE_GROUPINGS`](api-engine.md#cascade_groupings) | 값 | 고를 수 있는 그룹 방식 — 앞이 기본 |  |
| [`CASCADE_PATH_SEPARATOR`](api-engine.md#cascade_path_separator) | 값 | 나무 선택 값의 경로 구분자 — 값 하나가 위 단계부터 이은 경로다(`"경기\u001f포천시"`). |  |
| [`CascadeFilterLevel`](api-engine.md#cascadefilterlevel) | 타입 | 통합 열이 실제로 필터를 거는 단계 필드 |  |
| [`CascadeGrouping`](api-engine.md#cascadegrouping) | 타입 | 통합 열의 그룹 방식 — 단계마다 |  |
| [`CascadeItem`](api-engine.md#cascadeitem) | 타입 | 위아래로 이어진 선택지의 항목 — `parent` 는 상위 단계(또는 `dependsOn` 열)의 값 |  |
| [`CascadeItems`](api-engine.md#cascadeitems) | 타입 | `cascade(...)` 의 `items` — 단계 항목(`CascadeItem`)의 고정 목록, 또는 `load(fn)` 으로 불러오는 목록이다. |  |
| [`CascadeMeta`](api-engine.md#cascademeta) | 타입 | 열 meta 의 단계 선택지 슬라이스 — 한 열이 필터를 거는 단계 필드(`cascadeFilterLevels`)를 담는다. |  |
| [`CascadeOptionMap`](api-engine.md#cascadeoptionmap) | 타입 | 컬럼 id → 상위 선택으로 좁혀진 선택지 |  |
| [`CascadeOptions`](api-engine.md#cascadeoptions) | 타입 | `cascade(...)` 의 결과. |  |
| [`CellAlign`](api-engine.md#cellalign) | 타입 | 칸·머리글의 가로 정렬 — `left` · `center` · `right` 가운데 하나다. |  |
| [`CellDecorMeta`](api-engine.md#celldecormeta) | 타입 | 열 meta 에 놓이는 셀 슬라이스 |  |
| [`CellLink`](api-engine.md#celllink) | 타입 | 칸을 링크로 — `to` 는 "/" 로 시작하는 앱 안 경로(또는 `?…`·`#…`)를 돌려준다. |  |
| [`CellRender`](api-engine.md#cellrender) | 타입 | 셀 렌더러 함수 — 순수 값 props(`CellRenderProps`)를 받아 칸에 그릴 것을 돌려준다. |  |
| [`CellSpec`](api-engine.md#cellspec) | 타입 | `setCell` 객체 인자 — 칸이 보이는 법을 모두 여기 하나에 |  |
| [`CellTooltip`](api-engine.md#celltooltip) | 타입 | 칸 툴팁 — `true` 면 칸의 글자 전체(라벨 · 포맷을 거친 것), 함수면 그 글. |  |
| [`CheckedFilterSpec`](api-engine.md#checkedfilterspec) | 타입 | `filterSpec(kind, spec)` 이 돌려주는 모양 — 제네릭 자리에서 이미 검사됐으므로 느슨하게 들어간다. |  |
| [`ClientQueryOptions`](api-engine.md#clientqueryoptions) | 타입 | `runClientQuery` · `filterAndSortRows` 의 선택 인자 — 필터 판정 문맥(`now`)과 전역 검색 대상 필드. |  |
| [`ClientQueryResult`](api-engine.md#clientqueryresult) | 타입 | `runClientQuery` 의 결과 — 페이지 행 · 페이지 전 건수 · 페이지 전 전체 행. |  |
| [`ColumnAggregation`](api-engine.md#columnaggregation) | 타입 | `aggregationOf` 결과 — `meta.enableAgg` / `meta.aggregations` 를 한 번에 읽은 것 |  |
| [`ColumnDataKind`](api-engine.md#columndatakind) | 타입 | 빌더가 실은 데이터 종류 — 헬퍼 메서드 이름과 같다. |  |
| [`ColumnDataType`](api-engine.md#columndatatype) | 타입 | 컬럼의 실제 데이터 타입. | [확장 계약 설계 › 셀 표시 규칙](extension-design.md#셀-표시-규칙) |
| [`ColumnDescription`](api-engine.md#columndescription) | 타입 | `describeColumns` 가 돌려주는 컬럼 하나의 요약이다 |  |
| [`ColumnFilterEntry`](api-engine.md#columnfilterentry) | 타입 | 요청 `columnFilters` 의 항목 하나 — 열 id 와 필터 값. |  |
| [`ColumnKey`](api-engine.md#columnkey) | 타입 | 컬럼 `key` 에 올 수 있는 것 — 행 타입의 키·점 경로를 **후보로 띄우되 아무 문자열도 받는다**. |  |
| [`ColumnMeta`](api-engine.md#columnmeta) | 타입 | 컬럼 메타 — 슬라이스의 합. |  |
| [`ColumnMetaSource`](api-engine.md#columnmetasource) | 타입 | `meta` 를 가진 것이면 된다 |  |
| [`ColumnProps`](api-engine.md#columnprops) | 타입 | 어느 데이터 종류든 받는 공통 칸. |  |
| [`ColumnSortState`](api-engine.md#columnsortstate) | 타입 | 열 하나의 정렬 상태 — 방향(`desc`)과 다중 정렬에서의 순서(`index`)다. |  |
| [`ColumnTransform`](api-engine.md#columntransform) | 타입 | 피벗 축 변환 — 백엔드 `PivotBuilder/transforms` 와 값·라벨을 맞춘다. | [Node 백엔드 API › 타입](guides/backend-node-api.md#타입) |
| [`ColumnVisibility`](api-engine.md#columnvisibility) | 타입 | 컬럼 표시 — 표 축만 말한다. |  |
| [`CompositeComponent`](api-engine.md#compositecomponent) | 타입 | 합성 열(`h.composite`)의 부품 하나 — 서버가 집계할 열 `key` 와 집계 함수 `agg`. |  |
| [`CompositeProps`](api-engine.md#compositeprops) | 타입 | 합성 — 여러 부품 열을 서버가 집계해 한 칸으로. |  |
| [`ContentSource`](api-engine.md#contentsource) | 타입 | 콘텐츠 구역 — 테이블 본문이든 카드 그리드든 차트든 이것만 있으면 그린다 |  |
| [`ContentStatus`](api-engine.md#contentstatus) | 타입 | 콘텐츠 구역의 상태 — 불러오는 중 · 첫 로드 · 오류 · 0건 여부와 재조회 이유를 담는다. |  |
| [`CoreMeta`](api-engine.md#coremeta) | 타입 | 코어 슬라이스 — 이 모듈이 소유하는 키. |  |
| [`CsvOptions`](api-engine.md#csvoptions) | 타입 | `toCsv` 의 옵션이다 |  |
| [`DATE_GROUPING_TRANSFORMS`](api-engine.md#date_grouping_transforms) | 값 | 날짜 · 시각 열에 고를 수 있는 단위 — 짧은 구간부터 |  |
| [`DATE_OPERATORS`](api-engine.md#date_operators) | 값 | 백엔드의 날짜 필터가 받는 연산자 목록 — 검증용이며 순서는 UI 노출 순서가 아니다. |  |
| [`DEFAULT_DESCRIBE_LABELS`](api-engine.md#default_describe_labels) | 값 | 필터 값 문구의 기본 한국어 라벨 — `(없음)`·`예`/`아니오`·`외 N개` 등, `labels` 를 주지 않으면 이것을 쓴다. |  |
| [`DEFAULT_GROUP_BATCH_SIZE`](api-engine.md#default_group_batch_size) | 값 | 서버 그룹핑 "더 보기" 한 배치 — 사용자가 고르지 않는 값이다. |  |
| [`DEFAULT_MAX_PAGE_SIZE`](api-engine.md#default_max_page_size) | 값 | `pageSize` 상한 기본값 — 앱 기본 쪽 크기(`options.pageSize`)가 더 크면 그쪽 |  |
| [`DEFAULT_OPTION_LABELS`](api-engine.md#default_option_labels) | 값 | 선택지 문구의 기본값 — 참거짓 열의 '참' · '거짓' 과 선택지 앞 '전체' 항목. |  |
| [`DEFAULT_PAGE_SIZE`](api-engine.md#default_page_size) | 값 | 내장 페이지 크기. |  |
| [`DEFAULT_TABLE_STALE_TIME`](api-engine.md#default_table_stale_time) | 값 | 서버 모드에서 받은 결과를 다시 부르지 않고 쓰는 시간(ms, 5분) — 표 안 요청 관리자(`useServerTableData` · `useServerGrouping`)의 기본값. |  |
| [`DEFAULT_URL_PARAM_KEY`](api-engine.md#default_url_param_key) | 값 | 검색 조건을 싣는 URL 파라미터의 기본 이름(`tp`)이다 |  |
| [`DISPLAY_COLUMN_PREFIXES`](api-engine.md#display_column_prefixes) | 값 | koko 가 합성하는 display 컬럼 id 접두사 |  |
| [`DataKind`](api-engine.md#datakind) | 타입 | 필터를 고르는 기준이 되는 데이터 종류. |  |
| [`DataTable`](api-engine.md#datatable) | 타입 | 3층 — TanStack 인스턴스에 1·2층을 연결한 것. | [기본 HTML과 직접 조립하기](guides/headless.md) |
| [`DataTableOptions`](api-engine.md#datatableoptions) | 타입 | `useDataTable` 이 받는 옵션 — 열 정의, 검색 상태(1층), 데이터(2층)를 TanStack 인스턴스(3층)에 잇는다. |  |
| [`DateBound`](api-engine.md#datebound) | 타입 | 날짜 범위의 한쪽 끝 — `YYYY-MM-DD` 문자열이나 Date, `null` 이면 그쪽이 열린 범위다. |  |
| [`DateFilterMeta`](api-engine.md#datefiltermeta) | 타입 | 열 meta 의 날짜 필터 슬라이스 — `dateFilterMode`(범위 입력 방식)를 담는다. |  |
| [`DateFilterMode`](api-engine.md#datefiltermode) | 타입 | 날짜 열 필터의 범위 입력 방식 — `month` · `quarter` · `year` 는 그 기간 하나를 골라 범위로 채우고, `range` 는 시작·끝 날짜를 직접 넣는다. |  |
| [`DateFilterValue`](api-engine.md#datefiltervalue) | 타입 | `YYYY-MM-DD`(또는 Date) 하나 · 범위 `[lo, hi]` · `inPeriod` 토큰 · `isEmpty` 방향 boolean |  |
| [`DateOperator`](api-engine.md#dateoperator) | 타입 | 날짜 필터 연산자 — 비교, 범위(`between` · `betweenInclusive` · `dateBetween`), 상대 기간(`inPeriod`), 비어 있음(`isEmpty`). |  |
| [`DateProps`](api-engine.md#dateprops) | 타입 | `date` 열의 props — 공통 칸에 `withTime`(시각까지) 을 더한 것이다. |  |
| [`DependentFilterMeta`](api-engine.md#dependentfiltermeta) | 타입 | 상위 열 값에 매인 선택지 — 항목의 `parent` 가 상위 열의 값이다 |  |
| [`DependentFilterSlice`](api-engine.md#dependentfilterslice) | 타입 | `ColumnMeta` 슬라이스 |  |
| [`DescribeFilterValueOptions`](api-engine.md#describefiltervalueoptions) | 타입 | `describeFilterValue` 의 선택 인자 — 문구 문맥에 연산자와 값 모양 힌트(`variant`)를 더한다. |  |
| [`DescribeOptions`](api-engine.md#describeoptions) | 타입 | `describe…` 함수들의 선택 인자 — 필터 문구 문맥(`FilterDescribeContext`)의 일부, 빠진 칸은 기본값(라벨은 `DEFAULT_DESCRIBE_LABELS`)으로 채운다. |  |
| [`DisplayProps`](api-engine.md#displayprops) | 타입 | 그리기만 하는 열 — 값을 읽지 않는다. |  |
| [`EMPTY_FILTER_VALUE`](api-engine.md#empty_filter_value) | 값 | "비어 있음"을 선택지로 쓰는 센티널 값. |  |
| [`ENUM_AGG_KEYS`](api-engine.md#enum_agg_keys) | 값 | enum/텍스트 컬럼에 뜨는 집계 (내장 세트 기준) |  |
| [`ENUM_OPERATORS`](api-engine.md#enum_operators) | 값 | `EnumOperator` 의 전체 목록 — 리스트 연산자 뒤에 `equals`·`notEquals` 가 붙는다. |  |
| [`EditActivate`](api-engine.md#editactivate) | 타입 | 셀 편집 진입 몸짓 — 두 번 클릭 / 한 번 클릭 / 늘 입력 |  |
| [`EditCommit`](api-engine.md#editcommit) | 타입 | 편집 확정 — Promise 를 돌려주면 칸이 기다리는 동안 흐려지고, 거부되면 값을 되돌리고 칸에 오류를 보인다 |  |
| [`EditKind`](api-engine.md#editkind) | 타입 | 편집 입력의 종류 — 주지 않으면 렌더러가 데이터 종류와 선택지에서 고른다(`editKindOf`): 참거짓 → `boolean`(누르면 바로 확정되는 스위치), 선택지 → `select`, 숫자 → `number`, 날짜 → `date`(시각까… |  |
| [`EditMeta`](api-engine.md#editmeta) | 타입 | 열 meta 의 편집 슬라이스 — `edit`(편집 선언)을 담는다. |  |
| [`EditProp`](api-engine.md#editprop) | 타입 | 열의 `edit` 칸(= `setEdit`) — `true`/`false` 로 켜고 끄거나, 편집 정의 객체를 준다(객체에서 `enabled` 를 빼면 켠다). |  |
| [`EditSpec`](api-engine.md#editspec) | 타입 | 편집 선언 — 열의 `edit` 에 적은 값이 `ColumnMeta.edit` 에 이 타입으로 담긴다 |  |
| [`EnumFilterValue`](api-engine.md#enumfiltervalue) | 타입 | 목록 필터 값 — 선택지 값 하나(문자열·숫자)나 그 배열, 스칼라는 보낼 때 `[value]` 로 감싼다. |  |
| [`EnumOperator`](api-engine.md#enumoperator) | 타입 | enum · cascade 필터가 받는 연산자 — 리스트 연산자(`in`·`notIn`·`between` …)에 텍스트 `equals`/`notEquals` 를 더한 것이다. |  |
| [`ExpandState`](api-engine.md#expandstate) | 타입 | 그룹 펼침 상태와 조작 — 경로별 펼침 여부, 토글, 모두 펼치기 · 접기, 깊이까지 펼치기를 준다. |  |
| [`ExportAdapter`](api-engine.md#exportadapter) | 타입 | XLSX·PDF·인쇄 내보내기를 앱이 직접 구현해 넘기는 어댑터다 | [내보내기 › 엑셀과 PDF — ExportAdapter](guides/export.md#엑셀과-pdf--exportadapter) |
| [`ExportColumn`](api-engine.md#exportcolumn) | 타입 | 포맷터가 보는 컬럼 — TanStack 인스턴스·컬럼 정의 어느 쪽에서 왔든 같은 모양 | [확장 계약 설계 › 내보내기 형식](extension-design.md#내보내기-형식) |
| [`ExportFormatters`](api-engine.md#exportformatters) | 타입 | 배열·레지스트리 어느 쪽으로도 받는다 |  |
| [`ExtractColumnMetaOptions`](api-engine.md#extractcolumnmetaoptions) | 타입 | `extractColumnMeta` 의 옵션이다 |  |
| [`ExtractExportDataSource`](api-engine.md#extractexportdatasource) | 타입 | `extractExportData` 에 넘기는 입력이다 |  |
| [`ExtractPresetExtras`](api-engine.md#extractpresetextras) | 타입 | `extractPresetState` 에 표 상태 밖의 값을 함께 넘긴다 |  |
| [`ExtractTableDataOptions`](api-engine.md#extracttabledataoptions) | 타입 | `extractTableData` 의 옵션이다 |  |
| [`ExtractedTableData`](api-engine.md#extractedtabledata) | 타입 | 내보내기 대상 머리글·열 키·원본 행과 포맷터용 열 정보. |  |
| [`FieldErrors`](api-engine.md#fielderrors) | 타입 | 칸 오류 — 행 id → 열 id → `{ message, type }`. |  |
| [`FilterClientContext`](api-engine.md#filterclientcontext) | 타입 | `operators[op].client` 가 받는 행 문맥 |  |
| [`FilterDataKind`](api-engine.md#filterdatakind) | 타입 | 필터 kind 의 데이터 종류 — 서버 `column_type` 에 대응하며, 판정 경로와 기본 입력 UI 를 고르는 데 쓴다. |  |
| [`FilterDescribeContext`](api-engine.md#filterdescribecontext) | 타입 | 연산자 `describe` 가 받는 문맥 — 열 머리글, 문구 묶음, 선택지·관계 하위 열 라벨처럼 문구를 만드는 데 쓰는 것을 담는다. | [확장 계약 설계 › 연산자에 적는 항목](extension-design.md#연산자에-적는-항목) |
| [`FilterDescribeLabels`](api-engine.md#filterdescribelabels) | 타입 | describe 가 쓰는 문구. |  |
| [`FilterField`](api-engine.md#filterfield) | 타입 | 필터 입력 하나가 그려지는 데 필요한 전부. |  |
| [`FilterKind`](api-engine.md#filterkind) | 타입 | `defineFilterKind` 가 돌려주는 브랜드된 정의 객체 (`as const` 불필요) |  |
| [`FilterKindCodec`](api-engine.md#filterkindcodec) | 타입 | 필터 값을 URL · 프리셋에 담는 변환 — `encode` 는 JSON 안전 값으로, `decode` 는 되돌리고 못 읽으면 `undefined` 를 준다. |  |
| [`FilterKindDef`](api-engine.md#filterkinddef) | 타입 | 필터 kind 의 정의 — id, 연산자 정의, 기본 연산자, 직렬화 · 비어 있음 판정 · 입력 UI 힌트를 담는다. |  |
| [`FilterKindId`](api-engine.md#filterkindid) | 타입 | kind 타입에서 id 리터럴을 꺼낸다. |  |
| [`FilterKindInput`](api-engine.md#filterkindinput) | 타입 | `defineFilterKind` 의 **입력** 모양 — `FilterKindDef` 와 같은 필드지만 추론 위치를 고정한다. |  |
| [`FilterKindOperator`](api-engine.md#filterkindoperator) | 타입 | kind 타입에서 연산자 이름의 유니온을 꺼낸다. | [확장 계약 설계 › 열에 연결하기](extension-design.md#열에-연결하기) |
| [`FilterKindPatch`](api-engine.md#filterkindpatch) | 타입 | `with()` 가 받는 덮어쓰기 — kind 전체 또는 표시 부분(editor/chip)만 |  |
| [`FilterKindRef`](api-engine.md#filterkindref) | 타입 | 컬럼 `filter.kind` 자리에 올 수 있는 것 — kind 객체 또는 등록된 문자열 id |  |
| [`FilterKindRegistry`](api-engine.md#filterkindregistry) | 타입 | `kokotable`과 같은 선언입니다. 문자열 id → kind 타입 맵. | [확장 계약 설계 › 문자열 ID로 등록하기](extension-design.md#문자열-id로-등록하기) |
| [`FilterKindStore`](api-engine.md#filterkindstore) | 타입 | 필터 kind 저장소 — id 로 kind 를 등록 · 조회하고 `with()` 로 덮어쓴 새 저장소를 만든다. |  |
| [`FilterKindValue`](api-engine.md#filterkindvalue) | 타입 | kind 타입에서 필터 값 타입을 꺼낸다 | [확장 계약 설계 › 열에 연결하기](extension-design.md#열에-연결하기) |
| [`FilterLayout`](api-engine.md#filterlayout) | 타입 | 필터 배치. |  |
| [`FilterOperatorDef`](api-engine.md#filteroperatordef) | 타입 | 필터 kind 의 연산자 하나의 정의 — 클라이언트 판정(`client`), 요청 값 직렬화, 사람이 읽는 문구를 정한다. | [확장 계약 설계 › 연산자에 적는 항목](extension-design.md#연산자에-적는-항목) |
| [`FilterProps`](api-engine.md#filterprops) | 타입 | `filter` — `FilterSpec` 에서 다른 칸이 맡는 것을 뺀 것. |  |
| [`FilterRender`](api-engine.md#filterrender) | 타입 | 필터 입력 렌더러 — 필드(`FilterField`: 값 · 연산자 · 바꾸는 함수)를 받아 입력 UI 를 그린다. |  |
| [`FilterSource`](api-engine.md#filtersource) | 타입 | 필터 구역 |  |
| [`FilterSpec`](api-engine.md#filterspec) | 타입 | 컬럼 정의에 붙는 필터 선언. |  |
| [`FilterSpecCommon`](api-engine.md#filterspeccommon) | 타입 | kind 와 무관한 공통 항목 |  |
| [`FilterSpecInput`](api-engine.md#filterspecinput) | 타입 | 컬럼 정의의 `filter` 자리 — **쓰기용(좁혀진)** 모양. |  |
| [`FilterSpecOf`](api-engine.md#filterspecof) | 타입 | 컬럼 정의의 filter 자리 — kind 객체를 넣으면 value/operator 가 좁혀진다 |  |
| [`FilterSpecOfId`](api-engine.md#filterspecofid) | 타입 | 등록된 문자열 id 로 좁히는 버전 (`FilterKindRegistry` 병합 후) |  |
| [`FilterStage`](api-engine.md#filterstage) | 타입 | `kokotable`과 같은 선언입니다. 같은 입력에서 모든 조건을 계산하고 모두 만족한 행만 다음 단계에 넘긴다. | [Python 백엔드 API › 요청](guides/backend-python-api.md#요청) |
| [`FilterValueError`](api-engine.md#filtervalueerror) | 클래스 | 필터 값을 해석할 수 없다 |  |
| [`FilterVisibility`](api-engine.md#filtervisibility) | 타입 | 필터 구역에서의 표시 — `"visible"`(보임) 또는 `"hidden"`(필터 구역에서 뺌). |  |
| [`FlatItem`](api-engine.md#flatitem) | 타입 | 가상화용 평탄화 항목. |  |
| [`FlattenOptions`](api-engine.md#flattenoptions) | 타입 | `flattenGroups` 의 인자 — 펼친 그룹 경로 키와 말단 행까지 그릴지(`includeLeaves`, 기본 true)를 정한다. |  |
| [`FooterPage`](api-engine.md#footerpage) | 타입 | 바닥 줄(`footer`)이 받는 이 쪽의 모양 — 렌더러가 footer 문맥에 `page` 로 싣는다. |  |
| [`FooterTotalContext`](api-engine.md#footertotalcontext) | 타입 | `footerTotal` · `pageTotal` 이 읽는 footer 문맥 — TanStack footer 문맥에 렌더러가 `page` 를 더한 것. |  |
| [`FooterTotalFn`](api-engine.md#footertotalfn) | 타입 | `footerTotal` 이 합치는 집계 — 그룹 노드의 값끼리 다시 합칠 수 있는 것만. |  |
| [`GroupExpansionRequest`](api-engine.md#groupexpansionrequest) | 타입 | 백엔드 `GroupExpansion` 과 1:1 |  |
| [`GroupNode`](api-engine.md#groupnode) | 타입 | 백엔드 `GroupNode` 와 1:1 — 한 레벨의 그룹 하나 | [Node 백엔드 API › 타입](guides/backend-node-api.md#타입) |
| [`GroupOptions`](api-engine.md#groupoptions) | 타입 | `groupRows` 의 인자 — 그룹 컬럼 순서 · 컬럼 정의 · 집계 명세 · 라벨 해석기 · 정렬 · 점유율 분모를 담는다. |  |
| [`GroupPath`](api-engine.md#grouppath) | 타입 | 그룹 경로 — `[{ key: "department", value: "영업부" }, ...]` |  |
| [`GroupPathItem`](api-engine.md#grouppathitem) | 타입 | 백엔드 `GroupPathItem` — 그룹 경로의 한 단계 | [Python 백엔드 API › 요청](guides/backend-python-api.md#요청) |
| [`GroupTreeNode`](api-engine.md#grouptreenode) | 타입 | 그룹 트리 노드 — **클라이언트 트리**다. | [그룹핑 › 코드로 펼치기](guides/grouping.md#코드로-펼치기) |
| [`GroupingResult`](api-engine.md#groupingresult) | 타입 | `useGrouping` 이 돌려주는 클라이언트 그룹핑 결과다 |  |
| [`GroupingTransform`](api-engine.md#groupingtransform) | 타입 | 그룹 값을 묶는 단위 — 날짜는 일 · 월 · 분기 · 연, 금액은 만 · 10만 · 100만 · 1천만 · 1억 구간이나 직접 정한 구간(`range:5000`). | [Rust 백엔드 API › 요청과 응답 타입](guides/backend-rust-api.md#요청과-응답-타입) |
| [`GroupingTransforms`](api-engine.md#groupingtransforms) | 타입 | 열 id → 묶는 단위 |  |
| [`GroupsResult`](api-engine.md#groupsresult) | 타입 | 백엔드 `servers/python/src/kokotable_server/serialize.py` 의 `GroupsResult` 와 1:1. | [Python 백엔드 API › 응답](guides/backend-python-api.md#응답) |
| [`HavingOperator`](api-engine.md#havingoperator) | 타입 | HAVING 조건의 비교 연산자 — 같음 · 다름 · 초과 · 이상 · 미만 · 이하. | [Rust 백엔드 API › 피벗 타입](guides/backend-rust-api.md#피벗-타입) |
| [`HeaderDefRef`](api-engine.md#headerdefref) | 타입 | 헤더 정의 참조 — 렌더러 헤더 정의의 id 또는 정의 객체. |  |
| [`HeaderMeta`](api-engine.md#headermeta) | 타입 | 열 meta 의 헤더 슬라이스 — 칸·머리글 정렬, 머리글 툴팁, 헤더 정의를 담는다. |  |
| [`HeaderProp`](api-engine.md#headerprop) | 타입 | `header` — 글자, 또는 툴팁·헤더 정의까지. |  |
| [`ISO_DATETIME`](api-engine.md#iso_datetime) | 값 | `2026-06-30T15:00:00.000Z` / `2026-06-30T15:00:00+09:00` 같은 ISO 시각 문자열 |  |
| [`KindFilterProps`](api-engine.md#kindfilterprops) | 타입 | kind 객체를 주는 `setFilter` — 연산자·기본값이 그 kind 로 좁혀진다 |  |
| [`KokoAppContext`](api-engine.md#kokoappcontext) | 컴포넌트 · 값 | `<KokoProvider>` 가 채운다. |  |
| [`KokoAppContextValue`](api-engine.md#kokoappcontextvalue) | 타입 | 코어 컨텍스트에 실리는 값 — 기본값과 JSON 꼴 표 옵션의 주소가 쓰는 `fetch` |  |
| [`KokoTableAppDefaults`](api-engine.md#kokotableappdefaults) | 타입 | `<KokoProvider defaults>` 의 표 쪽 값 — 모양 값(밀도 · 머리글 배치 …)은 화면 키트가 따로 읽는다 |  |
| [`LINEAR_OPERATORS`](api-engine.md#linear_operators) | 값 | 선형 연산자 목록 — 백엔드 검증 순서다(UI 후보 순서는 `OPERATORS_BY_VARIANT.linear`). |  |
| [`LIST_OPERATORS`](api-engine.md#list_operators) | 값 | 백엔드가 받는 목록 연산자 목록 — 검증용이다. |  |
| [`LIST_VALUE_OPERATORS`](api-engine.md#list_value_operators) | 값 | 값이 **목록**인 리스트 연산자 — `between` 은 `[lo, hi]` 쌍이라 제외한다. |  |
| [`LabelResolver`](api-engine.md#labelresolver) | 타입 | 컬럼 값 → 표시 라벨. |  |
| [`LinearEditorMeta`](api-engine.md#lineareditormeta) | 타입 | 선형결합 편집기 재료 — **값이 아니다**. |  |
| [`LinearFilterTerm`](api-engine.md#linearfilterterm) | 타입 | 선형결합 필터의 항 하나 — 대상 엔티티(`target_idx`)와 선택적 수량 조건을 담는다. |  |
| [`LinearFilterValue`](api-engine.md#linearfiltervalue) | 타입 | 선형결합 필터 값 — 1:N 관계(`relation`)에 "무엇을 몇 개" 조건(`terms`)을 거는 wire 모양이다. |  |
| [`LinearMeta`](api-engine.md#linearmeta) | 타입 | 열 meta 의 선형결합 슬라이스 — 값에 실리는 기본 설정(`linearConfig`)과 화면 전용 편집기 재료(`linearEditor`)를 담는다. |  |
| [`LinearOperator`](api-engine.md#linearoperator) | 타입 | 선형(수량 조건) 필터 연산자 — `linearExact` · `linearContains` · `linearExists`. |  |
| [`LinearOperatorName`](api-engine.md#linearoperatorname) | 타입 | 선형결합 필터 연산자 — 정확히(`linearExact`) · 수량 조건 포함(`linearContains`) · 존재만(`linearExists`). |  |
| [`LinearProps`](api-engine.md#linearprops) | 타입 | 선형 — 수량 조건 필터 |  |
| [`LinearQuantityOp`](api-engine.md#linearquantityop) | 타입 | 수량 비교 연산자 — 백엔드 `LINEAR_QUANTITY_OPERATORS` 와 같다 |  |
| [`LinearTargetOption`](api-engine.md#lineartargetoption) | 타입 | 선형결합 대상 후보 한 건 — 화면에는 `[코드] 이름`, 값에는 `idx` 가 실린다 |  |
| [`LinkMeta`](api-engine.md#linkmeta) | 타입 | 열 meta 의 링크 슬라이스 — 링크 선언(`link`)을 담는다. |  |
| [`LinkSpec`](api-engine.md#linkspec) | 타입 | 링크 칸의 선언 — 행에서 앱 안 경로를 만드는 `to` 와 외부 URL 허용 여부 `external`. |  |
| [`ListOperator`](api-engine.md#listoperator) | 타입 | 목록 필터 연산자 — 선택지 고르기(`inArray` · `notInArray`)와 `in` · `notIn` · `between` 등. |  |
| [`LocalStoragePresetStoreOptions`](api-engine.md#localstoragepresetstoreoptions) | 타입 | `createLocalStoragePresetStore` 의 옵션이다 |  |
| [`MAX_TEXT_LOGIC_TERMS`](api-engine.md#max_text_logic_terms) | 값 | 항 수 상한 — 서버 파서와 같은 값. |  |
| [`MatchContext`](api-engine.md#matchcontext) | 타입 | 필터 판정에 쓰는 바깥 문맥 — 지금은 상대 기간 기준 시각(`now`) 하나다. |  |
| [`MemoryPresetStoreOptions`](api-engine.md#memorypresetstoreoptions) | 타입 | `createMemoryPresetStore` 의 옵션이다 |  |
| [`NUMBER_GROUPING_TRANSFORMS`](api-engine.md#number_grouping_transforms) | 값 | 숫자 열에 고를 수 있는 단위 — 작은 단위부터 |  |
| [`NUMBER_OPERATORS`](api-engine.md#number_operators) | 값 | 백엔드가 받는 숫자 연산자 목록 — 검증용이며 순서는 UI 노출 순서가 아니다. |  |
| [`NUMERIC_AGG_KEYS`](api-engine.md#numeric_agg_keys) | 값 | 숫자 컬럼에 뜨는 집계 (내장 세트 기준 — 동적 조회는 `aggregationKeysFor("number", registry)`) |  |
| [`NumberBound`](api-engine.md#numberbound) | 타입 | 숫자 범위의 한쪽 끝 — `null` 이면 그쪽이 열린 범위다. |  |
| [`NumberFilterValue`](api-engine.md#numberfiltervalue) | 타입 | 단일 값 · 범위 `[lo, hi]`(빈 쪽 null) · `isEmpty` 방향 boolean. |  |
| [`NumberFormat`](api-engine.md#numberformat) | 타입 | 숫자 표기 — 숫자 열만 |  |
| [`NumberOperator`](api-engine.md#numberoperator) | 타입 | 숫자 필터 연산자 — 비교, 범위(`between` · `betweenInclusive` · `outsideRange`), 비어 있음(`isEmpty`). |  |
| [`NumberProps`](api-engine.md#numberprops) | 타입 | `number` 열의 props — 공통 칸(`ColumnProps`)을 숫자 열로 좁힌 것이다. |  |
| [`OFFERED_OPERATORS`](api-engine.md#offered_operators) | 값 | variant 별 **노출 연산자** — 컬럼을 만들 때 드롭다운에 실제로 띄우는 축약본. |  |
| [`OPERATORS_BY_VARIANT`](api-engine.md#operators_by_variant) | 값 | variant → 연산자 후보. |  |
| [`OP_SYMBOLS`](api-engine.md#op_symbols) | 값 | 텍스트 논리식 — `배추 ∨ ¬김치` 처럼 글리프로 항을 잇는다. |  |
| [`OptionLabelKey`](api-engine.md#optionlabelkey) | 타입 | 코어가 열 정의에 써넣는 선택지 문구의 자리 |  |
| [`OptionLabels`](api-engine.md#optionlabels) | 타입 | 코어가 열 정의에 써넣는 선택지 문구 — 렌더러 문구 꾸러미(`KokoProvider labels`)가 덮어쓴다 |  |
| [`OptionList`](api-engine.md#optionlist) | 타입 | 고정 선택지 목록 — `OptionItem` 의 읽기 전용 배열. |  |
| [`OptionValue`](api-engine.md#optionvalue) | 타입 | 열 값 타입 → 선택지 값 타입. |  |
| [`Options`](api-engine.md#options) | 타입 | 열의 `options` 칸 — 고정 목록, `load(fn)`, `cascade(...)` | [Java 백엔드 API › Options](guides/backend-java-api.md#options) |
| [`OptionsMeta`](api-engine.md#optionsmeta) | 타입 | `ColumnMeta` 슬라이스 |  |
| [`PERIODS`](api-engine.md#periods) | 값 | 상대 기간 토큰(`today`·`thisMonth`·`last30days` …) → 기준 시각에서 반열림 구간 `[start, end)` 을 내는 함수 — 백엔드 servers/python/src/kokotable_server/query/filt… |  |
| [`PERIOD_TOKENS`](api-engine.md#period_tokens) | 값 | `inPeriod` 연산자가 받는 상대 기간 토큰 목록 — `PERIODS` 의 키다. |  |
| [`PIVOT_SEPARATOR`](api-engine.md#pivot_separator) | 값 | 피벗 축 노드 키에서 상위 값과 하위 값을 잇는 구분자(`\|`) — 열 leaf 키가 `값1\|값2` 꼴이 된다. |  |
| [`Pagination`](api-engine.md#pagination) | 타입 | 요청의 페이지 — 0부터 세는 `pageIndex` 와 쪽당 행 수 `pageSize`(TanStack `PaginationState` 와 같은 모양)다. | [애드온 › 표에 넣기](guides/addons.md#표에-넣기) |
| [`PaginationInfo`](api-engine.md#paginationinfo) | 타입 | 페이지 구역이 읽는 페이지 상태 — 지금 쪽(`pageIndex`, 0부터), 쪽당 행 수, 전체 건수, 전체 쪽 수다. |  |
| [`PaginationSource`](api-engine.md#paginationsource) | 타입 | 페이지네이션 구역 |  |
| [`ParsedDate`](api-engine.md#parseddate) | 타입 | `parseDateValue` 의 결과 — 읽은 시각과 시각 표기 없이 날짜만 적혔는지(`dateOnly`)를 담는다. |  |
| [`ParsedTextLogic`](api-engine.md#parsedtextlogic) | 타입 | `parseTextLogic` 의 결과 — 항을 잇는 방식(`or` ∨ · `and` ∧)과 항 목록. |  |
| [`PassOperator`](api-engine.md#passoperator) | 타입 | 서버가 필터를 건너뛰는 연산자 — 값 해석을 호출부가 전담한다 |  |
| [`PassThroughProps`](api-engine.md#passthroughprops) | 타입 | `setProps` — 이름 붙은 메서드가 없는 TanStack 칸(`footer` · `accessorFn` · `enableHiding` · `enablePinning` …)을 그대로 넘기는 길. |  |
| [`PeriodFilterValue`](api-engine.md#periodfiltervalue) | 타입 | 상대 기간 토큰 (`thisMonth` …) — 백엔드 `servers/python/src/kokotable_server/query/filters/date.py` 와 1:1 |  |
| [`PivotAxisNode`](api-engine.md#pivotaxisnode) | 타입 | `kokotable`과 같은 선언입니다. 피벗 축 트리의 노드 하나 — 축 값과 라벨, 상위 경로를 이은 `key`, 깊이와 하위 노드를 담는다. |  |
| [`PivotCsvOptions`](api-engine.md#pivotcsvoptions) | 타입 | CSV에 표시할 값과 행 머리 · 소계 · 총계 · 접힘 설정. |  |
| [`PivotHaving`](api-engine.md#pivothaving) | 타입 | 피벗 HAVING 조건 — 말단 행 묶음의 집계값(`agg(source)`)을 `value` 와 비교해 통과한 행만 남긴다. |  |
| [`PivotOptions`](api-engine.md#pivotoptions) | 타입 | `runClientPivot` 의 선택 인자 — 축 라벨을 찾을 컬럼 정의 · 라벨 해석기 · 집계 레지스트리. |  |
| [`PivotShowAs`](api-engine.md#pivotshowas) | 타입 | `kokotable`과 같은 선언입니다. 합계 대비 비율 또는 같은 부모 아래 행끼리의 누계 · 차이 · 순위. |  |
| [`PivotValueFormat`](api-engine.md#pivotvalueformat) | 타입 | `kokotable`과 같은 선언입니다. 피벗 값의 단위 · 소수 자리와 백분율 표시. |  |
| [`PivotView`](api-engine.md#pivotview) | 타입 | 피벗 보기 — 축마다 | [피벗 설정 패널 › 결과 화면 — PivotView](guides/pivot-panel.md#결과-화면--pivotview) |
| [`PresetDensity`](api-engine.md#presetdensity) | 타입 | 프리셋에 저장하는 표 밀도(행 간격) 값이다 |  |
| [`PresetInput`](api-engine.md#presetinput) | 타입 | `save` 입력 — `id` 가 있으면 갱신, 없으면 생성 |  |
| [`PresetPatch`](api-engine.md#presetpatch) | 타입 | `Presets.update` 로 바꿀 수 있는 프리셋 필드다 |  |
| [`PresetScope`](api-engine.md#presetscope) | 타입 | `"user"` = 나만 · `"shared"` = 같은 표를 쓰는 모두 |  |
| [`PresetSearchPart`](api-engine.md#presetsearchpart) | 타입 | 검색 부분만 — `usePresets` 없이 `useTableSearch({ initial })` 에 넘길 때 |  |
| [`PresetState`](api-engine.md#presetstate) | 타입 | 프리셋에 저장하는 열 배치·검색·표시 상태. |  |
| [`Presets`](api-engine.md#presets) | 타입 | `usePresets` 가 돌려주는 프리셋 도구다 |  |
| [`RELATION_CONDITION_OPERATORS`](api-engine.md#relation_condition_operators) | 값 | 조건 연산자 전체 — `type` 을 모르는 하위 컬럼이 받는 목록 |  |
| [`RELATION_OPERATORS`](api-engine.md#relation_operators) | 값 | 관계 연산자 목록 — `hasAny` · `hasAll` · `hasChild` · `hasNotChild`. |  |
| [`RELATION_OPERATORS_BY_TYPE`](api-engine.md#relation_operators_by_type) | 값 | 하위 컬럼 타입별 조건 연산자 — **첫 번째가 기본값**이다. |  |
| [`ReadUrlSearchStateOptions`](api-engine.md#readurlsearchstateoptions) | 타입 | `readUrlSearchState` 의 옵션이다 |  |
| [`RefetchReason`](api-engine.md#refetchreason) | 타입 | 재조회 이유 — `TableData.refetchReason` · `ContentStatus.refetchReason` |  |
| [`RegisteredFilterSpec`](api-engine.md#registeredfilterspec) | 타입 | 등록된 kind(내장 + augmentation) 하나하나에 대한 좁혀진 spec 의 유니온. |  |
| [`Registry`](api-engine.md#registry) | 타입 | 확장점 공통 레지스트리 (설계 문서 4절). | [확장 계약 설계 › Registry 직접 쓰기](extension-design.md#registry-직접-쓰기) |
| [`RegistryPatch`](api-engine.md#registrypatch) | 타입 | 레지스트리를 바꾸는 명세다 |  |
| [`RelationCondition`](api-engine.md#relationcondition) | 타입 | 관계 필터 조건 하나 — 자식 행의 컬럼 경로에 비교 연산자와 값을 건다. |  |
| [`RelationConditionGroup`](api-engine.md#relationconditiongroup) | 타입 | 관계 필터 조건 묶음 — 같은 자식 행 하나가 묶음 안 조건을 모두(AND) 만족해야 한다. |  |
| [`RelationConditionOperator`](api-engine.md#relationconditionoperator) | 타입 | 관계 조건 한 줄의 연산자 — `RelationCondition["operator"]` 와 같다 |  |
| [`RelationFilterValue`](api-engine.md#relationfiltervalue) | 타입 | 관계(1:N) 필터 값 — 조건 묶음 목록, 묶음끼리는 `hasAny` 면 OR · `hasAll` 이면 AND 로 묶인다. |  |
| [`RelationInnerColumn`](api-engine.md#relationinnercolumn) | 타입 | 관계 열(`h.relation`)의 하위 컬럼 하나 — 조건 편집기에서 고를 필드와, 그 연산자 · 값 입력을 정하는 `type` · `operators` · `options`. |  |
| [`RelationInnerOption`](api-engine.md#relationinneroption) | 타입 | `type: "select"` 하위 컬럼의 값 선택지 |  |
| [`RelationKindValue`](api-engine.md#relationkindvalue) | 타입 | `{ groups }` · `hasChild`/`hasNotChild` 는 방향 boolean |  |
| [`RelationMeta`](api-engine.md#relationmeta) | 타입 | 열 meta 의 관계 슬라이스 — 하위 컬럼 목록(`relationColumns`)을 담는다. |  |
| [`RelationOperator`](api-engine.md#relationoperator) | 타입 | 관계(1:N 자식 행) 필터 연산자 — 조건에 맞는 자식이 하나라도 / 모두(`hasAny` · `hasAll`), 자식 있음 / 없음(`hasChild` · `hasNotChild`). |  |
| [`RelationOperatorName`](api-engine.md#relationoperatorname) | 타입 | 1:N 관계 필터 연산자 |  |
| [`RelationProps`](api-engine.md#relationprops) | 타입 | 관계 — 1:N 자식 행에 조건을 거는 필터. |  |
| [`RelationTreeLevels`](api-engine.md#relationtreelevels) | 타입 | 나무 하위 컬럼 key → 단계 필드. |  |
| [`RowValueReader`](api-engine.md#rowvaluereader) | 타입 | 행과 열 경로를 받아 값을 돌려준다 |  |
| [`SERVER_AGG_KEYS`](api-engine.md#server_agg_keys) | 값 | 백엔드가 실제로 계산할 수 있는 집계 (내장 세트 기준 — 동적 조회는 `serverAggregationKeys(registry)`) |  |
| [`SafeLinkHrefOptions`](api-engine.md#safelinkhrefoptions) | 타입 | `safeLinkHref` 의 옵션 — `allowExternal` 을 켜면 `http:` · `https:` 절대 URL 도 통과시킨다. |  |
| [`SanitizeSearchStateOptions`](api-engine.md#sanitizesearchstateoptions) | 타입 | `sanitizeSearchState` 의 옵션이다 |  |
| [`SavePresetOptions`](api-engine.md#savepresetoptions) | 타입 | `Presets.save` 의 옵션이다 |  |
| [`SearchHistory`](api-engine.md#searchhistory) | 타입 | `useSearchHistory` 가 돌려주는 검색 이력 조작이다 |  |
| [`SearchState`](api-engine.md#searchstate) | 타입 | 사용자가 편집/적용하는 검색 상태. |  |
| [`SearchStatePatch`](api-engine.md#searchstatepatch) | 타입 | `patchImmediate` 에 주는 부분 상태 — `columnFilterFns` 의 값이 `undefined` 인 키는 그 컬럼의 연산자를 지운다 |  |
| [`SelectOption`](api-engine.md#selectoption) | 타입 | select/multiSelect 필터의 선택지 |  |
| [`SelectionSource`](api-engine.md#selectionsource) | 타입 | 선택 액션바 — 콘텐츠 구역에 얹히는 부가 계약 |  |
| [`ServerPivotLongOptions`](api-engine.md#serverpivotlongoptions) | 타입 | `serverPivotResultFromLong` 의 옵션 — 축 값 라벨 바꾸기와 행 순서를 정한다. |  |
| [`ServerPivotLongResponse`](api-engine.md#serverpivotlongresponse) | 타입 | `kokotable-server` 의 `TableQuery.pivot` 이 주는 long 형식 응답(`PivotLongResult`). |  |
| [`ServerPivotOptions`](api-engine.md#serverpivotoptions) | 타입 | `serverPivotResult` 의 옵션 — 축 값 라벨 바꾸기·값 키·행 순서를 정한다. |  |
| [`ServerPivotResponse`](api-engine.md#serverpivotresponse) | 타입 | 백엔드 `PivotBuilder` 응답. |  |
| [`SizingProps`](api-engine.md#sizingprops) | 타입 | 폭 셋 — `setSizing` 이 받는 것과 같다 |  |
| [`SortEntry`](api-engine.md#sortentry) | 타입 | 정렬 항목 하나 — 열 id 와 방향(`desc`). |  |
| [`SortMeta`](api-engine.md#sortmeta) | 타입 | 열 meta 의 정렬 슬라이스 — `sortExpandsTo`(정렬할 때 서버에 대신 보낼 필드)를 담는다. |  |
| [`SortSource`](api-engine.md#sortsource) | 타입 | 정렬 — **구역이 아니라 계약이다.** 테이블에서는 정렬 UI 가 헤더에 붙으므로 콘텐츠 구역 안에 그려진다. |  |
| [`TEXT_OPERATORS`](api-engine.md#text_operators) | 값 | 백엔드가 받는 글자 연산자 목록 — 검증용이며 순서는 UI 노출 순서가 아니다(그것은 `OPERATORS_BY_VARIANT`). |  |
| [`TRANSFORMS_BY_TYPE`](api-engine.md#transforms_by_type) | 값 | 컬럼 타입별 사용 가능한 변환 — 백엔드 `COLUMN_TYPE_TRANSFORMS` 와 같다 |  |
| [`TRANSFORM_LABELS`](api-engine.md#transform_labels) | 값 | 피벗 축 변환 → 화면 라벨(`month` → "월", `range_10k` → "1만 단위") — 변환 고르기 메뉴에 쓴다. |  |
| [`TableBundle`](api-engine.md#tablebundle) | 타입 | 조립 결과 — 클라이언트(`useClientTable`)·서버(`useServerTable`)·둘을 고르는 `useTable` 모두 이 모양이다. |  |
| [`TableColumnDef`](api-engine.md#tablecolumndef) | 타입 | 이 패키지의 컬럼 정의 = TanStack `ColumnDef` + `meta` + `filter`. |  |
| [`TableData`](api-engine.md#tabledata) | 타입 | 2층 데이터 — 지금 요청의 행 · 전체 건수 · 응답 meta · 그룹 노드와 조회 상태(불러오는 중 · 오류 · 재조회 이유), `refetch` 를 담는다. |  |
| [`TableDataOptions`](api-engine.md#tabledataoptions) | 타입 | 2층 데이터 훅의 기본 옵션 — 요청과, 서버 모드의 `queryFn` · `queryKey` 또는 클라이언트 모드의 원본 배열 `data` 를 받는다. |  |
| [`TableExport`](api-engine.md#tableexport) | 타입 | `useTableExport` 가 돌려주는 내보내기 도구 묶음이다 |  |
| [`TableMode`](api-engine.md#tablemode) | 타입 | `"server"` — 요청을 그대로 서버에 보낸다 |  |
| [`TableSearch`](api-engine.md#tablesearch) | 타입 | 1층 — 검색 상태. |  |
| [`TableSearchOptions`](api-engine.md#tablesearchoptions) | 타입 | `useTableSearch` 의 옵션 — 열 정의, 초기 검색 상태 · 연산자, 검색 방식(버튼 · 자동)과 지연, 적용 직후 콜백을 받는다. |  |
| [`TextFilterValue`](api-engine.md#textfiltervalue) | 타입 | 문자열 하나(논리식 포함). |  |
| [`TextLogicError`](api-engine.md#textlogicerror) | 클래스 | 텍스트 논리식 문법 위반 — 서버 `TextLogicValue.parse` 의 `ValueError` 와 같은 자리 · 같은 문구다. |  |
| [`TextLogicTerm`](api-engine.md#textlogicterm) | 타입 | 텍스트 논리식의 항 하나 — 찾을 글(`text`)과 부정(`¬`) 여부. |  |
| [`TextOperator`](api-engine.md#textoperator) | 타입 | 필터 연산자 — 백엔드 `servers/python/src/kokotable_server/request.py` 와 1:1 대응한다. |  |
| [`TextProps`](api-engine.md#textprops) | 타입 | `text` 열의 props — 공통 칸(`ColumnProps`)을 글자 열로 좁힌 것이다. |  |
| [`ToggleSortOptions`](api-engine.md#togglesortoptions) | 타입 | `SortSource.toggleSort` 의 옵션 — 방향 고정(`desc`)과 다중 정렬(`multi`)을 정한다. |  |
| [`TransformedValue`](api-engine.md#transformedvalue) | 타입 | `applyTransform` 의 결과 — 묶음 키가 되는 변환 값과 축 헤더에 보일 라벨. |  |
| [`UnregisteredFilterSpec`](api-engine.md#unregisteredfilterspec) | 타입 | 등록되지 않은 kind 객체를 **인라인**으로 쓸 때 — 좁힐 근거가 없으므로 연산자·기본값을 여기서 줄 수 없다. |  |
| [`UrlSync`](api-engine.md#urlsync) | 타입 | `useUrlSync` 가 돌려주는 값이다 |  |
| [`UseGroupingOptions`](api-engine.md#usegroupingoptions) | 타입 | `useGrouping` 의 옵션이다 |  |
| [`UsePresetsOptions`](api-engine.md#usepresetsoptions) | 타입 | `usePresets` 의 옵션이다 |  |
| [`UseSearchHistoryOptions`](api-engine.md#usesearchhistoryoptions) | 타입 | `useSearchHistory` 의 옵션이다 |  |
| [`UseTableDataOptions`](api-engine.md#usetabledataoptions) | 타입 | `useTableData` 의 옵션이다 |  |
| [`UseTableExportOptions`](api-engine.md#usetableexportoptions) | 타입 | `useTableExport` 의 세 번째 인자다 |  |
| [`UseUrlSyncOptions`](api-engine.md#useurlsyncoptions) | 타입 | `useUrlSync` 의 옵션이다 |  |
| [`VALUELESS_OPERATORS`](api-engine.md#valueless_operators) | 값 | 값을 소비하지 않는 연산자 — 입력창을 그리지 않는다 |  |
| [`ValueOfKey`](api-engine.md#valueofkey) | 타입 | 행 타입 `T` 에서 키 `K` 의 값 타입. |  |
| [`ValuelessOperator`](api-engine.md#valuelessoperator) | 타입 | 값을 받지 않는 연산자 — `empty` · `notEmpty` · `isEmpty` · `hasChild` · `hasNotChild`. |  |
| [`VirtualColumnSpec`](api-engine.md#virtualcolumnspec) | 타입 | 식 열 하나의 정의 — 서버(클라이언트 모드는 표 엔진)가 평가할 식 `expr`(필드는 `{key}` 꼴)과 값 타입. |  |
| [`VisibilitySpec`](api-engine.md#visibilityspec) | 타입 | 열의 `visibility` 칸(= `setVisibility`) — 표(`column`)와 필터 구역(`filter`)에서의 표시를 따로 정한다. |  |
| [`WireRequestOptions`](api-engine.md#wirerequestoptions) | 타입 | `toWireRequest` 의 옵션 — 서버로 보낼 본문을 만들 때 서버 집계를 가려낼 레지스트리. |  |
| [`aggRenderOf`](api-engine.md#aggrenderof) | 함수 | 합성 집계 렌더러 읽기 — 없으면 `undefined` |  |
| [`aggregateRows`](api-engine.md#aggregaterows) | 함수 | 행 묶음에 집계 명세를 적용한다 |  |
| [`aggregateValues`](api-engine.md#aggregatevalues-1) | 함수 | 값 배열 하나에 집계 함수 하나를 적용한다. |  |
| [`aggregationKeysFor`](api-engine.md#aggregationkeysfor) | 함수 | `dataType` 에 뜨는 집계 키. |  |
| [`aggregationLabel`](api-engine.md#aggregationlabel) | 함수 | 라벨 하나 — 레지스트리에 없으면 id 그대로 |  |
| [`aggregationLabels`](api-engine.md#aggregationlabels) | 함수 | `{ id: label }` — `kind` 로 짧은 라벨을 고른다 |  |
| [`aggregationOf`](api-engine.md#aggregationof) | 함수 | 집계 선언 읽기 — `enableAgg` 의 세 상태(true / false / 미지정)와 함수 목록 |  |
| [`aggregations`](api-engine.md#aggregations) | 값 | 전역 기본 레지스트리. | [집계와 합계 줄 › 서버 모드에서 쓰기](guides/aggregation.md#서버-모드에서-쓰기) |
| [`allGroupPaths`](api-engine.md#allgrouppaths) | 함수 | 트리 전체의 경로 키 — expandAll 용 |  |
| [`applyColumnFilters`](api-engine.md#applycolumnfilters) | 함수 | 컬럼 필터 적용 — 미입력 필터와 "전체" 선택은 건너뛴다. |  |
| [`applyColumnProps`](api-engine.md#applycolumnprops) | 함수 | 공통 칸을 같은 이름 메서드에 정해진 순서로 넘긴다(④): `header` → 폭 → `visibility` → `options` → `filter` → `sort` → `group` → `agg` → `custom` → `cell` → `edi… |  |
| [`applyGlobalFilter`](api-engine.md#applyglobalfilter) | 함수 | globalFilter 적용 — 백엔드 fuzzy 와 같은 규칙(양쪽 공백 제거 + 소문자 부분일치). |  |
| [`applyGroupingTransform`](api-engine.md#applygroupingtransform) | 함수 | 원래 값에 묶는 단위를 씌운다 |  |
| [`applyPagination`](api-engine.md#applypagination) | 함수 | 요청의 `pagination` 으로 행을 자른다 |  |
| [`applyPatch`](api-engine.md#applypatch) | 함수 | 항목 배열에 `RegistryPatch` 를 적용한 새 배열을 돌려준다 |  |
| [`applyPresetState`](api-engine.md#applypresetstate) | 함수 | 프리셋 상태를 `DataTable` 에 적용한다. |  |
| [`applySorting`](api-engine.md#applysorting) | 함수 | 정렬 — 빈 값은 방향과 상관없이 맨 뒤다. |  |
| [`applyTransform`](api-engine.md#applytransform) | 함수 | 값 하나에 변환을 적용한다 |  |
| [`axisKeyOf`](api-engine.md#axiskeyof) | 함수 | 축 명세의 키 — `alias` 가 있으면 그것, 변환이 없으면 `source`, 있으면 `source_transform`. |  |
| [`booleanKind`](api-engine.md#booleankind) | 값 | 백엔드는 `equals` 만 — 값은 참거짓으로 읽는다(`"true"`·`"1"`·`1` 은 참). |  |
| [`builtinKindForVariant`](api-engine.md#builtinkindforvariant) | 함수 | 필터 variant 에 맞는 내장 kind 를 돌려준다 |  |
| [`bundleOf`](api-engine.md#bundleof) | 함수 | 표 객체에서 안쪽 묶음을 꺼낸다. |  |
| [`cascadeGroupLabels`](api-engine.md#cascadegrouplabels) | 함수 | 단계 필드 그룹 값의 라벨 — 통합 열 선택지(`parent` 로 이어진 것)에서 찾는다. |  |
| [`cascadeGroupLevels`](api-engine.md#cascadegrouplevels) | 함수 | 열 id → 단계 필드(두 단계 이상인 통합 열만). |  |
| [`cascadeKind`](api-engine.md#cascadekind) | 값 | 통합 cascade — enum 과 같은 판정에 `meta.cascadeFilterLevels`(레벨별 실제 필드)가 붙는다. |  |
| [`cascadeLevelsOf`](api-engine.md#cascadelevelsof) | 함수 | 단계 필드 읽기 — 없으면 `undefined` |  |
| [`cascadeTreeKind`](api-engine.md#cascadetreekind) | 함수 | 나무 선택 cascade — 값은 경로 목록, 요청에는 단계 필드마다 |  |
| [`cellDecorOf`](api-engine.md#celldecorof) | 함수 | 셀 장식 읽기 — 없으면 빈 객체 |  |
| [`cellText`](api-engine.md#celltext) | 함수 | 칸의 글자 — 값 → 라벨(선택지가 있으면, 배열 값은 쉼표로 이음) → 포맷(종류 · 소수 자릿수). |  |
| [`columnDataType`](api-engine.md#columndatatype-1) | 함수 | 데이터 타입 — 미지정이면 `"text"`. |  |
| [`columnKey`](api-engine.md#columnkey-1) | 함수 | 컬럼 id — `id` 우선, 없으면 `accessorKey` |  |
| [`columnMetaOf`](api-engine.md#columnmetaof) | 함수 | 테이블 인스턴스에서 우리 `ColumnMeta` **전체**를 꺼낸다 |  |
| [`columnValueKind`](api-engine.md#columnvaluekind) | 함수 | 선택지까지 본 데이터 종류 — `enum`(별칭 `select`)이거나 **선택지가 있는 글자 열**이면 `"enum"`, 그 밖은 선언 그대로. |  |
| [`columnVisibility`](api-engine.md#columnvisibility-1) | 함수 | 컬럼 표시 — 미지정이면 `"visible"` | [애드온 › 컴포넌트 목록](guides/addons.md#컴포넌트-목록) |
| [`compareValues`](api-engine.md#comparevalues) | 함수 | 두 값의 앞뒤 — 정렬 · 그룹 · 피벗 축의 순서다. |  |
| [`computedAccessorOf`](api-engine.md#computedaccessorof) | 함수 | 열의 계산 accessor — 앱이 넣은 `accessorFn` 이면 그것, key 경로를 읽기만 하는 기본 accessor 면 `undefined`. |  |
| [`contentSource`](api-engine.md#contentsource-1) | 함수 | 콘텐츠 구역 — 데이터에서 직접. |  |
| [`contentSourceFromTable`](api-engine.md#contentsourcefromtable) | 함수 | 콘텐츠 구역 — 테이블 인스턴스에서. |  |
| [`createFilterKindStore`](api-engine.md#createfilterkindstore) | 함수 | 필터 kind 저장소를 새로 만든다 |  |
| [`createLabelResolver`](api-engine.md#createlabelresolver) | 함수 | 컬럼의 `selectOptions` 에서 라벨을 찾는 해석기. |  |
| [`createRegistry`](api-engine.md#createregistry) | 함수 | `{ id, … }` 항목의 레지스트리를 만든다 |  |
| [`createRowValueReader`](api-engine.md#createrowvaluereader) | 함수 | 열 정의에서 `RowValueReader` 를 만든다. |  |
| [`dateFilterModeOf`](api-engine.md#datefiltermodeof) | 함수 | 날짜 범위 입력 방식 읽기 — 없으면 `undefined` |  |
| [`dateKind`](api-engine.md#datekind) | 값 | date · datetime 공용. |  |
| [`dayAfter`](api-engine.md#dayafter) | 함수 | 그 날 00:00 의 다음 날 00:00 |  |
| [`decodeFilterValues`](api-engine.md#decodefiltervalues) | 함수 | 저장된 값 → 필터 값 — `kind.codec.decode`. |  |
| [`decodePivotView`](api-engine.md#decodepivotview) | 함수 | `encodePivotView` 의 역. | [피벗 페이지 나누기 › 저장한 설정 불러오기](guides/pivot-pages.md#저장한-설정-불러오기) |
| [`decodeUrlSearchState`](api-engine.md#decodeurlsearchstate) | 함수 | `encodeUrlSearchState` 의 역 — koko 인코딩만 읽는다. |  |
| [`defaultAggregationsFor`](api-engine.md#defaultaggregationsfor) | 함수 | `setAgg(true)` 가 함수 목록 없이 불렸을 때 채우는 기본 — 숫자는 합계, 그 외는 고유 개수 |  |
| [`defaultGlobalFilterFields`](api-engine.md#defaultglobalfilterfields) | 함수 | globalFilter 기본 대상 — 선언된 컬럼 중 **텍스트 계열**(`resolveDataKind === "text"`). |  |
| [`dependentFilterOf`](api-engine.md#dependentfilterof) | 함수 | 상위 열에 매인 선택지 읽기 — 없으면 `undefined` |  |
| [`deriveAggregation`](api-engine.md#deriveaggregation) | 함수 | 컬럼 선언(`meta.enableAgg` + `meta.aggregations`)에서 집계 명세를 만든다. |  |
| [`deriveOperators`](api-engine.md#deriveoperators) | 함수 | 컬럼 정의에서 기본 연산자 맵을 만든다. |  |
| [`describeFilter`](api-engine.md#describefilter) | 함수 | kind 경로의 문구 — 값 없는 연산자·빈 값을 먼저 처리하고 `operators[op].describe` 를 부른다. |  |
| [`describeFilterValue`](api-engine.md#describefiltervalue) | 함수 | kind 가 없는 컬럼의 일반 규칙 — 값 모양으로 추정한다. |  |
| [`describeLinear`](api-engine.md#describelinear) | 함수 | 선형결합 필터 — "볼트 ≥2, 너트 (모두 충족)" |  |
| [`describeList`](api-engine.md#describelist) | 함수 | 목록 — 쉼표, 길면 "외 N개" |  |
| [`describeRange`](api-engine.md#describerange) | 함수 | 두 경계 — `a ~ b`, 빈 쪽은 `…`, 둘 다 |  |
| [`describeRelation`](api-engine.md#describerelation) | 함수 | 관계 필터 — 그룹이 전부 "equals 하나" 면 컬럼별 값 묶음, 아니면 그룹 수 |  |
| [`describeScalar`](api-engine.md#describescalar) | 함수 | 스칼라 하나 — 선택지 라벨 · 예/아니오 · 날짜(`YYYY-MM-DD`) · 객체는 JSON |  |
| [`editKindOf`](api-engine.md#editkindof) | 함수 | 편집 입력의 종류 — 준 `kind`, 없으면 데이터 종류와 선택지에서: 참거짓 → `boolean`, 선택지가 있으면 `select`, 숫자 → `number`, 날짜 → `date` · `datetime`, 그 밖 → `text`. |  |
| [`editOf`](api-engine.md#editof) | 함수 | 편집 선언 읽기 — 없으면 `undefined` |  |
| [`editOptionsOf`](api-engine.md#editoptionsof) | 함수 | 고르기 편집의 목록 — 열의 선택지("전체" 항목은 뺌, 문구는 `labels` 로 바꿈). |  |
| [`encodeFilterValues`](api-engine.md#encodefiltervalues) | 함수 | 저장용(JSON 안전) 값으로 — `kind.codec.encode` |  |
| [`encodePivotView`](api-engine.md#encodepivotview) | 함수 | 피벗 보기 → URL-safe base64(`pv=` 값). | [피벗 페이지 나누기 › 저장한 설정 불러오기](guides/pivot-pages.md#저장한-설정-불러오기) |
| [`encodeUrlSearchState`](api-engine.md#encodeurlsearchstate) | 함수 | 검색 상태 → URL-safe base64 (`tp=` 값). | [프리셋 · URL · 기억 › 코드로 링크 만들기](guides/presets-url.md#코드로-링크-만들기) |
| [`enumKind`](api-engine.md#enumkind) | 값 | select / multiSelect — 선택지는 `meta.selectOptions`, 구분은 `filter.variant` |  |
| [`escapeSpreadsheetFormula`](api-engine.md#escapespreadsheetformula) | 함수 | CSV·스프레드시트 수식 주입 방어 — 글자가 `=` `+` `-` `@` 탭·CR 로 시작하면 앞에 `'` 를 붙여 Excel·LibreOffice·Google Sheets 가 수식(`=HYPERLINK(…)`, DDE `=cmd\|' /C ca… |  |
| [`expandCascadeGrouping`](api-engine.md#expandcascadegrouping) | 함수 | 요청에 싣는 그룹 키 — 통합 열은 방식에 따라 단계 필드로 편다. |  |
| [`expandPivotSpec`](api-engine.md#expandpivotspec) | 함수 | 계산 직전에 달력 변환의 위 단계를 채운다. |  |
| [`expandRelationTrees`](api-engine.md#expandrelationtrees) | 함수 | 나무 조건을 평범한 조건 묶음으로 편다 |  |
| [`expandSorting`](api-engine.md#expandsorting) | 함수 | 통합 컬럼의 정렬을 실제 필드로 펼친다. |  |
| [`exportColumnsOf`](api-engine.md#exportcolumnsof) | 함수 | `data.columns` 가 없으면 키만 있는 컬럼으로 (dataType 없음 → 기본 규칙) |  |
| [`exportFormatters`](api-engine.md#exportformatters-1) | 값 | 전역 기본 레지스트리. | [내보내기 › 열마다 값 바꾸기 — defineExportFormatter](guides/export.md#열마다-값-바꾸기--defineexportformatter) |
| [`extractColumnMeta`](api-engine.md#extractcolumnmeta) | 함수 | koko 컬럼 정의에서 AI 용 메타데이터를 추출한다. |  |
| [`extractPresetState`](api-engine.md#extractpresetstate) | 함수 | `DataTable` 에서 저장할 상태를 추출한다. |  |
| [`extractRowValues`](api-engine.md#extractrowvalues) | 함수 | 행에서 컬럼 키 순서대로 값을 뽑는다 | [내보내기 › 엑셀과 PDF — ExportAdapter](guides/export.md#엑셀과-pdf--exportadapter) |
| [`filterAndSortRows`](api-engine.md#filterandsortrows) | 함수 | 페이지 **앞** 단계 — 식 열 값 → 컬럼 필터 → 전역 필터 → 명시한 단계 → 정렬. |  |
| [`filterKindMap`](api-engine.md#filterkindmap) | 함수 | 컬럼 id → 해석된 kind (kind 없는 컬럼은 빠진다) |  |
| [`filterKindVariant`](api-engine.md#filterkindvariant) | 함수 | kind 의 기본 입력 UI 힌트 — `variant` > `dataKind` 유추 > `"custom"` |  |
| [`filterKinds`](api-engine.md#filterkinds) | 값 | 전역 기본 레지스트리 — 내장 kind 는 `filters/kinds/index.ts` 가 여기 등록한다 | [KokoTable props › props](guides/table-screen.md#props) |
| [`filterSourceFromTable`](api-engine.md#filtersourcefromtable) | 함수 | TanStack 인스턴스에서 필터 필드를 뽑는다. | [코어 폴더 지도 › 조회 처리 찾기](source-map.md#조회-처리-찾기) |
| [`filterSpec`](api-engine.md#filterspec-1) | 함수 | 컬럼에 kind 를 주는 타입 안전한 spec — `filter: filterSpec(moneyKind, { defaultOperator: "gte" })`. | [확장 계약 설계 › 열에 연결하기](extension-design.md#열에-연결하기) |
| [`flattenColumnDefs`](api-engine.md#flattencolumndefs) | 함수 | 컬럼 **선언 배열**을 leaf 까지 평탄화한다 |  |
| [`flattenGroups`](api-engine.md#flattengroups) | 함수 | 트리를 화면 순서대로 평탄화한다. |  |
| [`footerTotal`](api-engine.md#footertotal) | 함수 | 바닥 줄 칸 — 열의 `footer` 에 그대로 넣는다. |  |
| [`formatByDataType`](api-engine.md#formatbydatatype) | 함수 | 기본 포맷터 — 순수 함수라 렌더러가 없어도 동작한다 |  |
| [`formatExportValue`](api-engine.md#formatexportvalue) | 함수 | 값 하나를 포맷한다 |  |
| [`formatKoreanAmount`](api-engine.md#formatkoreanamount) | 함수 | 한국식 금액 표기 — 백엔드 `_format_korean` 과 같은 규칙 |  |
| [`formatLocalDate`](api-engine.md#formatlocaldate) | 함수 | 로컬 `YYYY-MM-DD`. |  |
| [`formatLocaleDate`](api-engine.md#formatlocaledate) | 함수 | `Date` → 로캘 날짜(·시각) 문자열 |  |
| [`formatLocaleNumber`](api-engine.md#formatlocalenumber) | 함수 | 숫자 → 로캘 문자열. |  |
| [`formatRowForExport`](api-engine.md#formatrowforexport) | 함수 | 행 하나를 컬럼 순서의 문자열 배열로 — XLSX/PDF 어댑터가 셀 값을 만들 때 쓴다 | [내보내기 › 버튼을 직접 만들어 전체를 엑셀로 받기](guides/export.md#버튼을-직접-만들어-전체를-엑셀로-받기) |
| [`formatValueForExport`](api-engine.md#formatvalueforexport) | 함수 | 값을 내보내기용 문자열로 — 포맷터가 없을 때의 기본 |  |
| [`getValue`](api-engine.md#getvalue) | 함수 | dot-path 값 추출 (lodash `get` 대체 — 코어는 의존성 0 을 유지한다). | [코어 폴더 지도 › 열과 행 정의 찾기](source-map.md#열과-행-정의-찾기) |
| [`groupDepth`](api-engine.md#groupdepth) | 함수 | 트리의 최대 깊이 (그룹 레벨 수) |  |
| [`groupRows`](api-engine.md#grouprows) | 함수 | 행을 그룹 트리로 묶는다. |  |
| [`groupingRangeUnit`](api-engine.md#groupingrangeunit) | 함수 | 구간 단위 — 날짜 단위 · 모르는 이름이면 `undefined` |  |
| [`groupingTransformLabel`](api-engine.md#groupingtransformlabel) | 함수 | 변환한 그룹 값의 라벨 — `202611` → "2026년 11월", `100000`(10만 단위) → "10만~20만" |  |
| [`groupingTransformName`](api-engine.md#groupingtransformname) | 함수 | 단위 이름 — 화면 문구(`names`)에 있으면 그것, 직접 정한 구간은 `format` 의 문구(없으면 금액 표기 "5만"). |  |
| [`groupingTransformsFor`](api-engine.md#groupingtransformsfor) | 함수 | 열 데이터 종류에 맞는 단위 목록 — 날짜도 숫자도 아니면 빈 목록 |  |
| [`hasLogicGlyph`](api-engine.md#haslogicglyph) | 함수 | 문자열에 논리식 글리프(∨ · ∧ · ¬)가 하나라도 있는지 본다. |  |
| [`hasSelectOptions`](api-engine.md#hasselectoptions) | 함수 | 선택지가 선언돼 있는가 — 빈 배열도, 아직 불러오는 중인 `load(fn)` 도 "선언됨"이다 |  |
| [`headerMetaOf`](api-engine.md#headermetaof) | 함수 | 헤더 슬라이스 읽기 — 없으면 빈 객체 |  |
| [`inferFilterVariant`](api-engine.md#inferfiltervariant) | 값 | `dataType` → 기본 필터 UI 종류 (`deriveOperators.inferVariant` 와 같은 표) |  |
| [`inferVariant`](api-engine.md#infervariant) | 함수 | `filter.variant` 미지정 시 데이터 타입에서 유추 |  |
| [`isBlank`](api-engine.md#isblank) | 함수 | 값이 "비어 있음"인가 — NULL/undefined/빈 문자열/공백만 |  |
| [`isBuiltinAggregation`](api-engine.md#isbuiltinaggregation) | 함수 | 내장 키인가 |  |
| [`isColumnGroupDef`](api-engine.md#iscolumngroupdef) | 함수 | 이 선언이 컬럼 그룹(다단 헤더의 묶음 노드)인가 |  |
| [`isContentSource`](api-engine.md#iscontentsource) | 함수 | 값이 이미 `ContentSource` 계약(`getRows` 가 있음)인지 본다 |  |
| [`isDisplayColumn`](api-engine.md#isdisplaycolumn) | 함수 | display 컬럼인가 — id 가 `koko-` 로 시작하거나 accessor 가 없는 컬럼. |  |
| [`isEmptyBound`](api-engine.md#isemptybound) | 함수 | between 경계가 비어 있는가 — 비어 있으면 그쪽은 무한대로 본다 |  |
| [`isFilterHidden`](api-engine.md#isfilterhidden) | 함수 | 필터 구역에서 빠지는가 — `filter.hidden` 이 **명시돼 있으면 그 값**, 없으면 `never` 여부. |  |
| [`isFilterKind`](api-engine.md#isfilterkind) | 함수 | 값이 `defineFilterKind` 로 만든 kind 객체인지 본다 |  |
| [`isFilterSource`](api-engine.md#isfiltersource) | 함수 | 어댑터 — 테이블 인스턴스를 좁은 계약으로 좁힌다. |  |
| [`isFilterValueEmpty`](api-engine.md#isfiltervalueempty) | 함수 | 미입력 판정 — kind 의 `isEmpty`, 없으면 공통 규칙 |  |
| [`isGroupableColumn`](api-engine.md#isgroupablecolumn) | 함수 | 그룹 기준이 될 수 있는가 — **`enableGrouping: true`로 결정된 열만.** 기본은 false. |  |
| [`isGroupingTransform`](api-engine.md#isgroupingtransform) | 함수 | 아는 단위인가 — 정해 둔 이름, `range:<정수>` |  |
| [`isListValueOperator`](api-engine.md#islistvalueoperator) | 함수 | 값이 목록인 연산자(`LIST_VALUE_OPERATORS`)인지 알려 준다 |  |
| [`isNeverVisible`](api-engine.md#isnevervisible) | 함수 | 영구 숨김(`"never"`) — 표시·토글·집계·정렬 후보·내보내기에서 뺀다. |  |
| [`isPaginationSource`](api-engine.md#ispaginationsource) | 함수 | 값이 이미 `PaginationSource` 계약(`getPagination` 이 있음)인지 본다 |  |
| [`isPathWithin`](api-engine.md#ispathwithin) | 함수 | `path` 가 `scope` 노드 자신이거나 그 아래인가 — 노드 범위 단계 펼치기(`expandNodeToDepth`)가 쓴다. |  |
| [`isRegistry`](api-engine.md#isregistry) | 함수 | 값이 레지스트리인지 본다 |  |
| [`isSelectionSource`](api-engine.md#isselectionsource) | 함수 | 값이 이미 `SelectionSource` 계약(`getSelectedRows` 가 있음)인지 본다 |  |
| [`isServerAggregation`](api-engine.md#isserveraggregation) | 함수 | 집계 id 를 백엔드가 계산할 수 있는지(`server: true`) 알려 준다 |  |
| [`isSortSource`](api-engine.md#issortsource) | 함수 | 값이 이미 `SortSource` 계약(`toggleSort` 가 있음)인지 본다 |  |
| [`isUnsetFilterValue`](api-engine.md#isunsetfiltervalue) | 함수 | 필터 값이 미입력인가 — 미입력 필터는 적용하지 않는다 |  |
| [`isValuelessConditionOperator`](api-engine.md#isvaluelessconditionoperator) | 함수 | 값을 안 쓰는 조건 연산자 — 값 입력을 그리지 않는다 |  |
| [`isValuelessOperator`](api-engine.md#isvaluelessoperator) | 함수 | 값을 받지 않는 연산자(`VALUELESS_OPERATORS`)인지 알려 준다 |  |
| [`isVirtualColumn`](api-engine.md#isvirtualcolumn) | 함수 | 컬럼이 가상 경로(관계 · 선형 필터)로 해석되는지 본다 |  |
| [`isoWeek`](api-engine.md#isoweek) | 함수 | ISO 주차 (월요일 시작) |  |
| [`joinCascadePath`](api-engine.md#joincascadepath) | 함수 | 경로 값(위 단계 → 아래 단계)을 하나의 필터 값으로 잇는다. |  |
| [`linearConfigOf`](api-engine.md#linearconfigof) | 함수 | 선형결합 기본 설정 읽기 — 없으면 `undefined` |  |
| [`linearEditorOf`](api-engine.md#lineareditorof) | 함수 | 선형결합 편집기 재료 읽기 — 없으면 `undefined` |  |
| [`linearKind`](api-engine.md#linearkind) | 값 | 선형결합(수량 조건) — `terms` 가 비면 미입력 |  |
| [`linkOf`](api-engine.md#linkof) | 함수 | 링크 선언 읽기 — 없으면 `undefined` |  |
| [`loadDefaultPreset`](api-engine.md#loaddefaultpreset) | 함수 | 기본 프리셋 하나를 미리 읽는다 |  |
| [`localizeOptions`](api-engine.md#localizeoptions) | 함수 | `labelKey` 가 붙은 선택지의 라벨을 주어진 문구로 바꾼다. |  |
| [`looseEquals`](api-engine.md#looseequals) | 함수 | 느슨한 동등 — 서버는 `inner_column == value` 를 컬럼 타입으로 바인딩하므로 정수 컬럼에 문자열 `'2'` 를 주면 PG 가 캐스팅해 `2` 와 일치한다. |  |
| [`matchColumnFilter`](api-engine.md#matchcolumnfilter) | 함수 | 컬럼 필터 하나를 행에 적용한다. |  |
| [`matchDate`](api-engine.md#matchdate) | 함수 | 날짜 필터 하나를 셀 값에 적용한다 |  |
| [`matchDateBetween`](api-engine.md#matchdatebetween) | 함수 | 구간 비교 — 백엔드 `DateFilter._between`. |  |
| [`matchDateSingle`](api-engine.md#matchdatesingle) | 함수 | 단일 비교 — 백엔드 `DateFilter._single` |  |
| [`matchInPeriod`](api-engine.md#matchinperiod) | 함수 | 셀 날짜가 기간 토큰의 구간 `[start, end)` 안에 있는지 본다 |  |
| [`matchIsEmpty`](api-engine.md#matchisempty) | 함수 | 숫자 NULL 필터. |  |
| [`matchLinear`](api-engine.md#matchlinear) | 함수 | 선형결합 필터 — 1:N 관계에 "무엇을 몇 개 이상" 조건을 건다. |  |
| [`matchList`](api-engine.md#matchlist) | 함수 | 리스트 필터 — `inArray` / `notInArray` / `in` / `notIn` 계열. |  |
| [`matchListBetween`](api-engine.md#matchlistbetween) | 함수 | 리스트 `between` — 백엔드는 닫힌 구간(`>= lo && <= hi`) |  |
| [`matchListOperator`](api-engine.md#matchlistoperator) | 함수 | 리스트 연산자 하나로 셀 값을 판정한다 |  |
| [`matchNumber`](api-engine.md#matchnumber) | 함수 | 단일 값 비교 — 백엔드 `NumberFilter` 의 스칼라 분기. |  |
| [`matchRange`](api-engine.md#matchrange) | 함수 | 범위 필터 — `between`(열림) / `betweenInclusive`(닫힘) / `outsideRange`. |  |
| [`matchRelation`](api-engine.md#matchrelation) | 함수 | 관계 필터 — 그룹 내 조건은 AND, 그룹 간은 연산자에 따라 OR(`hasAny`) / AND(`hasAll`). |  |
| [`matchText`](api-engine.md#matchtext) | 함수 | 텍스트 필터 전체 — 논리식이면 항별로 매칭 후 결합한다. |  |
| [`matchTextEmpty`](api-engine.md#matchtextempty) | 함수 | `empty` 판정 — 백엔드는 NULL, 빈 문자열, 공백만 셋 다 |  |
| [`matchTextTerm`](api-engine.md#matchtextterm) | 함수 | 항 하나의 매칭 — 백엔드 `TextFilter._apply_term` 과 의미를 맞춘다. |  |
| [`mergeOperators`](api-engine.md#mergeoperators) | 함수 | 파생 → 초기 오버라이드 → 사용자 변경분 순으로 겹친다. |  |
| [`newPresetId`](api-engine.md#newpresetid) | 함수 | 새 프리셋 id 를 만든다 |  |
| [`newRelationCondition`](api-engine.md#newrelationcondition) | 함수 | 하위 컬럼 하나로 새 조건 한 줄 — 연산자는 그 타입의 첫 번째, 값은 그 타입의 기본값 |  |
| [`normalizeSearchText`](api-engine.md#normalizesearchtext) | 함수 | 검색 정규화 — 공백 전부 제거 + 소문자. |  |
| [`numberFormatOf`](api-engine.md#numberformatof) | 함수 | 숫자 표기 읽기 — 없으면 빈 객체 |  |
| [`numberKind`](api-engine.md#numberkind) | 값 | 내장 숫자 필터 kind — 백엔드 숫자 연산자 전부를 받고, 기본 연산자는 닫힌 범위 `betweenInclusive` 다. |  |
| [`offeredOperators`](api-engine.md#offeredoperators) | 함수 | variant 의 드롭다운에 띄울 연산자 후보를 돌려준다 |  |
| [`operatorTable`](api-engine.md#operatortable) | 함수 | `operators` 표를 이름 목록에서 만든다 |  |
| [`optionsLoadingOf`](api-engine.md#optionsloadingof) | 함수 | 이 열의 `load(fn)` 선택지가 아직 불러오는 중인가 |  |
| [`pageTotal`](api-engine.md#pagetotal) | 함수 | 이 쪽의 합계(또는 개수 · 최소 · 최대 · 평균) — 두 모드에서 같은 뜻이다. |  |
| [`paginateRows`](api-engine.md#paginaterows) | 함수 | 페이지 슬라이스 — 서버 `OFFSET/LIMIT` 과 같은 의미. |  |
| [`paginationSource`](api-engine.md#paginationsource-1) | 함수 | 페이지네이션 계약 — 현재 페이지는 검색 상태가, 총 건수는 데이터가 안다. |  |
| [`paginationSourceFromTable`](api-engine.md#paginationsourcefromtable) | 함수 | TanStack 테이블 인스턴스에서 `PaginationSource` 를 만든다 |  |
| [`parseDateValue`](api-engine.md#parsedatevalue) | 함수 | 필터·셀 값(문자열 · Date · 숫자)을 날짜로 읽는다 |  |
| [`parseTextLogic`](api-engine.md#parsetextlogic) | 함수 | 전송 문자열 → 논리식. |  |
| [`pathKey`](api-engine.md#pathkey) | 함수 | 경로를 문자열 키로 — 확장 상태의 Set 키. |  |
| [`pathsToDepth`](api-engine.md#pathstodepth) | 함수 | 특정 깊이까지의 경로 키 — 단계 펼치기 용 |  |
| [`periodKind`](api-engine.md#periodkind) | 값 | 기간 토큰만 고르는 날짜 컬럼 — `date` kind 의 `inPeriod` 하나를 떼어 낸 것 |  |
| [`pivotCellStages`](api-engine.md#pivotcellstages) | 함수 | 피벗 칸 하나의 원본 행 조건 — 행 · 열 축의 맨 위 단계부터의 값으로 요청 꼴 `filterStages` 를 만든다. | [피벗 색칠 · 차트 › 셀을 눌렀을 때 할 일을 직접 정하기](guides/pivot-visuals.md#셀을-눌렀을-때-할-일을-직접-정하기) |
| [`pivotMatrix`](api-engine.md#pivotmatrix) | 함수 | 표의 머리와 표시 행을 같은 순서로 추출한다. |  |
| [`pivotParamKey`](api-engine.md#pivotparamkey) | 값 | 표 `urlSync` 의 파라미터 이름 → 피벗 보기 파라미터 이름(`tp` 면 `pv`) |  |
| [`pivotToCsv`](api-engine.md#pivottocsv) | 함수 | 피벗의 머리 단계와 표시 행을 CSV로 내보낸다. | [피벗 설정 패널 › CSV와 복사](guides/pivot-panel.md#csv와-복사) |
| [`postRequest`](api-engine.md#postrequest) | 함수 | JSON 꼴 `<KokoTable options={{ endpoint: "/api/…" }}>` 의 전송 — 함수를 못 싣는 직렬화 옵션만 주소를 받는다. |  |
| [`presetToSearchInitial`](api-engine.md#presettosearchinitial) | 함수 | `useTableSearch({ initial })` 에 넘길 검색 초기값 — 마운트 시점에 기본 프리셋을 적용할 때 쓴다. |  |
| [`presetToSearchState`](api-engine.md#presettosearchstate) | 함수 | 프리셋의 검색 부분을 **완전한 SearchState** 로 만든다. |  |
| [`pruneCascadeValues`](api-engine.md#prunecascadevalues) | 함수 | 상위가 바뀌어 더 이상 고를 수 없게 된 하위 **값**을 걷어낸다. |  |
| [`readTextLogic`](api-engine.md#readtextlogic) | 함수 | 전송 문자열 → 논리식. |  |
| [`readUrlSearchState`](api-engine.md#readurlsearchstate) | 함수 | URL 에서 검색 조건을 읽는다 |  |
| [`reconcileColumnOrder`](api-engine.md#reconcilecolumnorder) | 함수 | 저장된 columnOrder 를 현재 컬럼 정의와 맞춘다. |  |
| [`relationColumnsOf`](api-engine.md#relationcolumnsof) | 함수 | 관계 하위 컬럼 읽기 — 없으면 `undefined` |  |
| [`relationConditionDefaultValue`](api-engine.md#relationconditiondefaultvalue) | 함수 | 하위 컬럼·연산자에 맞는 기본값 — string `""` · number `0` · boolean `true` · select 첫 선택지 · isNull 계열 `true`. |  |
| [`relationConditionOperators`](api-engine.md#relationconditionoperators) | 함수 | 이 하위 컬럼에 보일 연산자 — 컬럼 `operators` > `type` 표 > 전체 |  |
| [`relationKind`](api-engine.md#relationkind) | 값 | 내장 관계(1:N) 필터 kind — 자식 행 조건 묶음(`hasAny`·`hasAll`)과 자식 유무(`hasChild`·`hasNotChild`)를 판정하고, 기본 연산자는 `hasAny` 다. |  |
| [`relationTreeKind`](api-engine.md#relationtreekind) | 함수 | 나무 하위 컬럼이 있는 관계 열의 kind — 판정 · 요청 · 문구 모두 `expandRelationTrees` 를 거친 값으로 한다(클라이언트 · 서버가 같다). |  |
| [`relationTreeLevels`](api-engine.md#relationtreelevels-1) | 함수 | 하위 컬럼 목록에서 나무(`type: "tree"`)만 골라 key → 단계 필드로. |  |
| [`resolveCascadeOptions`](api-engine.md#resolvecascadeoptions) | 함수 | 상위 필터 값에 따라 하위 컬럼의 선택지를 좁힌다 |  |
| [`resolveDataKind`](api-engine.md#resolvedatakind) | 함수 | 컬럼 필터를 고를 데이터 종류(`DataKind`)를 정한다 |  |
| [`resolveDefinitionMode`](api-engine.md#resolvedefinitionmode) | 함수 | `mode` 미지정 시의 판정 — `server` 가 있으면 서버 모드 |  |
| [`resolveExportFormatter`](api-engine.md#resolveexportformatter) | 함수 | 컬럼에 쓸 포맷터. |  |
| [`resolveFilterKind`](api-engine.md#resolvefilterkind) | 함수 | 컬럼의 `filter.kind`(객체 또는 등록 id)를 kind 객체로 푼다 |  |
| [`resolveFilterKindRef`](api-engine.md#resolvefilterkindref) | 함수 | `filter.kind` (객체 또는 id) → kind 객체. |  |
| [`resolveMode`](api-engine.md#resolvemode) | 함수 | `mode` 가 없으면 `queryFn` 유무로 서버·클라이언트 모드를 판정한다. |  |
| [`resolveOperatorOptions`](api-engine.md#resolveoperatoroptions) | 함수 | `filter.operators` > kind 의 `offered`(없으면 전체) > `OPERATORS_BY_VARIANT[variant]` |  |
| [`resolvePeriod`](api-engine.md#resolveperiod) | 함수 | 토큰 → 반열림 [start, end). |  |
| [`resolveVariant`](api-engine.md#resolvevariant) | 함수 | `filter.variant` > kind 의 힌트(`variant`/`dataKind`) > `meta.dataType` 유추 |  |
| [`rowContextOf`](api-engine.md#rowcontextof) | 함수 | TanStack 행 → 정의의 행 콜백이 받는 문맥 |  |
| [`runClientPivot`](api-engine.md#runclientpivot) | 함수 | 클라이언트 피벗 — 백엔드 `PivotBuilder` 와 같은 계약으로 계산한다. | [피벗 페이지 나누기 › 서버가 돌려줄 것](guides/pivot-pages.md#서버가-돌려줄-것) |
| [`runClientQuery`](api-engine.md#runclientquery) | 함수 | 클라이언트 모드의 전체 파이프라인 — 서버 QueryBuilder 와 같은 순서로 적용한다. | [클라이언트 모드 › 화면 없이 계산하기](guides/client-mode.md#화면-없이-계산하기) |
| [`sanitizePivotSpec`](api-engine.md#sanitizepivotspec) | 함수 | 저장소에서 온 피벗 명세의 모양 검사 — 축 배열 둘(빈 축 허용) · 값 1개 이상이 아니면 통째로 버린다(`undefined`). |  |
| [`sanitizeSearchState`](api-engine.md#sanitizesearchstate) | 함수 | 신뢰할 수 없는 값(URL·popstate·프리셋 저장소) → 안전한 `Partial<SearchState>`. |  |
| [`selectOptionLabel`](api-engine.md#selectoptionlabel) | 함수 | 컬럼 하나의 저장값 → 선택지 라벨. |  |
| [`selectOptionsOf`](api-engine.md#selectoptionsof) | 함수 | 열의 선택지(저장 모양, 값은 글자) — `setOptions` 의 고정 목록, 또는 `load(fn)` 으로 불러온 것. |  |
| [`selectionSourceFromTable`](api-engine.md#selectionsourcefromtable) | 함수 | TanStack 테이블 인스턴스에서 `SelectionSource` 를 만든다 |  |
| [`serializeFilterValue`](api-engine.md#serializefiltervalue) | 함수 | 요청에 실을 값 — `operators[op].serialize`, 없으면 그대로 |  |
| [`serverAggregationKeys`](api-engine.md#serveraggregationkeys) | 함수 | 백엔드가 계산할 수 있는 집계 키 |  |
| [`serverPivotResult`](api-engine.md#serverpivotresult) | 함수 | 서버 피벗 응답 → 렌더러가 쓰는 `PivotResult`. |  |
| [`serverPivotResultFromLong`](api-engine.md#serverpivotresultfromlong) | 함수 | long 형식 서버 피벗 응답 → `PivotResult`. | [서버 피벗 › usePivot 없이 요청하기](guides/pivot-server.md#usepivot-없이-요청하기) |
| [`setAggRender`](api-engine.md#setaggrender) | 함수 | 합성 집계 렌더러 쓰기 — `aggRenderOf` 의 짝. |  |
| [`setLinearConfig`](api-engine.md#setlinearconfig) | 함수 | 선형결합 기본 설정 쓰기 — `linearConfigOf` 의 짝. |  |
| [`setLinearEditor`](api-engine.md#setlineareditor) | 함수 | 선형결합 편집기 재료 쓰기 — `linearEditorOf` 의 짝. |  |
| [`setRelationColumns`](api-engine.md#setrelationcolumns) | 함수 | 관계 하위 컬럼 쓰기 — `relationColumnsOf` 의 짝. |  |
| [`sortExpandsToOf`](api-engine.md#sortexpandstoof) | 함수 | 정렬 대체 필드 읽기 — 없으면 `undefined` |  |
| [`sortSource`](api-engine.md#sortsource-1) | 함수 | 정렬 계약 — 검색 상태에서. |  |
| [`sortSourceFromTable`](api-engine.md#sortsourcefromtable) | 함수 | TanStack 테이블 인스턴스에서 `SortSource` 를 만든다 |  |
| [`splitCascadePath`](api-engine.md#splitcascadepath) | 함수 | 필터 값 하나를 단계별 값으로 가른다. |  |
| [`splitCascadePaths`](api-engine.md#splitcascadepaths) | 함수 | 경로 값 목록 → 단계 필드별 목록. |  |
| [`textKind`](api-engine.md#textkind) | 값 | 내장 텍스트 필터 kind — 백엔드 텍스트 연산자 전부를 받고, 기본 연산자는 `fuzzy` 다. |  |
| [`textLogicError`](api-engine.md#textlogicerror-1) | 함수 | 논리식 문법 위반의 사유 — 글리프가 없거나 문법이 맞으면 `undefined`. |  |
| [`toAiColumnType`](api-engine.md#toaicolumntype) | 함수 | `filter.variant`(없으면 dataType 유추) → AI 계약 타입 |  |
| [`toContentSource`](api-engine.md#tocontentsource) | 함수 | 테이블 인스턴스나 `ContentSource` 를 받아 `ContentSource` 로 맞춘다 |  |
| [`toDateOnly`](api-engine.md#todateonly) | 함수 | `Date` 인스턴스·ISO 시각 문자열을 `YYYY-MM-DD` 로. |  |
| [`toFilterSource`](api-engine.md#tofiltersource) | 함수 | 컴포넌트 진입점에서 한 번 정규화한다 |  |
| [`toListFilterValue`](api-engine.md#tolistfiltervalue) | 함수 | 리스트 연산자의 값은 **항상 배열**이어야 한다. |  |
| [`toNumber`](api-engine.md#tonumber) | 함수 | 문자열 값을 숫자로 (실패 시 원본 유지 — 백엔드 `_to_number` 와 같다) |  |
| [`toPaginationSource`](api-engine.md#topaginationsource) | 함수 | 테이블 인스턴스나 `PaginationSource` 를 받아 `PaginationSource` 로 맞춘다 |  |
| [`toRegistry`](api-engine.md#toregistry) | 함수 | 배열 · 레지스트리 · undefined 를 모두 레지스트리로 (배열은 `base` 위에 add) |  |
| [`toSelectionSource`](api-engine.md#toselectionsource) | 함수 | 테이블 인스턴스나 `SelectionSource` 를 받아 `SelectionSource` 로 맞춘다 |  |
| [`toServerSpec`](api-engine.md#toserverspec) | 함수 | 서버 계약의 피벗 명세 — 백엔드 넷은 `max_pivot_values` 로 열 상한을 읽고(프론트 이름 그대로면 무시돼 상한이 50 으로 돌아갔다), 집계는 대문자 계약 이름(`"SUM"`)만 받는다. | [서버 피벗 › usePivot 없이 요청하기](guides/pivot-server.md#usepivot-없이-요청하기) |
| [`toSortSource`](api-engine.md#tosortsource) | 함수 | 테이블 인스턴스나 `SortSource` 를 받아 `SortSource` 로 맞춘다 |  |
| [`toWireRequest`](api-engine.md#towirerequest) | 함수 | 서버에 실제로 보내는 본문 — 백엔드 `servers/python/src/kokotable_server/request.py` 의 `TableRequest` 모양으로 맞춘다. |  |
| [`transposePivot`](api-engine.md#transposepivot) | 함수 | 행/열 축 전환 — 두 축이 동등하므로 swap 이면 끝난다 | [피벗 › 행 · 열 · 값 정하기 — PivotSpec](guides/pivot.md#행--열--값-정하기--pivotspec) |
| [`trimTerm`](api-engine.md#trimterm) | 함수 | 논리식 항의 양끝 공백을 지운다 |  |
| [`useAggregationRegistry`](api-engine.md#useaggregationregistry) | 훅 | 가장 가까운 렌더러 Provider 의 집계 레지스트리 — 없으면 undefined(전역 `aggregations` 를 쓴다) |  |
| [`useDataTable`](api-engine.md#usedatatable) | 훅 | 3층 — 1·2층을 TanStack 인스턴스에 연결한다. |  |
| [`useGrouping`](api-engine.md#usegrouping) | 훅 | 클라이언트 그룹핑 — 이미 필터·정렬이 끝난 행을 트리로 묶는다. | [확장 계약 설계 › Registry 직접 쓰기](extension-design.md#registry-직접-쓰기) |
| [`useSearchHistory`](api-engine.md#usesearchhistory) | 훅 | 검색 조건 히스토리 애드온 — 적용된 조건(`params`)만 기록한다. |  |
| [`useTableData`](api-engine.md#usetabledata) | 훅 | 2층 — 데이터. | [기본 HTML과 직접 조립하기 › 표 없이 데이터 조회하기](guides/headless.md#표-없이-데이터-조회하기) |
| [`useTableExport`](api-engine.md#usetableexport) | 훅 | 내보내기 훅 — 계약을 테이블 인스턴스에 묶어 준다. | [확장 계약 설계 › 내보내기 형식](extension-design.md#내보내기-형식) |
| [`useTableInstance`](api-engine.md#usetableinstance) | 훅 | 묶음을 표 객체로 감싼다 |  |
| [`useTableSearch`](api-engine.md#usetablesearch) | 훅 | 1층 — 검색 상태. | [기본 HTML과 직접 조립하기 › 표 없이 데이터 조회하기](guides/headless.md#표-없이-데이터-조회하기) |
| [`useUrlSync`](api-engine.md#useurlsync) | 훅 | URL 동기화 애드온 — 1층이 독립했으므로 바깥에서 얹는 훅이 된다. | [프리셋 · URL · 기억 › URL 동기화 — urlSync](guides/presets-url.md#url-동기화--urlsync) |
| [`valueKeyOf`](api-engine.md#valuekeyof) | 함수 | 값 명세의 키 — `alias` 가 있으면 그것, 없으면 `source_AGG`(`amount_SUM`). |  |
| [`wireOperator`](api-engine.md#wireoperator) | 함수 | 서버 연산자 이름 — `wire`, 없으면 키 그대로 |  |

## kokotable/table

앱 코드가 한 import 줄로 쓰는 이름입니다. 표 만들기(`defineColumns` · `useKokoTable`), `KokoProvider` · `KokoTable` · `TableRoot`, 자리에 놓는 부품이 여기 있습니다. 키트 모양은 `KokoProvider`의 `renderer`에 `kokotable/renderers/<키트>`의 렌더러(`muiRenderer` 등)를 넘겨 고릅니다. 안내: [KokoTable props](guides/table-screen.md) · [덮어쓰기와 확장](customization.md) · [테마](theming.md).

| 이름 | 종류 | 설명 | 안내 |
|---|---|---|---|
| [`AddRowButton`](api-table-components.md#addrowbutton) | 컴포넌트 · 값 | 표 위 '추가' — 편집 창을 빈 값으로 연다. | [애드온 › 컴포넌트 목록](guides/addons.md#컴포넌트-목록) |
| [`AddRowButtonProps`](api-table-props.md#addrowbuttonprops) | 타입 | '추가' 단추의 props. |  |
| [`AggregateChipProps`](api-table-props.md#aggregatechipprops) | 타입 | 그룹 줄의 집계값 하나 — `components.AggregateChip` 이 받는다. | [집계와 합계 줄 › 칩 대신 숫자만 보이기](guides/aggregation.md#칩-대신-숫자만-보이기) |
| [`AppliedFiltersButton`](api-table-components.md#appliedfiltersbutton) | 컴포넌트 · 값 | 적용 조건 단추 — 걸린 조건 수 배지, 누르면 조건 창. | [애드온 › 적용된 조건 보기 — AppliedFiltersButton](guides/addons.md#적용된-조건-보기--appliedfiltersbutton) |
| [`AppliedFiltersButtonProps`](api-table-props.md#appliedfiltersbuttonprops) | 타입 | 현재 조건 요약 단추와 초안 적용 동작. |  |
| [`CardContent`](api-table-components.md#cardcontent) | 컴포넌트 · 값 | 표 인스턴스 없이 조회 결과를 카드 격자로 표시한다. | [모양 바꾸기 › 카드 그리기 — CardContent](guides/shapes.md#카드-그리기--cardcontent) |
| [`CardContentProps`](api-table-props.md#cardcontentprops) | 타입 | 카드의 자료 원천, 반응형 열 수와 행 그리기 함수. |  |
| [`CellContext`](api-table-props.md#cellcontext) | 타입 | 렌더러가 받는 것 — 코어 `CellRenderProps` 에 인스턴스·메타를 더한 것 | [확장 계약 설계 › 셀 표시 규칙](extension-design.md#셀-표시-규칙) |
| [`CellRendererDef`](api-table-props.md#cellrendererdef) | 타입 | 셀 렌더러 정의 하나 — `id`(dataType 이나 장식 슬롯 이름)와 `render`, 선택 조건 `when`·우선순위 `order` 를 담는다. | [확장 계약 설계 › 셀 표시 규칙](extension-design.md#셀-표시-규칙) |
| [`ColumnMenuItemDef`](api-table-props.md#columnmenuitemdef) | 타입 | 컬럼 메뉴 항목 정의 하나 — `ColumnMenuCtx` 를 받는 `MenuItemDef` 다. | [확장 계약 설계](extension-design.md) |
| [`ColumnVisibilityMenu`](api-table-components.md#columnvisibilitymenu) | 컴포넌트 · 값 | 열을 숨기거나 다시 보이고 시작 배치로 되돌린다. | [애드온 › 표에 넣기](guides/addons.md#표에-넣기) |
| [`ColumnVisibilityMenuProps`](api-table-props.md#columnvisibilitymenuprops) | 타입 | `ColumnVisibilityMenu` 의 props — 표와 단추 글, "기본값으로 초기화" 처리. |  |
| [`DateField`](api-table-components.md#datefield) | 컴포넌트 · 값 | 날짜 하나 — 글자 칸 + 달력 단추 | [필터 개요 › 입력칸 직접 만들기 — filter.render](guides/filters.md#입력칸-직접-만들기--filterrender) |
| [`DateRangeField`](api-table-components.md#daterangefield) | 컴포넌트 · 값 | 시작 ~ 끝 두 칸 + 기간 달력 단추 하나 — 칸마다 | [필터 개요 › 입력칸 직접 만들기 — filter.render](guides/filters.md#입력칸-직접-만들기--filterrender) |
| [`DeleteConfirmDialog`](api-table-components.md#deleteconfirmdialog) | 컴포넌트 · 값 | 삭제 확인 — 되돌릴 수 없는 일이라 한 번 묻는다. | [편집 › 편집 창](guides/editing.md#편집-창) |
| [`DeleteConfirmDialogProps`](api-table-props.md#deleteconfirmdialogprops) | 타입 | 삭제 확인 창의 props. |  |
| [`DetailPanelRowContext`](api-table-props.md#detailpanelrowcontext) | 타입 | 펼친 행과 상세 패널의 내용. |  |
| [`EditFormDialog`](api-table-components.md#editformdialog) | 컴포넌트 · 값 | 열 선언으로 만든 편집 창 — 수정과 새 행이 같은 창을 쓴다. | [편집 › 편집 창](guides/editing.md#편집-창) |
| [`EditFormDialogProps`](api-table-props.md#editformdialogprops) | 타입 | 기본 편집 창의 props. |  |
| [`EmptyStateProps`](api-table-props.md#emptystateprops) | 타입 | 조회 결과가 없을 때 표와 안내 문구를 받는다. |  |
| [`ExportButtons`](api-table-components.md#exportbuttons) | 컴포넌트 · 값 | 내보내기 메뉴 — CSV 는 늘, 엑셀 · PDF · 인쇄는 어댑터가 있을 때만. | [내보내기 › 내보내기 버튼 — ExportButtons](guides/export.md#내보내기-버튼--exportbuttons) |
| [`ExportButtonsProps`](api-table-props.md#exportbuttonsprops) | 타입 | `ExportButtons` 의 props — `useExport` 옵션(표 · 엑셀/PDF 어댑터 · 파일 이름)과 단추 글. |  |
| [`FilterArea`](api-table-components.md#filterarea) | 컴포넌트 · 값 | 필터 구역 — 필드마다 | [필터 구역 배치 › 필터 구역에 내용 더하기 — components.FilterArea](guides/filter-layout.md#필터-구역에-내용-더하기--componentsfilterarea) |
| [`FilterAreaProps`](api-table-props.md#filterareaprops) | 타입 | 필터 입력은 source 또는 search 중 하나로 연결한다. |  |
| [`FilterInput`](api-table-components.md#filterinput) | 컴포넌트 · 값 | 필드 하나를 그린다. | [필터 구역 배치 › 화면의 다른 곳에 놓기 — TableRoot](guides/filter-layout.md#화면의-다른-곳에-놓기--tableroot) |
| [`FilterModalButton`](api-table-components.md#filtermodalbutton) | 컴포넌트 · 값 | 검색 조건 편집 창을 여는 단추. | [필터 구역 배치 › 필터 구역에 내용 더하기 — components.FilterArea](guides/filter-layout.md#필터-구역에-내용-더하기--componentsfilterarea) |
| [`FilterModalButtonProps`](api-table-props.md#filtermodalbuttonprops) | 타입 | 조건 창을 여는 단추의 문구와 검색 상태. |  |
| [`FilterStatusContent`](api-table-components.md#filterstatuscontent) | 컴포넌트 · 값 | 지금 걸린 조건 — 전역 검색, 열 조건(초안과의 차이), 바로 걸리는 조건 | [필터 구역 배치 › 화면의 다른 곳에 놓기 — TableRoot](guides/filter-layout.md#화면의-다른-곳에-놓기--tableroot) |
| [`FilterStatusContentProps`](api-table-props.md#filterstatuscontentprops) | 타입 | 적용한 조건과 편집 중인 조건의 비교 기준. |  |
| [`FormulaColumnSection`](api-table-components.md#formulacolumnsection) | 컴포넌트 · 값 | 필터 구역 안의 식 열 카드 줄과 "식 열 추가" 칸. | [KokoTable props › 위치 옮기기 — TableRoot](guides/table-screen.md#위치-옮기기--tableroot) |
| [`FormulaColumnSectionProps`](api-table-props.md#formulacolumnsectionprops) | 타입 | `FormulaColumnSection` 의 props — 화면의 식 열 상태(`useTableScreen().virtualColumns.state`)와 필터 입력 여부. |  |
| [`GetRows`](api-table-props.md#getrows) | 타입 | `kokotable`과 같은 선언입니다. 서버에 조건마다 | [클라이언트 · 서버 고르기 › 같은 선언, 두 모드](guides/data-modes.md#같은-선언-두-모드) |
| [`GetRowsResult`](api-table-props.md#getrowsresult) | 타입 | `kokotable`과 같은 선언입니다. `getRows` 의 결과 — 셋 중 하나. |  |
| [`GroupRow`](api-table-props.md#grouprow) | 타입 | `kokotable`과 같은 선언입니다. 묶음 한 줄 — `getRows` 가 묶음 단계(path 깊이 < 묶은 열 수)에서 돌려준다 | [덮어쓰기와 확장 › 컴포넌트 바꾸기 — components](customization.md#컴포넌트-바꾸기--components) |
| [`GroupRowRenderContext`](api-table-props.md#grouprowrendercontext) | 타입 | 그룹 행 한 줄을 바꿀 때 필요한 값과 키보드, 가상화 속성. |  |
| [`GroupingBar`](api-table-components.md#groupingbar) | 컴포넌트 · 값 | 표 위의 그룹 기준 막대 — 칩으로 순서를 바꾸고 빼며, 머리 칸을 끌어 놓아 더한다. | [KokoTable props › 위치 옮기기 — TableRoot](guides/table-screen.md#위치-옮기기--tableroot) |
| [`GroupingBarProps`](api-table-props.md#groupingbarprops) | 타입 | `GroupingBar` 의 props — 그룹 기준(제어형)과 묶을 수 있는 열, 오른쪽 끝 자리. |  |
| [`GroupingSettingsButton`](api-table-components.md#groupingsettingsbutton) | 컴포넌트 · 값 | 그룹 열의 위치, 묶음 크기와 집계 함수를 설정한다. | [KokoTable props › 위치 옮기기 — TableRoot](guides/table-screen.md#위치-옮기기--tableroot) |
| [`GroupingSettingsButtonProps`](api-table-props.md#groupingsettingsbuttonprops) | 타입 | `GroupingSettingsButton` 의 props — 그룹 열 배치 · 묶음 배치 크기 · 집계. |  |
| [`HeaderDef`](api-table-props.md#headerdef) | 타입 | 헤더 정의 하나 — 헤더 셀 내용 전체(`render`)나 일부 자리(`slots`)를 바꾸고 정렬·고정 같은 규칙(`rules`)을 정한다. | [확장 계약 설계 › 2. 헤더](extension-design.md#2-헤더) |
| [`HtmlTable`](api-table-components.md#htmltable) | 컴포넌트 | 기본 HTML 표. | [기본 HTML과 직접 조립하기 › 기본 HTML 표 — HtmlTable](guides/headless.md#기본-html-표--htmltable) |
| [`HtmlTableProps`](api-table-props.md#htmltableprops) | 타입 | HTML 표의 입력 — `useKokoTable` 이 준 표와 렌더러 설정. |  |
| [`KokoClassNames`](api-table-props.md#kokoclassnames) | 타입 | 자리마다 |  |
| [`KokoColumn`](api-table-props.md#kokocolumn) | 타입 | `kokotable`과 같은 선언입니다. 열 하나. | [열 정의 › 공통 열 내보내기](column-definition.md#공통-열-내보내기) |
| [`KokoColumnJson`](api-table-props.md#kokocolumnjson) | 타입 | 서버 컴포넌트가 넘길 수 있는 열 — `defineColumns` 열의 JSON 부분. | [KokoTable props › Next.js에서 JSON으로 설정하기 — options](guides/table-screen.md#nextjs에서-json으로-설정하기--options) |
| [`KokoProvider`](api-table-components.md#kokoprovider) | 컴포넌트 | 앱 하나에 한 번 — 아래의 모든 표가 같은 문구 · 기본값 · 자리 class 를 본다. | [덮어쓰기와 확장 › 앱 전체에 적용하기 — KokoProvider](customization.md#앱-전체에-적용하기--kokoprovider) |
| [`KokoProviderDefaults`](api-table-props.md#kokoproviderdefaults) | 타입 | `<KokoProvider defaults>` 가 받는 값 — 모양 기본값(밀도 · 쪽 크기 후보 …)과 표 기본값(`features` · `columnDefaults` · `apply` · `pageSize` · `debounceMs` · `g… | [덮어쓰기와 확장 › 기본값 — defaults](customization.md#기본값--defaults) |
| [`KokoProviderProps`](api-table-props.md#kokoproviderprops) | 타입 | `KokoProvider` 의 props — 화면 계약 설정(문구 · 기본값 · 레지스트리 · 메뉴)에 언어와 자리 class 를 더한다. |  |
| [`KokoRegionProps`](api-table-props.md#kokoregionprops) | 타입 | 구역을 바꾼 부품의 props — 기본 부품과 같은 props 에 기본 부품 `Default` 를 더 받는다. | [KokoTable props › 구역 바꾸기 — KokoRegionProps](guides/table-screen.md#구역-바꾸기--kokoregionprops) |
| [`KokoRegionPropsMap`](api-table-props.md#kokoregionpropsmap) | 타입 | 화면이 구역마다 |  |
| [`KokoTable`](api-table-components.md#kokotable) | 컴포넌트 · 값 | 선택한 키트의 부품으로 표를 그린다. | [KokoTable props](guides/table-screen.md) |
| [`KokoTableComponents`](api-table-props.md#kokotablecomponents) | 타입 | 기본 HTML과 공유하는 부품 및 표 내부의 행·상태 부품. |  |
| [`KokoTableInstance`](api-table-props.md#kokotableinstance) | 타입 | `kokotable`과 같은 선언입니다. `useKokoTable` 이 돌려주는 표 — `<KokoTable table={table} />` 에 넘긴다 | [집계와 합계 줄 › 칩 대신 숫자만 보이기](guides/aggregation.md#칩-대신-숫자만-보이기) |
| [`KokoTableJsonOptions`](api-table-props.md#kokotablejsonoptions) | 타입 | 직렬화 꼴의 표 옵션 — `useKokoTable` 옵션의 JSON 부분. |  |
| [`KokoTableLabelsInput`](api-table-props.md#kokotablelabelsinput) | 타입 | Provider 에 넘기는 부분 덮어쓰기 |  |
| [`KokoTableOptions`](api-table-props.md#kokotableoptions) | 타입 | `kokotable`과 같은 선언입니다. `useKokoTable` 의 옵션 — 자료 자리(`rows` · `getRows` 중 하나)와 나머지. | [Node 백엔드 API › runTableRequest](guides/backend-node-api.md#runtablerequest) |
| [`KokoTableProps`](api-table-props.md#kokotableprops) | 타입 | `KokoTable` 의 props — `useKokoTable` 로 만든 표(`table`)나 직렬화 꼴(`options`) 가운데 하나와 화면 옵션 · 꾸밈. | [KokoTable props › props](guides/table-screen.md#props) |
| [`KokoTableSlotProps`](api-table-props.md#kokotableslotprops) | 타입 | 전체 표 또는 부품의 각 자리에 덧붙일 속성. |  |
| [`LoadingFallbackProps`](api-table-props.md#loadingfallbackprops) | 타입 | 첫 조회에서 그릴 행 수와 현재 열 배치 — 받는 동안 본문 자리에 그린다(`ErrorFallback` 과 짝). |  |
| [`MultiSelectFilterInput`](api-table-components.md#multiselectfilterinput) | 컴포넌트 · 값 | 여러 값 고르기 — tablecn 의 면(facet) 필터: 체크 상자 목록 + 고른 값 배지 + 지우기 | [참거짓 필터 › 여러 상태를 함께 고르기](guides/filters-boolean.md#여러-상태를-함께-고르기) |
| [`OperatorMenu`](api-table-components.md#operatormenu) | 컴포넌트 · 값 | 연산자 바꾸기 단추. | [필터 개요 › 입력칸 직접 만들기 — filter.render](guides/filters.md#입력칸-직접-만들기--filterrender) |
| [`OperatorMenuProps`](api-table-props.md#operatormenuprops) | 타입 | 현재 연산자와 선택 가능한 연산자 및 변경 동작. |  |
| [`Pagination`](api-table-components.md#pagination) | 컴포넌트 · 값 | 현재 쪽과 전체 건수를 보여 주고 쪽 번호와 크기를 바꾼다. | [애드온 › 표에 넣기](guides/addons.md#표에-넣기) |
| [`PaginationProps`](api-table-props.md#paginationprops) | 타입 | `Pagination` 의 props — 훅 옵션(소스 · 쪽 크기 후보 · 건수 표시 · 이동)에 건수 글 숨기기와 class 를 더한다. |  |
| [`PivotCellClick`](api-table-props.md#pivotcellclick) | 타입 | 누른 피벗 칸 |  |
| [`PivotChart`](api-table-components.md#pivotchart) | 컴포넌트 · 값 | 세로 · 가로 막대 · 쌓은 막대 · 묶은 막대 · 선 · 면적 차트. | [피벗 색칠 · 차트 › PivotChart 속성](guides/pivot-visuals.md#pivotchart-속성) |
| [`PivotChartProps`](api-table-props.md#pivotchartprops) | 타입 | `PivotChart` 의 props — `pivot` 이나 이미 만든 추천(`plan`) 하나를 준다. |  |
| [`PivotConfigPanel`](api-table-components.md#pivotconfigpanel) | 컴포넌트 · 값 | 피벗 축 · 값 · 집계 조건과 데이터 필터를 고치는 패널. | [피벗 설정 패널 › 설정 패널 — PivotConfigPanel](guides/pivot-panel.md#설정-패널--pivotconfigpanel) |
| [`PivotConfigPanelProps`](api-table-props.md#pivotconfigpanelprops) | 타입 | `PivotConfigPanel` 의 props |  |
| [`PivotCriteria`](api-table-components.md#pivotcriteria) | 컴포넌트 | 집계 조건 · 정렬 · 기간 비교 편집기. |  |
| [`PivotCriteriaProps`](api-table-props.md#pivotcriteriaprops) | 타입 | 패널은 초안, 결과 머리는 실행한 명세를 넘긴다. |  |
| [`PivotDocument`](api-table-props.md#pivotdocument) | 타입 | 적용한 명세의 전체 결과를 표 순서로 받은 뒤 파일 또는 미리보기를 만든다. |  |
| [`PivotField`](api-table-props.md#pivotfield) | 타입 | 피벗 설정에서 고를 거리 하나 — 원본 필드(`id` = `PivotColumnSpec.source`)와 이름, 값 종류. |  |
| [`PivotHeaderContext`](api-table-props.md#pivotheadercontext) | 타입 | 생성된 결과의 값 머리. | [피벗 › 피벗 표 꾸미기 — PivotTable](guides/pivot.md#피벗-표-꾸미기--pivottable) |
| [`PivotOutputOptions`](api-table-props.md#pivotoutputoptions) | 타입 | 전체 출력 동작. |  |
| [`PivotSeriesColor`](api-table-props.md#pivotseriescolor) | 타입 | 계열 색 — 없으면 `--koko-chart-1`…`8`(기본은 색각 이상에도 이웃끼리 구분되는 여덟 색), 그 뒤는 회색 |  |
| [`PivotServerFn`](api-table-props.md#pivotserverfn) | 타입 | `kokotable`과 같은 선언입니다. 서버 피벗을 묻는 함수 — 표와 같은 조건과 피벗 명세를 받아 긴 꼴 응답을 돌려준다 | [서버 피벗 › 2. React에서 연결하기](guides/pivot-server.md#2-react에서-연결하기) |
| [`PivotSpec`](api-table-props.md#pivotspec) | 타입 | `kokotable`과 같은 선언입니다. 피벗 명세 — 두 축(`axes`) · 값(`values`) · HAVING · 열 상한을 담고, 공통 서버 요청에는 지원하는 항목만 담는다. | [Node 백엔드 API › 피벗 설정 — PivotSpec](guides/backend-node-api.md#피벗-설정--pivotspec) |
| [`PivotTable`](api-table-components.md#pivottable) | 컴포넌트 · 값 | 열과 행으로 교차 집계한 결과를 펼치거나 접어 본다. | [피벗 › 피벗 표 꾸미기 — PivotTable](guides/pivot.md#피벗-표-꾸미기--pivottable) |
| [`PivotTableBodyProps`](api-table-props.md#pivottablebodyprops) | 타입 | 일반 표 본문과 이름 · 뜻이 같은 설정. |  |
| [`PivotTableProps`](api-table-props.md#pivottableprops) | 타입 | 교차 집계 결과, 합계 표시와 그룹 접힘 상태. |  |
| [`PivotView`](api-table-components.md#pivotview) | 컴포넌트 · 값 | 피벗 결과 머리(제목 · 값 고르기 · 표/차트 전환)와 표 또는 차트. | [피벗 설정 패널 › 결과 화면 — PivotView](guides/pivot-panel.md#결과-화면--pivotview) |
| [`PivotViewMode`](api-table-props.md#pivotviewmode) | 타입 | 피벗 결과를 무엇으로 볼지 — 표 · 차트 |  |
| [`PivotViewProps`](api-table-props.md#pivotviewprops) | 타입 | `PivotView` 의 props |  |
| [`PresetBar`](api-table-components.md#presetbar) | 컴포넌트 · 값 | 저장한 검색 조건(프리셋) 칩 막대 — 눌러 적용, 점 세 개로 덮어쓰기 · 이름 바꾸기 · 기본 · 지우기. | [프리셋 · URL · 기억 › 프리셋 — usePresets](guides/presets-url.md#프리셋--usepresets) |
| [`PresetBarProps`](api-table-props.md#presetbarprops) | 타입 | `PresetBar` 의 props — `usePresets` 결과와 저장 · 관리 허용, 범위, 문구. |  |
| [`RendererStyles`](api-table-props.md#rendererstyles) | 타입 | 표 자리별 모양. | [Mantine 화면 › 선택한 행 강조하기](guides/mantine.md#선택한-행-강조하기) |
| [`RowEditActions`](api-table-components.md#roweditactions) | 컴포넌트 | 행 끝 '수정' · '삭제', row 방식 편집 중에는 '저장' · '취소' — 아이콘만 두지 않고 글자로 쓴다. |  |
| [`RowMenuItemDef`](api-table-props.md#rowmenuitemdef) | 타입 | 행 메뉴 항목 정의 하나 — `RowMenuCtx` 를 받는 `MenuItemDef` 다. | [메뉴 · 행 작업 › 앱 전체의 메뉴 — Provider menus](guides/menus.md#앱-전체의-메뉴--provider-menus) |
| [`SearchBar`](api-table-components.md#searchbar) | 컴포넌트 · 값 | 검색 · 초기화 단추 줄. | [필터 구역 배치 › 화면의 다른 곳에 놓기 — TableRoot](guides/filter-layout.md#화면의-다른-곳에-놓기--tableroot) |
| [`SearchBarProps`](api-table-props.md#searchbarprops) | 타입 | 검색 실행과 초기화 동작 및 추가 부품. |  |
| [`SearchField`](api-table-components.md#searchfield) | 컴포넌트 · 값 | 전역 검색 칸 — 모든 열에서 찾는다. | [필터 구역 배치 › 화면의 다른 곳에 놓기 — TableRoot](guides/filter-layout.md#화면의-다른-곳에-놓기--tableroot) |
| [`SearchFieldProps`](api-table-props.md#searchfieldprops) | 타입 | 전체 검색어 입력의 검색 상태, 문구와 추가 동작. |  |
| [`SelectionBar`](api-table-components.md#selectionbar) | 컴포넌트 · 값 | 행을 고르면 표 위에 뜨는 막대 — 전체 선택 상자 · 선택 수 · 작업 · 해제. | [KokoTable props › 위치 옮기기 — TableRoot](guides/table-screen.md#위치-옮기기--tableroot) |
| [`SelectionBarProps`](api-table-props.md#selectionbarprops) | 타입 | `SelectionBar` 의 props — 선택 소스(표)와 선택한 행으로 그릴 작업 단추. |  |
| [`ShareMenu`](api-table-components.md#sharemenu) | 컴포넌트 · 값 | 지금 검색 조건이 담긴 주소를 복사한다 | [애드온 › 표에 넣기](guides/addons.md#표에-넣기) |
| [`ShareMenuProps`](api-table-props.md#sharemenuprops) | 타입 | `ShareMenu` 의 props — URL 동기화(`table.urlSync`)와 더할 작업, 단추 모양. |  |
| [`SideFilterLayout`](api-table-components.md#sidefilterlayout) | 컴포넌트 · 값 | 필터를 옆 패널로 뺀다 | [필터 구역 배치 › 화면의 다른 곳에 놓기 — TableRoot](guides/filter-layout.md#화면의-다른-곳에-놓기--tableroot) |
| [`SideFilterLayoutProps`](api-table-props.md#sidefilterlayoutprops) | 타입 | 본문 옆에 두는 필터의 폭과 접힘 상태. | [필터 구역 배치 › 옆 패널 폭](guides/filter-layout.md#옆-패널-폭) |
| [`SortControl`](api-table-components.md#sortcontrol) | 컴포넌트 · 값 | 표 헤더와 같은 정렬 원천으로 카드·차트의 정렬 기준과 순서를 조작한다. | [정렬 › 헤더 없는 화면 — SortControl](guides/sorting.md#헤더-없는-화면--sortcontrol) |
| [`SortControlProps`](api-table-props.md#sortcontrolprops) | 타입 | 정렬 원천과 후보 열, 빈 정렬 상태의 문구. |  |
| [`TableContent`](api-table-components.md#tablecontent) | 컴포넌트 · 값 | 표 본문 | [모양 바꾸기 › 앱의 모든 표에 적용하기](guides/shapes.md#앱의-모든-표에-적용하기) |
| [`TableContentProps`](api-table-props.md#tablecontentprops) | 타입 | 표 본문의 props — `useTableScreen().content` 를 그대로 펼쳐 넣고, 그 위에 그리기 설정을 얹는다. |  |
| [`TableRequest`](api-table-props.md#tablerequest) | 타입 | `kokotable`과 같은 선언입니다. 표 조회 요청. | [서버 모드 › 요청 — TableRequest](guides/server-mode.md#요청--tablerequest) |
| [`TableResponse`](api-table-props.md#tableresponse) | 타입 | `kokotable`과 같은 선언입니다. 서버 응답 봉투 — 백엔드 `StandardResponse` 의 `data`·`meta`·`groups`. | [서버 모드 › koko 응답 — TableResponse](guides/server-mode.md#koko-응답--tableresponse) |
| [`TableRoot`](api-table-components.md#tableroot) | 컴포넌트 | 부품을 원하는 자리에 놓는 표 — 안의 부품이 prop 없이 이 표를 쓴다. | [KokoTable props › 위치 옮기기 — TableRoot](guides/table-screen.md#위치-옮기기--tableroot) |
| [`TableRootProps`](api-table-props.md#tablerootprops) | 타입 | `TableRoot` 의 props — 이미 만든 표(`table`)나, 안에서 만들 옵션(`options`) 가운데 하나 |  |
| [`TableSource`](api-table-props.md#tablesource) | 타입 | `kokotable`과 같은 선언입니다. 자료 자리 — 둘 중 하나만. |  |
| [`TopFilterLayout`](api-table-components.md#topfilterlayout) | 컴포넌트 · 값 | 필터 / 본문 / 쪽 나눔을 세로로 쌓는다. | [필터 구역 배치 › 화면의 다른 곳에 놓기 — TableRoot](guides/filter-layout.md#화면의-다른-곳에-놓기--tableroot) |
| [`TopFilterLayoutProps`](api-table-props.md#topfilterlayoutprops) | 타입 | 표 위에 놓는 검색 조건과 본문 배치 설정. | [필터 구역 배치 › 옆 패널 폭](guides/filter-layout.md#옆-패널-폭) |
| [`cascade`](api-table-helpers.md#cascade) | 함수 | `kokotable`과 같은 선언입니다. 위아래로 이어진 선택지 — `levels`(한 열이 단계 필드마다 | [종속 필터](guides/filters-cascade.md) |
| [`conditions`](api-table-helpers.md#conditions) | 함수 | `kokotable`과 같은 선언입니다. 표의 요청에서 행을 거르는 조건만 꺼낸다 | [구조 값 필터 › 요청에 들어가는 값](guides/filters-structured.md#요청에-들어가는-값) |
| [`copyToClipboard`](api-table-helpers.md#copytoclipboard) | 함수 | 클립보드 복사 — 메뉴 항목의 `ctx.copy(text)`. | [내보내기 › 클립보드](guides/export.md#클립보드) |
| [`defineCellRenderer`](api-table-helpers.md#definecellrenderer) | 함수 | 정의 헬퍼 — `T` 를 고정해 `ctx.row` 가 좁혀진다 | [덮어쓰기와 확장 › 셀 · 집계 · 내보내기 늘리기](customization.md#셀--집계--내보내기-늘리기) |
| [`defineColumns`](api-table-helpers.md#definecolumns) | 함수 | `kokotable`과 같은 선언입니다. 열 배열을 표 열 정의로 만든다. | [종속 필터 › 분류에 따라 상품 좁히기](guides/filters-cascade.md#분류에-따라-상품-좁히기) |
| [`defineHeader`](api-table-helpers.md#defineheader) | 함수 | 헤더 정의 — 타입을 좁혀 주는 항등 함수. | [덮어쓰기와 확장 › 헤더 정의하기](customization.md#헤더-정의하기) |
| [`extractRowValues`](api-table-helpers.md#extractrowvalues) | 함수 | 행에서 컬럼 키 순서대로 값을 뽑는다 | [내보내기 › 엑셀과 PDF — ExportAdapter](guides/export.md#엑셀과-pdf--exportadapter) |
| [`invalidateTables`](api-table-helpers.md#invalidatetables) | 함수 | `kokotable`과 같은 선언입니다. 마운트된 표를 다시 받게 한다 | [서버 모드 › 저장 뒤 다시 받기](guides/server-mode.md#저장-뒤-다시-받기) |
| [`load`](api-table-helpers.md#load) | 함수 | `kokotable`과 같은 선언입니다. 목록을 돌려주는 함수를 선택지로 — 앱이 쓰는 데이터 도구(fetch · react-query)를 그대로 부른다 | [선택 · 목록 필터 › 서버에서 선택지 받기 — load](guides/filters-list.md#서버에서-선택지-받기--load) |
| [`planChart`](api-table-helpers.md#planchart) | 함수 | `kokotable`과 같은 선언입니다. 피벗 결과 → 차트 추천 모양 + 긴 꼴 자료. | [피벗 색칠 · 차트 › 차트 라이브러리로 직접 그리기 — pivot.chart()](guides/pivot-visuals.md#차트-라이브러리로-직접-그리기--pivotchart) |
| [`transposePivot`](api-table-helpers.md#transposepivot) | 함수 | 행/열 축 전환 — 두 축이 동등하므로 swap 이면 끝난다 | [피벗 › 행 · 열 · 값 정하기 — PivotSpec](guides/pivot.md#행--열--값-정하기--pivotspec) |
| [`useIsNarrow`](api-table-helpers.md#useisnarrow) | 훅 | 좁은 화면(Tailwind sm 아래)인가 — 서버 렌더와 첫 렌더는 넓은 화면으로 본다(수화 불일치를 막으려고) | [모양 바꾸기 › 앱의 모든 표에 적용하기](guides/shapes.md#앱의-모든-표에-적용하기) |
| [`useKokoTable`](api-table-helpers.md#usekokotable) | 훅 | `kokotable`과 같은 선언입니다. 표 하나를 만든다 | [클라이언트 · 서버 고르기 › 같은 선언, 두 모드](guides/data-modes.md#같은-선언-두-모드) |
| [`usePivot`](api-table-helpers.md#usepivot) | 훅 | `kokotable`과 같은 선언입니다. 표와 같은 조건의 교차표. | [피벗 › usePivot이 돌려주는 값](guides/pivot.md#usepivot이-돌려주는-값) |
| [`useTableRoot`](api-table-helpers.md#usetableroot) | 훅 | 가장 가까운 `TableRoot` 의 표 — `KokoTable` 안(바꾼 부품 등)에서는 그 화면의 표. | [애드온 › 직접 만든 버튼 쓰기](guides/addons.md#직접-만든-버튼-쓰기) |

## kokotable/table/virtual

행이 많은 표를 가상화해 그리는 표 화면입니다. 안내: [페이지 · 가상화](guides/pagination-virtualization.md).

| 이름 | 종류 | 설명 | 안내 |
|---|---|---|---|
| [`VirtualKokoTable`](api-table-virtual.md#virtualkokotable) | 컴포넌트 · 값 | 긴 목록용 표 — 보이는 줄(과 열)만 그린다(@tanstack/react-virtual). | [페이지 · 가상화 › 가상화 — VirtualKokoTable](guides/pagination-virtualization.md#가상화--virtualkokotable) |
| [`VirtualKokoTableProps`](api-table-virtual.md#virtualkokotableprops) | 타입 | `VirtualKokoTable` 의 props — `KokoTable` 과 같고 가상 스크롤 props 를 더한다. |  |
| [`VirtualPivotTable`](api-table-virtual.md#virtualpivottable) | 컴포넌트 · 값 | 줄이 많은 피벗 — 일반 표와 같은 가상 본문으로 보이는 줄만 그린다. | [페이지 · 가상화 › 피벗 표](guides/pagination-virtualization.md#피벗-표) |
| [`VirtualPivotTableProps`](api-table-virtual.md#virtualpivottableprops) | 타입 | 피벗의 가상 행 범위와 높이 설정. |  |
| [`VirtualTableContent`](api-table-virtual.md#virtualtablecontent) | 컴포넌트 · 값 | 보이는 행과 열만 계산하여 긴 목록의 본문을 그린다. | [페이지 · 가상화 › 가상화 — VirtualKokoTable](guides/pagination-virtualization.md#가상화--virtualkokotable) |
| [`VirtualTableContentProps`](api-table-virtual.md#virtualtablecontentprops) | 타입 | 가상화한 본문의 높이와 행·열 범위 설정. |  |

## kokotable/renderers/core

기본 HTML 표(`HtmlTable`)와 HTML·MUI·shadcn·Tailwind·Mantine이 공유하는 React 훅과 부품 규약입니다. 안내: [기본 HTML과 직접 조립하기](guides/headless.md) · [shadcn/ui 화면](guides/shadcn.md).

| 이름 | 종류 | 설명 | 안내 |
|---|---|---|---|
| [`AGG_CHIP_COLORS`](api-renderers-core.md#agg_chip_colors) | 값 | 집계 함수별 칩 색 — 집계 성격으로 구분한다. |  |
| [`AggChipColor`](api-renderers-core.md#aggchipcolor) | 타입 | 집계 칩의 색 키 — MUI `Chip` 의 `color` 와 같은 이름이라 다른 키트는 이것을 제 색으로 옮긴다 |  |
| [`BuiltinHeaders`](api-renderers-core.md#builtinheaders) | 타입 | 헤더 정의를 id 로 찾을 내장 레지스트리와 아무것도 맞지 않을 때의 정의 — 화면 키트가 자기 내장 정의를 넘긴다. |  |
| [`COLUMN_DRAG_TYPE`](api-renderers-core.md#column_drag_type) | 값 | 헤더 드래그의 dataTransfer 키 — 그룹 바도 같은 키를 받아 그룹 기준으로 쓴다 |  |
| [`CellAlign`](api-renderers-core.md#cellalign) | 타입 | 셀 가로 정렬 값 — 헤더·본문 셀·그룹 행 집계 셀이 같이 쓴다. |  |
| [`CellContentOptions`](api-renderers-core.md#cellcontentoptions) | 타입 | `renderCellContent` 의 선택 사항 — 링크 클릭 처리(`onNavigate`), 추가 셀 렌더러·레지스트리, 선택지 문구를 준다. |  |
| [`CellContext`](api-renderers-core.md#cellcontext) | 타입 | 렌더러가 받는 것 — 코어 `CellRenderProps` 에 인스턴스·메타를 더한 것 | [확장 계약 설계 › 셀 표시 규칙](extension-design.md#셀-표시-규칙) |
| [`CellEditorProps`](api-renderers-core.md#celleditorprops) | 타입 | 편집기(`EditCell`)에 넘길 것 — 편집기가 열린 칸에서만 있다. |  |
| [`CellRendererDef`](api-renderers-core.md#cellrendererdef) | 타입 | 셀 렌더러 정의 하나 — `id`(dataType 이나 장식 슬롯 이름)와 `render`, 선택 조건 `when`·우선순위 `order` 를 담는다. | [확장 계약 설계 › 셀 표시 규칙](extension-design.md#셀-표시-규칙) |
| [`CellRendererId`](api-renderers-core.md#cellrendererid) | 타입 | 셀 렌더러 레지스트리 — 설계 문서 4절. |  |
| [`CellValueOverride`](api-renderers-core.md#cellvalueoverride) | 타입 | 칸 값을 잠시 바꿔 그릴 때 — 기다리는 확정 동안 고친 값을 먼저 보인다 |  |
| [`ColumnDropTarget`](api-renderers-core.md#columndroptarget) | 타입 | 끌고 있는 열을 놓을 자리 — 놓을 대상 열 id 와 그 앞 · 뒤. |  |
| [`ColumnMenuCtx`](api-renderers-core.md#columnmenuctx) | 타입 | 컬럼 메뉴 항목이 받는 컨텍스트. |  |
| [`ColumnMenuItem`](api-renderers-core.md#columnmenuitem) | 타입 | 해석된 컬럼 메뉴 항목 하나 — `ColumnMenuContext` 를 받는 `MenuItemSpec` 이다. |  |
| [`ColumnMenuItemDef`](api-renderers-core.md#columnmenuitemdef) | 타입 | 컬럼 메뉴 항목 정의 하나 — `ColumnMenuCtx` 를 받는 `MenuItemDef` 다. | [확장 계약 설계](extension-design.md) |
| [`ColumnMenuItemsFn`](api-renderers-core.md#columnmenuitemsfn) | 타입 | `columnMenuItems`(`ColumnMenu items`) prop 의 꼴 — 기본 항목(`ctx.defaultItems`)을 받아 추가·제거·재배열한 배열을 돌려준다. |  |
| [`ColumnMenuPatch`](api-renderers-core.md#columnmenupatch) | 타입 | 기본 컬럼 메뉴를 고치는 패치 — add · remove · replace · order 로 Provider `menus.column` 에 준다. |  |
| [`ConditionStatus`](api-renderers-core.md#conditionstatus) | 타입 | 조건 한 줄의 적용 상태 — 적용된 값(params)과 고치는 중인 값(draft)을 견준 결과다. |  |
| [`ConditionSummary`](api-renderers-core.md#conditionsummary) | 타입 | 검색 조건 한 줄의 요약 — 컬럼 헤더·연산자 문구·값 문구와 draft 와의 차이를 담는다. |  |
| [`DEFAULT_HEADLESS_CONFIG`](api-renderers-core.md#default_headless_config) | 값 | Provider 가 없을 때의 설정 — 한국어 문구 · 내장 기본값 · 빈 레지스트리. |  |
| [`DEFAULT_LABELS`](api-renderers-core.md#default_labels) | 값 | 기본 한국어 라벨 묶음 — 연산자·집계(긴·짧은 이름)·UI 문구다. |  |
| [`DEFAULT_UI_LABELS`](api-renderers-core.md#default_ui_labels) | 값 | 기본 한국어 UI 문구 — 검색 바·본문 상태·메뉴·그룹핑·페이지네이션 같은 화면 글자다. | [덮어쓰기와 확장 › 문구](customization.md#문구) |
| [`DISPLAY_COLUMN_CONTENT_WIDTH`](api-renderers-core.md#display_column_content_width) | 값 | 표시 전용 열의 내용 폭 — 아이콘 버튼 하나(34px) + 본문 셀 좌우 패딩(기본 밀도 12px×2). |  |
| [`Density`](api-renderers-core.md#density) | 타입 | 행 밀도 — 단계 이름 또는 숫자 묶음 |  |
| [`DensityLevel`](api-renderers-core.md#densitylevel) | 타입 | 행 밀도 단계 — 프리셋의 `density` 값이 그대로 들어온다 |  |
| [`DensitySpec`](api-renderers-core.md#densityspec) | 타입 | 밀도를 해석한 본문 셀 치수 — MUI 표 `size` 와 셀 세로·가로 여백(theme spacing 단위)이다. |  |
| [`DisplayColumnOptions`](api-renderers-core.md#displaycolumnoptions) | 타입 | 정의의 `row` 가 정하는 표시 전용 열(번호 · 선택 · 펼침 · 작업)의 옵션 — 렌더러의 `withDisplayColumns` 가 받는 꼴. |  |
| [`EN_LABELS`](api-renderers-core.md#en_labels) | 값 | `<KokoProvider labels={EN_LABELS}>` — 영문 문구 한 벌 | [기본 HTML과 직접 조립하기 › 문구 · 기본값 — KokoHeadlessProvider](guides/headless.md#문구--기본값--kokoheadlessprovider) |
| [`EN_UI_LABELS`](api-renderers-core.md#en_ui_labels) | 값 | 영문 UI 문구 — `DEFAULT_UI_LABELS` 와 키가 같고 `labels.ui` 에 쓴다(`EN_LABELS` 에 들어 있다). |  |
| [`EditFormField`](api-renderers-core.md#editformfield) | 타입 | 편집 창의 칸 하나 — 라벨 위, 입력 아래로 그린다. |  |
| [`EditingCellRef`](api-renderers-core.md#editingcellref) | 타입 | 편집기가 열린 칸 — 행 id 와 열 id |  |
| [`EditingOptions`](api-renderers-core.md#editingoptions) | 타입 | 편집 설정 — 표 옵션 `edit` 와 같은 꼴(`TableEdit`). |  |
| [`ExportFormat`](api-renderers-core.md#exportformat) | 타입 | 내보낼 형식 — CSV 말고는 어댑터에 변환 함수가 있어야 한다. |  |
| [`ExpressionValidation`](api-renderers-core.md#expressionvalidation) | 타입 | `validateExpression` 의 결과다 |  |
| [`FilterInputKind`](api-renderers-core.md#filterinputkind) | 타입 | 날짜와 시각은 같은 입력을 쓰고, custom은 앱이 그린다. |  |
| [`FilterModalSearch`](api-renderers-core.md#filtermodalsearch) | 타입 | 모달이 요구하는 최소 검색 상태 — 검색·취소·초기화가 각각 부르는 메서드 |  |
| [`FilterStatusSearch`](api-renderers-core.md#filterstatussearch) | 타입 | 모달·버튼·내용이 공통으로 요구하는 최소 검색 상태 |  |
| [`GROUP_BATCH_SIZE_OPTIONS`](api-renderers-core.md#group_batch_size_options) | 값 | "더 보기" 배치 선택지 |  |
| [`GROUP_DRAG_COLUMN_TYPE`](api-renderers-core.md#group_drag_column_type) | 값 | 헤더 셀·그룹 칩이 드래그할 때 `dataTransfer` 에 싣는 MIME 키. |  |
| [`GROUP_DRAG_INDEX_TYPE`](api-renderers-core.md#group_drag_index_type) | 값 | 바 안의 칩을 끌 때 함께 싣는 출발 인덱스 — 있으면 "순서 변경" 이다 |  |
| [`GROUP_REJECTED_MESSAGE`](api-renderers-core.md#group_rejected_message) | 값 | 그룹 불가 컬럼을 놓았을 때의 기본(한국어) 문구 — 화면에는 Provider 의 `labels.ui.groupRejected` 가 나간다 |  |
| [`GridColCount`](api-renderers-core.md#gridcolcount) | 타입 | 필터 격자 한 줄에 놓을 칸 수 — 12분할 격자에 나누어떨어지는 값만 받는다. |  |
| [`GridColsConfig`](api-renderers-core.md#gridcolsconfig) | 타입 | 필터 구역 너비별 필터 칸 수 — 창이 아니라 필터가 놓인 자리의 너비로 고른다(sm 640 · md 768 · lg 1024 · xl 1280px). |  |
| [`GroupCountDisplay`](api-renderers-core.md#groupcountdisplay) | 타입 | 그룹 줄 건수 `(n)` 표시 — `KokoTableDefaults.groupCount` · `TableContent groupCount` |  |
| [`GroupRowLayout`](api-renderers-core.md#grouprowlayout) | 타입 | 그룹 행 배치 — `"columns"`(기본)는 컬럼별 셀에 그룹값·집계 칩을, `"inline"` 은 한 셀에 그룹값과 집계를 줄줄이 붙인다. |  |
| [`GroupedColumnMode`](api-renderers-core.md#groupedcolumnmode) | 타입 | 그룹 기준 컬럼의 배치 — `"remove"`(기본)는 표에서 빼고(그룹 줄이 값을 보인다), `"reorder"` 는 앞으로 당기고, `false` 는 선언 순서 그대로 둔다. |  |
| [`HeaderAlign`](api-renderers-core.md#headeralign) | 타입 | 헤더 내용의 가로 정렬 값 — `meta.headerAlign` 이 없으면 셀 정렬을 따른다. |  |
| [`HeaderDef`](api-renderers-core.md#headerdef) | 타입 | 헤더 정의 하나 — 헤더 셀 내용 전체(`render`)나 일부 자리(`slots`)를 바꾸고 정렬·고정 같은 규칙(`rules`)을 정한다. | [확장 계약 설계 › 2. 헤더](extension-design.md#2-헤더) |
| [`HeaderRenderContext`](api-renderers-core.md#headerrendercontext) | 타입 | 슬롯·`render` 가 받는 컨텍스트 — 규칙 해석 결과와 기본 내용·메뉴 열기가 더해진다 | [확장 계약 설계 › 2. 헤더](extension-design.md#2-헤더) |
| [`HeaderSlots`](api-renderers-core.md#headerslots) | 타입 | 헤더 셀을 이루는 다섯 자리 — 각각 `(ctx) => ReactNode` | [확장 계약 설계 › 2. 헤더](extension-design.md#2-헤더) |
| [`HtmlPivot`](api-renderers-core.md#htmlpivot) | 컴포넌트 | 피벗 집계 결과를 여러 줄의 열 머리와 접을 수 있는 행으로 표시한다. | [기본 HTML과 직접 조립하기 › 피벗 결과 표시하기](guides/headless.md#피벗-결과-표시하기) |
| [`HtmlTable`](api-renderers-core.md#htmltable) | 컴포넌트 | 기본 HTML 표. | [기본 HTML과 직접 조립하기 › 기본 HTML 표 — HtmlTable](guides/headless.md#기본-html-표--htmltable) |
| [`HtmlTableProps`](api-renderers-core.md#htmltableprops) | 타입 | HTML 표의 입력 — `useKokoTable` 이 준 표와 렌더러 설정. |  |
| [`KOKO_PIVOT_SLOTS`](api-renderers-core.md#koko_pivot_slots) | 값 | 피벗 표의 자리 — 표 본체와 같은 이름에 합계 줄(`totalRow`)이 더해진다 |  |
| [`KOKO_SLOT_CLASSES`](api-renderers-core.md#koko_slot_classes) | 값 | 자리마다 | [테마 › 상태 class](theming.md#상태-class) |
| [`KOKO_STATE_CLASSES`](api-renderers-core.md#koko_state_classes) | 값 | 행·칸의 상태 class — 자리 class 와 함께 붙는다. | [테마 › 상태 class](theming.md#상태-class) |
| [`KOKO_TABLE_SLOTS`](api-renderers-core.md#koko_table_slots) | 값 | 표(`KokoTableScreen`·`TableContent`)와 둘레의 자리 — 그리는 순서(바깥 → 둘레 → 표 본체 → 아래)대로 |  |
| [`KokoFilterInputDefaults`](api-renderers-core.md#kokofilterinputdefaults) | 타입 | 내장 필터 입력의 모양·크기 기본값 — `KokoTableDefaults.filterInput` |  |
| [`KokoHeadlessConfig`](api-renderers-core.md#kokoheadlessconfig) | 타입 | 화면 키트가 함께 읽는 설정 — 문구 · 기본값 · 레지스트리. |  |
| [`KokoHeadlessProvider`](api-renderers-core.md#kokoheadlessprovider) | 컴포넌트 | 화면 계약의 Provider — MUI 가 아닌 화면 키트(shadcn …)가 문구 · 기본값 · 레지스트리를 정할 때 쓴다. | [기본 HTML과 직접 조립하기 › 문구 · 기본값 — KokoHeadlessProvider](guides/headless.md#문구--기본값--kokoheadlessprovider) |
| [`KokoHeadlessProviderProps`](api-renderers-core.md#kokoheadlessproviderprops) | 타입 | `KokoHeadlessProvider` 가 받는 것 — 준 것만 바깥 설정 위에 덮인다. |  |
| [`KokoPivotDefaults`](api-renderers-core.md#kokopivotdefaults) | 타입 | 피벗 표에만 있는 설정의 앱 기본값 — `KokoTableDefaults.pivot`. |  |
| [`KokoPivotSlot`](api-renderers-core.md#kokopivotslot) | 타입 | 피벗 표의 자리 이름 |  |
| [`KokoProviderDefaults`](api-renderers-core.md#kokoproviderdefaults) | 타입 | `<KokoProvider defaults>` 가 받는 값 — 모양 기본값(밀도 · 쪽 크기 후보 …)과 표 기본값(`features` · `columnDefaults` · `apply` · `pageSize` · `debounceMs` · `g… | [덮어쓰기와 확장 › 기본값 — defaults](customization.md#기본값--defaults) |
| [`KokoSlot`](api-renderers-core.md#kokoslot) | 타입 | 표와 피벗을 합친 모든 자리 이름 |  |
| [`KokoSlotState`](api-renderers-core.md#kokoslotstate) | 타입 | 상태 이름 |  |
| [`KokoTableLabelsInput`](api-renderers-core.md#kokotablelabelsinput) | 타입 | Provider 에 넘기는 부분 덮어쓰기 |  |
| [`KokoTableRegistries`](api-renderers-core.md#kokotableregistries) | 타입 | 셀 렌더러 · 집계 · export 포맷터 레지스트리 — 항목 타입은 각 담당 파일이 채운다 |  |
| [`KokoTableSlot`](api-renderers-core.md#kokotableslot) | 타입 | 표의 자리 이름 |  |
| [`MenuAnchor`](api-renderers-core.md#menuanchor) | 타입 | 메뉴를 열 자리 — 요소(버튼)면 그 아래, 좌표면 그 자리. |  |
| [`MenuEntry`](api-renderers-core.md#menuentry) | 타입 | 그릴 준비가 끝난 메뉴 한 줄 — 구분선이거나, 값으로 굳힌 라벨·아이콘·비활성과 누를 때의 동작을 가진 항목. |  |
| [`MenuItemDef`](api-renderers-core.md#menuitemdef) | 타입 | 메뉴 항목 하나의 정의 — 열 머리·행 메뉴 레지스트리에 넣는다. | [확장 계약 설계 › 3. 메뉴](extension-design.md#3-메뉴) |
| [`MenuItemSpec`](api-renderers-core.md#menuitemspec) | 타입 | 메뉴 항목 하나 — 데이터다. |  |
| [`MenuPatch`](api-renderers-core.md#menupatch) | 타입 | 메뉴 레지스트리를 바꾸는 명세 — 메뉴 항목에 대한 `RegistryPatch`(add · remove · replace · order)다. | [확장 계약 설계 › 3. 메뉴](extension-design.md#3-메뉴) |
| [`MenuPosition`](api-renderers-core.md#menuposition) | 타입 | 화면 위 좌표(px) — 우클릭 자리에 메뉴를 열 때 쓴다. |  |
| [`OPERATOR_LABELS`](api-renderers-core.md#operator_labels) | 값 | 연산자 한국어 라벨 — 없는 것은 키를 그대로 보여준다. |  |
| [`PeriodMode`](api-renderers-core.md#periodmode) | 타입 | 월/분기/년 선택 모드 — 컬럼 `meta.dateFilterMode`. |  |
| [`PinOffset`](api-renderers-core.md#pinoffset) | 타입 | 고정 열 칸의 sticky 자리 — 어느 쪽에 몇 px 떨어져 붙는지와 고정 묶음의 경계 칸인지. |  |
| [`PinOffsets`](api-renderers-core.md#pinoffsets) | 타입 | 붙여 둘 열과 그 자리 — 열 id → `PinOffset`. |  |
| [`PivotAxisItem`](api-renderers-core.md#pivotaxisitem) | 타입 | 축의 한 단계 — 화면이 그릴 값과 선택지 |  |
| [`PivotAxisName`](api-renderers-core.md#pivotaxisname) | 타입 | 피벗 축 — 행(`axes[0]`) · 열(`axes[1]`). |  |
| [`PivotBodyRow`](api-renderers-core.md#pivotbodyrow) | 타입 | 본문 줄 하나 — 보이는 행 목록에서의 위치와 행 노드, 접기 상태. |  |
| [`PivotChartModel`](api-renderers-core.md#pivotchartmodel) | 타입 | `usePivotChartModel` 의 결과 — 그리는 부품이 읽을 값 |  |
| [`PivotChartSeries`](api-renderers-core.md#pivotchartseries) | 타입 | 차트의 계열 하나 |  |
| [`PivotChartTick`](api-renderers-core.md#pivotcharttick) | 타입 | 차트의 눈금(가로축) 하나와 계열별 값 |  |
| [`PivotCollapseMode`](api-renderers-core.md#pivotcollapsemode) | 타입 | 피벗 시작 접힘 모드 — `"none"` 전부 펼침 · `"all"` 전부 접힘 · 숫자면 그 깊이까지만 펼친다 |  |
| [`PivotConfigOption`](api-renderers-core.md#pivotconfigoption) | 타입 | 선택지 하나 |  |
| [`PivotExecutionMode`](api-renderers-core.md#pivotexecutionmode) | 타입 | 피벗을 직접 실행할지(`manual`), 입력이 바뀌면 자동 실행할지(`auto`) 정한다. |  |
| [`PivotField`](api-renderers-core.md#pivotfield) | 타입 | 피벗 설정에서 고를 거리 하나 — 원본 필드(`id` = `PivotColumnSpec.source`)와 이름, 값 종류. |  |
| [`PivotFieldType`](api-renderers-core.md#pivotfieldtype) | 타입 | 피벗 필드의 값 종류 — 집계 함수 · 축 변환 선택지를 이것으로 고른다(`AGG_FUNCS_BY_TYPE` · `TRANSFORMS_BY_TYPE`). |  |
| [`PivotFormatContext`](api-renderers-core.md#pivotformatcontext) | 타입 | `formatValue` 가 받는 맥락 — 금액·수량·개수를 다르게 쓰려면 어느 칸인지 알아야 한다 |  |
| [`PivotHavingItem`](api-renderers-core.md#pivothavingitem) | 타입 | 집계 조건 하나 |  |
| [`PivotSeriesColor`](api-renderers-core.md#pivotseriescolor) | 타입 | 계열 색 — 없으면 `--koko-chart-1`…`8`(기본은 색각 이상에도 이웃끼리 구분되는 여덟 색), 그 뒤는 회색 |  |
| [`PivotValueItem`](api-renderers-core.md#pivotvalueitem) | 타입 | 값 하나 — 화면이 그릴 값과 선택지 |  |
| [`PresetBarMessages`](api-renderers-core.md#presetbarmessages) | 타입 | `PresetBar` 의 문구 묶음 — 저장·관리 다이얼로그와 칩 메뉴의 문구다. |  |
| [`PresetMenuItemModel`](api-renderers-core.md#presetmenuitemmodel) | 타입 | 칩 관리 메뉴의 항목 하나. |  |
| [`ROW_ACTIONS_COLUMN_ID`](api-renderers-core.md#row_actions_column_id) | 값 | 행 작업 표시 열의 기본 id — `koko-row-actions` 다. |  |
| [`ROW_EXPAND_COLUMN_ID`](api-renderers-core.md#row_expand_column_id) | 값 | 행 확장(상세 패널 토글) 표시 열의 기본 id — `koko-row-expand` 다. |  |
| [`ROW_NUMBER_COLUMN_ID`](api-renderers-core.md#row_number_column_id) | 값 | 행 번호 표시 열의 기본 id — `koko-row-number` 다. |  |
| [`ROW_SELECT_COLUMN_ID`](api-renderers-core.md#row_select_column_id) | 값 | 행 선택(체크박스) 표시 열의 기본 id — `koko-row-select` 다. |  |
| [`RangeCalendarBlock`](api-renderers-core.md#rangecalendarblock) | 타입 | 이어 붙인 블록 하나 — 날짜 보기면 한 달, 월 보기면 한 해, 연 보기면 한 연대. |  |
| [`RangePeriodCell`](api-renderers-core.md#rangeperiodcell) | 타입 | 월 · 연 보기의 한 칸 — 범위에 꼭 맞으면 채우고, 걸치기만 하면 옅게. |  |
| [`ReachEnd`](api-renderers-core.md#reachend) | 컴포넌트 | 목록의 끝 — 화면에 들어오면 다음 행을 받는다. |  |
| [`Registry`](api-renderers-core.md#registry) | 타입 | 확장점 공통 레지스트리 (설계 문서 4절). | [확장 계약 설계 › Registry 직접 쓰기](extension-design.md#registry-직접-쓰기) |
| [`RegistryPatch`](api-renderers-core.md#registrypatch) | 타입 | 레지스트리를 바꾸는 명세다 |  |
| [`RelationValueInput`](api-renderers-core.md#relationvalueinput) | 타입 | 관계 조건 값 칸의 모양 — 하위 컬럼 `type` 이 정한다. |  |
| [`RenderHeaderContext`](api-renderers-core.md#renderheadercontext) | 타입 | `TableContent renderHeader` 가 받는 것 — 헤더 인스턴스·표와 기본 헤더 내용(`defaultContent`)이다. |  |
| [`Renderer`](api-renderers-core.md#renderer) | 타입 | 렌더러 — 표를 어떤 부품 · 모양 · 기본값으로 그릴지 한 객체에 담는다. | [화면 고르기 › 키트를 바꿔도 그대로인 것](guides/screens.md#키트를-바꿔도-그대로인-것) |
| [`RendererAppearance`](api-renderers-core.md#rendererappearance) | 타입 | 동작과 접근성 속성을 건드리지 않고 덧붙이는 모양. |  |
| [`RendererBadgeProps`](api-renderers-core.md#rendererbadgeprops) | 타입 | 상태 배지에 연결할 속성과 공통 모양 옵션. |  |
| [`RendererBoundary`](api-renderers-core.md#rendererboundary) | 컴포넌트 | 렌더러의 경계(키트 색 변수 등)를 표 하나에만 두른다 |  |
| [`RendererButtonProps`](api-renderers-core.md#rendererbuttonprops) | 타입 | 키트가 실제 버튼에 연결할 속성과 공통 모양 옵션. | [덮어쓰기와 확장 › 컴포넌트 하나 바꾸기](customization.md#컴포넌트-하나-바꾸기) |
| [`RendererComponents`](api-renderers-core.md#renderercomponents) | 타입 | 기본 표를 새로 그릴 때 제공할 부품. | [화면 고르기 › 키트를 바꿔도 그대로인 것](guides/screens.md#키트를-바꿔도-그대로인-것) |
| [`RendererFilters`](api-renderers-core.md#rendererfilters) | 타입 | 입력기 설정. |  |
| [`RendererParts`](api-renderers-core.md#rendererparts) | 타입 | 렌더러가 줄 수 있는 부품 전체 — 기본 부품(단추 · 입력칸 · 표 뼈대 …), 자리 부품(행 · 칸 · 열 메뉴 · 입력기 …), 공통 화면의 구역 부품(도구 띠 · 쪽 넘김 · 필터 입력기 …). | [덮어쓰기와 확장 › 컴포넌트 하나 바꾸기](customization.md#컴포넌트-하나-바꾸기) |
| [`RendererPivotStyles`](api-renderers-core.md#rendererpivotstyles) | 타입 | 피벗 자리별 모양. |  |
| [`RendererPrimitives`](api-renderers-core.md#rendererprimitives) | 타입 | 렌더러를 처음부터 만들 때 꼭 줄 기본 부품 12개. | [덮어쓰기와 확장 › 렌더러 만들기](customization.md#렌더러-만들기) |
| [`RendererProvider`](api-renderers-core.md#rendererprovider) | 컴포넌트 | 중첩 설정은 바깥 클래스와 스타일을 유지한다. | [모양 바꾸기 › 앱의 모든 표에 적용하기](guides/shapes.md#앱의-모든-표에-적용하기) |
| [`RendererProviderProps`](api-renderers-core.md#rendererproviderprops) | 타입 | 렌더러 설정. |  |
| [`RendererScreenOptions`](api-renderers-core.md#rendererscreenoptions) | 타입 | 표 묶음을 그리는 화면끼리 공유하는 옵션. |  |
| [`RendererScreenProvider`](api-renderers-core.md#rendererscreenprovider) | 컴포넌트 | 바깥 Provider, 표, 개별 자리 순서로 같은 문맥에 설정을 쌓는다. |  |
| [`RendererState`](api-renderers-core.md#rendererstate) | 타입 | 스타일과 부품에 전달하는 현재 자리의 상태. |  |
| [`RendererStyles`](api-renderers-core.md#rendererstyles) | 타입 | 표 자리별 모양. | [Mantine 화면 › 선택한 행 강조하기](guides/mantine.md#선택한-행-강조하기) |
| [`RendererTextInputProps`](api-renderers-core.md#renderertextinputprops) | 타입 | 입력 요소에 ref와 이벤트를 잇고 새 문자열을 onValueChange로 전달한다. | [Mantine 화면 › 텍스트 필터 입력기 교체하기](guides/mantine.md#텍스트-필터-입력기-교체하기) |
| [`ResizeHandleBinding`](api-renderers-core.md#resizehandlebinding) | 타입 | `useResizeWidth` 의 결과 — 끌기 상태와 손잡이에 붙일 포인터·키 처리기, 지금 폭·범위를 담는다. |  |
| [`RowDetailPanelState`](api-renderers-core.md#rowdetailpanelstate) | 타입 | 상세 패널(펼친 행 아래 전체 폭 줄)의 상태. |  |
| [`RowMenuContext`](api-renderers-core.md#rowmenucontext) | 타입 | `rowMenuItems` prop 이 받는 것 — 레지스트리 ctx 에 기본 항목을 더한 것 |  |
| [`RowMenuCtx`](api-renderers-core.md#rowmenuctx) | 타입 | 행 메뉴 항목이 받는 컨텍스트. |  |
| [`RowMenuItem`](api-renderers-core.md#rowmenuitem) | 타입 | 해석된 행 메뉴 항목 하나 — `RowMenuContext` 를 받는 `MenuItemSpec` 이다. |  |
| [`RowMenuItemDef`](api-renderers-core.md#rowmenuitemdef) | 타입 | 행 메뉴 항목 정의 하나 — `RowMenuCtx` 를 받는 `MenuItemDef` 다. | [메뉴 · 행 작업 › 앱 전체의 메뉴 — Provider menus](guides/menus.md#앱-전체의-메뉴--provider-menus) |
| [`RowMenuItemsFn`](api-renderers-core.md#rowmenuitemsfn) | 타입 | `rowMenuItems` prop 의 꼴 — 기본 항목(`ctx.defaultItems`)을 받아 추가·제거·재배열한 배열을 돌려준다. |  |
| [`RowMenuPatch`](api-renderers-core.md#rowmenupatch) | 타입 | 기본 행 메뉴를 고치는 패치 — add · remove · replace · order 로 Provider `menus.row` 에 준다. |  |
| [`SearchStore`](api-renderers-core.md#searchstore) | 타입 | 검색 상태 스토어 — 표 트리 밖 컴포넌트가 검색 상태를 구독하고(`useSearchStore`) 조작 메서드로 표의 검색을 바꾼다. |  |
| [`TableMemory`](api-renderers-core.md#tablememory) | 타입 | 기억하는 항목 — 전부 사용자가 화면에서 직접 바꾸는 것들이다 |  |
| [`TableMemoryStorage`](api-renderers-core.md#tablememorystorage) | 타입 | 저장소 — `localStorage`·`sessionStorage` 와 같은 모양. |  |
| [`TableMemoryStore`](api-renderers-core.md#tablememorystore) | 타입 | 기억 스토어 — zustand `StoreApi` 와 같은 모양(`getState · getInitialState · setState · subscribe`)이다. |  |
| [`TableScreenContentWiring`](api-renderers-core.md#tablescreencontentwiring) | 타입 | 표 본문에 잇는 것 — 번들 · 정의에서 파생한 본문 props (렌더러의 `TableContent` 가 받는 이름 그대로). |  |
| [`TreeCheckState`](api-renderers-core.md#treecheckstate) | 타입 | 마디의 선택 상태 — 골랐다 |  |
| [`UseContextMenuReturn`](api-renderers-core.md#usecontextmenureturn) | 타입 | `useContextMenu` 의 결과 — 열림 · 위치 · 그릴 줄 · 자리 class. |  |
| [`UseEditFormOptions`](api-renderers-core.md#useeditformoptions) | 타입 | `useEditForm` 의 입력. |  |
| [`UseEditFormReturn`](api-renderers-core.md#useeditformreturn) | 타입 | `useEditForm` 이 돌려주는 것. |  |
| [`UseEditInputOptions`](api-renderers-core.md#useeditinputoptions) | 타입 | `useEditInput` 의 입력 — 편집기(`EditCell`)가 받는 것과 같다. |  |
| [`UseExportOptions`](api-renderers-core.md#useexportoptions) | 타입 | `useExport` 의 입력. |  |
| [`UseFilterAreaOptions`](api-renderers-core.md#usefilterareaoptions) | 타입 | `useFilterArea` 가 받는 것. |  |
| [`UseFilterInputReturn`](api-renderers-core.md#usefilterinputreturn) | 타입 | `useFilterInput` 의 결과 — 필드 하나를 그리는 데 드는 공통 값과 동작. |  |
| [`UseGlobalSearchOptions`](api-renderers-core.md#useglobalsearchoptions) | 타입 | `useGlobalSearch` 가 받는 것. |  |
| [`UseLinearFilterReturn`](api-renderers-core.md#uselinearfilterreturn) | 타입 | `useLinearFilter` 의 결과 — 요약 한 줄 + 팝오버 편집기(항목 목록)의 상태와 동작. |  |
| [`UseMultiSelectFilterReturn`](api-renderers-core.md#usemultiselectfilterreturn) | 타입 | `useMultiSelectFilter` 의 결과 — 다중 선택의 선택지 · 고른 값 · 넣고 빼기. |  |
| [`UsePaginationOptions`](api-renderers-core.md#usepaginationoptions) | 타입 | `usePagination` 의 입력 — `Pagination` 의 props 중 그리는 모양과 무관한 것. |  |
| [`UsePivotChartModelOptions`](api-renderers-core.md#usepivotchartmodeloptions) | 타입 | `usePivotChartModel` 의 옵션 |  |
| [`UsePivotConfigOptions`](api-renderers-core.md#usepivotconfigoptions) | 타입 | `usePivotConfig` 의 옵션 |  |
| [`UsePivotConfigReturn`](api-renderers-core.md#usepivotconfigreturn) | 타입 | `usePivotConfig` 의 결과 — 그릴 목록과 바꾸는 함수 |  |
| [`UsePivotOptions`](api-renderers-core.md#usepivotoptions) | 타입 | `usePivot` 의 입력 — `PivotTable` 의 props 중 상태에 닿는 것. |  |
| [`UsePivotReturn`](api-renderers-core.md#usepivotreturn) | 타입 | `usePivot` 이 돌려주는 것. |  |
| [`UseRowOptions`](api-renderers-core.md#userowoptions) | 타입 | `useRow` 의 입력 — 행의 상태(메모 키)와 표의 행 동작 설정. |  |
| [`UseSearchBarOptions`](api-renderers-core.md#usesearchbaroptions) | 타입 | `useSearchBar` 의 입력 — 검색 상태를 통째로 주거나(`search`), 콜백을 하나씩 준다. |  |
| [`UseSelectionBarOptions`](api-renderers-core.md#useselectionbaroptions) | 타입 | `useSelectionBar` 의 입력 — `SelectionBar` 의 동작 props 와 같다. |  |
| [`UseShareDropdownOptions`](api-renderers-core.md#usesharedropdownoptions) | 타입 | `useShareDropdown` 의 입력 — `ShareMenu` 의 props 중 그리는 모양과 무관한 것. |  |
| [`UseSortControlOptions`](api-renderers-core.md#usesortcontroloptions) | 타입 | `useSortControl` 의 입력 — 정렬 원천 · 후보 열 · 정렬이 없을 때의 문구. |  |
| [`UseTableBodyReturn`](api-renderers-core.md#usetablebodyreturn) | 타입 | `useTableBody` 가 돌려주는 것 — `TableContent` 가 그리기 전에 계산하는 모든 것. |  |
| [`UseTableEditingReturn`](api-renderers-core.md#usetableeditingreturn) | 타입 | `useTableEditing` 이 돌려주는 것 — 표 하나의 편집 상태와 확정 함수. |  |
| [`UseTreeFilterReturn`](api-renderers-core.md#usetreefilterreturn) | 타입 | `useTreeFilter` 가 돌려주는 것. |  |
| [`UseVirtualColumnsReturn`](api-renderers-core.md#usevirtualcolumnsreturn) | 타입 | `useVirtualColumns` 의 결과 — 지금 식 열 목록과 추가·수정·삭제·검증, 요청에 실리는 값, 슬롯별 이름을 담는다. |  |
| [`VirtualColumn`](api-renderers-core.md#virtualcolumn) | 타입 | 식 열의 슬롯 키·이름·표현식·결과 타입. |  |
| [`VirtualColumnField`](api-renderers-core.md#virtualcolumnfield) | 타입 | 식 열 수식이 참조할 수 있는 필드 하나다 |  |
| [`VirtualColumnInput`](api-renderers-core.md#virtualcolumninput) | 타입 | 식 열을 추가·수정할 때 넘기는 값 — 슬롯 키 없이 이름·수식·타입만 담는다(슬롯은 훅이 배정한다). |  |
| [`VirtualColumnType`](api-renderers-core.md#virtualcolumntype) | 타입 | 식 열 수식 문법 — 토큰화·검증 (평가는 `formulaColumns/evaluate.ts`). | [Rust 백엔드 API › 요청과 응답 타입](guides/backend-rust-api.md#요청과-응답-타입) |
| [`VirtualColumns`](api-renderers-core.md#virtualcolumns) | 타입 | 열 가상화 어댑터 — **가운데(고정되지 않은) 보이는 리프 컬럼** 의 인덱스 범위다. |  |
| [`VirtualRows`](api-renderers-core.md#virtualrows) | 타입 | 행 가상화 어댑터 — 가상화 라이브러리(`@tanstack/react-virtual` 등)가 채운다. |  |
| [`aggIconKey`](api-renderers-core.md#aggiconkey) | 함수 | 집계 함수의 아이콘 키 — 내장 키는 그대로, 모르는 키(사용자 집계)는 합계(`"sum"`) 아이콘 |  |
| [`aggregatableColumns`](api-renderers-core.md#aggregatablecolumns) | 함수 | 집계를 걸 수 있는 컬럼과 그 컬럼에 허용되는 함수 목록. |  |
| [`applyPatch`](api-renderers-core.md#applypatch) | 함수 | 항목 배열에 `RegistryPatch` 를 적용한 새 배열을 돌려준다 |  |
| [`applyVirtualColumns`](api-renderers-core.md#applyvirtualcolumns) | 함수 | 응답 행마다 |  |
| [`arrangeGroupedColumns`](api-renderers-core.md#arrangegroupedcolumns) | 함수 | 그룹 컬럼 배치 — 렌더 순서만 바꾼다. |  |
| [`canDropColumn`](api-renderers-core.md#candropcolumn) | 함수 | 헤더 드래그로 `columnId` 를 `targetId` 곁에 놓을 수 있는지 본다 |  |
| [`canExpandRow`](api-renderers-core.md#canexpandrow) | 함수 | 이 행이 펼쳐질 수 있는가 — `tableOptions.getRowCanExpand` 가 있으면 그 판단을 따른다 |  |
| [`canMoveColumn`](api-renderers-core.md#canmovecolumn) | 함수 | 그 방향으로 옮길 자리가 있나 — 메뉴 항목을 보일지 정한다. |  |
| [`clampWidth`](api-renderers-core.md#clampwidth) | 함수 | 폭을 정수로 반올림해 `min`~`max` 범위 안으로 자른다. | [필터 구역 배치 › 옆 패널 폭](guides/filter-layout.md#옆-패널-폭) |
| [`columnHeaderText`](api-renderers-core.md#columnheadertext) | 함수 | 헤더 문자열 — 헤더가 문자열이면 그것, 아니면 id |  |
| [`columnPinOffset`](api-renderers-core.md#columnpinoffset) | 함수 | 고정 열 칸의 sticky 자리 — 왼쪽은 `getStart("left")`, 오른쪽은 `getAfter("right")`. |  |
| [`columnResizeHandlers`](api-renderers-core.md#columnresizehandlers) | 함수 | 헤더 폭 조절 손잡이의 처리기 — 렌더 함수(헤더 슬롯) 안에서도 부를 수 있게 훅이 아닌 순수 함수다. |  |
| [`columnSizeKey`](api-renderers-core.md#columnsizekey) | 함수 | 열 폭 지문 — 열 가상화가 캐시한 폭을 버릴 때를 안다. |  |
| [`copyToClipboard`](api-renderers-core.md#copytoclipboard) | 함수 | 클립보드 복사 — 메뉴 항목의 `ctx.copy(text)`. | [내보내기 › 클립보드](guides/export.md#클립보드) |
| [`countActiveConditions`](api-renderers-core.md#countactiveconditions) | 함수 | 적용 중인 조건 수 — 값이 있는 컬럼 필터 + 전역검색. |  |
| [`createRegistry`](api-renderers-core.md#createregistry) | 함수 | `{ id, … }` 항목의 레지스트리를 만든다 |  |
| [`createRowMenuCtx`](api-renderers-core.md#createrowmenuctx) | 함수 | 행 메뉴 문맥에 기본 `copy`·`labels` 를 채워 레지스트리용 `RowMenuCtx` 를 만든다. |  |
| [`createSearchStore`](api-renderers-core.md#createsearchstore) | 함수 | 스토어 생성 — 모듈 스코프나 `useMemo` 안에서 만든다 |  |
| [`createTableMemoryStore`](api-renderers-core.md#createtablememorystore) | 함수 | 사용자 설정 기억 스토어를 새로 만든다 |  |
| [`defaultColumnMenuItems`](api-renderers-core.md#defaultcolumnmenuitems) | 함수 | 기본 컬럼 메뉴 항목 — 레지스트리(`registry` 미지정 시 아이콘 없는 내장 세트)를 해석한 결과. |  |
| [`defaultRowMenuItems`](api-renderers-core.md#defaultrowmenuitems) | 함수 | 기본 행 메뉴 항목 — 레지스트리(`registry` 미지정 시 아이콘 없는 내장 세트)를 해석한 결과 |  |
| [`defineCellRenderer`](api-renderers-core.md#definecellrenderer) | 함수 | 정의 헬퍼 — `T` 를 고정해 `ctx.row` 가 좁혀진다 | [덮어쓰기와 확장 › 셀 · 집계 · 내보내기 늘리기](customization.md#셀--집계--내보내기-늘리기) |
| [`defineHeader`](api-renderers-core.md#defineheader) | 함수 | 헤더 정의 — 타입을 좁혀 주는 항등 함수. | [덮어쓰기와 확장 › 헤더 정의하기](customization.md#헤더-정의하기) |
| [`defineRenderer`](api-renderers-core.md#definerenderer) | 함수 | 렌더러 위에 바꿀 것만 얹는다 | [모양 바꾸기 › 앱의 모든 표에 적용하기](guides/shapes.md#앱의-모든-표에-적용하기) |
| [`describeExpression`](api-renderers-core.md#describeexpression) | 함수 | 수식의 `{key}` / `key` 를 컬럼 헤더로 바꿔 사람이 읽을 형태로 만든다 |  |
| [`displayColumnId`](api-renderers-core.md#displaycolumnid) | 함수 | 앱이 준 표시 열 id — 접두가 없으면 붙인다(`"no"` → `"koko-row-no"`). |  |
| [`downloadCsvText`](api-renderers-core.md#downloadcsvtext) | 함수 | 일반 표와 피벗 표의 CSV 내려받기 |  |
| [`editFormColumns`](api-renderers-core.md#editformcolumns) | 함수 | 편집 창에 놓을 열 — 표시 전용 열을 빼고 `edit` 가 켜진 말단 열 |  |
| [`editingOf`](api-renderers-core.md#editingof) | 함수 | 정의의 편집 설정 — 임베드면 없음. |  |
| [`errorStatus`](api-renderers-core.md#errorstatus) | 함수 | axios(`response.status`)·fetch 래퍼(`status`) 양쪽에서 HTTP 상태를 읽는다 |  |
| [`evaluateExpression`](api-renderers-core.md#evaluateexpression) | 함수 | 산술 수식을 행 값으로 평가한다. |  |
| [`evaluateTemplate`](api-renderers-core.md#evaluatetemplate) | 함수 | 문자열 템플릿 평가 — `{field}` 를 행 값으로 치환한다. |  |
| [`explicitWidth`](api-renderers-core.md#explicitwidth) | 함수 | 셀 너비를 고정해야 하는가 — 고정하면 그 값, 아니면 `undefined`(내용에 맞게 자동). |  |
| [`filterFieldName`](api-renderers-core.md#filterfieldname) | 함수 | 필드 머리글을 접근성 이름으로 — 글자가 아니면 컬럼 id 를 쓴다 |  |
| [`filterInputKindOfVariant`](api-renderers-core.md#filterinputkindofvariant) | 함수 | variant 의 기본 입력 종류 — kind 가 없는 컬럼과 editor 없는 kind 의 마지막 폴백. |  |
| [`filterStatusLabel`](api-renderers-core.md#filterstatuslabel) | 함수 | 미적용 상태의 문구 — "변경" · "추가" · "제거". |  |
| [`forgetDisplayColumns`](api-renderers-core.md#forgetdisplaycolumns) | 함수 | 저장용 순서 — 표시 전용 열은 구조라 기억하지 않는다 |  |
| [`formatAggValue`](api-renderers-core.md#formataggvalue) | 함수 | 집계 값의 글자 — 그룹 줄의 칩 · 한 줄 그룹 · 합계 줄이 모두 이것을 쓴다. |  |
| [`formatConditionValue`](api-renderers-core.md#formatconditionvalue) | 함수 | 필터 값 하나를 사람이 읽는 문자열로. |  |
| [`formatDateDigits`](api-renderers-core.md#formatdatedigits) | 함수 | 숫자만 남겨 `YYYY-MM-DD` 모양으로 — 입력 중간 상태도 `2026-0` 처럼 보여 준다 |  |
| [`groupRowState`](api-renderers-core.md#grouprowstate) | 함수 | `useGroupRow` 와 같은 계산을 훅 없이 — 그룹 행을 반복문 안에서 그리는 렌더러용(`ctx.labels` 를 준다). |  |
| [`headerGroupPinOffset`](api-renderers-core.md#headergrouppinoffset) | 함수 | 묶음 머리 칸(다단 헤더 윗줄)의 sticky 자리 — **아래 잎이 전부 같은 쪽에 고정됐을 때만** 따라간다. |  |
| [`headerSortHandlers`](api-renderers-core.md#headersorthandlers) | 함수 | 헤더 정렬 버튼의 처리기 — 렌더 함수(헤더 슬롯) 안에서도 부를 수 있게 순수 함수다. |  |
| [`headlessColumnMenuDefs`](api-renderers-core.md#headlesscolumnmenudefs) | 값 | 아이콘 없는 기본 컬럼 메뉴 — 정렬 / 고정 / 이동 / 숨기기 / 그룹 기준 / 필터 열기 / 너비 초기화 / 헤더 복사. |  |
| [`headlessRowMenuDefs`](api-renderers-core.md#headlessrowmenudefs) | 값 | 아이콘 없는 기본 행 메뉴 — 말단 행: 행 복사 / 그룹 행: 이 그룹 펼치기·접기, N단계까지 펼치기(단계마다), 하위 펼치기. |  |
| [`htmlComponents`](api-renderers-core.md#htmlcomponents) | 값 | UI 패키지 없이 쓰는 표의 자리 부품 — 행 · 칸 · 단추 · 입력기 · 열 메뉴를 HTML 요소로 그린다. | [기본 HTML과 직접 조립하기 › 컴포넌트 바꾸기](guides/headless.md#컴포넌트-바꾸기) |
| [`htmlRenderer`](api-renderers-core.md#htmlrenderer) | 값 | 기본 HTML 렌더러 — 렌더러 선언의 예시다. | [모양 바꾸기 › 앱의 모든 표에 적용하기](guides/shapes.md#앱의-모든-표에-적용하기) |
| [`initialCollapsedKeys`](api-renderers-core.md#initialcollapsedkeys) | 함수 | 시작 접힘 상태 — `"all"` 은 자식이 있는 모든 행, 숫자는 그 깊이 이상의 행을 접는다. |  |
| [`isBadRequestError`](api-renderers-core.md#isbadrequesterror) | 함수 | 오류가 HTTP 400(서버가 필터·요청을 해석하지 못함)인지 본다 |  |
| [`isDisplayColumnId`](api-renderers-core.md#isdisplaycolumnid) | 함수 | 표시 전용 열의 id 인지 본다 |  |
| [`isModifiedClick`](api-renderers-core.md#ismodifiedclick) | 함수 | 브라우저에 맡겨야 하는 클릭인가 — 수정키(Ctrl/Cmd/Shift/Alt)나 왼쪽 버튼이 아닌 클릭. |  |
| [`isRegistry`](api-renderers-core.md#isregistry) | 함수 | 값이 레지스트리인지 본다 |  |
| [`layerRegistry`](api-renderers-core.md#layerregistry) | 함수 | Provider 레지스트리(덮어쓴 항목만 들어 있다)를 내장 기본 세트 위에 얹는다 |  |
| [`mergeHeadlessConfig`](api-renderers-core.md#mergeheadlessconfig) | 함수 | 바깥 설정 위에 입력을 덮는다 |  |
| [`mergeLabels`](api-renderers-core.md#mergelabels) | 함수 | 라벨 묶음 위에 부분 덮어쓰기를 병합한다 |  |
| [`monthGridDays`](api-renderers-core.md#monthgriddays) | 함수 | 한 달 격자의 칸 목록 — 일요일부터. |  |
| [`moveColumn`](api-renderers-core.md#movecolumn) | 함수 | 열이나 열 그룹을 한 칸 왼쪽 또는 오른쪽으로 옮긴다. |  |
| [`moveColumnTo`](api-renderers-core.md#movecolumnto) | 함수 | `columnId` 를 `targetId` 의 앞/뒤로 옮긴다 |  |
| [`niceTicks`](api-renderers-core.md#niceticks) | 함수 | 0 을 포함한 범위의 깔끔한 눈금 — 4~6개 |  |
| [`numberFilterMode`](api-renderers-core.md#numberfiltermode) | 함수 | 연산자가 정하는 숫자 입력 모양. |  |
| [`pageRangeText`](api-renderers-core.md#pagerangetext) | 함수 | `pageIndex` 페이지의 행 범위 문구 — "31–60". |  |
| [`paginationItems`](api-renderers-core.md#paginationitems) | 함수 | 쪽 단추 줄의 칸 목록 — MUI `Pagination` 과 **같은 칸**을 같은 순서로 낸다. |  |
| [`parseDateString`](api-renderers-core.md#parsedatestring) | 함수 | `YYYY-MM-DD`(앞 10자) 를 로컬 Date 로. |  |
| [`patchOf`](api-renderers-core.md#patchof) | 함수 | 바뀐 칸 → `patch` 객체. |  |
| [`periodRange`](api-renderers-core.md#periodrange) | 함수 | 연/월(또는 분기) 선택 → `[start, end]` 날짜 문자열 (서버가 종료일을 그 날 전체로 해석하므로 날짜만) |  |
| [`pinColumnGroup`](api-renderers-core.md#pincolumngroup) | 함수 | 고정(pin)을 **그룹 전체**에 건다 |  |
| [`pivotAggOptions`](api-renderers-core.md#pivotaggoptions) | 함수 | 필드에 허용할 집계 — 날짜의 최솟값 · 최댓값은 숫자로 견줄 수 없어(차트 · 집계 조건) 뺀다 |  |
| [`pivotChartColor`](api-renderers-core.md#pivotchartcolor) | 함수 | 계열 순서의 기본 색 — `--koko-chart-1`…`8` 을 먼저 보고, 없으면 밝은 · 어두운 화면에 맞춘 기본 색. | [피벗 색칠 · 차트 › 차트 라이브러리로 직접 그리기 — pivot.chart()](guides/pivot-visuals.md#차트-라이브러리로-직접-그리기--pivotchart) |
| [`pivotFieldsFromColumns`](api-renderers-core.md#pivotfieldsfromcolumns) | 함수 | 표의 열 정의 → 피벗 필드. | [피벗 설정 패널 › 고를 수 있는 열](guides/pivot-panel.md#고를-수-있는-열) |
| [`pivotSpecKey`](api-renderers-core.md#pivotspeckey) | 함수 | 명세 비교용 글 — 축 · 값 · 조건 · 깊이 · 상한 |  |
| [`pivotTransformOptions`](api-renderers-core.md#pivottransformoptions) | 함수 | 필드에 허용할 축 변환 — `"none"` 이 맨 앞 |  |
| [`quickRanges`](api-renderers-core.md#quickranges) | 함수 | 빠른 기간 — 범위 달력 위의 칩. |  |
| [`reconcileTableMemory`](api-renderers-core.md#reconciletablememory) | 함수 | 기억을 **지금 컬럼 구성에 맞춘다** — 같은 key 로 컬럼이 바뀌는 화면(컬럼 정의가 사용자 데이터라 수시로 바뀌는 경우)에서 저장된 기억이 새 열의 설정을 덮어쓰지 않게 한다. |  |
| [`renderCellContent`](api-renderers-core.md#rendercellcontent) | 함수 | 셀 값 렌더 — 칸이 값을 그리는 차례 하나(`demo-site/docs/cell-definition.md`): 빈 값(`null` · `undefined` · `""`)이고 빈 값 글자(`cellPlaceholderOf` — 준 것, 링크 열이… |  |
| [`rendererTextInputProps`](api-renderers-core.md#renderertextinputprops-1) | 함수 | 교체 입력기도 기본 입력기와 같은 값·접근성 이름·한글 조합·확정 동작을 받는다. |  |
| [`reorderList`](api-renderers-core.md#reorderlist) | 함수 | `from` 의 항목을 빼서 `to` 위치에 넣은 새 배열 |  |
| [`resolveAggregateCell`](api-renderers-core.md#resolveaggregatecell) | 함수 | 집계 셀 내용 모델. |  |
| [`resolveCellAlign`](api-renderers-core.md#resolvecellalign) | 함수 | 컬럼 정렬 — **헤더·본문 셀·그룹 행 집계 셀이 같은 값**을 쓴다. |  |
| [`resolveFilterGridSize`](api-renderers-core.md#resolvefiltergridsize) | 함수 | 반응형 열 수 → 12분할 격자의 칸 폭. |  |
| [`resolveFilterInputKind`](api-renderers-core.md#resolvefilterinputkind) | 함수 | 필드가 쓸 내장 입력 종류 — 컬럼 `filter.render` · `kind.editor` 같은 앱 정의 입력은 보지 않는다(렌더러가 먼저 본다). |  |
| [`resolveMenuDefs`](api-renderers-core.md#resolvemenudefs) | 함수 | 레지스트리 항목 → 실제로 보일 항목. |  |
| [`resolveMenuEntries`](api-renderers-core.md#resolvemenuentries) | 함수 | 메뉴 항목 배열을 그릴 줄 목록으로 — 숨김·구분선을 정리하고(`visibleMenuItems`) 라벨·비활성을 값으로 굳힌다. |  |
| [`resolvePivotProps`](api-renderers-core.md#resolvepivotprops) | 함수 | 표마다 |  |
| [`resolveRendererFilter`](api-renderers-core.md#resolverendererfilter) | 함수 | 열, 앱의 종류·입력 방식, 종류 자체 순서로 찾는다. |  |
| [`resolveRowActionMenuItems`](api-renderers-core.md#resolverowactionmenuitems) | 함수 | 작업 열과 같은 조건과 행 문맥으로 오른쪽 클릭 메뉴를 만든다. |  |
| [`resolveSurroundDensity`](api-renderers-core.md#resolvesurrounddensity) | 함수 | 밀도가 표 밖(필터 · 툴바 · 페이지네이션)까지 정하는 간격. |  |
| [`resolveTableProps`](api-renderers-core.md#resolvetableprops) | 함수 | `props ?? defaults` — `TableContent`/`Pagination` 가 미지정 prop 을 Provider 기본값으로 채울 때 쓴다. |  |
| [`resolveToolbarLayout`](api-renderers-core.md#resolvetoolbarlayout) | 함수 | 툴바 줄의 배치 — 보일지, 어디에 둘지, 위 여백을 얼마나 둘지. |  |
| [`restoreColumnOrder`](api-renderers-core.md#restorecolumnorder) | 함수 | 저장된 순서 + 지금 컬럼 = 쓸 수 있는 순서. |  |
| [`rowButtonsOf`](api-renderers-core.md#rowbuttonsof) | 함수 | 행 끝 글자 단추를 켤지 — `edit.actions`, 없으면 `onSave` · `onCreate` · `onDelete` 가운데 하나라도 있을 때 |  |
| [`rowCopyText`](api-renderers-core.md#rowcopytext) | 함수 | 행 복사 텍스트 — 보이는 셀 값을 탭으로 잇는다 |  |
| [`rowNumberOf`](api-renderers-core.md#rownumberof) | 함수 | 행 번호 — 페이지 오프셋을 반영한다(`pagination.pageIndex * pageSize + row.index + 1`). |  |
| [`rowNumberText`](api-renderers-core.md#rownumbertext) | 함수 | 행 번호 글자 — `rowNumberOf` 를 지역 숫자 꼴로 (`1,234`) |  |
| [`sameEditValue`](api-renderers-core.md#sameeditvalue) | 함수 | 두 편집 값이 같은 뜻인가 — 빈 값(`null` · `undefined` · `""`)끼리 같고, 날짜는 시각으로 본다 |  |
| [`setColumnGroupVisibility`](api-renderers-core.md#setcolumngroupvisibility) | 함수 | 컬럼 그룹을 통째로 숨기거나 되살린다 |  |
| [`slotClass`](api-renderers-core.md#slotclass) | 함수 | 자리 class 와 상태 class 를 한 문자열로 — 렌더러가 `className` 에 그대로 쓴다. |  |
| [`slotClassName`](api-renderers-core.md#slotclassname) | 함수 | 자리 이름 → 늘 붙는 class (`"headerCell"` → `"koko-header-cell"`) |  |
| [`summarizeSearch`](api-renderers-core.md#summarizesearch) | 함수 | `search.params`(+`draft`) 를 표 데이터로 요약한다 |  |
| [`tableMemoryStore`](api-renderers-core.md#tablememorystore-1) | 값 | 앱 전체 기본 스토어 — `useTableMemory` 가 `store` 를 안 받으면 이것을 쓴다 |  |
| [`toDateString`](api-renderers-core.md#todatestring) | 값 | Date 를 로컬 시간 기준 `YYYY-MM-DD` 문자열로 바꾼다 |  |
| [`toRegistry`](api-renderers-core.md#toregistry) | 함수 | 배열 · 레지스트리 · undefined 를 모두 레지스트리로 (배열은 `base` 위에 add) |  |
| [`toggleAggregation`](api-renderers-core.md#toggleaggregation) | 함수 | 명세에서 함수 하나를 켜거나 끈다. |  |
| [`useAggregateChip`](api-renderers-core.md#useaggregatechip) | 훅 | 집계 칩 하나의 상태 — `"합계: 1,234"` 의 글·접근명·색과 함수 바꾸기 메뉴. | [집계와 합계 줄 › 칩 대신 숫자만 보이기](guides/aggregation.md#칩-대신-숫자만-보이기) |
| [`useAggregationChips`](api-renderers-core.md#useaggregationchips) | 훅 | 집계 함수 선택 칩의 상태 — 컬럼별로 어떤 집계를 그룹 헤더에 띄울지 토글한다. |  |
| [`useAggregations`](api-renderers-core.md#useaggregations) | 훅 | 현재 Provider 의 집계 레지스트리 — core 전역 `aggregations`(내장 세트) 위에 `registries.aggregations`(Provider `aggregations`) 를 얹은 것. | [확장 계약 설계 › Registry 직접 쓰기](extension-design.md#registry-직접-쓰기) |
| [`useCell`](api-renderers-core.md#usecell) | 훅 | 본문 칸 하나의 상태 — 정렬 · 고정 · 편집(열림 · 늘 입력 · 기다리는 확정) · 오류 · 툴팁과 `koko-cell` class. | [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅) |
| [`useCollapsibleFilter`](api-renderers-core.md#usecollapsiblefilter) | 훅 | 필터 구역 접기의 상태 — 제어 / 비제어 겸용에 localStorage 기억, 좁은 화면 자동 접힘, 늦은 마운트 래치까지. |  |
| [`useColumnMenu`](api-renderers-core.md#usecolumnmenu) | 훅 | 헤더 컬럼 메뉴의 상태 — 정렬 / 고정 / 이동 / 숨기기 / 그룹 기준 / 필터 열기 / 너비 초기화 / 헤더 복사. | [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅) |
| [`useColumnPinning`](api-renderers-core.md#usecolumnpinning) | 훅 | 열 하나의 고정 — 상태 · sticky 자리 · 고정/풀기. |  |
| [`useColumnResizeGuide`](api-renderers-core.md#usecolumnresizeguide) | 훅 | `columnResizeMode: "guide"` — 폭 조절을 **React 밖에서** 끈다. |  |
| [`useColumnResizeSafety`](api-renderers-core.md#usecolumnresizesafety) | 훅 | 폭 조절이 **끝났는데 끝난 줄 모르는** 경우를 끊는다. |  |
| [`useColumnResizeSpill`](api-renderers-core.md#usecolumnresizespill) | 훅 | `columnResizeSpill: "right"` — 폭 조절 중 오른쪽 열만 움직이게 한다. |  |
| [`useColumnVisibility`](api-renderers-core.md#usecolumnvisibility) | 훅 | 열 표시 토글 — `visibility: "never"`(값 보관 전용) 과 표시 전용 열은 목록에서 뺀다. |  |
| [`useCompactFilter`](api-renderers-core.md#usecompactfilter) | 훅 | 요약 필터의 상태 — 그리드 한 칸에 **현재 조건 문구 한 줄**만 두고, 누르면 팝오버에 원래 편집기를 연다. | [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅) |
| [`useContentState`](api-renderers-core.md#usecontentstate) | 훅 | 콘텐츠 구역(카드 그리드처럼 표 인스턴스가 없는 화면)의 상태 — 오류 · 첫 로딩 · 0건 · 행과 그 문구. |  |
| [`useContextMenu`](api-renderers-core.md#usecontextmenu) | 훅 | 커서 위치에 뜨는 우클릭 메뉴의 상태 — 항목을 그릴 줄로 굳히고 누르면 닫는다. |  |
| [`useDateEditInput`](api-renderers-core.md#usedateeditinput) | 훅 | 날짜 · 날짜시각 편집 입력의 상태 — 값을 날짜와 시각 글로 나눠 들고, 확정할 때 원래 값의 꼴(`Date` · ms · ISO · 글자)로 되돌린다. |  |
| [`useDateField`](api-renderers-core.md#usedatefield) | 훅 | 날짜 한 칸(`DateField`)의 달력 상태. |  |
| [`useDateFilter`](api-renderers-core.md#usedatefilter) | 훅 | 날짜 필터의 상태 — 범위 두 칸 · 날짜 한 칸 · 상대 기간 토큰 · 월/분기/년 선택 가운데 연산자와 컬럼이 정한 모양. |  |
| [`useDateText`](api-renderers-core.md#usedatetext) | 훅 | 숫자 8자리 → `YYYY-MM-DD` 자동 포맷 날짜 칸의 상태. |  |
| [`useEditForm`](api-renderers-core.md#useeditform) | 훅 | 열 선언으로 만든 기본 편집 창의 상태 — 칸 목록 · 값 · 저장. |  |
| [`useEditInput`](api-renderers-core.md#useeditinput) | 훅 | 인라인 편집 입력 하나의 상태 — 입력 글자를 들고 Enter/blur 확정 · Escape 취소 · 고르기 즉시 확정 · 스위치를 다룬다. |  |
| [`useErrorState`](api-renderers-core.md#useerrorstate) | 훅 | 조회 실패 UI 의 상태 — 400 이면 "필터를 해석할 수 없습니다" 로 가르고, 단추 문구를 준다. | [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅) |
| [`useExpandAllControl`](api-renderers-core.md#useexpandallcontrol) | 훅 | 머리의 전체 펼침 칸 — 좌클릭은 모두 펼치기/접기, 오른쪽 클릭은 메뉴(모두 펼치기 / 현재 페이지만 펼치기 / 모두 접기). |  |
| [`useExpandRowControl`](api-renderers-core.md#useexpandrowcontrol) | 훅 | 행 펼침 칸(`expandColumn`)의 상태 — 상세 패널(`renderDetailPanel`)과 짝. |  |
| [`useExport`](api-renderers-core.md#useexport) | 훅 | 내보내기 단추들의 상태 — 코어 `useTableExport` 에 Provider 포맷터(`useExportFormatters`)를 물리고, CSV 내려받기와 어댑터(XLSX · PDF · 인쇄) 호출의 진행 상태를 더한다. |  |
| [`useExportFormatters`](api-renderers-core.md#useexportformatters) | 훅 | 현재 Provider 의 export 포맷터 레지스트리 — core 전역 `exportFormatters`(내장 세트) 위에 `registries.exportFormatters`(Provider `exportFormatters`) 를 얹은 것. | [확장 계약 설계 › Registry 직접 쓰기](extension-design.md#registry-직접-쓰기) |
| [`useFilterArea`](api-renderers-core.md#usefilterarea) | 훅 | 필터 구역의 배치 — 그릴 필드, 격자 칸 폭, 간격, 요약 배치 여부. | [필터 구역 배치 › 화면의 다른 곳에 놓기 — TableRoot](guides/filter-layout.md#화면의-다른-곳에-놓기--tableroot) |
| [`useFilterInput`](api-renderers-core.md#usefilterinput) | 훅 | 필터 필드 하나의 공통 상태 — 어떤 입력을 그릴지, 지금 값 · 연산자, 바꾸고 지우는 동작. | [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅) |
| [`useFilterModal`](api-renderers-core.md#usefiltermodal) | 훅 | 필터 모달의 동작 — 검색은 적용 뒤 닫고, 취소는 초안을 적용된 값으로 되돌리고, 초기화는 바로 적용한다. |  |
| [`useFilterModalTrigger`](api-renderers-core.md#usefiltermodaltrigger) | 훅 | 필터 모달을 여는 단추의 상태 — 열림과 배지 수. |  |
| [`useFilterPanelWidth`](api-renderers-core.md#usefilterpanelwidth) | 훅 | 사이드 필터 패널의 폭 — 기억한 폭 → prop 순으로 시작하고, prop 이 바뀌면 따라가며, 끌기를 마치면 기억한다. |  |
| [`useFilterStatus`](api-renderers-core.md#usefilterstatus) | 훅 | 적용 조건 단추와 창의 상태 — 요약 · 배지 수 · 미적용 강조 · 열림 · 초안 적용. |  |
| [`useFilterStatusSummary`](api-renderers-core.md#usefilterstatussummary) | 훅 | `summarizeSearch` 의 메모 버전 — 버튼 배지와 내용이 같은 요약을 본다 |  |
| [`useGlobalSearch`](api-renderers-core.md#useglobalsearch) | 훅 | 전역 검색 입력의 상태 — 로컬 글자, debounce 적용(Provider `defaults.debounceMs`), Enter 즉시 적용, 대기 표시. | [기본 HTML과 직접 조립하기 › 훅으로 그린 주문 표](guides/headless.md#훅으로-그린-주문-표) |
| [`useGroupingBar`](api-renderers-core.md#usegroupingbar) | 훅 | 그룹 기준 바의 상태 — 그룹 컬럼 추가·제거·**순서 변경**과 HTML5 끌어 놓기. | [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅) |
| [`useGroupingSettings`](api-renderers-core.md#usegroupingsettings) | 훅 | 그룹핑 상세 설정(톱니 하나)의 상태 — **집계 함수**·**그룹 컬럼 배치**·서버 "더 보기" 배치 크기 칸을 보일지와 그 값. |  |
| [`useHeaderCell`](api-renderers-core.md#useheadercell) | 훅 | 헤더 칸 하나의 상태 — 헤더 정의 해석 · 규칙(`rules`) · 정렬 · 정렬 위치 · 폭 · 고정 · 끌기(열 순서 · 그룹 바) · 열 메뉴 · 우클릭을 한곳에서 계산한다. | [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅) |
| [`useKokoHeadlessConfig`](api-renderers-core.md#usekokoheadlessconfig) | 훅 | 가장 가까운 Provider(`KokoHeadlessProvider` 또는 MUI `KokoProvider`)의 설정. |  |
| [`useLinearFilter`](api-renderers-core.md#uselinearfilter) | 훅 | 선형결합 필터("무엇을 몇 개 이상")의 상태. |  |
| [`useLinearTargetPicker`](api-renderers-core.md#uselineartargetpicker) | 훅 | 선형결합 항목의 대상 고르기 — `searchFn` 이 있으면 입력이 멎은 뒤(`defaults.debounceMs`) 키워드 검색, 없으면 `options` 고정 목록. |  |
| [`useLoadedText`](api-renderers-core.md#useloadedtext) | 훅 | 무한 스크롤의 건수 글 — "90 / 전체 1,332건". |  |
| [`useMonthCalendar`](api-renderers-core.md#usemonthcalendar) | 훅 | 한 달 달력(앞뒤 화살표가 달린 한 장)의 상태 — 머리를 누르면 달 고르기, 한 번 더 누르면 연 고르기로 올라가고, 고르면 그만큼 내려온다. |  |
| [`useMultiSelectFilter`](api-renderers-core.md#usemultiselectfilter) | 훅 | 다중 선택 필터의 상태. |  |
| [`useNarrowPins`](api-renderers-core.md#usenarrowpins) | 훅 | 스크롤 상자의 너비를 재어 `narrowPinOffsets` 를 돌려준다. |  |
| [`useNumberFilter`](api-renderers-core.md#usenumberfilter) | 훅 | 숫자 필터(한 칸 · 범위 · 값 없음)의 상태. |  |
| [`useNumberListFilter`](api-renderers-core.md#usenumberlistfilter) | 훅 | 여러 번호 필터(`inArray` · `notInArray` …)의 상태 — 붙여 넣은 목록은 쉼표 · 줄바꿈으로 쪼개 칩으로 만든다. |  |
| [`useOperatorMenu`](api-renderers-core.md#useoperatormenu) | 훅 | 필터 연산자 전환 메뉴의 상태 — 열림 · 줄 목록 · 고르기 · 문구. |  |
| [`usePagination`](api-renderers-core.md#usepagination) | 훅 | 페이지네이션 구역의 상태 — 문구 · 쪽 크기 후보 · 단추 줄 칸 · "페이지로 이동" 입력. | [기본 HTML과 직접 조립하기 › 훅으로 그린 주문 표](guides/headless.md#훅으로-그린-주문-표) |
| [`usePeriodFilter`](api-renderers-core.md#useperiodfilter) | 훅 | 월/분기/년 선택 필터의 상태 — 고르면 그 기간의 `[start, end]` 를 값으로 넣는다. |  |
| [`usePivot`](api-renderers-core.md#usepivot) | 훅 | 피벗 표의 상태 — 중첩 열 헤더 단계, 접힘을 반영한 보이는 행, 행·열 합계와 총계, 칸 글. | [피벗 › usePivot이 돌려주는 값](guides/pivot.md#usepivot이-돌려주는-값) |
| [`usePivotChartModel`](api-renderers-core.md#usepivotchartmodel) | 훅 | 피벗 차트 추천(`pivot.chart()`)을 그리기 좋은 꼴로 — 눈금마다 | [피벗 색칠 · 차트 › 차트 라이브러리로 직접 그리기 — pivot.chart()](guides/pivot-visuals.md#차트-라이브러리로-직접-그리기--pivotchart) |
| [`usePivotConfig`](api-renderers-core.md#usepivotconfig) | 훅 | 피벗 설정 — 표의 열(또는 `fields`)에서 고를 거리를 만들고, 행 · 열 · 값 · 집계 조건을 바꾼다. | [피벗 설정 패널 › 패널을 직접 만들기](guides/pivot-panel.md#패널을-직접-만들기) |
| [`usePivotExecution`](api-renderers-core.md#usepivotexecution) | 훅 | 표에 넘길 결과를 만들기 전에, 실제로 계산하거나 요청할 입력을 고른다. |  |
| [`usePopoverAnchor`](api-renderers-core.md#usepopoveranchor) | 훅 | 팝오버 · 메뉴 하나의 열림 상태 — 기준 요소를 쥐고 있으면 열린 것이다. |  |
| [`usePresetBar`](api-renderers-core.md#usepresetbar) | 훅 | 프리셋 바의 상태 — `usePresets` 위에 칩 · 관리 메뉴 · 저장/이름 변경/삭제 다이얼로그의 열림과 동작을 얹는다. |  |
| [`usePresetNameForm`](api-renderers-core.md#usepresetnameform) | 훅 | 프리셋 이름 변경 폼 — 열릴 때마다 |  |
| [`useRangeCalendar`](api-renderers-core.md#userangecalendar) | 훅 | 범위 달력(`RangeCalendar`)의 상태 — 두 번 눌러 범위 · 한쪽만 다시 잡기 · 열린 범위 · 끝없는 스크롤 · 지름길. |  |
| [`useRelationFilter`](api-renderers-core.md#userelationfilter) | 훅 | 관계(1:N) 필터의 상태 — 자식 행 조건을 그룹으로 쌓는다(그룹 안은 AND, 그룹 사이는 `hasAny` OR · `hasAll` AND). |  |
| [`useRenderer`](api-renderers-core.md#userenderer) | 훅 | 가장 가까운 렌더러의 부품과 자리별 스타일 해석기를 읽는다. |  |
| [`useResizeWidth`](api-renderers-core.md#useresizewidth) | 훅 | 끌어서·화살표 키로 폭을 바꾸는 훅. | [필터 구역 배치 › 옆 패널 폭](guides/filter-layout.md#옆-패널-폭) |
| [`useRow`](api-renderers-core.md#userow) | 훅 | 말단 행 하나 — 선택 · 펼침 · 행 편집 상태와 `koko-row` class, 행 클릭 선택(`selectOnRowClick`) · 두 번 누름 편집(row/modal 모드) · 오른쪽 클릭 메뉴 핸들러, 상세 패널 열림. | [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅) |
| [`useRowActions`](api-renderers-core.md#userowactions) | 훅 | 작업 열(`rowActionsColumn`) 한 칸 — 이 행에 보이는 작업과, 둘을 넘으면 '⋮' 메뉴로 접는 판단 · 메뉴 상태. |  |
| [`useRowContextMenu`](api-renderers-core.md#userowcontextmenu) | 훅 | 행 우클릭 메뉴 — 말단 행은 행 복사, 그룹 행은 펼치기 · 접기 · 단계 펼치기. | [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅) |
| [`useSavePresetForm`](api-renderers-core.md#usesavepresetform) | 훅 | 프리셋 저장 다이얼로그의 폼 — 이름 · 범위 · 기본 지정과 저장. |  |
| [`useSearchBar`](api-renderers-core.md#usesearchbar) | 훅 | 검색 바(초기화 · 검색 단추 줄)의 상태 — 언제 조회가 나가는지(즉시 / 단추)에 따라 무엇을 그릴지 정한다. | [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅) |
| [`useSearchStore`](api-renderers-core.md#usesearchstore) | 훅 | 스토어 구독 — `selector` 결과가 `equalityFn`(기본 `Object.is`) 으로 같으면 리렌더하지 않는다. |  |
| [`useSearchStoreBridge`](api-renderers-core.md#usesearchstorebridge) | 훅 | 표 화면 안에서 `search` 를 스토어에 연결한다. |  |
| [`useSelectAllControl`](api-renderers-core.md#useselectallcontrol) | 훅 | 머리의 전체 선택 칸 — 보이는 쪽(현재 페이지)만 본다. |  |
| [`useSelectFilter`](api-renderers-core.md#useselectfilter) | 훅 | 단일 선택 · 불리언 필터의 상태. |  |
| [`useSelectRowControl`](api-renderers-core.md#useselectrowcontrol) | 훅 | 행 선택 칸(`selectionColumn`)의 상태. |  |
| [`useSelectionBar`](api-renderers-core.md#useselectionbar) | 훅 | 선택 행 액션 바의 상태 — 고른 행이 하나라도 있으면 보이고, 왼쪽 체크 상자 · 고른 수 · "해제" 단추의 문구와 동작을 준다. | [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅) |
| [`useShareDropdown`](api-renderers-core.md#usesharedropdown) | 훅 | 공유 드롭다운의 상태 — URL 복사(`copyShareUrl`)와 실패 시 URL 을 보여 주는 창, 앱 액션. |  |
| [`useSortControl`](api-renderers-core.md#usesortcontrol) | 훅 | 단독 정렬 컨트롤 — **표 헤더 없이** 정렬을 조작한다. |  |
| [`useStableProps`](api-renderers-core.md#usestableprops) | 훅 | 내용이 같은 설정 객체면 앞의 객체를 돌려준다. |  |
| [`useStepExpand`](api-renderers-core.md#usestepexpand) | 훅 | 단계 펼치기의 상태 — 한 번에 한 계층씩 여닫는다. |  |
| [`useStickyHeadOffsets`](api-renderers-core.md#usestickyheadoffsets) | 훅 | 다단 헤더의 sticky `top` — 줄마다 |  |
| [`useTableBody`](api-renderers-core.md#usetablebody) | 훅 | 표 본문 계산 — `TableContent` 가 그리기 전에 하는 모든 일. | [기본 HTML과 직접 조립하기 › 훅으로 그린 주문 표](guides/headless.md#훅으로-그린-주문-표) |
| [`useTableDefaults`](api-renderers-core.md#usetabledefaults) | 훅 | 지금 표 기본값 — Provider `defaults` 를 내장 값 위에 덮은 것. |  |
| [`useTableLabels`](api-renderers-core.md#usetablelabels) | 훅 | 지금 문구 묶음 — 연산자 · UI · 집계 이름. |  |
| [`useTableMemory`](api-renderers-core.md#usetablememory) | 훅 | 표 하나의 화면 설정을 기억·복원한다. |  |
| [`useTableScreen`](api-renderers-core.md#usetablescreen) | 훅 | 정의 한 장으로 그리는 화면(`KokoTableScreen`)이 그리기 전에 정하는 것 — 어떤 기능을 켤지, 표시 전용 열 등록, 식 열, 표 기억(초기화), 본문 · 그룹핑 바 · 페이지네이션 연결. | [기본 HTML과 직접 조립하기 › 영역마다 쓰는 훅](guides/headless.md#영역마다-쓰는-훅) |
| [`useTextFilter`](api-renderers-core.md#usetextfilter) | 훅 | 텍스트 필터의 상태 — 논리식(`배추 ∨ ¬김치`) 입력 · 검사 · 결합 메뉴. |  |
| [`useTreeFilter`](api-renderers-core.md#usetreefilter) | 훅 | 나무 선택 필터의 상태 — 선택지는 열의 `cascade({ levels, items, tree: true })` 항목(`parent` 로 이어진 것). |  |
| [`useTreePicker`](api-renderers-core.md#usetreepicker) | 훅 | 나무 선택의 상태 — 펼침 · 찾기 · 세 갈래 체크 · 고른 경로 요약. |  |
| [`useVirtualColumnCard`](api-renderers-core.md#usevirtualcolumncard) | 훅 | 식 열 카드 — 이름 · 수식 요약 · 타입과 (선택) 필터 입력의 값. |  |
| [`useVirtualColumnDialog`](api-renderers-core.md#usevirtualcolumndialog) | 훅 | 식 열 추가 · 편집 다이얼로그의 폼 — 이름 · 칩 기반 수식 · 연산자 · 필드 · 타입과 검사 · 저장. |  |
| [`useVirtualColumnSection`](api-renderers-core.md#usevirtualcolumnsection) | 훅 | 식 열 섹션 — 카드 목록 + 추가 단추 + 추가/편집 다이얼로그의 상태. |  |
| [`useVirtualColumns`](api-renderers-core.md#usevirtualcolumns) | 훅 | 식 열 상태 — `SearchState.virtualColumns` 위에서 CRUD 를 제공한다. |  |
| [`validateExpression`](api-renderers-core.md#validateexpression) | 함수 | 수식 검증. |  |
| [`virtualColumnDefs`](api-renderers-core.md#virtualcolumndefs) | 함수 | 식 열을 **표시 컬럼**으로 만든다. |  |
| [`virtualColumnFields`](api-renderers-core.md#virtualcolumnfields) | 함수 | 수식에 참조할 수 있는 필드 목록 — `describeColumns(columns)` 로 컬럼 id·헤더를 뽑는다. |  |
| [`virtualItemCount`](api-renderers-core.md#virtualitemcount) | 함수 | 행 가상화가 세는 줄 수 — 그룹핑 중이면 평탄화된 그룹 항목 수, 아니면 행 모델의 행 수. |  |
| [`weekdayLabels`](api-renderers-core.md#weekdaylabels) | 값 | 요일 머리 일곱 칸 — 일요일부터 |  |
| [`withMenuIcons`](api-renderers-core.md#withmenuicons) | 함수 | 메뉴 정의 목록에 id 별 아이콘을 붙인다 |  |
