/**
 * 링크 슬라이스 `LinkMeta { link }` — 쓰는 길은 셀 정의의 `setCell({ link })` 하나다.
 * 읽는 곳: mui `content/cellValue.tsx`(`link` 슬롯이 감싼다 → `TableContent` 가 클릭을 `onNavigate` 로 잇는다).
 */
import type { ColumnMetaSource } from "../read";

/** 링크 칸의 선언 — 행에서 앱 안 경로를 만드는 `to` 와 외부 URL 허용 여부 `external`. `setCell({ link })` 로 쓴다 */
export interface LinkSpec {
  /**
   * 링크 대상 — "/" 로 시작하는 앱 안 절대 경로(또는 `?…`·`#…`)를 반환해야 한다.
   * 렌더러는 `safeLinkHref` 로 검사해 통과하지 못하면 링크 없이 글자만 그린다 (`javascript:`·`//host` 등).
   */
  to: (props: unknown) => string;
  /** `http:`/`https:` 절대 URL 도 허용한다 (기본 false). 행 값으로 외부 주소를 만들 때만 켠다 */
  external?: boolean;
}

/** 열 meta 의 링크 슬라이스 — 링크 선언(`link`)을 담는다. 읽기는 `linkOf`. */
export interface LinkMeta {
  /** 링크 컬럼 — `to` 는 "/" 로 시작하는 절대 경로를 반환해야 한다 */
  link?: LinkSpec;
}

/** 링크 선언 읽기 — 없으면 `undefined` */
export function linkOf(column: ColumnMetaSource): LinkSpec | undefined {
  return (column?.meta as LinkMeta | undefined)?.link;
}

/** `safeLinkHref` 의 옵션 — `allowExternal` 을 켜면 `http:` · `https:` 절대 URL 도 통과시킨다. */
export interface SafeLinkHrefOptions {
  /** `http:`/`https:` 절대 URL 도 허용한다 (기본 false — 앱 안 경로만) */
  allowExternal?: boolean;
}

/** URL 파서가 어디서든 지우는 문자 — `java\tscript:` · `/\t/evil` 같은 우회를 막으려면 먼저 똑같이 지운다 */
const URL_REMOVED_CHARS = /[\t\n\r]/g;
/** URL 파서가 앞뒤에서 잘라 내는 C0 제어 문자·공백 */
const URL_TRIMMED_EDGES = /^[\u0000- ]+|[\u0000- ]+$/g;

/**
 * 링크 셀 href 검사 — 행 값(서버 데이터)으로 만든 주소가 스크립트 실행·외부 이동이 되지 않게 한다.
 *
 * - 허용: `/` 하나로 시작하는 앱 안 경로(`/item/1`), `?…`·`#…` 상대 주소.
 *   `//host`·`/\host` 는 다른 호스트로 가는 주소(protocol-relative)라 거부한다.
 * - `allowExternal` 이면 `http:`/`https:` 절대 URL 도 허용한다.
 * - 그 밖(`javascript:`·`data:`·`vbscript:`·`mailto:`·상대 경로 `item/1` 등)은 거부한다.
 *
 * 브라우저 URL 파서처럼 탭·줄바꿈과 앞뒤 제어 문자를 먼저 지운 값을 검사하고 **그 값을 돌려준다.**
 * 거부하면 `undefined`.
 *
 * @param href - 안전한 프로토콜인지 검사할 링크 주소.
 */
export function safeLinkHref(href: unknown, options: SafeLinkHrefOptions = {}): string | undefined {
  if (typeof href !== "string") return undefined;
  const text = href.replace(URL_REMOVED_CHARS, "").replace(URL_TRIMMED_EDGES, "");
  if (text === "") return undefined;
  const first = text[0];
  if (first === "/") {
    const second = text[1];
    return second === "/" || second === "\\" ? undefined : text;
  }
  if (first === "?" || first === "#") return text;
  if (!options.allowExternal) return undefined;
  try {
    const protocol = new URL(text).protocol;
    return protocol === "http:" || protocol === "https:" ? text : undefined;
  } catch {
    return undefined;
  }
}
