import request from "supertest";
import { createApp } from "../src/app";
import { Config, loadConfig } from "../src/config";
import { createPool } from "../src/db";
import { NbpClient, NbpQuote, NbpTable } from "../src/nbp";

export const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgresql://kantor:kantor@localhost:5432/kantor_test";

export const config: Config = loadConfig({
  DATABASE_URL: TEST_DB, JWT_SECRET: "x".repeat(40), BCRYPT_COST: "4", RATE_LIMIT_ENABLED: "false", RATES_CACHE_TTL_SECONDS: "600",
} as any);

export function tableC(effectiveDate = "2026-11-16", tableNo = "222/C/NBP/2026", eur = { bid: "4.3623", ask: "4.4505" }): NbpTable {
  return {
    tableNo, effectiveDate,
    rates: [
      { code: "USD", currency: "dolar amerykanski", bid: "3.9453", ask: "4.0251" },
      { code: "EUR", currency: "euro", ...eur },
      { code: "JPY", currency: "jen", bid: "0.024685", ask: "0.025183" },
      { code: "XDR", currency: "SDR", bid: "5.3116", ask: "5.4190" },
    ],
  };
}

export class FakeNbp implements NbpClient {
  table = tableC();
  fail = false;
  calls = 0;
  series: NbpQuote[] = [{ tableNo: "221/C/NBP/2026", effectiveDate: "2026-11-13", bid: "4.3500", ask: "4.4400" }];
  async fetchTableC() { this.calls++; if (this.fail) throw new Error("NBP down"); return this.table; }
  async fetchSeries() { if (this.fail) throw new Error("NBP down"); return this.series; }
}

export function makeApp(opts: { now?: () => Date } = {}) {
  const pool = createPool(TEST_DB);
  const nbp = new FakeNbp();
  const app = createApp({ config, pool, nbp, now: opts.now ?? (() => new Date("2026-11-16T10:00:00Z")) });
  return { app, pool, nbp };
}

export async function reset(pool: import("pg").Pool) {
  await pool.query("TRUNCATE users, exchange_rates RESTART IDENTITY CASCADE");
}

let n = 0;
export async function registerAndLogin(app: any, email = `user${++n}@example.com`) {
  await request(app).post("/api/auth/register").send({ email, password: "Haslo1234", firstName: "Jan", lastName: "Kowalski" }).expect(201);
  const res = await request(app).post("/api/auth/login").send({ email, password: "Haslo1234" }).expect(200);
  return { email, ...res.body as { accessToken: string; refreshToken: string } };
}

export const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
let k = 0;
export const key = () => `test-key-${Date.now()}-${++k}`;
