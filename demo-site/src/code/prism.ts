import { Prism } from "prism-react-renderer";

// Prism 문법 모듈은 전역 Prism에 등록하므로 불러오는 동안만 렌더러의 인스턴스를 연결한다.
const host = globalThis as typeof globalThis & { Prism?: typeof Prism };
const previous = host.Prism;
host.Prism = Prism;

export function restorePrism() {
  if (previous) host.Prism = previous;
  else Reflect.deleteProperty(host, "Prism");
}
