import type { ReactNode } from "react";
import type { RegistryPatch } from "../../../core/src/registry";

/**
 * 확장점 공통 레지스트리 (설계 문서 4절) — 구현은 core 에 있다(집계·export 포맷터는 core 가 소비하므로).
 * 화면 키트는 같은 것을 re-export 한다: `createRegistry` · `Registry` · `RegistryPatch` · `applyPatch` · `isRegistry` · `toRegistry`.
 */
export {
  createRegistry,
  applyPatch,
  isRegistry,
  toRegistry,
  type Registry,
  type RegistryPatch,
} from "../../../core/src/registry";

// ── 메뉴 항목 (설계 문서 3절) ──

/** 메뉴 항목 하나의 정의 — 열 머리·행 메뉴 레지스트리에 넣는다. 라벨·아이콘·노출 조건(`when`)·실행(`run`)을 담는다. */
export interface MenuItemDef<Ctx> {
  /** 레지스트리에서 항목을 구분하는 ID. */
  id: string;
  /** 항목의 표시 문자열 또는 문맥별 표시 함수. */
  label: string | ((ctx: Ctx) => string);
  /** 항목의 아이콘 또는 문맥별 아이콘 함수. */
  icon?: ReactNode | ((ctx: Ctx) => ReactNode);
  /** 노출 조건 — 거짓이면 항목이 빠진다 */
  when?: (ctx: Ctx) => boolean;
  /** 문맥을 받아 메뉴 작업을 실행한다. */
  run: (ctx: Ctx) => void;
  /** 문맥에 따라 항목 비활성 여부를 결정한다. */
  disabled?: (ctx: Ctx) => boolean;
  /** 같은 group 끼리 묶이고 group 사이에 구분선 */
  group?: string;
  /** 숫자 작을수록 앞. 미지정이면 레지스트리 위치(바로 앞 `order` 항목 뒤)를 지킨다 */
  order?: number;
  /** 이 항목 앞에 구분선 */
  divider?: boolean;
  /**
   * 하나의 정의가 여러 항목으로 펼쳐질 때 (예: "N단계까지 펼치기" 를 단계마다).
   * 있으면 이 정의 자리에 돌려준 항목들이 들어가고 자신의 `run` 은 쓰이지 않는다.
   */
  items?: (ctx: Ctx) => Array<MenuItemDef<Ctx>>;
}

/** 메뉴 레지스트리를 바꾸는 명세 — 메뉴 항목에 대한 `RegistryPatch`(add · remove · replace · order)다. */
export type MenuPatch<Ctx> = RegistryPatch<MenuItemDef<Ctx>>;

