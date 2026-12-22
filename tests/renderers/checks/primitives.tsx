import * as primitives from "#kit/primitives";
import type { ComponentPropsWithRef } from "react";
import { defineRenderer, htmlRenderer, type RendererParts, type RendererPrimitives } from "kokotable/renderers/core";

const complete: RendererPrimitives = primitives satisfies RendererPrimitives;
const { TableBody, ...incomplete } = complete;
// @ts-expect-error 필수 본문 영역은 생략할 수 없다.
incomplete satisfies RendererPrimitives;
({
  ...complete,
  // @ts-expect-error 입력칸은 버튼의 이벤트와 ref를 받을 수 없다.
  Input: (props: ComponentPropsWithRef<"button">) => <button {...props} />,
}) satisfies RendererPrimitives;
void TableBody;

// 기본 부품 12개는 모두 렌더러 부품이다
type Exact<Actual extends never> = Actual;
type Missing = Exact<Exclude<keyof RendererPrimitives, keyof RendererParts>>;
// 구역 부품도 같은 렌더러 객체에서 바꾼다 — 이름과 props 를 타입이 확인한다
const renderer = defineRenderer(htmlRenderer, {
  parts: {
    SingleSelect: ({ label }) => <select aria-label={label} />,
    Spinner: ({ size }) => <span style={{ width: size }}>조회 중</span>,
    // @ts-expect-error 날짜 입력은 정수 값을 받는 임의의 함수로 바꿀 수 없다.
    DateFilterInput: (amount: number) => <span>{amount}</span>,
  },
  // @ts-expect-error 없는 자리 이름은 쓸 수 없다.
  styles: { toolbr: { className: "p-2" } },
});
export type { Missing };
void renderer;
