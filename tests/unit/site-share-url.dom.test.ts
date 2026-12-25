import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

// siteMode 는 불러올 때 주소를 읽는다 — 시험마다 주소를 정하고 새로 불러온다
async function load(url: string) {
  history.replaceState(null, "", url);
  vi.resetModules();
  return import("../../demo-site/src/siteMode");
}

describe("데모 설정 링크", () => {
  const previous = location.href;
  afterEach(() => {
    history.replaceState(null, "", previous);
    delete document.documentElement.dataset.theme;
    // 고른 설정은 localStorage 에 남는다 — 시험끼리 섞이지 않게 지운다
    try { globalThis.localStorage?.clear?.(); } catch { /* 저장소가 없는 실행 환경 */ }
  });

  it.each(["tailwind", "mantine"])("%s 화면과 Java 서버를 공유한다", async renderer => {
    const site = await load("/?renderer=" + renderer + "&backend=java");
    const params = new URL(site.demoShareUrl()).searchParams;
    expect(params.get("renderer")).toBe(renderer);
    expect(params.get("backend")).toBe("java");
    expect(site.DEMO_APIS.java).toBe("http://127.0.0.1:8768");
  });

  it("없는 서버의 옛 주소는 있는 서버로 열고 그 설정만 주소에서 뺀다", async () => {
    vi.stubEnv("VITE_DEMO_JAVA_API", "");
    try {
      const site = await load("/?backend=java&x=keep");
      expect(site.DEMO_API).toBe(site.DEMO_APIS.python);
      expect(location.search).toBe("?x=keep");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("촘촘한 행과 줄무늬 끔을 공유하고 기본값 복원 시 주소에서 뺀다", async () => {
    const site = await load("/?demoDensity=compact&demoStriped=0");
    expect(new URL(site.demoShareUrl()).search).toBe("?demoDensity=compact&demoStriped=0");
    site.resetDemoSettings();
    expect(location.search).toBe("");
    const original = await load("/?demoDensity=comfortable&demoStriped=1");
    expect(new URL(original.demoShareUrl()).search).toBe("?demoDensity=comfortable&demoStriped=1");
  });

  it("덱에 저장한 밀도와 여백 대신 키트 기본값을 선택하면 공유 링크를 다시 열어도 유지한다", async () => {
    vi.doMock("../../demo-site/src/values.json", () => ({
      default: { renderer: "mui", table: { density: "compact", spacing: "wide", striped: null } },
    }));
    try {
      const site = await load("/");
      const initial = renderHook(site.useDemoSettings);
      expect(initial.result.current).toMatchObject({ density: "compact", spacing: "wide" });
      initial.unmount();
      site.updateDemoSettings({ density: undefined, spacing: undefined });
      const link = new URL(site.demoShareUrl());
      expect(link.search).toBe("?demoDensity=kit&demoSpacing=kit");
      expect(location.search).toBe(link.search);
      const reopened = await load(link.href);
      const { result } = renderHook(reopened.useDemoSettings);
      // 키트 기본은 그 키트에 가장 가까운 단계로 보인다(MUI 는 넉넉), 여백은 고르지 않은 채
      expect(result.current).toMatchObject({ density: "spacious", spacing: undefined });
    } finally {
      vi.doUnmock("../../demo-site/src/values.json");
    }
  });

  it("공통 설정과 문서 위치만 담고 다른 쿼리는 버린다", async () => {
    const site = await load("/?keep=1&orders_tp=2&q=ORD-1&renderer=shadcn&demoTheme=dark&demoDensity=spacious&mode=client#/docs/examples/basic#example-quick-basic");
    const link = new URL(site.demoShareUrl());
    expect([...link.searchParams].sort()).toEqual([
      ["demoDensity", "spacious"], ["demoTheme", "dark"], ["mode", "client"], ["renderer", "shadcn"],
    ]);
    expect(link.hash).toBe("#/docs/examples/basic#example-quick-basic");
    expect(location.search).toContain("keep=1");
  });

  it("필터 적용과 더 보기 개수는 모드 전환과 모양 복원 뒤에도 유지한다", async () => {
    const site = await load("/?demoSearch=button&demoBatch=10&demoStriped=1&orders=secret#/docs/guides/aggregation");
    site.setSiteMode("client");
    site.resetDemoSettings();
    expect(new URL(site.demoShareUrl()).search).toBe("?mode=client&demoSearch=button&demoBatch=10");
    site.setSiteMode("server");
    site.updateDemoSettings({ batchSize: 20 });
    expect(new URL(site.demoShareUrl()).search).toBe("?demoSearch=button&demoBatch=20");
    site.updateDemoSettings({ searchMode: "auto", batchSize: "page" });
    expect(new URL(site.demoShareUrl()).search).toBe("");
    expect(location.search).toBe("?orders=secret");
  });

  it("예전 주소와 잘못된 설정은 자동 적용과 예제 기본 개수를 쓴다", async () => {
    const site = await load("/?demoSearch=now&demoBatch=-1");
    expect(new URL(site.demoShareUrl()).search).toBe("");
  });

  it("문서 앵커는 다시 인코딩하고 랜딩의 이름표만 남긴다", async () => {
    let site = await load("/#/docs/guides/filters#%ED%95%84%ED%84%B0");
    expect(new URL(site.demoShareUrl()).hash).toBe("#/docs/guides/filters#%ED%95%84%ED%84%B0");
    site = await load("/#/docs");
    expect(new URL(site.demoShareUrl()).hash).toBe("#/docs/README");
    site = await load("/#/docs/");
    expect(new URL(site.demoShareUrl()).hash).toBe("");
    site = await load("/#demo");
    expect(new URL(site.demoShareUrl()).hash).toBe("#demo");
    site = await load("/#search=ORD-1&x=1");
    expect(new URL(site.demoShareUrl()).hash).toBe("");
  });

  it("명시한 테마는 주소와 data-theme 에 남고 기본값 복원은 표 모양만 되돌린다", async () => {
    const site = await load("/?demoTheme=light&demoStriped=1&demoSpacing=wide&renderer=shadcn#/docs/README");
    expect(document.documentElement.dataset.theme).toBe("light");
    site.resetDemoSettings();
    expect([...new URLSearchParams(location.search)].sort()).toEqual([["demoTheme", "light"], ["renderer", "shadcn"]]);
    site.updateDemoSettings({ theme: "system" });
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(location.search).toBe("?renderer=shadcn");
    expect(new URL(site.demoShareUrl()).search).toBe("?renderer=shadcn");
  });
});
