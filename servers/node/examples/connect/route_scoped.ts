import express, { type Express } from "express";
import { type Kysely, sql } from "kysely";
import { runTableRequest } from "../../src/index.js";
import { limits, tables } from "../demo_shop/tablequery.js";
import { onError } from "../http.js";

// 앱을 만들 때 한 번 부른다
export function connect(app: Express, db: Kysely<any>) {
  app.post("/orders/query", express.json(), async (req, res) => {
    // 머리글은 누구나 적어 보낼 수 있다. 앱에서는 로그인한 사용자에게서 고객 번호를 얻는다
    const customer = Number(req.get("X-Customer"));
    if (!customer) return void res.status(401).json({ detail: "로그인이 필요합니다" });
    res.json(await runTableRequest(db, tables.orders, req.body, {
      limits,
      // 이 사람이 볼 수 있는 행의 조건. 행 · 건수 · 그룹 · 집계에 모두 걸린다
      where: (col) => sql`${col("customer_idx")} = ${customer}`,
    }));
  });
  // 잘못된 요청은 TableQueryError 로 온다. 그 status 와 detail 로 답하는 처리기다
  app.use(onError);
}
