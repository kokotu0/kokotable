import { AsyncLocalStorage } from "node:async_hooks";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { parseArgs, promisify } from "node:util";
import { gzip } from "node:zlib";
import Database from "better-sqlite3";
import express from "express";
import { Kysely, type SqlBool, SqliteDialect, sql } from "kysely";
import manifest from "../../../../package.json" with { type: "json" };
import practice from "../../../../scripts/real-data/tables.json" with { type: "json" };
import { DIALECTS, escapeLike } from "../../src/dialect.js";
import { defineTable, PAGE_SIZE_ALL, registerSqliteFunctions, runPivot, runTableRequest, type KokoTableOptions, TableQueryError } from "../../src/index.js";
import { fromDb } from "../../src/serialize.js";
import { tableFieldSql } from "../../src/query/scope.js";
import { models, type ShopColumn } from "./models.js";
import { limits, tables } from "./tablequery.js";
import { listen, onError } from "../http.js";

const compress = promisify(gzip);
const cacheControl = "public, max-age=3600";
const mermaidTypes = { integer: "int", number: "float", text: "string", enum: "string", boolean: "bool", datetime: "datetime", date: "date" };

async function schemaPayload(db: Kysely<any>) {
  const counts: Record<string, number> = {};
  const samples: Record<string, unknown[]> = {};
  const edges: string[] = [];
  const entities: string[] = [];
  for (const name of Object.keys(models) as (keyof typeof models)[]) {
    const table = tables[name];
    const columns: [string, ShopColumn][] = Object.entries(models[name]);
    const count = await db.selectFrom(name).select(sql<number>`count(*)`.as("n")).executeTakeFirstOrThrow();
    counts[name] = count.n;
    const fields = columns.map(([key]) => tableFieldSql(table, "t", key, DIALECTS.sqlite).as(key));
    const rows = await db.selectFrom(`${name} as t`).select(fields).orderBy("t.idx").limit(5).execute();
    samples[name] = rows.map((row) => Object.fromEntries(columns.map(([key, col]) => [key, fromDb(col.type, row[key])])));
    entities.push(`    ${name} {`);
    for (const [key, col] of columns) {
      if (col.references) edges.push(`    ${col.references} ||--o{ ${name} : "${key}"`);
      let kind = "";
      if (key === table.primaryKey) kind = " PK";
      else if (col.references) kind = " FK";
      else if (col.unique) kind = " UK";
      entities.push(`        ${mermaidTypes[col.type]} ${key}${kind}${col.nullable ? ' "nullable"' : ""}`);
    }
    entities.push("    }");
  }
  return {
    modelsSource: readFileSync(new URL("./models.ts", import.meta.url), "utf8"),
    tableQuerySource: readFileSync(new URL("./tablequery.ts", import.meta.url), "utf8"),
    erDiagram: ["erDiagram", ...edges, ...entities].join("\n"),
    counts,
    samples,
  };
}

async function allRows(db: Kysely<any>, table: KokoTableOptions) {
  const { data } = await runTableRequest(db, table, { pagination: { pageSize: PAGE_SIZE_ALL } }, { limits });
  const raw = Buffer.from(JSON.stringify(data));
  return { raw, packed: await compress(raw) };
}

export async function openDemoShop(file: string) {
  const capture = new AsyncLocalStorage<string[]>();
  const database = registerSqliteFunctions(new Database(file, {
    readonly: true,
    fileMustExist: true,
    verbose(statement) {
      if (typeof statement === "string") capture.getStore()?.push(statement);
    },
  }));
  const db = new Kysely<any>({ dialect: new SqliteDialect({ database }) });
  const schema = await schemaPayload(db).catch(async (error) => {
    await db.destroy();
    throw error;
  });
  const app = express();
  app.use((req, res, next) => {
    const origin = req.get("Origin");
    res.vary("Origin");
    if (origin && /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(origin)) {
      res.set("Access-Control-Allow-Origin", origin);
      res.set("Access-Control-Allow-Methods", "GET, POST");
      res.set("Access-Control-Allow-Headers", "Content-Type");
    }
    if (req.method === "OPTIONS") res.sendStatus(204);
    else next();
  });
  app.use(express.json({ limit: "1mb" }));
  app.get("/health", (_req, res) => res.json({ ok: true, contractVersion: manifest.koko.contractVersion }));
  app.get("/schema", (_req, res) => res.json(schema));

  const practiceByName = new Map(Object.entries(practice).map(([name, fields]) => {
    const columns: Record<string, ShopColumn> = {};
    for (const [field, type] of Object.entries(fields)) {
      if (type !== "integer" && type !== "number" && type !== "text" && type !== "boolean" && type !== "date") throw new Error(`지원하지 않는 열: ${name}.${field}`);
      columns[field] = { type };
    }
    return [name, defineTable({ name, columns })] as const;
  }));
  for (const [name, relation, child, key] of [
    ["seoul", "estate", "complexes", "complex"],
    ["complexes", "transactions", "seoul", "complex"],
    ["performers", "tracks", "artist_tracks", "artistId"],
    ["hits", "entries", "spotify", "song"],
    ["weekly_hits", "entries", "gaon", "song"],
  ] as const) {
    const table = practiceByName.get(child)!;
    practiceByName.set(name, defineTable({
      name, columns: practiceByName.get(name)!.columns,
      relations: {
        [relation]: {
          kind: "oneToMany", filterOnly: true, table, localKey: key, remoteKey: key,
          columns: Object.keys(table.columns),
        },
      },
    }));
  }
  const practiceTables = [...practiceByName.values()].filter(table => table.name !== "artist_tracks");
  for (const table of [tables.orders, ...practiceTables]) {
    app.post(`/${table.name}/pivot`, async (req, res) => {
      res.json(await runPivot(db, table, req.body, { limits }));
    });
  }

  for (const table of [...Object.values(tables), ...practiceTables]) {
    app.post(`/${table.name}/query`, async (req, res) => {
      const started = performance.now();
      const statements: string[] = [];
      const response = await capture.run(statements, () => runTableRequest(db, table, req.body, { limits }));
      if (statements.length) {
        const ms = Math.round((performance.now() - started) * 10) / 10;
        const debug = { sql: `${statements.join(";\n\n")};`, statements: statements.length, ms };
        res.json({ ...response, meta: { ...response.meta, debug } });
      } else res.json(response);
    });

    if (Object.hasOwn(practice, table.name)) continue;
    let cached: ReturnType<typeof allRows> | undefined;
    app.get(`/${table.name}/all`, async (req, res) => {
      cached ??= allRows(db, table).catch((error) => {
        cached = undefined;
        throw error;
      });
      const { raw, packed } = await cached;
      const useGzip = req.acceptsEncodings("gzip", "identity") === "gzip";
      res.type("application/json").set("Cache-Control", cacheControl).vary("Accept-Encoding");
      if (useGzip) res.set("Content-Encoding", "gzip");
      res.send(useGzip ? packed : raw);
    });
  }

  for (const [route, table, column] of [["regions", "customers", "region"], ["categories", "products", "category"]] as const) {
    app.get(`/lookups/${route}`, async (_req, res) => {
      const rows = await db.selectFrom(table).select(column).distinct().orderBy(column).execute();
      res.set("Cache-Control", cacheControl).json(rows.map((row) => row[column]));
    });
  }
  app.get("/lookups/products", async (req, res) => {
    const { category } = req.query;
    let query = db.selectFrom("products").select(["idx", "name", "category"]).orderBy("name").orderBy("idx");
    if (typeof category === "string" && category) query = query.where("category", "=", category);
    res.set("Cache-Control", cacheControl).json(await query.execute());
  });
  app.get("/lookups/customers", async (req, res) => {
    const { q, region, limit = "2000" } = req.query;
    if (typeof limit !== "string" || !/^\d+$/.test(limit) || Number(limit) < 1 || Number(limit) > 2000) {
      throw new TableQueryError(422, "limit 은 1 이상 2000 이하의 정수여야 한다");
    }
    let query = db.selectFrom("customers").select(["idx", "name", "grade", "region", "city"]).orderBy("name").orderBy("idx");
    if (typeof region === "string" && region) query = query.where("region", "=", region);
    if (typeof q === "string" && q) query = query.where(sql<SqlBool>`name LIKE ${`%${escapeLike(q)}%`} ESCAPE '\\'`);
    res.set("Cache-Control", cacheControl).json(await query.limit(Number(limit)).execute());
  });
  app.use(onError);
  return { app, db };
}

export async function main() {
  const { values } = parseArgs({ options: { db: { type: "string" }, port: { type: "string", default: "8766" } } });
  if (!values.db) throw new Error("사용법: npx tsx examples/demo-shop.ts --db PATH --port 8766");
  const { app, db } = await openDemoShop(values.db);
  try {
    const server = await listen(app, Number(values.port));
    const { address, port } = server.address() as AddressInfo;
    console.log(`koko-table demo shop (Node) ready: http://${address}:${port}`);
    const stop = () => server.close();
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    await once(server, "close");
  } finally {
    await db.destroy();
  }
}
