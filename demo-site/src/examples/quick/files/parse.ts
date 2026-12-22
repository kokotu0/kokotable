import type { Sheet } from "./types";
export { convert } from "./parseTypes";

export async function readFiles(files: File[], signal?: AbortSignal): Promise<Sheet[]> {
  signal?.throwIfAborted();
  if (!files.length || files.length > 8 || files.reduce((size, f) => size + f.size, 0) > 8 * 1024 ** 2)
    throw new Error("한 번에 파일 1~8개, 합계 8 MiB까지 선택하세요.");
  const worker = new Worker(new URL("./parseWorker.ts", import.meta.url), { type: "module" });
  const abort = () => worker.dispatchEvent(new Event("error"));
  signal?.addEventListener("abort", abort);
  const timer = setTimeout(abort, 15000);
  try {
    return await new Promise<Sheet[]>((resolve, reject) => {
      worker.onerror = () => reject(signal?.reason ?? new Error("읽기를 중단했습니다. 파일 크기와 형식을 확인하세요."));
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.sheets);
      worker.postMessage(files);
    });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
    worker.terminate();
  }
}
