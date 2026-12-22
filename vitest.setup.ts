import { afterEach } from "vitest";
import { setImmediate as yieldToIo } from "node:timers";

// 동기로만 도는 시험(fireEvent · 큰 달력 그리기)이 한 파일에 60초 넘게 이어지면 일꾼의 이벤트 루프가 마이크로태스크만 돌아
// 메인 프로세스의 답(IPC)을 읽지 못하고, 파일이 끝난 뒤 vitest 의 RPC 60초 타이머가 먼저 울려 시험이 다 통과해도
// `Timeout calling "onTaskUpdate"` 로 1 을 내며 끝난다. 시험마다 한 번 I/O 단계로 넘겨 그 답을 읽게 한다.
// 가짜 타이머를 쓰는 시험이 전역 setImmediate 를 바꿔도 이것은 node:timers 의 원래 함수라 멈추지 않는다.
afterEach(() => new Promise<void>((resolve) => yieldToIo(resolve)));

// jsdom에는 미디어 질의·크기 관찰·포인터 캡처가 없다.
if (typeof window !== "undefined") {
  window.PointerEvent ??= MouseEvent as typeof PointerEvent;
  window.matchMedia ??= (media) => Object.assign(new EventTarget(), {
    media, matches: false, onchange: null, addListener() {}, removeListener() {},
  });
  window.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  HTMLElement.prototype.hasPointerCapture ??= () => false;
  HTMLElement.prototype.setPointerCapture ??= () => {};
  HTMLElement.prototype.releasePointerCapture ??= () => {};
  HTMLElement.prototype.scrollIntoView ??= () => {};
}
