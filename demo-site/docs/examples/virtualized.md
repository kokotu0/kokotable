# 가상화 예제

한 페이지에 주문 1,000행을 놓고 화면에 보이는 행만 그리는 표입니다. 행이 많아도 스크롤이 느려지지 않습니다.

<!-- example: quick/virtualized -->

**해 볼 것**

1. **한 페이지 행 수**를 **5,000**으로 바꾸고 빠르게 스크롤하세요. 5,000행이 끊기지 않고 이어집니다.
2. **열 가상화**를 켜고 옆으로 스크롤하세요. 왼쪽에 고정한 주문번호는 그대로 있고 나머지 열은 보이는 것만 그립니다.

`KokoTable` 대신 `kokotable/table/virtual`의 `VirtualKokoTable`을 쓰면 됩니다. 나머지 속성은 같습니다.

## 이 예제에서 볼 것

| 설정 | 바뀌는 것 | 코드 |
|---|---|---|
| 한 페이지 행 수 | 한 페이지에 놓을 행 수입니다. | `initial.pageSize` |
| 앞뒤에 더 그릴 행 | 보이는 행의 위아래로 미리 그려 두는 행 수입니다. | `overscan` |
| 표 높이 | 스크롤하는 영역의 높이입니다. | `maxHeight` |
| 열 가상화 | 열도 보이는 것만 그립니다. 열마다 `size`를 적어야 위치가 정확합니다. | `virtualizeColumns` |

안내서: [페이지 · 가상화](../guides/pagination-virtualization.md#가상화--virtualkokotable)
