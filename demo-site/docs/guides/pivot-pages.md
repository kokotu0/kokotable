# 피벗 페이지 나누기

거래처가 수천 곳인 통계처럼 피벗의 행이 많을 때, 서버에서 한 페이지씩 받아 보여 주는 방법입니다. `usePagedPivot`이 페이지 이동을 맡고, 데이터는 앱의 서버가 계산합니다.

결과를 한 번에 받아도 빠르다면 이 글은 필요 없습니다. [`usePivot`](pivot.md)을 쓰세요. 받는 것은 빠른데 스크롤만 느리면 [`VirtualPivotTable`](pivot.md#피벗-표-꾸미기--pivottable)로 충분합니다.

<!-- example: pivot/group-pages -->

**해 볼 것**: 다음 페이지로 넘기세요. 채널은 바뀌지만 맨 아래 합계는 그대로입니다. 합계는 현재 페이지가 아니라 전체를 계산한 값이기 때문입니다.

<a id="앱이-그룹-페이지를-제공할-때"></a>

## 화면 만들기

아래에서 `spec`과 `setSpec`은 React 상태로 둔 [피벗 설정](pivot.md#행--열--값-정하기--pivotspec), `fields`는 [고를 수 있는 열의 목록](pivot-panel.md#선택할-열-지정하기), `api.salesPivot`은 앱의 서버에 요청하는 함수입니다.

```tsx no-check
import { usePagedPivot } from "kokotable";
import { PivotView } from "kokotable/table";

const { pivot } = usePagedPivot({
  key: "sales",                // 검색 조건이나 권한이 바뀌면 이 값도 바꿉니다
  spec,
  onSpecChange: setSpec,
  pageSize: 20,                // 처음 페이지 크기. 행의 첫 단계 그룹 수로 셉니다
  getPage: ({ spec, page, pageSize, signal }) => api.salesPivot({ spec, page, pageSize }, signal),
  getAll: ({ spec, signal }) => api.salesPivotAll({ spec }, signal),
});

return <PivotView pivot={pivot} spec={spec} fields={fields} />;
```

| 옵션 | 뜻 |
|---|---|
| `key` | 데이터를 구분하는 이름입니다. 검색 조건, 데이터 종류, 권한이 바뀌면 다른 값을 넘기세요. 바뀌면 첫 페이지부터 다시 받습니다. |
| `getPage` | 한 페이지를 받아 오는 함수. `page`는 0부터 시작합니다. |
| `getAll` | 전체를 받아 오는 함수. 파일 저장과 인쇄에 씁니다. |
| `can` | 사용자가 할 수 있는 동작을 정하는 함수. `false`를 돌려주면 조회를 막거나 버튼을 숨깁니다. |

## 페이지 크기 정하기

페이지 막대는 `PivotView`가 표 아래에 그립니다. [일반 표](pagination-virtualization.md)와 같은 부품이고, 행이 아니라 **행의 첫 단계 그룹**을 셉니다. `1–20 / 312개 그룹`은 전체 312개 그룹 중 1번째부터 20번째까지 보인다는 뜻입니다.

| 정할 것 | 정하는 곳 |
|---|---|
| 처음 크기 | `usePagedPivot`의 `pageSize`. 적지 않으면 `KokoProvider`의 `defaults.pageSize`(기본 30)를 씁니다. |
| 자동완성 후보 | `<PivotView paginationProps={{ pageSizeOptions: [10, 20, 50] }}>`. 적지 않으면 `defaults.pageSizeOptions`를 씁니다. |
| 사용자가 바꾸기 | **페이지당 그룹 수**에서 후보를 고르거나 원하는 수를 입력한 뒤 Enter를 누릅니다. |

정렬이나 조건을 바꾸면 첫 페이지부터 다시 요청합니다. 페이지 이동이나 크기 변경을 기다리는 동안과 조회 실패 후에는 이전 자료와 그 자료의 범위·페이지 크기를 함께 표시합니다. **다시 시도**를 누르면 실패한 페이지와 크기로 요청합니다. 깊이 변경에 실패했다면 **이전 조회 위치로 복구**로 같은 축에서 마지막으로 조회한 위치로 돌아갑니다. 그동안 고친 결과 조건은 유지됩니다.

페이지 막대를 다른 곳에 직접 그리려면 `usePagedPivot`이 함께 돌려주는 `page`, `pageCount`, `pageSize`와 `setPage`, `setPageSize`를 쓰세요. `page`는 0부터 셉니다.

## 전체에서 순위를 매긴 후 쪽 나누기

`usePivot`은 한 페이지가 아니라 **조건에 맞는 전체 집계**를 받습니다. SQL에서 이미 `group_pagination`으로 자른 응답에 상위 10개를 적용하면 다른 쪽의 후보가 빠집니다. 쪽으로 나눠야 한다면 `usePagedPivot`에 앱 서버의 `getPage`를 연결하세요.

TypeScript 앱 서버에서는 다음 순서로 작성할 수 있습니다. `loadAuthorizedPivot`는 앱이 사용자별 접근 범위를 적용해 **백엔드의 전체 집계**를 받는 함수입니다. 요청을 받으면 먼저 필드·집계·접근 권한과 페이지 크기 상한을 검사하세요. 이 코드는 브라우저에 전체 집계를 전송하지 않습니다.

```ts
import { serverPivotPageFromLong, toServerPageSpec } from "kokotable/engine";

const wire = toServerPageSpec(spec);
const response = await loadAuthorizedPivot(wire); // group_pagination 없이 조회
return serverPivotPageFromLong(response, spec, { page, pageSize });
```

`page`는 0부터 시작합니다. `toServerPageSpec`은 `subtotals: true`로 모든 소계와 총계를 원본에서 다시 계산하도록 요청합니다. 주문 1건이 품목 3개에 걸쳐 있으면 세 칸에 나타나지만, 주문 금액은 전체에서 한 번만 셉니다. 전체 집계에서 조건과 정렬을 적용한 후 첫 행 단계의 그룹만 자르고, 숨겨진 항목을 포함한 전체 합계를 유지합니다. 한 쪽만 담긴 응답, 필요한 소계가 빠진 응답, 열 상한 때문에 잘린 결과는 거부합니다. 이 방식은 DB가 아닌 **앱 서버에서** 전체 집계를 처리합니다. 집계 결과 자체가 너무 크다면 DB에서 같은 순서로 조건·순위·총계를 적용한 뒤 쪽을 나누는 `getPage`를 제공하세요.

## 서버가 돌려줄 것

두 함수 모두 `{ result, groupCount }`를 돌려줍니다. `result`는 피벗 표([`PivotResult`](../api-kokotable.md#pivotresult))이고, `groupCount`는 페이지를 나누기 전의 전체 그룹 수입니다. 채널 × 상태로 금액을 더한 결과의 한 페이지는 이런 모양입니다.

```json
{
  "groupCount": 3,
  "result": {
    "rows": [{
      "key": "온라인", "label": "온라인", "value": "온라인", "source": "channel", "depth": 0, "count": 12,
      "cells": { "완료": { "amount_SUM": 100 } }, "total": { "amount_SUM": 100 }
    }],
    "columns": [{ "key": "완료", "label": "완료", "value": "완료", "source": "status", "depth": 0 }],
    "leafKeys": ["완료"],
    "leafLabels": { "완료": ["완료"] },
    "valueKeys": ["amount_SUM"],
    "colTotals": { "완료": { "amount_SUM": 150 } },
    "grandTotal": { "amount_SUM": 150 },
    "droppedColumns": 0
  }
}
```

서버가 자바스크립트라면 이 모양을 직접 만들지 않아도 됩니다. `kokotable/engine`의 `runClientPivot(rows, spec)`이 같은 모양을 돌려주므로 `rows`만 페이지로 자르면 됩니다.

서버에서는 이 순서로 처리하세요.

1. 전체 데이터를 집계합니다.
2. 조건으로 그룹을 거르고 정렬합니다([조건과 정렬](pivot-analysis.md)).
3. 마지막에 페이지를 자릅니다.

순서가 바뀌면 다른 페이지에 있는 상위 그룹을 놓칩니다.

- 열 합계(`colTotals`)와 총계(`grandTotal`)를 꼭 넣으세요. 현재 페이지가 아니라 전체 데이터에서 계산한 값이어야 합니다. 빠지면 오류 화면이 나옵니다.
- `getAll`의 그룹 수가 `groupCount`와 다르거나 빠진 열이 있으면 파일을 만들지 않습니다.

koko 백엔드의 피벗 응답은 이 형식이 아니므로 여기에 바로 연결할 수 없습니다. 이 백엔드에는 [`usePivot`의 `getPivot`](pivot-server.md)을 연결하세요. 결과를 한 번에 받습니다.

## 전체 결과를 파일로 저장하기

`PivotView`에 `output`을 넘기면 현재 페이지가 아니라 전체 결과를 저장하는 **내보내기** 메뉴가 나타납니다. CSV와 인쇄는 바로 쓸 수 있습니다. 엑셀은 앱에서 파일을 만드는 함수를 연결합니다.

```tsx no-check
<PivotView pivot={pivot} spec={spec} output={{ xlsx: ({ rows, signal }) => writeExcel(rows, signal) }} />
```

함수는 표의 행(`rows`), CSV 문자열(`csv`), 취소 신호(`signal`)를 받습니다. 사용자가 조건을 바꾸면 취소되므로 파일을 저장하기 직전에 `signal.aborted`를 확인하세요. `csv`와 `print`도 같은 방식으로 바꿀 수 있습니다.

## 저장한 설정 불러오기

프리셋이나 주소에서 읽은 설정은 형식이 맞지 않을 수 있습니다. `usePagedPivot`이 돌려주는 `importSpec(raw)`로 불러오면 형식과 `can` 권한을 확인한 뒤 적용합니다. 적용하지 못하면 `false`를 돌려줍니다.

설정을 주소에 담을 문자열로 바꿀 때는 `kokotable/engine`의 `encodePivotView`와 `decodePivotView`를 쓰세요.

`can`은 화면의 버튼만 막습니다. 권한은 서버에서도 확인해야 합니다.
