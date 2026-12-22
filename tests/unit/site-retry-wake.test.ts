// 데모 조회 함수의 깨우기 재시도 — 표는 재시도하지 않으므로 잠든 데모 서버를 이것이 깨운다
import { expect, it } from "vitest";
import { DemoHttpError, DemoUnreachableError, retryWake } from "../../demo-site/src/examples/_frame/api";

it("닿지 않음 · 5xx 는 두 번까지 다시 보내고, 4xx 는 바로 던진다", async () => {
  const signal = new AbortController().signal;
  let calls = 0;
  await expect(retryWake(async () => { calls++; if (calls < 3) throw new DemoUnreachableError("x"); return "ok"; }, signal, 0)).resolves.toBe("ok");
  expect(calls).toBe(3);

  calls = 0;
  await expect(retryWake(async () => { calls++; throw new DemoHttpError(503, ""); }, signal, 0)).rejects.toThrow("HTTP 503");
  expect(calls).toBe(3);

  calls = 0;
  await expect(retryWake(async () => { calls++; throw new DemoHttpError(400, "bad"); }, signal, 0)).rejects.toThrow("HTTP 400");
  expect(calls).toBe(1);
});

it("기다리는 중에 끊으면 다시 보내지 않는다", async () => {
  const controller = new AbortController();
  let calls = 0;
  const run = retryWake(async () => { calls++; throw new DemoUnreachableError("x"); }, controller.signal, 60_000);
  await Promise.resolve();
  controller.abort();
  await expect(run).rejects.toMatchObject({ name: "AbortError" });
  expect(calls).toBe(1);
});
