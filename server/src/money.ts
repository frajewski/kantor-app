import Decimal from "decimal.js";
import { AppError } from "./errors";

Decimal.set({ rounding: Decimal.ROUND_HALF_UP, precision: 40 });

export { Decimal };

const AMOUNT_RE = /^\d{1,16}(\.\d{1,2})?$/;

/** Parsuje kwote z JSON (string lub liczba): dodatnia, maks. 2 miejsca po przecinku. */
export function parseAmount(raw: unknown, field = "amount"): Decimal {
  const s = typeof raw === "number" ? String(raw) : raw;
  if (typeof s !== "string" || !AMOUNT_RE.test(s)) {
    throw new AppError(400, "VALIDATION_ERROR", `Pole ${field} musi byc kwota z maks. 2 miejscami po przecinku`);
  }
  const d = new Decimal(s);
  if (d.lte(0)) throw new AppError(400, "VALIDATION_ERROR", `Pole ${field} musi byc wieksze od zera`);
  return d;
}

/** Kwota w PLN = kwota waluty x kurs, zaokraglona half-up do 0,01. */
export function convert(amount: Decimal.Value, rate: Decimal.Value): Decimal {
  return new Decimal(amount).mul(rate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export const fmt = (d: Decimal.Value): string => new Decimal(d).toFixed(2);
