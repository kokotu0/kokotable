import express, { type Express } from "express";
import type { Kysely } from "kysely";
import { runTableRequest } from "../../src/index.js";
import { limits, tables } from "../demo_shop/tablequery.js";
import { onError } from "../http.js";

// 앱을 만들 때 한 번 부른다
export function connect(app: Express, db: Kysely<any>) {
  app.post("/orders/query", express.json(), async (req, res) => {
    res.json(await runTableRequest(db, tables.orders, req.body, { limits }));
  });
  // 잘못된 요청은 TableQueryError 로 온다. 그 status 와 detail 로 답하는 처리기다
  app.use(onError);
}
