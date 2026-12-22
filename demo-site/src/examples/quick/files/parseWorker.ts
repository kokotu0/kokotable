import { parseBatch } from "./parseInput";

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ sheets: await parseBatch(data) });
  } catch (error) {
    self.postMessage({ error: (error as Error).message });
  }
};
