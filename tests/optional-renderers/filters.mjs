// 설치된 배포본의 실제 입력기를 거쳐 화면에 남은 주문번호 전체를 비교한다.
export async function checkFilters(page, expect) {
  const role = (scope, kind, name) => scope.getByRole(kind, { name, exact: true });
  const field = id => page.locator(`[data-filter-field="${id}"]`);
  const button = name => role(page, "button", name);
  const ids = page.getByRole("cell", { name: /^ORD-/ });
  const results = (...keys) => expect(ids).toHaveText(keys.map(key => "ORD-" + key));
  const start = async (example, id) => {
    await role(page.getByRole("navigation"), "button", example).click();
    await expect(field(id)).toBeVisible();
    await results("A", "B", "C");
  };
  const type = async (input, value) => {
    await input.fill(value);
    await input.press("Tab");
  };
  const pick = async (name, option) => {
    await role(page, "combobox", name).press("Enter");
    await role(page, "option", option).click();
  };

  await start("text", "name");
  const name = role(field("name"), "textbox", "이름");
  await name.fill("이");
  await results("A", "C");
  await name.fill("없는 고객");
  await results();
  await name.clear();
  await results("A", "B", "C");

  await start("number", "amount");
  await type(field("amount").getByRole("textbox"), "200");
  await results("B");

  await start("range", "amount");
  const bounds = field("amount").getByRole("textbox");
  await expect(bounds).toHaveCount(2);
  await type(bounds.first(), "200");
  await results("B", "C");
  await type(bounds.last(), "250");
  await results("B");

  await start("date", "ordered");
  await type(field("ordered").getByRole("textbox"), "2025-01-02");
  await results("B");

  // 하루의 마지막 초까지 포함하고 다음 날 자정은 제외한다.
  await start("datetime", "shipped");
  await type(field("shipped").getByRole("textbox"), "2025-01-01");
  await results("A", "B");

  await start("boolean", "paid");
  await pick("입금", "참");
  await results("A", "C");
  await pick("입금", "거짓");
  await results("B");

  await start("select", "city");
  await pick("도시", "부산");
  await results("C");

  await start("multiSelect", "district");
  await role(field("district"), "button", "구").press("Enter");
  await role(page, "option", "종로").click();
  await results("B");
  await role(page, "option", "동래").click();
  await results("B", "C");
  await page.keyboard.press("Escape");
  await expect(role(field("district"), "button", "구")).toBeFocused();

  await start("cascade", "city");
  await pick("도시", "서울");
  await results("A", "B");
  await role(field("district"), "button", "구").click();
  await expect(role(page, "option", "종로")).toBeVisible();
  await expect(role(page, "option", "동래")).toHaveCount(0);
  await role(page, "option", "종로").click();
  await page.keyboard.press("Escape");
  await expect(role(field("district"), "button", "구")).toBeFocused();
  await results("B");
  await pick("도시", "부산");
  await results("C");

  await start("relation", "items");
  await button("품목 조건 편집").click();
  await button("조건 묶음 추가").click();
  await role(page.getByTestId("relation-filter-editor"), "textbox", "조건 값").fill("공책");
  await button("완료").click();
  await results("C");

  await start("linear", "items");
  await button("구성 조건 편집").click();
  await button("항목 추가").click();
  await button("상품").click();
  await page.getByPlaceholder("상품", { exact: true }).fill("색연필");
  await role(page, "option", "[P11] 색연필").click();
  await role(page, "textbox", "수량").fill("2");
  await button("완료").click();
  await results("B");

  await start("custom", "name");
  const suffix = role(field("name"), "textbox", "이름 끝 글자");
  await suffix.fill("이");
  await results();
  await suffix.fill("봄");
  await results("C");

  // 브라우저의 오늘을 고정해 월 경계와 실행 환경의 시간대에 영향을 받지 않는다.
  await page.clock.setFixedTime(new Date("2025-02-15T12:00:00Z"));
  try {
    await start("period", "ordered");
    await field("ordered").getByRole("combobox").press("ArrowDown");
    await role(page, "option", "지난 달").click();
    await results("A", "B");
  } finally {
    await page.clock.setSystemTime(new Date());
  }
}
