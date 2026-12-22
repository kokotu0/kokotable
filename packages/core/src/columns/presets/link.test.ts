import { describe, expect, it } from "vitest";
import { buildColumns } from "../ColumnBuilder";
import { createColumnHelper } from "../helper";
import { safeLinkHref } from "../../index";
import { linkOf } from "../../engine";

describe("safeLinkHref — 링크 셀 주소 검사", () => {
  it("앱 안 경로(/ 하나로 시작)와 ?…·#… 상대 주소는 통과한다", () => {
    expect(safeLinkHref("/customer/2")).toBe("/customer/2");
    expect(safeLinkHref("/a/b?x=1#y")).toBe("/a/b?x=1#y");
    expect(safeLinkHref("?page=2")).toBe("?page=2");
    expect(safeLinkHref("#customer-2")).toBe("#customer-2");
    expect(safeLinkHref("/%2F%2Fevil.test")).toBe("/%2F%2Fevil.test");
  });

  it("스크립트·데이터 스킴, 다른 호스트로 가는 주소, 상대 경로는 거부한다", () => {
    for (const href of [
      "javascript:alert(document.domain)",
      "JaVaScRiPt:alert(1)",
      "java\tscript:alert(1)",
      " \u0001javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "//evil.test",
      "/\\evil.test",
      "\\\\evil.test",
      "/\t/evil.test",
      "  //evil.test",
      "https://evil.test",
      "mailto:a@b.c",
      "customer/2",
      "",
      "   ",
    ]) {
      expect(safeLinkHref(href), href).toBeUndefined();
    }
    expect(safeLinkHref(undefined)).toBeUndefined();
    expect(safeLinkHref(123)).toBeUndefined();
    expect(safeLinkHref({ toString: () => "/x" })).toBeUndefined();
  });

  it("allowExternal 이면 http(s) 만 더 받는다 — 그래도 javascript:·data: 는 안 된다", () => {
    expect(safeLinkHref("https://example.com/a", { allowExternal: true })).toBe("https://example.com/a");
    expect(safeLinkHref("HTTP://example.com", { allowExternal: true })).toBe("HTTP://example.com");
    expect(safeLinkHref("javascript:alert(1)", { allowExternal: true })).toBeUndefined();
    expect(safeLinkHref("data:text/html,x", { allowExternal: true })).toBeUndefined();
    expect(safeLinkHref("ftp://example.com", { allowExternal: true })).toBeUndefined();
    expect(safeLinkHref("//evil.test", { allowExternal: true })).toBeUndefined();
  });

  it("브라우저처럼 탭·줄바꿈·앞뒤 공백을 지운 값을 돌려준다", () => {
    expect(safeLinkHref("  /a\n/b\t ")).toBe("/a/b");
  });
});

describe("cell.link({ external })", () => {
  it("external 을 주면 meta.link.external 이 켜지고, 기본은 꺼져 있다", () => {
    const h = createColumnHelper<{ name: string; site: string }>();
    const [internal, external] = buildColumns([
      h.text({ key: "name", header: "이름", cell: { link: { to: (p) => `/x/${String(p.value)}` } } }),
      h.text({ key: "site", header: "사이트", cell: { link: { to: (p) => String(p.value), external: true } } }),
    ]);
    expect(linkOf(internal)?.external).toBeUndefined();
    expect(linkOf(external)?.external).toBe(true);
  });
});
