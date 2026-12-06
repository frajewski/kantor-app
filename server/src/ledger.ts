import { Router } from "express";
import { Pool, PoolClient } from "pg";
import { z } from "zod";
import { withTx } from "./db";
import { AppError } from "./errors";
import { asyncHandler } from "./http";
import { convert, Decimal, fmt, parseAmount } from "./money";
import { RateService } from "./rates";

export type OpType = "TOPUP" | "BUY" | "SELL";

const TX_COLS = `id, type, source_currency AS "sourceCurrency", target_currency AS "targetCurrency",
  source_amount::text AS "sourceAmount", target_amount::text AS "targetAmount", exchange_rate::text AS "exchangeRate",
  nbp_table_no AS "nbpTableNo", to_char(rate_effective_date, 'YYYY-MM-DD') AS "rateEffectiveDate", created_at AS "createdAt"`;

const TOPUP_MIN = new Decimal("1.00");
const TOPUP_MAX = new Decimal("50000.00");
const TRADE_MAX = new Decimal("1000000.00");

interface Leg { currency: string; amount: Decimal }
interface Plan {
  type: OpType; source: string; target: string; sourceAmount: Decimal; targetAmount: Decimal;
  debit: Leg | null; credit: Leg; rate?: { value: string; tableNo: string; effectiveDate: string };
  requested: { currency: string; amount: Decimal };
}

export class Ledger {
  constructor(private pool: Pool, private rates: RateService) {}

  private async balancesOf(db: Pick<Pool, "query">, userId: string) {
    const { rows } = await db.query(
      `SELECT currency_code AS currency, amount::text AS amount FROM balances WHERE user_id = $1 ORDER BY (currency_code = 'PLN') DESC, currency_code`, [userId]);
    return rows as { currency: string; amount: string }[];
  }

  async wallet(userId: string) {
    const balances = await this.balancesOf(this.pool, userId);
    let estimatedTotalPln: string | null = null;
    try {
      const cur = await this.rates.getCurrent();
      let total = new Decimal(0);
      for (const b of balances) {
        if (b.currency === "PLN") total = total.plus(b.amount);
        else {
          const r = cur.rates.find((x) => x.code === b.currency);
          if (!r) throw new Error("no rate");
          total = total.plus(convert(b.amount, r.bid));
        }
      }
      estimatedTotalPln = fmt(total);
    } catch { /* wycena orientacyjna jest opcjonalna */ }
    return { balances, estimatedTotalPln };
  }

  async topUp(userId: string, amountRaw: unknown, key: string) {
    const amount = parseAmount(amountRaw);
    if (amount.lt(TOPUP_MIN) || amount.gt(TOPUP_MAX)) throw new AppError(400, "VALIDATION_ERROR", "Kwota zasilenia musi byc w zakresie 1,00-50 000,00 PLN");
    return this.execute(userId, key, {
      type: "TOPUP", source: "PLN", target: "PLN", sourceAmount: amount, targetAmount: amount,
      debit: null, credit: { currency: "PLN", amount }, requested: { currency: "PLN", amount },
    });
  }

  /** Kupno/sprzedaz. Kurs ustala wylacznie serwer; klient przesyla typ, walute i kwote. */
  async trade(userId: string, type: "BUY" | "SELL", currencyRaw: string, amountRaw: unknown, key: string) {
    const currency = currencyRaw.toUpperCase();
    if (currency === "PLN") throw new AppError(422, "CURRENCY_NOT_SUPPORTED", "PLN jest waluta bazowa");
    const amount = parseAmount(amountRaw);
    if (amount.gt(TRADE_MAX)) throw new AppError(400, "VALIDATION_ERROR", "Przekroczono maksymalna kwote transakcji");
    const rate = await this.rates.getTradeRate(currency);
    const value = type === "BUY" ? rate.ask : rate.bid;
    const pln = convert(amount, value);
    if (pln.lte(0)) throw new AppError(400, "AMOUNT_TOO_SMALL", "Kwota jest zbyt mala - rownowartosc w PLN wynosi 0,00");
    const meta = { value, tableNo: rate.tableNo, effectiveDate: rate.effectiveDate };
    const plan: Plan = type === "BUY"
      ? { type, source: "PLN", target: currency, sourceAmount: pln, targetAmount: amount, debit: { currency: "PLN", amount: pln }, credit: { currency, amount }, rate: meta, requested: { currency, amount } }
      : { type, source: currency, target: "PLN", sourceAmount: amount, targetAmount: pln, debit: { currency, amount }, credit: { currency: "PLN", amount: pln }, rate: meta, requested: { currency, amount } };
    return this.execute(userId, key, plan);
  }

  /**
   * Atomowa operacja: blokada sald (FOR UPDATE, stala kolejnosc), sprawdzenie idempotentnosci i srodkow,
   * zmiana sald i zapis transakcji z kursem - albo wszystko, albo nic.
   */
  private async execute(userId: string, key: string, plan: Plan) {
    return withTx(this.pool, async (c: PoolClient) => {
      const codes = [...new Set(["PLN", plan.credit.currency, plan.debit?.currency].filter(Boolean) as string[])];
      await c.query(
        `INSERT INTO balances (user_id, currency_code) SELECT $1, unnest($2::char(3)[]) ON CONFLICT DO NOTHING`, [userId, codes]);
      const locked = (await c.query(
        `SELECT currency_code, amount::text AS amount FROM balances WHERE user_id = $1 AND currency_code = ANY($2::char(3)[]) ORDER BY currency_code FOR UPDATE`,
        [userId, codes])).rows as { currency_code: string; amount: string }[];

      // Idempotentnosc sprawdzana PO uzyskaniu blokady: rownolegle zadanie z tym samym kluczem zobaczy wynik pierwszego.
      const existing = (await c.query(`SELECT ${TX_COLS} FROM transactions WHERE user_id = $1 AND idempotency_key = $2`, [userId, key])).rows[0];
      if (existing) {
        const reqAmt = plan.type === "BUY" ? existing.targetAmount : existing.sourceAmount;
        const reqCur = plan.type === "BUY" ? existing.targetCurrency : existing.sourceCurrency;
        if (existing.type !== plan.type || !new Decimal(reqAmt).eq(plan.requested.amount) || reqCur.trim() !== plan.requested.currency) {
          throw new AppError(409, "IDEMPOTENCY_KEY_REUSED", "Ten klucz idempotentnosci zostal uzyty dla innej operacji");
        }
        return { transaction: existing, balances: await this.balancesOf(c, userId), replayed: true };
      }

      if (plan.debit) {
        const have = new Decimal(locked.find((l) => l.currency_code === plan.debit!.currency)!.amount);
        if (have.lt(plan.debit.amount)) throw new AppError(422, "INSUFFICIENT_FUNDS", `Niewystarczajace srodki w walucie ${plan.debit.currency}`);
        await c.query(`UPDATE balances SET amount = amount - $3, updated_at = now() WHERE user_id = $1 AND currency_code = $2`, [userId, plan.debit.currency, fmt(plan.debit.amount)]);
      }
      await c.query(`UPDATE balances SET amount = amount + $3, updated_at = now() WHERE user_id = $1 AND currency_code = $2`, [userId, plan.credit.currency, fmt(plan.credit.amount)]);

      const tx = (await c.query(
        `INSERT INTO transactions (user_id, type, source_currency, target_currency, source_amount, target_amount, exchange_rate, nbp_table_no, rate_effective_date, idempotency_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING ${TX_COLS}`,
        [userId, plan.type, plan.source, plan.target, fmt(plan.sourceAmount), fmt(plan.targetAmount),
          plan.rate?.value ?? null, plan.rate?.tableNo ?? null, plan.rate?.effectiveDate ?? null, key])).rows[0];
      return { transaction: tx, balances: await this.balancesOf(c, userId), replayed: false };
    });
  }

  async history(userId: string, opts: { page: number; pageSize: number; type?: OpType; currency?: string }) {
    const where = ["user_id = $1"]; const params: unknown[] = [userId];
    if (opts.type) { params.push(opts.type); where.push(`type = $${params.length}`); }
    if (opts.currency) { params.push(opts.currency); where.push(`(source_currency = $${params.length} OR target_currency = $${params.length})`); }
    const w = where.join(" AND ");
    const total = Number((await this.pool.query(`SELECT count(*) FROM transactions WHERE ${w}`, params)).rows[0].count);
    const items = (await this.pool.query(
      `SELECT ${TX_COLS} FROM transactions WHERE ${w} ORDER BY created_at DESC, id DESC LIMIT ${opts.pageSize} OFFSET ${(opts.page - 1) * opts.pageSize}`, params)).rows;
    return { items, page: opts.page, pageSize: opts.pageSize, total };
  }
}

const keySchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/, "Naglowek Idempotency-Key: 8-64 znaki [A-Za-z0-9_-]");
const tradeSchema = z.object({ type: z.enum(["BUY", "SELL"]), currency: z.string().length(3), amount: z.union([z.string(), z.number()]) });
const historySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  type: z.enum(["TOPUP", "BUY", "SELL"]).optional(),
  currency: z.string().length(3).transform((s) => s.toUpperCase()).optional(),
});

export function walletRouter(ledger: Ledger): Router {
  const r = Router();
  r.get("/", asyncHandler(async (req, res) => res.json(await ledger.wallet(req.userId!))));
  r.post("/topup", asyncHandler(async (req, res) => {
    const key = keySchema.parse(req.header("Idempotency-Key"));
    const out = await ledger.topUp(req.userId!, req.body?.amount, key);
    res.status(out.replayed ? 200 : 201).json(out);
  }));
  return r;
}

export function transactionsRouter(ledger: Ledger): Router {
  const r = Router();
  r.post("/", asyncHandler(async (req, res) => {
    const key = keySchema.parse(req.header("Idempotency-Key"));
    const b = tradeSchema.parse(req.body);
    const out = await ledger.trade(req.userId!, b.type, b.currency, b.amount, key);
    res.status(out.replayed ? 200 : 201).json(out);
  }));
  r.get("/", asyncHandler(async (req, res) => res.json(await ledger.history(req.userId!, historySchema.parse(req.query)))));
  return r;
}
