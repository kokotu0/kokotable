# 셀 정의

셀 정의는 열의 값을 표에 어떻게 보여 줄지 정하는 `cell` 옵션입니다. 금액에 통화를 붙이거나, 긴 글을 줄이거나, 링크와 배지를 넣을 때 씁니다. 적지 않으면 열 종류에 맞는 기본 형식으로 보여 줍니다.

```tsx
export const columns = defineColumns<Order>([
  { type: "number", key: "amount", header: "금액", cell: { format: { currency: "KRW" }, placeholder: "-" } }, // ₩1,000
  { type: "text", key: "memo", header: "메모", cell: { ellipsis: true, tooltip: true } },                      // 한 줄로 줄이기
  { type: "text", key: "customer.name", header: "고객", cell: { link: { to: ({ row }) => `/customers/${row.customer.idx}` } } },
  { type: "text", key: "status", header: "상태", cell: ({ renderedValue }) => <Badge>{renderedValue}</Badge> }, // 직접 그리기
]);
```

`cell`은 보여 주는 방식만 바꿉니다. 정렬과 필터는 원래 값을 씁니다.

<a id="표시한-금액과-원래-값-비교하기"></a>

<!-- example: getting-started/basic -->

**해 볼 것**: **금액** 헤더를 누르세요. 셀에는 `1,234,000`처럼 쉼표가 보이지만, 글자가 아니라 숫자 크기로 정렬됩니다.

<a id="칸이-보이는-법--cell"></a>

## 표시 형식 고르기 — `cell`

| 옵션 | 뜻 |
|---|---|
| `format` | 숫자 형식입니다. `decimals`는 소수 자릿수, `currency`는 통화 코드(`"KRW"`), `unit`은 뒤에 붙일 단위(`"개"`)입니다. 숫자 열에서만 씁니다. |
| `placeholder` | 값이 비었을 때 보여 줄 글자. 예: `"-"` |
| `ellipsis` | `true`면 한 줄로 자르고 끝에 …을 붙입니다. |
| `tooltip` | 마우스를 올리면 뜨는 설명입니다. `true`면 셀의 전체 내용을, 함수면 돌려준 글을 보여 줍니다. |
| `link` | `to`가 돌려준 주소로 가는 [링크](#링크)로 만듭니다. |
| `chip` | `true`면 값을 둥근 테두리로 감쌉니다. |
| `render` | 셀을 [직접 그리는 함수](#직접-그리기)입니다. |

여러 옵션을 함께 적을 수 있습니다. `ellipsis`는 글을 줄이기만 하므로 전체 내용을 보여 주려면 `tooltip`도 켜세요.

<a id="통화-표시하기"></a>

통화와 쉼표는 앱의 언어 설정을 따릅니다. 기본은 한국어(`ko-KR`)이고 `<KokoProvider defaults={{ locale: "en-US" }}>`로 바꿉니다. 잘못된 통화 코드를 적으면 통화 없이 숫자만 보여 줍니다.

<a id="링크-이동-처리하기"></a>

### 링크

`link.to`는 `/`, `?`, `#`로 시작하는 앱 안의 주소를 돌려주어야 합니다. 다른 주소면 링크 없이 글자만 보여 줍니다. 외부 사이트로 보내려면 `external: true`를 더하세요. 이때는 `http`와 `https` 주소도 링크가 됩니다. 셀을 직접 그릴 때는 `kokotable`의 `safeLinkHref(주소, { allowExternal: true })`로 같은 검사를 할 수 있습니다. 쓸 수 없는 주소면 `undefined`를 돌려줍니다.

React Router 같은 라우터로 이동하려면 `<KokoTable contentProps={{ onNavigate: (href) => navigate(href) }}>`로 함수를 넘깁니다. 링크 열이 비어 있으면 `-`를 보여 줍니다.

### 직접 그리기

`cell`에 함수를 바로 넣거나 `cell.render`에 넣습니다. 다른 옵션과 함께 쓸 때는 `render`를 씁니다.

| 함수가 받는 값 | 내용 |
|---|---|
| `renderedValue` | 이름과 형식을 적용한 내용. 감싸기만 할 때 씁니다. |
| `value` | 원래 값 |
| `row` | 행 전체. [그룹 이름](#그룹-이름)을 그릴 때는 묶은 열의 값만 있습니다. |
| `rowIndex` · `columnId` | 행의 순서(0부터)와 열 ID |

<a id="그룹-이름"></a>

#### 그룹 이름도 이 함수가 그립니다

이 열로 묶으면 그룹 줄의 이름도 같은 함수로 그립니다. 그룹은 여러 행을 모은 것이라 `row`에 묶은 열의 값만 있습니다. 그러니 **그 열의 값(`value`나 `renderedValue`)으로 그리세요.**

```tsx no-check
// 좋음: 셀도 그룹 이름도 16GB
{ type: "number", key: "ramGB", header: "RAM", group: true, cell: { format: { unit: "GB" } } },
{ type: "number", key: "ramGB", header: "RAM", group: true, cell: ({ value }) => <b>{value}GB</b> },

// 나쁨: 옆 칸 row.ram은 그룹에 없습니다
{ type: "number", key: "ramGB", header: "RAM", group: true, cell: ({ row }) => <b>{row.ram || "-"}</b> },
```

묶지 않은 칸을 읽거나 빈 내용을 돌려주면 그룹 이름은 `renderedValue`로 보이고, 개발 중에는 콘솔에 어느 칸을 읽었는지 나옵니다. 그룹 이름만 다르게 그리려면 `<KokoTable contentProps={{ renderGroupValue: ({ label, node }) => … }}>`를 쓰세요.

<a id="칸이-값을-그리는-차례"></a>

## 값이 셀에 나오는 순서

여러 옵션을 함께 쓰면 아래 순서로 적용합니다.

1. 행에서 값을 읽습니다.
2. 열에 `options`가 있으면 저장된 값을 이름으로 바꿉니다. 값이 여러 개면 `대기, 완료`처럼 쉼표로 잇습니다.
3. 형식을 적용합니다. 숫자는 `1,234`, 날짜는 `2026-01-02`, 일시는 `2026-01-02 09:30`이 됩니다.
4. 값이 비었고 `placeholder`가 있으면 그 글자를 보여 줍니다. 이때는 `render`를 호출하지 않습니다.
5. `render`가 있으면 결과를 넘겨 그립니다.
6. `chip`이나 `link`로 감쌉니다.

- 비었다고 보는 값은 `null`, `undefined`, `""`입니다. `0`은 빈 값이 아닙니다.
- 날짜 열의 값은 `"2026-01-02"` 같은 글자, `Date`, 밀리초 숫자(`Date.now()`의 값)를 읽습니다. `20260102` 같은 숫자는 `"2026-01-02"` 글자로 바꿔 넘기세요. 날짜만 적은 글자는 어느 시간대에서 봐도 그날로 나옵니다.
- `options`에 없는 값은 저장된 그대로 보여 줍니다. 목록을 서버에서 받는 동안에는 셀을 비워 둡니다.
- 참거짓 열은 `참`, `거짓`으로 보여 줍니다. `KokoProvider`의 `labels.ui.booleanTrue`와 `labels.ui.booleanFalse`로 바꿉니다.

<a id="칸-맞춤--align"></a>

## 셀 정렬 — `align`

숫자 열은 오른쪽, 나머지는 가운데로 맞춥니다. `align`은 `cell` 안이 아니라 열에 바로 적습니다.

| 범위 | 적는 법 |
|---|---|
| 열 하나 | `align: "left"` |
| 셀과 헤더를 따로 | `align: { cell: "left", header: "center" }` |
| 앱 전체의 기본값 | `<KokoProvider defaults={{ cellAlign: "left" }}>` |

<a id="그리기만-하는-열"></a>

## 값이 없는 열

이름과 등급을 합쳐 보여 주거나 아이콘만 넣는 열은 `type: "display"`로 만듭니다.

```tsx
{ type: "display", id: "customerTag", header: "고객", cell: ({ row }) => `${row.customer.name} (${row.customer.grade})` },
```

이 열은 필터, 정렬, 그룹핑, 집계를 할 수 없고 내보낸 파일에서도 빠집니다. 합친 글자로 정렬하거나 내보내야 한다면 [계산 열](guides/computed-columns.md)을 쓰세요. 행마다 버튼을 넣을 때는 [`rowActions`](guides/rows.md#행-작업--rowactions)가 더 간단합니다.

<a id="색과-여백"></a>
<a id="라벨을-쓰는-곳"></a>
<a id="오류-문구-확인하기"></a>
<a id="시험"></a>

## 다른 글에서 다루는 것

| 하고 싶은 일 | 볼 곳 |
|---|---|
| 값에 따라 셀의 색과 여백 바꾸기 | [테마](theming.md)의 `styles.cell` |
| 셀에서 값 고치기 | [편집](guides/editing.md) |
| 내보낸 파일에 어떤 값이 들어가는지 | [내보내기](guides/export.md) |
| 셀에 오류 표시하기 | [행 다루기](guides/rows.md#칸-오류--cellerrors). 오류가 있는 셀은 `tooltip` 대신 오류 문구를 보여 줍니다. |

다음: [열 배치](guides/column-layout.md)
