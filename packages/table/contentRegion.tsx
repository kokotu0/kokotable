'use client';
import { createContext, type ComponentType } from "react";
import type { TableContentProps } from "./content/TableContent";

/**
 * 완성 화면이 본문 자리에 그릴 부품 — 가상 스크롤 화면(`VirtualKokoTable`)만 바꿔 끼운다. 공개하지 않는다.
 * 앱이 본문을 바꾸려면 `components.TableContent` 를 쓴다.
 */
export const ContentRegionContext = createContext<ComponentType<TableContentProps<any>> | null>(null); // eslint-disable-line @typescript-eslint/no-explicit-any
