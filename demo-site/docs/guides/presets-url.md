# 프리셋 · URL · 기억

표의 조건과 모양을 남겼다가 다시 불러오는 기능 세 가지입니다. 서로 하는 일이 다르며 함께 켜도 됩니다.

| | 프리셋 | URL 동기화 | 기억 |
|---|---|---|---|
| 쓸 때 | 자주 쓰는 조건에 이름을 붙여 골라 씁니다. | 지금 보는 화면을 링크로 공유합니다. | 내가 바꾼 열 배치를 다음 방문까지 유지합니다. |
| 저장하는 때 | 사용자가 저장을 누를 때 | 조건이 바뀔 때마다 자동으로 | 열 배치를 바꿀 때마다 자동으로 |
| 저장하는 곳 | 브라우저 또는 앱의 서버 | 주소창 `?tp=…` | 브라우저의 localStorage |
| 필터, 검색어, 정렬 | 저장 | 저장 | **저장 안 함** |
| 그룹핑, 페이지 | 저장 | 저장 | 페이지 크기만 저장 |
| 열 너비, 순서, 고정, 숨김 | 저장 | **저장 안 함** | 저장 |
| 식 열 | 저장 안 함 | 저장 | 저장 안 함 |
| 켜는 법 | [`usePresets`와 `PresetBar`](#프리셋--usepresets) | [`urlSync`](#url-동기화--urlsync) | [`remember`](#화면-설정-기억--remember) |

<a id="저장-방법-고르기"></a>

셋 다 행 자체는 저장하지 않습니다. 저장한 조건을 다시 적용하면 지금 데이터를 새로 조회합니다. 표를 노션 같은 다른 사이트에 넣는 방법은 [링크 공유와 임베드](#링크-공유와-임베드--노션--슬랙)에 있습니다.

## 프리셋 — `usePresets`

`usePresets`로 저장소를 연결하고 `PresetBar`를 툴바에 넣습니다. 프리셋은 표의 `key`별로 저장되므로 `key`를 꼭 적으세요.

```tsx
import { createLocalStoragePresetStore, usePresets } from "kokotable";
import { KokoTable, PresetBar, useKokoTable } from "kokotable/table";

const store = createLocalStoragePresetStore();   // 이 브라우저에 저장합니다

function Orders() {
  const table = useKokoTable({ getRows: fetchOrders, columns, key: "orders" });
  const presets = usePresets({ table, store });
  return <KokoTable table={table} toolbarLeft={<PresetBar presets={presets} />} />;
}
```

<!-- example: presets-url/save-apply -->

**해 볼 것**

1. 상태에서 **완료**를 고르고 **프리셋 저장**(+)을 눌러 이름을 붙이세요. 표 위에 그 이름의 칩이 생깁니다.
2. **초기화**를 누른 뒤 칩을 누르세요. 완료 주문만 다시 나옵니다.

칩은 지금 조건이 저장한 조건과 같을 때 눌린 모양이 됩니다. 칩의 메뉴에서는 지금 상태로 덮어쓰기, 이름 바꾸기, 삭제, 기본 프리셋 지정을 할 수 있습니다.

<a id="저장소와-기본-프리셋-정하기"></a>

| `usePresets` 옵션 | 뜻 |
|---|---|
| `table` · `store` | 표와 저장소 |
| `autoApplyDefault` | `true`면 표를 열 때 기본 프리셋을 한 번 적용합니다. |
| `density` · `setDensity` | 행 높이도 함께 저장합니다. |
| `pivot` · `setPivot` · `pivotOnly` | 피벗 설정도 저장합니다([자주 쓰는 피벗 저장하기](pivot-panel.md#자주-쓰는-피벗-저장하기)). |
| `onApply` · `onError` | 프리셋을 적용한 뒤, 저장소에서 오류가 났을 때 호출합니다. |

집계 함수와 식 열은 저장하지 않으므로 프리셋을 적용해도 지금 값이 남습니다. 그룹핑은 [표에서 켰을 때](grouping.md)만 다시 적용됩니다.

<a id="저장과-관리-버튼-설정하기"></a>

| `PresetBar` 속성 | 뜻 | 기본값 |
|---|---|---|
| `allowSave` · `allowManage` | 저장 버튼과 관리 메뉴를 보여 줄지 | `true` |
| `saveVariant` | 저장 버튼의 모양. `"icon"`은 +, `"button"`은 **프리셋 저장** 글자 | `"icon"` |
| `scopes` | 저장할 때 고를 범위. `"user"`는 **나만**, `"shared"`는 **공유** | 둘 다 |
| `canModify(preset)` | 이 프리셋을 고치거나 지울 수 있는지 | 모두 가능 |
| `showDefaultMark` | 기본 프리셋에 ★를 붙일지 | `true` |
| `actions` | 칩 옆에 놓을 앱의 버튼 | 없음 |

<a id="서버에-프리셋-저장하기"></a>

### 서버에 저장하기

다른 기기에서도 쓰거나 동료와 공유하려면 앱의 서버에 저장합니다. 아래 함수를 가진 객체를 만들어 `store`에 넘기세요.

| 함수 | 할 일 |
|---|---|
| `list(tableKey)` | 이 표의 프리셋 목록을 돌려줍니다. |
| `save(preset)` | `id`가 있으면 고치고 없으면 만듭니다. 저장한 프리셋을 돌려줍니다. |
| `remove(id)` | 지웁니다. |
| `setDefault(tableKey, id)` | 기본 프리셋을 정합니다. `id`가 `null`이면 해제합니다. 없어도 됩니다. |

서버를 만들기 전에 화면부터 확인하려면 `createMemoryPresetStore({ delayMs: 300 })`을 넘기세요. 새로 고치면 지워지는 저장소이고, `delayMs`로 서버가 느릴 때를 흉내 냅니다. `seed`에는 처음부터 있을 프리셋을 적습니다.

`koko-table-server`에는 프리셋 API가 없으므로 앱에서 만듭니다. 권한도 앱의 서버가 확인해야 합니다. 자세한 내용은 [서버에 프리셋 저장하기](../server/docs/preset-api.md)에 있습니다.

## URL 동기화 — `urlSync`

`urlSync: true`면 지금 조건이 주소에 들어갑니다. 그 주소를 연 사람은 같은 필터, 정렬, 페이지를 봅니다.

```tsx
const table = useKokoTable({ getRows: fetchOrders, columns, urlSync: { paramKey: "orders_tp" } });
```

<!-- example: presets-url/url-sync -->

**해 볼 것**: 고객 이름을 입력하고 주소창을 보세요. `orders_tp=` 뒤의 글자가 바뀝니다. 이 주소를 새 탭에서 열면 같은 결과가 나옵니다.

| 옵션 | 뜻 | 기본값 |
|---|---|---|
| `paramKey` | 주소에서 쓸 이름. 한 화면에 표가 여러 개면 서로 다르게 적으세요. | `"tp"` |
| `sanitize.maxPageSize` | 주소로 받을 수 있는 가장 큰 페이지 크기 | `1000` |
| `sanitize.allowAll` | 페이지 크기 ‘전체’를 받을지 | `false` |
| `fallback` | 앱이 예전에 쓰던 다른 형식의 링크를 읽는 함수(`decode`)와 이름(`paramKeys`) | 없음 |

- 조건을 바꿔도 브라우저의 뒤로 가기 기록은 늘지 않습니다. 주소의 다른 값은 그대로 둡니다.
- 열의 처음 값(`filter.defaultValue`)보다 주소의 필터가 우선합니다. 처음 값을 지운 주소를 열면 그 필터 없이 열리고, **초기화**도 주소를 열 때의 조건으로 돌아갑니다.
- Next.js처럼 서버가 화면을 먼저 그리는 앱에서는 서버가 `initial`의 조건으로 그리고, 브라우저가 이어받은 직후 주소의 조건을 겁니다. `getRows`는 주소의 조건으로 한 번만 부릅니다.

<a id="주소에서-받은-조건-검사하기"></a>

- **주소는 누구나 고칠 수 있으므로 읽을 때 검사합니다.** 열 정의에 없는 열, 그 열에서 쓸 수 없는 연산자, 모양이 틀린 관계·수량 조건, 막아 둔 정렬은 버립니다. 하지만 볼 수 있는 데이터인지는 서버가 확인해야 합니다.

## 링크 공유와 임베드 — 노션 · 슬랙

`urlSync`를 켜고 툴바에 `<ShareMenu />`를 넣으면 **URL 복사** 메뉴가 생깁니다. 코드에서는 `table.urlSync.shareUrl`로 주소를 읽고 `table.urlSync.copyShareUrl()`로 복사합니다.

<a id="노션과-슬랙에-표시할-내용-고르기"></a>

| 붙이는 곳 | 보이는 것 | 준비할 것 |
|---|---|---|
| 슬랙, 노션의 링크 | 제목과 설명 | 페이지의 `og:title`, `og:description` |
| 노션 `/embed`, iframe | 움직이는 표 | [임베드 화면](#다른-사이트에-표-넣기--embed)과 로그인 없이 열리는 HTTPS 주소 |

<a id="노션에-표-삽입하기"></a>

### 다른 사이트에 표 넣기 — `embed`

`embed`를 켜면 좁은 공간에서 보기만 하는 표가 됩니다. 아래처럼 적으면 주소에 `?embed=1`이 있을 때만 켜집니다.

```tsx
const table = useKokoTable({
  getRows: fetchOrders,
  columns,
  urlSync: true,
  embed: new URLSearchParams(location.search).has("embed"),
});
```

<a id="삽입한-표의-조작-제한하기"></a>
<a id="원본-링크-설정하기"></a>

- 필터, 검색창, 그룹핑 도구, 열을 바꾸는 도구를 숨깁니다. 필요한 것은 `features`에 직접 켜면 나옵니다.
- 편집, 선택, 행 작업은 켤 수 없습니다. 펼치기(`detail`)는 됩니다.
- 링크에 담긴 필터, 검색어, 정렬, 페이지는 그대로 적용됩니다. 그룹핑은 적용되지 않습니다.
- 표 아래에 **원본에서 열기**가 나옵니다. 누르면 주소에서 `embed`만 뺀 페이지가 새 탭에 열립니다. 주소를 바꾸려면 `embed: { href }`, 숨기려면 `embed: { href: false }`를 적으세요.

노션에 표가 보이지 않으면 서버의 응답 헤더를 확인하세요. `X-Frame-Options`가 있으면 다른 사이트에서 열리지 않습니다. 이 페이지에서만 빼고, 허용할 사이트를 `Content-Security-Policy`에 적습니다.

```http
Content-Security-Policy: frame-ancestors https://www.notion.so https://*.notion.site
```

이 문서 사이트의 공유 페이지(주소 끝 `#/share`)가 이렇게 만든 예입니다. **노션 임베드 주소 복사**를 누르면 임베드 주소를 얻습니다.

<a id="피벗의-깊이와-갈래-복원하기"></a>

### 피벗도 함께 공유하기

`urlSync`를 켠 표로 만든 피벗은 펼친 단계와 들어간 위치도 주소에 넣습니다. 이름은 `pv`이고, 표의 `paramKey`가 `orders_tp`면 `orders_tp_pv`입니다.

- 피벗의 행과 열 구성이 링크를 만들 때와 다르면 위치를 무시하고 처음 모습으로 엽니다.
- 한 표에 피벗이 여러 개면 하나만 남기고 `usePivot(table, spec, { urlSync: false })`로 끄세요.

<a id="알림이나-서버에서-공유-링크-만들기"></a>

### 코드로 링크 만들기

알림 메시지처럼 화면 밖에서 링크를 만들 때는 `kokotable/engine`의 함수를 씁니다. `encodeUrlSearchState(state, columns)`의 결과를 `tp`에, `encodePivotView({ depth, path })`의 결과를 `pv`에 넣으세요.

<a id="화면-설정-기억--remember"></a>

## 열 배치 기억 — `remember`

`remember: true`면 사용자가 바꾼 모양을 이 브라우저에 저장합니다. 표마다 따로 저장하도록 `key`를 함께 적어야 합니다. `key`가 없으면 오류가 납니다.

```tsx
const table = useKokoTable({ getRows: fetchOrders, columns, key: "orders", remember: true });
```

일부만 기억하려면 `remember: { include: ["columnSizing", "pageSize"] }`처럼 적습니다.

| 이름 | 기억하는 것 |
|---|---|
| `columnSizing` · `columnOrder` | 열 너비, 열 순서 |
| `columnVisibility` · `columnPinning` | 숨긴 열, 고정한 열 |
| `pageSize` | 페이지 크기 |
| `groupedColumnMode` · `aggregation` | 묶은 열을 놓는 위치, 집계 함수 |

<!-- example: presets-url/remember -->

**해 볼 것**: 툴바의 **컬럼**에서 열 하나를 숨기고 잠시 뒤 새로고침하세요. 열은 숨겨진 그대로입니다. **기본값으로 초기화**를 누르면 기억을 지웁니다.

모든 표에 켜려면 `<KokoProvider defaults={{ remember: true }}>`를 적습니다. 이때는 `key`가 없어도 오류가 나지 않지만 다음 방문에 이어지지 않으니, 표마다 `key`를 적으세요.

<a id="처음-표를-열-때-어떤-설정을-먼저-적용하나요"></a>

## 여러 개를 함께 켰을 때

표를 열면 아래 순서로 적용합니다. 같은 설정이 겹치면 **나중에 적용한 값**이 남습니다.

| 순서 | 설정 | 바꾸는 것 |
|---|---|---|
| 1 | 표 옵션 `initial` | 처음 조건 |
| 2 | 주소 `?tp=…` | 주소에 있는 조건 |
| 3 | `remember` | 열 배치, 페이지 크기, 집계 함수. 주소가 2페이지 이후를 가리키면 페이지 크기는 바꾸지 않습니다. |
| 4 | 기본 프리셋(`autoApplyDefault`) | 조건과 열 배치. 목록을 받은 뒤에 적용합니다. |

<!-- example: presets-url/mount-order -->

**해 볼 것**

1. 처음에는 `initial`에 적은 대로 완료 주문이 금액이 큰 순서로 나옵니다.
2. 주문일 헤더를 눌러 정렬하고 새로고침하세요. 주소에 남은 주문일 정렬이 `initial`의 정렬을 대신합니다.

기본 프리셋은 공유 링크의 조건도 덮어씁니다. 링크로 들어온 사람에게는 적용하지 않으려면 화면을 열 때의 주소를 확인하세요. `urlSync`를 켜면 표도 `tp`를 주소에 적으므로 처음 한 번만 읽어 둡니다.

```tsx
const [openedByLink] = useState(() => new URLSearchParams(location.search).has("tp"));
usePresets({ table, store, autoApplyDefault: !openedByLink });
```

조건이 주소에 남은 채 새로고침할 때도 기본 프리셋 대신 주소의 조건을 씁니다.

<a id="조건-되돌리기--history"></a>

## 조건 실행 취소 — `history`

`history: true`면 표가 적용한 조건을 차례로 기억합니다. `table.history.back()`과 `forward()`로 앞뒤로 가고, `canGoBack`과 `canGoForward`로 버튼을 잠급니다. 브라우저의 뒤로 가기와는 따로 움직이며 50개까지 기억합니다. 수를 바꾸려면 `history: { limit: 20 }`처럼 적으세요.

한 시점만 저장했다가 되돌리려면 `const saved = table.state`로 두었다가 `table.restore(saved)`를 호출합니다.

다음: [애드온](addons.md)
