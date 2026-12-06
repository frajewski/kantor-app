import { Router } from "express";
import { Pool } from "pg";
import { Config } from "./config";
import { AppError } from "./errors";
import { NbpClient, NbpQuote } from "./nbp";
import { asyncHandler } from "./http";

export interface Rate { code: string; name: string; bid: string; ask: string }
export interface CurrentRates { tableNo: string; effectiveDate: string; rates: Rate[]; stale: boolean }

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const dayMs = 86_400_000;
const toDay = (s: string) => Date.parse(`${s}T00:00:00Z`);

export class RateService {
  private cache: { data: CurrentRates; loadedAt: number } | null = null;
  private inflight: Promise<CurrentRates> | null = null;

  constructor(
    private pool: Pool,
    private nbp: NbpClient,
    private config: Pick<Config, "RATES_CACHE_TTL_SECONDS" | "RATES_MAX_AGE_DAYS">,
    private now: () => Date = () => new Date(),
  ) {}

  /** Aktualna tabela C: cache w pamieci (TTL) -> NBP -> (awaria NBP) ostatnia tabela z bazy. */
  async getCurrent(): Promise<CurrentRates> {
    const nowMs = this.now().getTime();
    if (this.cache && nowMs - this.cache.loadedAt < this.config.RATES_CACHE_TTL_SECONDS * 1000) return this.cache.data;
    if (!this.inflight) {
      this.inflight = this.refresh().finally(() => { this.inflight = null; });
    }
    return this.inflight;
  }

  private async refresh(): Promise<CurrentRates> {
    const active = (await this.pool.query("SELECT code, name FROM currencies WHERE is_active AND code <> 'PLN'")).rows as { code: string; name: string }[];
    const names = new Map(active.map((c) => [c.code, c.name]));
    try {
      const table = await this.nbp.fetchTableC();
      const rates = table.rates.filter((r) => names.has(r.code)).map((r) => ({ code: r.code, name: names.get(r.code)!, bid: r.bid, ask: r.ask }));
      for (const r of rates) {
        await this.pool.query(
          `INSERT INTO exchange_rates (currency_code, effective_date, table_no, bid, ask)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (currency_code, effective_date)
           DO UPDATE SET table_no = EXCLUDED.table_no, bid = EXCLUDED.bid, ask = EXCLUDED.ask, fetched_at = now()`,
          [r.code, table.effectiveDate, table.tableNo, r.bid, r.ask],
        );
      }
      const data: CurrentRates = { tableNo: table.tableNo, effectiveDate: table.effectiveDate, rates, stale: false };
      this.cache = { data, loadedAt: this.now().getTime() };
      return data;
    } catch (err) {
      const fallback = await this.loadFromDb(names);
      if (!fallback) throw err instanceof AppError ? err : new AppError(503, "RATES_UNAVAILABLE", "Brak dostepnych kursow");
      return fallback;
    }
  }

  private async loadFromDb(names: Map<string, string>): Promise<CurrentRates | null> {
    const { rows } = await this.pool.query(
      `SELECT currency_code AS code, table_no, to_char(effective_date, 'YYYY-MM-DD') AS effective_date, bid::text, ask::text
       FROM exchange_rates WHERE effective_date = (SELECT max(effective_date) FROM exchange_rates) ORDER BY currency_code`,
    );
    if (!rows.length) return null;
    return {
      tableNo: rows[0].table_no,
      effectiveDate: rows[0].effective_date,
      rates: rows.filter((r) => names.has(r.code)).map((r) => ({ code: r.code, name: names.get(r.code)!, bid: r.bid, ask: r.ask })),
      stale: true,
    };
  }

  /** Kurs do transakcji. Odrzuca kursy starsze niz RATES_MAX_AGE_DAYS oraz nieobslugiwane waluty. */
  async getTradeRate(code: string): Promise<Rate & { tableNo: string; effectiveDate: string }> {
    const cur = await this.getCurrent();
    const ageDays = Math.floor((toDay(this.now().toISOString().slice(0, 10)) - toDay(cur.effectiveDate)) / dayMs);
    if (ageDays > this.config.RATES_MAX_AGE_DAYS) {
      throw new AppError(503, "RATES_UNAVAILABLE", "Dostepne kursy sa zbyt stare, aby wykonac transakcje");
    }
    const r = cur.rates.find((x) => x.code === code);
    if (!r) throw new AppError(422, "CURRENCY_NOT_SUPPORTED", `Waluta ${code} nie jest obslugiwana`);
    return { ...r, tableNo: cur.tableNo, effectiveDate: cur.effectiveDate };
  }

  async getHistory(code: string, from: string, to: string): Promise<NbpQuote[]> {
    if (!DATE_RE.test(from) || !DATE_RE.test(to) || Number.isNaN(toDay(from)) || Number.isNaN(toDay(to))) {
      throw new AppError(400, "VALIDATION_ERROR", "Daty musza miec format RRRR-MM-DD");
    }
    if (toDay(from) > toDay(to)) throw new AppError(400, "VALIDATION_ERROR", "Data 'from' nie moze byc pozniejsza niz 'to'");
    if ((toDay(to) - toDay(from)) / dayMs > 92) throw new AppError(400, "VALIDATION_ERROR", "Maksymalny zakres to 93 dni");
    const cur = await this.getCurrent().catch(() => null);
    if (cur && !cur.rates.some((r) => r.code === code)) throw new AppError(422, "CURRENCY_NOT_SUPPORTED", `Waluta ${code} nie jest obslugiwana`);
    return this.nbp.fetchSeries(code, from, to);
  }
}

export function ratesRouter(rates: RateService): Router {
  const r = Router();
  r.get("/", asyncHandler(async (_req, res) => res.json(await rates.getCurrent())));
  r.get("/:code", asyncHandler(async (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const cur = await rates.getCurrent();
    const rate = cur.rates.find((x) => x.code === code);
    if (!rate) throw new AppError(404, "NOT_FOUND", `Nie znaleziono waluty ${code}`);
    res.json({ tableNo: cur.tableNo, effectiveDate: cur.effectiveDate, stale: cur.stale, ...rate });
  }));
  r.get("/:code/history", asyncHandler(async (req, res) => {
    const code = String(req.params.code).toUpperCase();
    const items = await rates.getHistory(code, String(req.query.from ?? ""), String(req.query.to ?? ""));
    res.json({ code, items });
  }));
  return r;
}
