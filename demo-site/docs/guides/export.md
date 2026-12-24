# 내보내기

표의 행을 CSV, 엑셀(XLSX), PDF 파일로 저장하거나 클립보드로 복사하는 기능입니다. CSV는 바로 쓸 수 있습니다. 엑셀과 PDF는 앱이 고른 변환 라이브러리를 연결합니다.

<a id="내보내기-단추--exportbuttons"></a>

## 내보내기 버튼 — `ExportButtons`

툴바에 `ExportButtons`를 넣으면 다운로드 버튼이 생깁니다.

```tsx
import { ExportButtons, KokoTable } from "kokotable/table";

<KokoTable table={table} toolbarRight={<ExportButtons fileName="orders" />} />
```

버튼을 누르면 형식을 고르는 메뉴가 열립니다. 처음에는 **CSV**만 있고, 변환 함수를 연결하면 **Excel**, **PDF**, **Print**가 더해집니다.

처음에는 **지금 페이지의 행**을 내보냅니다. 행을 골랐다면 고른 행만 내보내는 항목이 더 나옵니다. 조건에 맞는 전체도 내보내려면 `all`을 켜세요. 누를 때 전체 행을 한 번 더 조회하므로 [서버가 허용하는 크기](#서버-모드에서-전체-받기)를 먼저 확인하세요.

```tsx
<ExportButtons fileName="orders" all />
```

내보내지 못하면 버튼 옆에 오류의 `message`가 나옵니다.

| 속성 | 뜻 |
|---|---|
| `fileName` | 파일 이름(확장자 제외). 기본값은 `"export"`입니다. |
| `all` | 조건에 맞는 전체를 내보내는 항목을 더할지. 기본값은 `false`입니다. |
| `label` | 버튼에 쓸 글. 없으면 아이콘만 나옵니다. |
| `adapter` | [엑셀, PDF, 인쇄](#xlsx--pdf--exportadapter)를 연결합니다. |
| `formatLabels` | 메뉴에 나오는 이름을 바꿉니다. 예: `{ csv: "CSV 내려받기" }` |
| `table` | `KokoTable`이나 `TableRoot` 밖에 둘 때만 적습니다. |

<a id="무엇을-내보내나--두-추출-함수"></a>
<a id="csv-파일로-저장하기"></a>
<a id="내보낼-행-선택하기"></a>

## 내보낼 행 고르기

버튼을 직접 만들면 어떤 행을 내보낼지 정할 수 있습니다. `extractTableData`로 행과 열을 꺼내고 `toCsv`로 CSV 글자를 만듭니다. 파일로 저장하는 `download`는 앱이 만드는 함수입니다.

```tsx
import { extractTableData, toCsv } from "kokotable";

const saveAll = async () => {
  const rows = await table.fetchAll();                              // 조건에 맞는 전체 행
  download("orders.csv", toCsv(extractTableData(table, { rows })));
};

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
```

| 내보낼 행 | 방법 |
|---|---|
| 지금 페이지 | `extractTableData(table)` |
| 고른 행(다른 페이지 포함) | `select.actions(rows, table)`이 받은 `rows`를 `extractTableData(table, { rows })`에 넘깁니다. |
| 조건에 맞는 전체 | `await table.fetchAll()`의 결과를 `extractTableData(table, { rows })`에 넘깁니다. |

<!-- example: export/selected-files -->

**해 볼 것**

1. 1페이지와 2페이지에서 한 행씩 고르고 **CSV**를 누르세요. 파일에 두 주문이 들어 있습니다.
2. 툴바의 **컬럼**에서 열 하나를 숨기고 다시 받으세요. 파일에서도 그 열이 빠집니다.

<a id="서버에서-조건에-맞는-전체-행-받기"></a>

### 버튼을 직접 만들어 전체를 엑셀로 받기

`ExportButtons`의 메뉴 대신 버튼 하나로 바로 받게 하려면, 행을 모두 받은 뒤 파일로 바꾸는 버튼을 만듭니다.

```tsx
import { extractTableData, type KokoTableInstance } from "kokotable";
import { formatRowForExport } from "kokotable/engine";

async function downloadAll(table: KokoTableInstance<Order>) {
  const rows = await table.fetchAll();                 // 조건에 맞는 모든 행
  const data = extractTableData(table, { rows });      // 보이는 열과 순서 그대로
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const body = data.rows.map((row) => formatRowForExport(row, data));
  await writeXlsxFile([data.headers, ...body]).toFile("orders.xlsx");
}

<KokoTable table={table} toolbarRight={<button onClick={() => downloadAll(table)}>전체 엑셀</button>} />
```

### 서버 모드에서 전체 받기

`table.fetchAll()`은 지금 조건 그대로 다시 요청합니다. 그룹핑과 집계는 뺍니다. 클라이언트 모드에서는 요청 없이 바로 돌려줍니다.

- 조건에 맞는 행이 50,000건 이하면 페이지 크기를 999999로 정해 한 번에 받습니다. 더 많거나 그룹으로 묶은 표면 약 50,000건씩 차례로 받아 이어 붙입니다. 서버가 모든 행을 한꺼번에 메모리에 올리지 않게 하기 위해서입니다.
- 받는 사이 행이 늘거나 줄거나 자리를 옮기면 999999로 한 번에 다시 받습니다. 응답에 `total`이 없거나 행 ID가 순번일 때, 서버가 이 크기를 400으로 거절할 때도 그렇습니다. 503 같은 다른 오류는 그대로 냅니다.
- 나눠 받는 동안 행의 값만 바뀐 것은 알 수 없습니다. 앞뒤 묶음이 서로 다른 때의 값일 수 있으므로, 합계가 한 시점의 값이어야 하는 파일은 서버에서 한 번에 만드세요.
- 서버의 `max_page_size`가 50,000보다 작으면 400 오류가 납니다. 50,000 이상이고 999999보다 작으면 한 번에 받아야 할 때만 400 오류가 납니다.
- 직접 만든 서버가 상한만큼만 돌려주면 `fetchAll()`이 두 건수를 적은 오류를 냅니다. 응답에 `total`이 없으면 모자란 것을 알 수 없으니 꼭 넣으세요.
- 앞의 `fetchAll()`이 끝나기 전에 또 부르면 앞 요청의 `signal`이 취소됩니다. `getRows`가 `signal`을 `fetch`에 넘기면 앞의 `fetchAll()`은 `AbortError`로 끝나고, 넘기지 않으면 둘 다 끝까지 받습니다. 나눠 받는 중에 화면이 닫히면 나머지는 요청하지 않고 `AbortError`로 끝납니다. 여러 곳에서 쓸 때는 한 번 받은 결과를 나눠 쓰세요.
- 행이 아주 많으면 브라우저의 메모리가 부족할 수 있습니다. 이때는 파일을 만들어 주는 API를 서버에 따로 두세요.

<a id="표-객체-유무에-따라-추출-함수-고르기"></a>

### 화면에 표가 없을 때

표 객체 없이 열 정의와 행만 있다면 `extractExportData({ columns, rows })`를 씁니다. 숨긴 열과 순서를 맞추려면 `columnVisibility`와 `columnOrder`도 넘기세요.

두 함수는 `{ headers, columnKeys, rows, columns, readValue }`를 돌려줍니다. 선택, 행 번호, 작업 열과 `type: "display"` 열은 빠집니다.

<a id="값은-원본-값"></a>

## 파일에 들어가는 값

보이는 열이 화면의 순서대로 들어갑니다. CSV와 `formatRowForExport`가 넣는 값은 셀에 보이는 모양과 조금 다릅니다.

| 열 | 셀 | 파일 |
|---|---|---|
| `options`가 있는 열 | 최우수 | 최우수 |
| 참거짓 | 참 | 참 |
| 숫자 | 1,234 | 1234 |
| 통화나 단위를 적은 숫자 | ₩1,234 | ₩1,234 |
| 날짜 | 2026-01-02 | 데이터에 있던 글자 그대로. `Date` 객체면 앱의 언어에 맞춘 날짜 |
| 계산 열, 식 열 | 계산한 값 | 계산한 값 |
| 빈 값 | 비어 있음 또는 `placeholder` | 빈칸 |

합계 줄과 그룹 행은 들어가지 않습니다. [피벗 표](pivot-panel.md#csv와-복사)는 따로 내보냅니다.

## CSV 옵션 — `toCsv`

`toCsv(data, options)`의 두 번째 값입니다.

| 옵션 | 뜻 | 기본값 |
|---|---|---|
| `fieldSeparator` | 값 사이에 넣을 글자. `"\t"`면 TSV가 됩니다. | `","` |
| `showColumnHeaders` | 첫 줄에 열 이름을 넣을지 | `true` |
| `quoteStrings` | 모든 값을 큰따옴표로 감쌀지 | `true` |
| `bom` | 엑셀에서 한글이 깨지지 않도록 파일 앞에 표시를 붙일지 | `true` |
| `lineEnding` | 줄바꿈 글자 | `"\r\n"` |
| `escapeFormulas` | `=`, `+`, `-`, `@`로 시작하는 글 앞에 `'`를 붙일지. 엑셀이 글을 수식으로 실행하지 못하게 막습니다. 숫자에는 붙이지 않습니다. | `true` |
| `formatters` | [열마다 값을 바꾸는 규칙](#열마다-값-바꾸기--defineexportformatter) | 기본 규칙 |

사용자가 입력한 글이 들어가는 표라면 `escapeFormulas`를 끄지 마세요.

## 열마다 값 바꾸기 — `defineExportFormatter`

금액 뒤에 ‘원’을 붙이는 것처럼 파일에 들어갈 글자를 바꿉니다. `when`이 참인 열에 `format`을 적용합니다.

```tsx
import { defineExportFormatter } from "kokotable";

const won = defineExportFormatter({
  id: "won", when: (column) => column.id === "amount",
  format: (value) => (value == null ? "" : `${Number(value).toLocaleString("ko-KR")} 원`),
});

<KokoProvider renderer={muiRenderer} exportFormatters={[won]}>
```

`ExportButtons`는 `KokoProvider`에 적은 규칙을 따릅니다. `toCsv`를 직접 호출할 때는 `toCsv(data, { formatters: [won] })`처럼 넘겨야 합니다. 여러 규칙이 한 열에 맞으면 먼저 적은 것을 씁니다([자세한 순서](../extension-design.md#내보내기-서식-지정하기)).

<a id="xlsx--pdf--exportadapter"></a>
<a id="xlsx에-숫자-칸-만들기"></a>

## 엑셀과 PDF — `ExportAdapter`

`adapter`에 변환 함수를 적으면 `ExportButtons`에 항목이 생깁니다. `toXlsx`는 **Excel**, `toPdf`는 **PDF**, `print`는 **Print**입니다. 아래는 `write-excel-file`을 쓴 예입니다. 사용자가 누를 때만 라이브러리를 불러옵니다.

```tsx
import type { ExportAdapter } from "kokotable/engine";
import { ExportButtons, extractRowValues } from "kokotable/table";

// 컴포넌트 밖에 두거나 useMemo로 감쌉니다
const adapter: ExportAdapter<Order> = {
  toXlsx: async (data) => {
    const { default: writeXlsxFile } = await import("write-excel-file/browser");
    const body = data.rows.map((row) => extractRowValues(row, data.columnKeys, data.readValue));
    await writeXlsxFile([data.headers, ...body]).toFile("orders.xlsx");
  },
};

<ExportButtons adapter={adapter} />
```

`extractRowValues`는 형식을 적용하지 않은 **원래 값**을 꺼냅니다. 숫자가 숫자 셀로 들어가 엑셀에서 합계를 낼 수 있습니다. 대신 `options`가 있는 열은 이름이 아니라 저장된 값이 들어갑니다. CSV와 같은 글자를 넣으려면 `kokotable/engine`의 `formatRowForExport(row, data)`를 쓰세요.

<a id="pdf로-저장하기"></a>

PDF도 같은 데이터를 받습니다. `savePdf`는 앱이 쓰는 PDF 함수입니다.

```tsx
const pdfAdapter: ExportAdapter<Order> = {
  toPdf: async (data) => {
    const body = data.rows.map((row) => extractRowValues(row, data.columnKeys, data.readValue));
    await savePdf(data.headers, body);
  },
};
```

<a id="한-행-복사하기"></a>

## 클립보드

행을 우클릭하고 **행 복사**를 누르면 보이는 셀이 탭으로 이어져 복사됩니다. 스프레드시트에 붙이면 셀마다 나뉘어 들어갑니다. 우클릭 메뉴가 없는 아이폰에서도 쓰려면 아래처럼 선택 막대에 버튼을 두세요.

<!-- example: export/row-copy -->

**해 볼 것**: 행을 우클릭해 **행 복사**를 누르고 스프레드시트에 붙여 보세요. 고객 등급은 셀에 보이는 이름으로, 금액은 쉼표 없는 숫자로 들어갑니다.

**행 복사**는 `exportFormatters`의 규칙을 따르지 않습니다.

<a id="여러-행-복사하기"></a>

여러 행을 복사하려면 `select.actions`에 버튼을 만듭니다. `copyToClipboard`는 `kokotable/table`에 있습니다.

```tsx
actions: (rows, table) => (
  <button onClick={() => copyToClipboard(
    toCsv(extractTableData(table, { rows }), { fieldSeparator: "\t", bom: false, quoteStrings: false }),
  )}>복사</button>
),
```

다음: [프리셋 · URL](presets-url.md)
