# 열 배치

열의 너비, 순서, 고정, 숨김을 다룹니다. 처음 모습은 열 정의에 적고, 사용자는 표에서 직접 바꿉니다. [피벗](pivot.md#일반-표처럼-다루기)의 열도 같은 방법으로 바꿉니다. 배치를 바꿔도 데이터는 다시 조회하지 않습니다.

<a id="열-선언에-적기"></a>

## 처음 모습 정하기

```tsx
export const columns = defineColumns<Order>([
  { type: "text", key: "order_no", header: "주문번호", size: 150, pin: "left" },
  { type: "text", key: "customer.name", header: "고객", minSize: 80, maxSize: 200 },
  { type: "text", key: "memo", header: "메모", hidden: true },
  { type: "number", key: "amount", header: "금액", pin: "right" },
]);
```

| 열 옵션 | 뜻 |
|---|---|
| 배열에 적은 순서 | 처음 열 순서 |
| `size` | 너비(px). 적지 않은 열은 남는 너비를 똑같이 나눕니다. `features: { columnResize: false }`면 내용에 맞춥니다. |
| `minSize` · `maxSize` | 사용자가 너비를 조절할 수 있는 범위 |
| `pin` | `"left"`나 `"right"`에 고정한 채 시작합니다. |
| `hidden` | `true`면 숨긴 채 시작하고 사용자가 켤 수 있습니다. `"always"`면 표에 나오지 않습니다. |

`pin`과 `hidden`은 표를 처음 열 때만 읽습니다. 그 뒤로는 사용자가 바꾼 배치를 따릅니다.

사용자는 이렇게 바꿉니다. 헤더 메뉴는 헤더의 ⋯를 누르거나 헤더를 우클릭하면 열립니다.

| 바꿀 것 | 표에서 하는 동작 | 헤더 메뉴 | 못 바꾸게 하는 표 옵션 |
|---|---|---|---|
| 너비 | 헤더 오른쪽 끝을 끌기 | 컬럼 너비 초기화 | `features: { columnResize: false }` |
| 순서 | 헤더를 끌어 옮기기 | 왼쪽으로 이동, 오른쪽으로 이동 | `features: { columnDrag: false }`(끌기만 막습니다) |
| 고정 | 없음 | 왼쪽 고정, 오른쪽 고정, 고정 해제 | 열에 `props: { enablePinning: false }` |
| 숨김 | 툴바의 **컬럼** | 숨기기 | 열에 `props: { enableHiding: false }` |

`features: { columnMenu: false }`는 헤더 메뉴를 통째로 없앱니다.

## 고정

<!-- example: column-layout/pinning -->

**해 볼 것**

1. 표를 가로로 미세요. 주문번호와 고객은 왼쪽에, 금액은 오른쪽에 남습니다. 휴대폰처럼 좁은 화면에서는 고정이 잠시 풀려 함께 움직입니다.
2. 상태 헤더의 ⋯에서 **왼쪽 고정**을 누르세요. 상태가 고객 옆에 붙습니다.

- 처음부터 같은 쪽에 고정한 열은 적은 순서대로 붙습니다. 메뉴로 고정한 열은 그 뒤에 붙습니다.
- 데이터 열을 왼쪽에 고정하면 행 번호, 선택, 펼치기 열도 함께 고정됩니다. 오른쪽에 고정하면 맨 뒤의 작업 열도 함께 고정됩니다.
- 고정한 열이 표를 거의 다 덮으면 표가 고정을 잠시 풉니다. 왼쪽에 고정한 첫 데이터 열만 남기고, 그 열도 넓으면 모두 풉니다. 표가 넓어지면 다시 고정합니다.
- 잠시 푸는 기준은 나머지 열이 보일 너비입니다. 표 너비의 절반보다 좁을 때 풀고, 너비가 400px을 넘는 표에서는 200px보다 좁을 때 풉니다.
- 고정한 셀에는 `koko-pinned` 클래스가 붙습니다. 잠시 풀린 동안에도 붙어 있습니다.

## 너비 조절

헤더 오른쪽 끝을 끌면 너비가 바뀌고, 두 번 누르면 처음 너비로 돌아갑니다.

<!-- example: column-layout/sizing -->

**해 볼 것**: 금액 헤더의 오른쪽 끝을 끌어 보세요. **안내선**에서는 손을 놓을 때, **실시간**에서는 끄는 동안 너비가 바뀝니다. 어느 쪽이든 100~240px 안에서만 바뀝니다.

`<KokoTable contentProps={{ … }}>`로 조절 방식을 정합니다.

| 옵션 | 값 | 기본값 |
|---|---|---|
| `columnResizeMode` | `"onEnd"`는 손을 놓을 때, `"onChange"`는 끄는 동안 바꿉니다. `"guide"`는 끄는 동안 안내선만 움직이고 놓을 때 바꿉니다. | `"onEnd"` |
| `resizeHandleVisibility` | `"hover"`는 마우스를 올릴 때, `"always"`는 늘 끄는 자리를 보여 줍니다. | `"hover"` |

앱 전체의 기본 방식은 `<KokoProvider defaults={{ columnResizeMode: "guide" }}>`로 정합니다. 긴 글을 한 줄로 줄이는 것은 너비가 아니라 [셀 정의](../cell-definition.md)의 `ellipsis`입니다.

## 순서

헤더를 끌어 다른 헤더의 왼쪽 절반에 놓으면 그 앞으로, 오른쪽 절반에 놓으면 그 뒤로 옮겨집니다. 키보드로는 헤더 메뉴의 **왼쪽으로 이동**, **오른쪽으로 이동**을 씁니다.

<a id="머리-메뉴-왼쪽으로-이동--오른쪽으로-이동"></a>

다음 자리에는 놓을 수 없습니다.

- 행 번호, 선택, 펼치기, 작업 열
- 고정한 열과 고정하지 않은 열 사이. 먼저 고정을 바꾸세요.
- 지금 그룹으로 묶은 열
- 다른 공통 헤더 아래. 공통 헤더는 통째로 옮깁니다.

## 표시

<!-- example: column-layout/visibility-order -->

**해 볼 것**: 툴바의 **컬럼**을 누르고 메모를 켜세요. `hidden: "always"`인 고객 번호는 목록에 없습니다.

**컬럼** 메뉴에는 **전체 표시**, **전체 숨김**, **기본값으로 초기화**도 있습니다. 메뉴 버튼은 `features: { columnVisibility: false }`로 숨깁니다.

- 열을 숨겨도 서버가 보내는 데이터는 같습니다. 보여 주면 안 되는 값은 서버의 응답에서 빼세요.
- 숨긴 열은 내보낸 파일에서도 빠집니다.
- `hidden: "always"` 열은 필터에는 남습니다. 필터에서도 빼려면 `filter: false`를 함께 적으세요.

<a id="여러-열에-공통-머리글-달기"></a>
<a id="묶음-머리글"></a>

## 여러 열에 공통 헤더 달기

‘고객’ 아래에 이름과 등급을 두는 것처럼 여러 열에 공통 헤더를 달려면 `{ header, columns }`로 감쌉니다.

```tsx
export const columns = defineColumns<Order>([
  { header: "주문", columns: [
    { type: "text", key: "order_no", header: "번호" },
    { type: "date", key: "ordered_at", header: "주문일" },
  ] },
  { header: "고객", columns: [
    { type: "text", key: "customer.name", header: "이름" },
    { type: "text", key: "customer.grade", header: "등급" },
  ] },
]);
```

<a id="묶음-이동고정하기"></a>

<!-- example: column-layout/multi-header -->

**해 볼 것**: **고객** 헤더를 **주문** 앞으로 끌어 놓으세요. 이름과 등급이 함께 옮겨집니다.

- 툴바의 **컬럼** 메뉴에서도 공통 헤더별로 열을 보여 줍니다. ‘고객’을 검색하면 그 아래의 이름과 등급을 찾을 수 있습니다.
- 공통 헤더의 메뉴에는 **이 그룹 숨기기**, 고정 항목, 이동 항목만 나옵니다.
- 안쪽 열 하나를 고정하면 공통 헤더가 통째로 고정됩니다.

<a id="묶음-사이-구분선-넣기"></a>
<a id="두-줄-머리글의-제한-확인하기"></a>

- 공통 헤더 사이에 세로선을 그으려면 `contentProps={{ groupBoundary: true }}`를 넘깁니다. 선의 색을 문자열로 적을 수도 있습니다.
- 헤더가 두 줄 이상이면 [가로 가상 스크롤](pagination-virtualization.md)과 [묶은 열의 위치 설정](grouping.md#묶은-열의-위치)이 적용되지 않습니다.

<a id="열-배치-저장하기"></a>

## 바꾼 배치 기억하기

표 옵션에 `key`와 `remember: true`를 적으면 사용자가 바꾼 너비, 순서, 고정, 숨김을 다음 방문까지 기억합니다. 배치에 이름을 붙여 저장하고 싶다면 프리셋을 쓰세요. 둘의 차이는 [프리셋 · URL · 기억](presets-url.md)에 있습니다.

다음: [계산 열](computed-columns.md)
