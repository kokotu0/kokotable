import type { Server } from "node:http";
import type { ErrorRequestHandler, Express } from "express";
import { TableQueryError } from "../src/index.js";

export const onError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof TableQueryError) {
    res.status(error.status).json({ detail: error.detail });
    return;
  }
  if ((error as { type?: string }).type === "entity.parse.failed") {
    res.status(400).json({ detail: "본문이 JSON 이 아니다" });
    return;
  }
  console.error(error);
  res.status(500).json({ detail: "서버 오류" });
};

export function listen(app: Express, port: number): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, "127.0.0.1", (error?: Error) => (error ? reject(error) : resolve(server)));
  });
}
