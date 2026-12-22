import type { ReactNode } from "react";

/**
 * 메뉴 항목 하나 — 데이터다. 컬럼 메뉴·행 컨텍스트 메뉴가 같은 모양을 쓴다.
 * `divider: true` 면 항목이 아니라 구분선이다 (연속·앞뒤 구분선은 그릴 때 합쳐진다).
 *
 * 레지스트리(`MenuItemDef`)가 해석된 결과가 이 모양이다 — `columnMenuItems`/`rowMenuItems` prop 은
 * 이 배열(`defaultItems`)을 받아 마지막으로 손본다.
 */
export interface MenuItemSpec<Ctx> {
  /** 메뉴 항목을 구분하는 키. */
  key: string;
  /** 항목의 표시 내용 또는 문맥별 표시 함수. */
  label?: ReactNode | ((ctx: Ctx) => ReactNode);
  /** 이름 옆에 표시할 아이콘. */
  icon?: ReactNode;
  /** 메뉴 문맥을 받아 항목을 실행한다. */
  onClick?: (ctx: Ctx) => void;
  /** 항목의 비활성 여부 또는 이를 계산하는 함수. */
  disabled?: boolean | ((ctx: Ctx) => boolean);
  /** 항목을 숨길지 여부 또는 이를 계산하는 함수. */
  hidden?: boolean | ((ctx: Ctx) => boolean);
  /** 항목 대신 구분선을 표시할지 여부. */
  divider?: boolean;
}
