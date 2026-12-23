import { expect, it } from "vitest";
import { cachedResult, type RequestRecord } from "../../demo-site/src/examples/_frame/recorder";

it("입금 조건으로 돌아오면 마지막 미입금 요청 대신 캐시된 표의 요청·응답·SQL을 보여 준다", () => {
  const request = { columnFilters: [{ id: "paid", value: "true" }], columnFilterFns: { paid: "equals" } };
  const response = { data: [{ paid: true }], meta: { total_count: 1, debug: { sql: "SELECT paid WHERE paid = true" } } };
  const previous: RequestRecord = {
    seq: 2, state: "ok", startedAt: 0,
    request: { ...request, columnFilters: [{ id: "paid", value: "false" }] },
    response: { data: [{ paid: false }], meta: { total_count: 1 } },
  };
  const cached = cachedResult([previous], { request, response });
  expect(cached?.request).toEqual(request);
  expect(cached?.response).toEqual(response);
  expect(cached?.sql).toBe("SELECT paid WHERE paid = true");
  const first: RequestRecord = { seq: 1, state: "ok", startedAt: 0, request, response };
  const aborted: RequestRecord = { seq: 2, state: "aborted", startedAt: 1, request: previous.request };
  expect(cachedResult([aborted, first], { request, response })?.request).toEqual(request);
  expect(cachedResult([previous], { request: previous.request, response: previous.response })).toBeUndefined();
});

it("무한 스크롤로 이어 받은 요청은 캐시가 아니다", () => {
  const request = { pagination: { pageIndex: 0, pageSize: 30 } };
  const response = { data: [], meta: { total_count: 90 } };
  const next: RequestRecord = { seq: 2, state: "ok", startedAt: 1, request: { pagination: { pageIndex: 1, pageSize: 30 } }, response };
  expect(cachedResult([next], { request, response, infinite: true })).toBeUndefined();
  expect(cachedResult([next], { request, response })?.request).toEqual(request);
});
