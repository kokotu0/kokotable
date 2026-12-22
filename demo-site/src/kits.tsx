import { useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import * as table from "kokotable/table";
import { VirtualKokoTable } from "kokotable/table/virtual";
import type { Renderer as KitRenderer } from "kokotable/renderers/core";
import { useDemoSettings, type Renderer } from "./siteMode";
import "./shop.css";

interface KitModule {
  renderer: KitRenderer;
  Button: import("kokotable/renderers/core").RendererPrimitives["Button"];
  Theme?: ComponentType<{ dark: boolean; children: ReactNode }>;
}
const kits = import.meta.glob<KitModule>("./kits/*.tsx", { eager: true });
const kitOf = (name: Renderer) => kits[`./kits/${name}.tsx`]!;

/** 표 화면(한 벌)과 고른 키트의 렌더러 · 버튼. 렌더러를 콕 집으면 그 렌더러로 감싸서 그려야 한다(KitRenderer) */
export function useKit(renderer?: Renderer) {
  const settings = useDemoSettings();
  return { ...table, VirtualKokoTable, ...kitOf(renderer ?? settings.renderer) };
}

/** 데모 설정과 다른 키트로 그릴 때 그 키트의 렌더러로 감싼다 */
export function KitRenderer({ renderer, children }: { renderer?: Renderer; children: ReactNode }) {
  return renderer ? <table.KokoProvider renderer={kitOf(renderer).renderer}>{children}</table.KokoProvider> : children;
}

export function useMediaQuery(query: string) {
  return useSyncExternalStore(listener => {
    const media = window.matchMedia(query);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, () => window.matchMedia(query).matches, () => false);
}

export function KitTheme({ children, deviceDark }: { children: ReactNode; deviceDark?: boolean }) {
  const { theme, renderer } = useDemoSettings();
  const dark = useMediaQuery("(prefers-color-scheme: dark)");
  // 렌더러 전환 때 설정 창이나 검색 상태가 다시 마운트되지 않게 테마 경계를 유지한다.
  return Object.values(kits).reduceRight<ReactNode>((content, { Theme }) =>
    Theme ? <Theme dark={theme === "dark" || (theme === "system" && (deviceDark ?? dark))}>{content}</Theme> : content,
    <table.KokoProvider renderer={kitOf(renderer).renderer}>{children}</table.KokoProvider>);
}
