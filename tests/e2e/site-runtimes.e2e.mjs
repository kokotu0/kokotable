import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { expect } = createRequire(import.meta.url)("playwright/test");
const servers = { python: process.env.VITE_DEMO_API, node: process.env.VITE_DEMO_NODE_API, rust: process.env.VITE_DEMO_RUST_API,
  ...(process.env.VITE_DEMO_JAVA_API ? { java: process.env.VITE_DEMO_JAVA_API } : {}) };
const role = (root, type, name) => root.getByRole(type, { name, exact: true });
const LABEL = { server: "서버", client: "클라이언트", python: "Python", node: "Node", rust: "Rust", java: "Java", tailwind: "Tailwind CSS", mantine: "Mantine", mui: "MUI", shadcn: "shadcn" };
/** 머리의 현재 값 칩 — 이름은 '데모 설정 <모드> · <백엔드> · <렌더러>' */
export const demoChip = (page) => page.getByRole("button", { name: /^데모 설정 (서버|클라이언트) · (Python|Node|Rust|Java) · / });
export const demoDialog = (page) => role(page, "dialog", "데모 설정");

/** 칩으로 데모 설정을 열고 고른 뒤 Escape 로 닫는다 — 닫으면 칩에 초점이 돌아와야 한다 */
export async function chooseDemo(page, group, key) {
  const chip = demoChip(page);
  await chip.click();
  const radio = role(demoDialog(page).getByRole("group", { name: group, exact: true }), "radio", LABEL[key] ?? key);
  await radio.check();
  await page.keyboard.press("Escape");
  await expect(demoDialog(page)).toBeHidden();
  await expect(chip).toBeFocused();
}
/** 서버 · 클라이언트 모드도 데모 설정 창에서 고른다 */
export const chooseMode = (page, mode) => chooseDemo(page, "데이터 모드", mode);
const backend = (page) => ({ selectOption: (key) => chooseDemo(page, "백엔드", key) });
const renderer = (page) => ({ selectOption: (key) => chooseDemo(page, "렌더러", key) });
const orderCell = (root) => root.getByRole("cell", { name: /^ORD-/ }).first();
const goToPage = (root, n) => root.getByRole("button").filter({ hasText: new RegExp(`^${n}$`) }).click();

// 실행 표를 가리지 않도록 전체 파일을 확인한 뒤 실행 보기로 되돌린다.
export async function inspectCode(example, inspect) {
  await role(example, "button", "코드 보기").press("Enter");
  await role(example, "button", "전체 파일").press("Enter");
  const code = example.locator(".ld-example-code pre code");
  await expect(code).toBeVisible();
  await inspect(code);
  await role(example, "button", "예제 실행").press("Enter");
}

async function network(page, endpoint, act, accepts = () => true) {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().split("?")[0] === endpoint && r.request().method() !== "OPTIONS" && accepts(r.request())),
    act(),
  ]);
  assert.equal(response.status(), 200, `${endpoint}: ${response.status()}`);
  return response;
}

async function shop(page, base) {
  const group = { grouping: ["customer.grade", "status"], aggregation: { amount: ["sum"] } };
  const requests = [
    ["customers", { sorting: [{ id: "name", desc: false }] }],
    ["products", { sorting: [{ id: "price", desc: true }] }],
    ["order_items", { sorting: [{ id: "line_total", desc: true }] }],
    ["orders", { ...group, groupExpansion: { path: [{ key: "customer.grade", value: "VIP" }] } }],
  ];
  for (const [resource, body] of requests) {
    let reference;
    for (const [key, api] of Object.entries(servers)) {
      const response = await page.request.post(`${api}/${resource}/query`, {
        data: { ...body, pagination: { pageIndex: body.grouping ? 0 : 1, pageSize: 5 } },
      });
      assert.equal(response.status(), 200, `${key}: ${resource}`);
      const { data, groups, meta } = await response.json();
      assert(meta.total_count > 0 && meta.debug.sql.length > 0);
      const rows = body.grouping ? groups.nodes.map(({ group_value, count, aggregates }) => ({ group_value, count, aggregates })) : data;
      assert(rows.length > 0);
      const result = { rows, total: meta.total_count };
      if (key === "python") reference = result;
      else assert.deepEqual(result, reference, `${key} ${resource} 결과와 Python이 다릅니다`);
    }
  }
  const cascade = `${base}#/docs/guides/filters-cascade#example-filters-cascade-category-product`;
  for (const [key, api] of Object.entries(servers)) {
    const response = await network(page, `${api}/lookups/categories`, () => key === "python"
      ? page.goto(cascade) : backend(page).selectOption(key));
    assert((await response.json()).length > 0);
  }
  console.log(Object.keys(servers), "고객·상품·품목 정렬과 페이지, 주문 그룹 펼침·합계, 종속 선택지");
}

async function matrix(page, base) {
  const example = page.locator("#example-quick-basic");
  let current;
  const requests = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && new URL(r.url()).pathname === "/orders/query") requests.push(r.url());
  });
  for (const [key, api] of Object.entries(servers)) {
    const response = await network(page, `${api}/orders/query`, () => key === "python"
      ? page.goto(`${base}?keep=1#/docs/examples/basic`)
      : backend(page).selectOption(key));
    const { data, meta } = await response.json();
    if (!current) {
      assert.equal(meta.total_count, 30000);
      const status = role(example, "button", "상태").first();
      await status.click();
      await network(page, `${api}/orders/query`, () => role(page, "option", "완료").click());
      await page.keyboard.press("Escape");
      const second = await network(page, `${api}/orders/query`, () => goToPage(example, 2),
        (request) => request.postDataJSON().pagination.pageIndex === 1);
      current = { body: second.request().postDataJSON(), data: (await second.json()).data };
      assert(current.data.length && current.data.every((row) => row.status === "완료"));
    } else {
      assert.deepEqual(response.request().postDataJSON(), current.body);
      assert.deepEqual(data, current.data);
    }
    for (const ui of ["mui", "shadcn", "tailwind", "mantine"]) {
      await renderer(page).selectOption(ui);
      await expect(orderCell(example)).toHaveText(current.data[0].order_no);
      await inspectCode(example, async (code) => {
        await expect(code).toContainText(api);
        await expect(code).toContainText("<KokoTable");
      });
      await expect(role(example, "button", "상태").first()).toBeVisible();
      console.log("서버 모드:", key, ui, response.url(), current.data[0].order_no);
    }
    await network(page, `${api}/orders/all`, () => chooseMode(page, "client"));
    const before = requests.length;
    for (const ui of ["mantine", "tailwind", "shadcn", "mui"]) {
      await renderer(page).selectOption(ui);
      await expect(orderCell(example)).toHaveText(current.data[0].order_no);
      await inspectCode(example, (code) => expect(code).toContainText(`${api}/orders/all`));
      await goToPage(example, 3);
      await expect(orderCell(example)).not.toHaveText(current.data[0].order_no);
      await goToPage(example, 2);
      await expect(orderCell(example)).toHaveText(current.data[0].order_no);
      assert.equal(requests.length, before);
      console.log("클라이언트 모드:", key, ui, "필터·2쪽 유지, 페이지 이동 POST 없음");
    }
    await chooseMode(page, "server");
    await expect(orderCell(example)).toHaveText(current.data[0].order_no);
    assert.equal(new URL(page.url()).searchParams.get("keep"), "1");
  }
}

async function settings(page, base) {
  await page.goto(`${base}#/docs/examples/basic`);
  const example = page.locator("#example-quick-basic");
  const cell = orderCell(example);
  const geometry = () => cell.evaluate((el) => [el.getBoundingClientRect().height, parseFloat(getComputedStyle(el).paddingLeft)]);
  const open = demoChip(page);
  const dialog = demoDialog(page);
  // 밀도와 여백은 둘 다 '보통' 을 두므로 묶음 이름으로 가른다
  const pick = (group, name) => role(role(dialog, "group", group), "radio", name);
  for (const ui of ["mui", "shadcn", "tailwind", "mantine"]) {
    await renderer(page).selectOption(ui);
    await inspectCode(example, (code) => expect(code).toContainText("<KokoTable"));
    await expect(cell).toBeVisible();
    const [height, inset] = await geometry();
    await open.press("Enter");
    // 고르지 않으면 키트 기본에 가까운 단계가 체크돼 있으니 그 반대쪽으로 바꾼다.
    // 여백을 먼저 고른다 — 밀도를 먼저 바꾸면 그 밀도의 여백이 이미 체크돼 있어 눌러도 값이 생기지 않는다
    const grow = ui !== "mui";
    const [density, spacing, px] = grow ? ["spacious", "wide", 16] : ["compact", "tight", 8];
    await dialog.getByText(grow ? "넓게" : "좁게", { exact: true }).click();
    await dialog.getByText(grow ? "넉넉" : "촘촘", { exact: true }).click();
    await role(dialog, "checkbox", "행 줄무늬").uncheck();
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
    await expect.poll(geometry).toEqual([expect.any(Number), px]);
    const [large, wide] = await geometry();
    assert(grow ? large > height && wide > inset : large < height && wide < inset, `${ui}: 행 높이 ${height}/${large}, 셀 여백 ${inset}/${wide}`);
    await inspectCode(example, async (code) => {
      await expect(code).toContainText(density);
      await expect(code).toContainText(`data-spacing="${spacing}"`);
    });
    await role(role(page, "navigation", "문서 목록"), "button", "시작하기").click();
    await expect(open).toContainText(`Python · ${LABEL[ui]}`);
    const nextExample = page.locator("#example-getting-started-basic");
    await nextExample.scrollIntoViewIfNeeded();
    await expect(orderCell(nextExample)).toHaveCSS("padding-left", `${wide}px`);
    await page.goBack();
    await expect(cell).toBeVisible();
    await open.click();
    await expect(role(dialog, "checkbox", "행 줄무늬")).not.toBeChecked();
    await role(dialog, "button", "기본값 복원").click();
    await expect(role(dialog, "checkbox", "행 줄무늬")).toBeChecked({ checked: ui === "mantine" });
    await page.keyboard.press("Escape");
    await expect.poll(geometry).toEqual([height, inset]);
    await page.setViewportSize({ width: 360, height: 800 });
    await expect(open).toBeInViewport();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${ui} 모바일 가로 넘침`);
    await open.press("Enter");
    // 미리보기는 창 아래에 붙지 않는다 — 좁은 화면에서 창을 맨 위로 두면 위의 선택을 가리지 않는다
    await pick("행 밀도", "보통").check();
    await dialog.evaluate((el) => { el.scrollTop = 0; });
    await expect(dialog.locator(".demo-preview-frame")).not.toBeInViewport();
    const reset = role(dialog, "button", "기본값 복원");
    await reset.scrollIntoViewIfNeeded();
    await expect(reset).toBeInViewport();
    await reset.click();
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
    await page.setViewportSize({ width: 1440, height: 960 });
    console.log("설정:", ui, { height, large, inset, wide });
  }
  // 대화상자의 라디오로 고른 백엔드·렌더러가 칩, 요청, 예제 코드, 주소에 같이 남아야 한다.
  for (const [width, from, to, ui] of [[1440, "python", "node", "mui"], [390, "node", "rust", "shadcn"]]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
    await open.press("Enter");
    const choice = (name) => role(dialog, "radio", name);
    await expect(choice(LABEL[from])).toBeChecked();
    await choice(LABEL[from]).focus();
    await network(page, `${servers[to]}/orders/query`, () => page.keyboard.press("ArrowDown"));
    await expect(choice(LABEL[to])).toBeChecked();
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("group", { name: "렌더러" }).getByRole("radio", { checked: true })).toBeFocused();
    const group = dialog.getByRole("group", { name: "렌더러" });
    const radios = group.getByRole("radio");
    const steps = await radios.evaluateAll((inputs, target) => {
      const current = inputs.findIndex(input => input.checked);
      const index = inputs.findIndex(input => input.value === target);
      return index - current;
    }, ui);
    for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps < 0 ? "ArrowUp" : "ArrowDown");
    await expect(choice(LABEL[ui])).toBeChecked();
    await expect(choice(LABEL[ui])).toBeInViewport();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px 설정 대화상자 가로 넘침`);
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
    await expect(open).toContainText(`${LABEL[to]} · ${LABEL[ui]}`);
    await inspectCode(example, async (code) => {
      await expect(code).toContainText(servers[to]);
      await expect(code).toContainText("<KokoTable");
    });
    await expect(cell).toBeVisible();
    const params = new URL(page.url()).searchParams;
    assert.equal(params.get("backend"), to);
    assert.equal(params.get("renderer"), ui === "mui" ? null : ui);
    console.log("설정 대화상자:", width, to, ui);
  }
  await network(page, `${servers.rust}/orders/query`, () => page.reload());
  await expect(open).toContainText("Rust · shadcn");
  await open.press("Enter");
  await expect(role(dialog, "radio", "Rust")).toBeChecked();
  await expect(role(dialog, "radio", "shadcn")).toBeChecked();
  await page.keyboard.press("Escape");
}

async function headers(page, base) {
  await page.goto(`${base}#/docs/examples/styling#example-styling-columns`);
  const columns = page.locator("#example-styling-columns");
  const header = (name) => columns.getByRole("columnheader").filter({ hasText: name });
  const paint = (name) => header(name).evaluate((th) => {
    const style = getComputedStyle(th);
    return [style.backgroundColor, style.backgroundImage, style.borderBottomColor, style.color];
  });
  const toggle = columns.getByText("헤더 색", { exact: true }).first();
  for (const scheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: scheme });
    const plain = new Map();
    for (const ui of ["mui", "shadcn", "tailwind", "mantine"]) {
      await renderer(page).selectOption(ui);
      await expect(orderCell(columns)).toBeVisible();
      await expect(toggle).toBeVisible();
      const colored = await paint("주문번호");
      assert.deepEqual(colored, await paint("고객"), `${ui} 주문번호와 고객은 같은 묶음`);
      assert.notDeepEqual(colored, await paint("상태"), `${ui} 고객과 주문 상태 구분`);
      assert.notDeepEqual(colored, await paint("금액"), `${ui} 열 묶음 구분`);
      await inspectCode(columns, (code) => expect(code).toContainText("headerCell:"));
      await toggle.click();
      await expect.poll(() => paint("주문번호")).not.toEqual(colored);
      await inspectCode(columns, (code) => expect(code).not.toContainText("headerCell:"));
      plain.set(ui, await paint("주문번호"));
      await toggle.click();
      await expect.poll(() => paint("주문번호")).toEqual(colored);
    }
    await toggle.click();
    for (const [ui, defaults] of plain) {
      await renderer(page).selectOption(ui);
      await expect.poll(() => paint("주문번호"), { message: `${scheme} ${ui} 기본 머리글 복원` }).toEqual(defaults);
    }
    await toggle.click();
  }
}

async function keyboardOrders(page, base) {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto(`${base}#demo`);
  const demo = page.locator("#demo");
  // 첫 화면 예시는 예제 머리(표로 건너뛰기)와 상태 줄을 숨긴다 — 상태는 보낸 요청과 표로 본다
  await expect(role(demo, "region", "주문 조회 · demo_shop 실행 결과")).toBeVisible();
  const numbers = demo.getByRole("cell", { name: /^ORD-/ });
  await expect(numbers.first()).toBeVisible();
  const initial = await numbers.allTextContents();
  await network(page, `${servers.python}/orders/query`, () => role(demo, "button", "금액").press("Enter"),
    (r) => r.postDataJSON().sorting?.some((s) => s.id === "amount" && !s.desc));
  await role(demo, "button", "필터 펼치기").press("Enter");
  const customer = role(demo, "textbox", "고객");
  await network(page, `${servers.python}/orders/query`, () => customer.fill("김"),
    (r) => r.postDataJSON().columnFilters.some((f) => f.value === "김"));
  const next = demo.getByRole("button").filter({ hasText: /^2$/ });
  const response = await network(page, `${servers.python}/orders/query`, () => next.press("Enter"),
    (r) => r.postDataJSON().pagination.pageIndex === 1);
  const orders = (await response.json()).data.map((row) => row.order_no);
  await expect(numbers).toHaveText(orders);
  const checkbox = demo.getByRole("row").filter({ hasText: orders[0] }).getByRole("checkbox");
  await checkbox.press("Space");
  await expect(checkbox).toBeChecked();
  await customer.press("Shift+Tab");
  await role(demo, "textbox", "금액 최소").press("Tab");
  await expect(role(demo, "textbox", "금액 최대")).toBeFocused();
  // 키보드만으로: 칩 Enter → 닫기 단추 → Tab 데이터 모드 · 화면 모드 · 팔레트 · 백엔드 → Tab 렌더러 → 방향키 → Escape 로 칩에 돌아온다.
  // 첫 화면에는 예시 머리에도 칩이 있다 — 창을 닫으면 초점은 머리의 칩으로 돌아온다
  const chip = page.locator(".nav").getByRole("button", { name: /^데모 설정 / });
  const dialog = demoDialog(page);
  await chip.focus();
  await page.keyboard.press("Enter");
  await expect(role(dialog, "button", "데모 설정 닫기")).toBeFocused();
  for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
  await expect(role(dialog, "radio", "Python")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(role(dialog, "radio", "MUI")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(role(dialog, "radio", "shadcn")).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(chip).toBeFocused();
  await expect(chip).toContainText("Python · shadcn");
  await expect(checkbox).toBeChecked();
  await expect(numbers).toHaveText(orders);
  await page.keyboard.press("Enter");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
  await expect(role(dialog, "radio", "Python")).toBeFocused();
  const switched = await network(page, `${servers.node}/orders/query`, () => page.keyboard.press("ArrowRight"));
  await page.keyboard.press("Escape");
  await expect(chip).toBeFocused();
  await expect(chip).toContainText("Node · shadcn");
  // 서버를 바꿔도 같은 조건(정렬 · 필터 · 2쪽)으로 다시 묻고, 선택 행은 비운다
  assert.deepEqual(switched.request().postDataJSON(), response.request().postDataJSON());
  await expect(numbers).toHaveText(orders);
  await expect(checkbox).not.toBeChecked();
  await role(demo, "button", "필터 펼치기").press("Enter");
  await role(demo.locator(".ex-live"), "button", "초기화").press("Enter");
  await expect(numbers).toHaveText(initial);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

async function filters(page, base) {
  await page.goto(`${base}#/docs/examples/styling`);
  const example = page.locator("#example-styling-rows");
  await expect(orderCell(example)).toBeVisible();
  for (const ui of ["mui", "shadcn", "tailwind", "mantine"]) {
    await renderer(page).selectOption(ui);
    const input = example.locator(".ex-live").getByRole("button", { name: /^등급/ }).first();
    // 이름 옆에 필터 종류(| 다중 선택)가 붙으므로 이름은 앞부분으로 찾는다
    await expect(example.getByText("등급 (선택)").first()).toBeVisible();
    await input.click();
    for (const name of ["VIP", "GOLD", "NORMAL"]) await expect(role(page, "option", name)).toBeVisible();
    await expect(role(page, "option", "(비어 있음)")).toHaveCount(0);
    await page.keyboard.press("Escape");
  }
  const dark = page.locator("#example-styling-dark");
  await dark.scrollIntoViewIfNeeded();
  await expect(orderCell(dark)).toBeVisible();
  await inspectCode(dark, (code) => expect(code).toContainText("<KokoTable table="));
  await page.goto(`${base}?backend=rust&demoSearch=button#/docs/guides/filters-list#example-filters-list-empty`);
  const memo = page.locator("#example-filters-list-empty");
  await role(role(memo, "group", "메모"), "button", "메모").click();
  await expect(role(page, "option", "(비어 있음)")).toBeVisible();
  await expect(role(page, "option", "선물 포장")).toBeVisible();
  await page.keyboard.press("Escape");
  await renderer(page).selectOption("shadcn");
  const trigger = role(role(memo, "group", "메모"), "button", "메모");
  await trigger.click();
  const search = page.getByPlaceholder("메모", { exact: true });
  const empty = role(page, "option", "(비어 있음)");
  const gift = role(page, "option", "선물 포장");
  const checkOption = async (option, selected) => {
    await expect(option.locator("svg")).toBeVisible({ visible: selected });
    await expect(option).toHaveAttribute("aria-selected", String(selected));
  };
  await empty.click();
  await gift.click();
  await expect(search).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(search).toHaveAttribute("aria-activedescendant", await empty.getAttribute("id"));
  await expect(trigger).toHaveText("선물 포장");
  await checkOption(empty, false);
  await checkOption(gift, true);
  await expect(page.getByRole("listbox")).toHaveAttribute("aria-multiselectable", "true");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowUp");
  await expect(search).toHaveAttribute("aria-activedescendant", await gift.getAttribute("id"));
  await checkOption(gift, true);
  await checkOption(empty, true);
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveText("(비어 있음)");
  await checkOption(gift, false);
  await checkOption(empty, true);
  await page.keyboard.press("Escape");
  console.log("shadcn 메모: 방향키 이동과 선택·해제 시 체크와 aria-selected 일치");
  const exclude = page.locator("#example-filters-list-not-in-array");
  await exclude.scrollIntoViewIfNeeded();
  await expect(exclude.getByText(/조건에 맞는 361행/)).toBeVisible();
  await role(role(exclude, "group", "상태"), "button", "상태").click();
  await page.getByRole("option", { name: "취소", exact: true }).click();
  await page.keyboard.press("Escape");
  await backend(page).selectOption("node");
  await expect(exclude.getByText(/조건에 맞는 361행/)).toBeVisible();
  await renderer(page).selectOption("mui");
  await backend(page).selectOption("rust");
  await renderer(page).selectOption("shadcn");
  await expect(role(role(exclude, "group", "상태"), "button", "상태")).toHaveText("처리 완료");
  const changed = await network(page, `${servers.rust}/orders/query`, () => role(exclude, "button", "검색").click(),
    (request) => request.postDataJSON().columnFilterFns?.status === "notInArray");
  assert.equal((await changed.json()).meta.total_count, 2798);
  await expect(exclude.getByText(/조건에 맞는 2,798행/)).toBeVisible();
  console.log("필터: 등급 3개, 빈 메모와 명시 선택지, 다중 제외");
}

async function presets(page, base) {
  await page.goto(`${base}?renderer=shadcn&keep=1#/docs/guides/presets-url#example-presets-url-url-sync`);
  const example = page.locator("#example-presets-url-url-sync");
  await expect(orderCell(example)).toBeVisible();
  const first = await orderCell(example).textContent();
  const second = await network(page, `${servers.python}/orders/query`, () => goToPage(example, 2),
    (request) => request.postDataJSON().pagination.pageIndex === 1);
  await expect(page).toHaveURL(/orders_tp=/);
  const order = (await second.json()).data[0].order_no;
  await expect(orderCell(example)).toHaveText(order);
  await role(example, "button", "프리셋 저장").click();
  const name = role(page.getByRole("dialog"), "textbox", "이름");
  await name.fill("주문 조회");
  await name.press("Enter");
  await expect(role(example, "button", "주문 조회")).toBeVisible();
  await role(example, "button", "공유").click();
  await expect(role(page, "menuitem", "URL 복사")).toBeVisible();
  await page.keyboard.press("Escape");
  await renderer(page).selectOption("mui");
  await backend(page).selectOption("node");
  await expect(example.getByText("주문 조회", { exact: true })).toBeVisible();
  await expect(orderCell(example)).toHaveText(order);
  await renderer(page).selectOption("shadcn");
  await role(example, "tab", "URL").click();
  await expect(example.getByRole("tabpanel")).toContainText("renderer=shadcn");
  await page.reload();
  await expect(orderCell(example)).toHaveText(order);
  await expect(role(example, "button", "주문 조회")).toBeVisible();
  assert.equal(new URL(page.url()).searchParams.get("keep"), "1");
  await role(example.locator(".exf-actions"), "button", "초기화").press("Enter");
  await expect(orderCell(example)).toHaveText(first);
  await page.reload();
  await expect(orderCell(example)).toHaveText(first);
  assert.equal(new URL(page.url()).searchParams.get("keep"), "1");
  await expect(role(example, "button", "주문 조회")).toBeVisible();
  console.log("프리셋 저장 · 렌더러 전환 · 공유 URL · 새로고침 · 초기화");
}

async function race(page, base) {
  const example = page.locator("#example-quick-basic");
  const old = `${servers.python}/orders/query`;
  const gate = Promise.withResolvers();
  await page.route(`${old}*`, async (route) => {
    const original = await route.fetch();
    await gate.promise;
    await route.fulfill({ response: original });
  });
  try {
    await Promise.all([page.waitForRequest(`${old}*`), page.goto(`${base}#/docs/examples/basic`)]);
    const response = await network(page, `${servers.node}/orders/query`, () => backend(page).selectOption("node"));
    await expect(orderCell(example)).toHaveText((await response.json()).data[0].order_no);
    gate.resolve();
    await role(example, "tab", "요청").click();
    await expect(example.getByRole("tabpanel")).toContainText(`${servers.node}/orders/query`);
    await expect(example.getByRole("tabpanel")).not.toContainText(old);
    await role(example, "tab", "응답").click();
    const rust = `${servers.rust}/orders/query*`;
    await page.route(rust, (route) => route.continue({
      postData: JSON.stringify({ ...route.request().postDataJSON(), columnFilters: [{ id: "customer_idx", value: 1 }] }),
    }));
    const [rejected] = await Promise.all([page.waitForResponse(rust), backend(page).selectOption("rust")]);
    assert.equal(rejected.status(), 400);
    const { detail } = await rejected.json();
    assert.ok(detail);
    await expect(example.getByRole("tabpanel")).toContainText(detail);
    await role(example, "button", "예제 실행").click();
    await expect(orderCell(example)).toHaveCount(0);
    await role(example, "tab", "SQL").click();
    await expect(example.getByRole("tabpanel")).toContainText(detail);
    await role(example, "button", "예제 실행").click();
    await page.unroute(rust);
    await network(page, `${servers.rust}/orders/query`, () => role(example, "button", "다시 시도").first().click());
    await expect(orderCell(example)).toBeVisible();
    console.log("서버 전환: 지연 응답 격리 · 오류 표시 · 같은 서버 재시도");
  } finally {
    gate.resolve();
    await page.unrouteAll({ behavior: "wait" });
  }
}

export async function keyboardPurchase(page, base) {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`${base}?mode=client#/docs/examples/editing#example-editing-purchase-lines`);
  const example = page.locator("#example-editing-purchase-lines");
  const qty = example.getByRole("spinbutton").first();
  await expect(example).toBeFocused();
  await expect(qty).toBeInViewport();
  const skip = role(example, "button", "예제 건너뛰기");
  const firstFrame = await skip.evaluateHandle(button => ({
    visible: new Promise(resolve => button.addEventListener("focus", () => requestAnimationFrame(() => {
      const { left, top, width, height } = button.getBoundingClientRect();
      resolve(button.contains(document.elementFromPoint(left + width / 2, top + height / 2)));
    }), { once: true })),
  }));
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  assert(await firstFrame.evaluate(frame => frame.visible), "Tab 직후 건너뛰기 버튼을 상단 바가 가립니다");
  await firstFrame.dispose();
  await expect(qty).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Tab");
  await expect(role(example, "button", "전체화면")).toBeFocused();
  await expect(qty).toBeInViewport({ ratio: 1 });

  await page.clock.install();
  const visited = await page.evaluateHandle(() => new Set());
  const focused = page.locator(":focus");
  while (!await qty.evaluate(el => el === document.activeElement)) {
    // 폭 손잡이는 표가 옆으로 밀려서라도 손잡이가 보여야 한다. 그 밖에서는 수량이 그대로 다 보인다
    const onHandle = await focused.evaluate(el => /너비 조절$/.test(el.getAttribute("aria-label") ?? ""));
    await expect(onHandle ? focused : qty).toBeInViewport({ ratio: 1 });
    assert(await visited.evaluate(seen => {
      if (seen.has(document.activeElement)) return false;
      seen.add(document.activeElement);
      return true;
    }), "Tab으로 수량에 도달할 수 없습니다");
    await page.keyboard.press("Tab");
  }
  await visited.dispose();
  await expect(qty).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("0");
  await page.keyboard.press("Enter");
  await expect(example.getByRole("alert")).toContainText("이전 값 2");
  await expect(example.getByText("발주 합계 36,000원")).toBeInViewport({ ratio: 1 });
  await expect(qty).toBeFocused();
  await page.clock.runFor(100);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("4");
  await expect(example.getByRole("columnheader", { name: /수량/ })).toBeInViewport();
  await expect(page.getByText(/수량 입력값 ‘0’ 대신 이전 값 2/).filter({ visible: true })).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(example.getByText("발주 합계 60,000원")).toBeVisible();

  for (const field of ["수량", "단가"]) {
    if (field === "단가") await page.keyboard.press("Tab");
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("0");
    await page.keyboard.press("Enter");
    await expect(example.getByRole("alert")).toContainText(`${field} 입력값`);
  }
  await page.keyboard.press("Shift+Tab");
  await expect(qty).toBeFocused();
  await expect(page.getByRole("tooltip")).toContainText("수량 입력값 ‘0’ 대신 이전 값 4");
  await expect(qty).toHaveAccessibleDescription(/수량 입력값 ‘0’ 대신 이전 값 4/);
  await expect(example.getByRole("alert")).toContainText("단가 입력값");
  await page.keyboard.press("ArrowDown");
  await expect(qty).toHaveValue("3");
  await page.keyboard.press("Escape");
  await expect(qty).toHaveValue("4");
  await expect(qty).toBeFocused();
  await expect(example.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await expect(example.getByText("발주 합계 60,000원")).toBeInViewport({ ratio: 1 });
}

// KOKO_SITE_ONLY=이름,이름 — 고칠 때 그 시험만 돌린다(비우면 전부)
const ONLY = process.env.KOKO_SITE_ONLY?.split(",").filter(Boolean);
const picked = (name) => !ONLY?.length || ONLY.includes(name);
export async function checkRuntimes(browser, base) {
  const failed = [];
  for (const run of [keyboardOrders, keyboardPurchase, headers, shop, matrix, settings, race, filters, presets]) {
    if (!picked(run.name)) continue;
    const page = await browser.newPage({ colorScheme: "dark", locale: "ko-KR", viewport: { width: 1440, height: 960 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (r) => { if (r.status() >= 400) console.log("HTTP", r.status(), r.url()); });
    try {
      await run(page, base);
      assert.deepEqual(errors, []);
    } catch (error) {
      failed.push(run.name);
      console.error("실패", run.name, page.url(), errors, error);    } finally {
      await page.close();
    }
  }
  assert.deepEqual(failed, []);
}
