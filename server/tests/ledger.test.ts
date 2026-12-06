import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { bearer, key, makeApp, registerAndLogin, reset, tableC } from "./helpers";

let clock = new Date("2026-11-16T10:00:00Z");
let app: ReturnType<typeof makeApp>["app"], pool: ReturnType<typeof makeApp>["pool"], nbp: ReturnType<typeof makeApp>["nbp"];
let token: string;

const topup = (amount: unknown, k = key()) => request(app).post("/api/wallet/topup").set(bearer(token)).set("Idempotency-Key", k).send({ amount });
const trade = (type: string, currency: string, amount: unknown, k = key()) =>
  request(app).post("/api/transactions").set(bearer(token)).set("Idempotency-Key", k).send({ type, currency, amount });
const wallet = async () => Object.fromEntries((await request(app).get("/api/wallet").set(bearer(token))).body.balances.map((b: any) => [b.currency, b.amount]));

beforeEach(async () => {
  clock = new Date("2026-11-16T10:00:00Z");
  ({ app, pool, nbp } = makeApp({ now: () => clock }));   // swiezy proces: pusty cache w pamieci
  await reset(pool);
  token = (await registerAndLogin(app)).accessToken;
});
afterEach(() => pool.end());

describe("zasilenie konta", () => {
  it("zwieksza saldo PLN i zapisuje transakcje TOPUP bez kursu", async () => {
    const res = await topup("1000").expect(201);
    expect(res.body.transaction).toMatchObject({ type: "TOPUP", sourceAmount: "1000.00", exchangeRate: null, nbpTableNo: null });
    expect((await wallet()).PLN).toBe("1000.00");
  });
  it("waliduje kwote i limity", async () => {
    for (const bad of [0, -5, "12.345", "abc", 0.5, 50000.01, null]) expect((await topup(bad)).status).toBe(400);
  });
  it("wymaga naglowka Idempotency-Key", async () => {
    const res = await request(app).post("/api/wallet/topup").set(bearer(token)).send({ amount: 100 });
    expect(res.status).toBe(400);
  });
});

describe("kupno i sprzedaz", () => {
  it("kupno 100 EUR po ask 4.4505 = 445.05 PLN; zapisuje kurs, tabele i date", async () => {
    await topup("1000");
    const res = await trade("BUY", "EUR", "100").expect(201);
    expect(res.body.transaction).toMatchObject({
      type: "BUY", sourceCurrency: "PLN", targetCurrency: "EUR", sourceAmount: "445.05", targetAmount: "100.00",
      exchangeRate: "4.450500", nbpTableNo: "222/C/NBP/2026", rateEffectiveDate: "2026-11-16",
    });
    expect(await wallet()).toMatchObject({ PLN: "554.95", EUR: "100.00" });
  });

  it("sprzedaz 40 EUR po bid 4.3623 = 174.49 PLN", async () => {
    await topup("1000"); await trade("BUY", "EUR", "100");
    const res = await trade("SELL", "EUR", "40").expect(201);
    expect(res.body.transaction).toMatchObject({ type: "SELL", sourceCurrency: "EUR", targetCurrency: "PLN", targetAmount: "174.49", exchangeRate: "4.362300" });
    expect(await wallet()).toMatchObject({ PLN: "729.44", EUR: "60.00" });
  });

  it("brak srodkow: 422 i brak jakichkolwiek zmian", async () => {
    await topup("100");
    const res = await trade("BUY", "EUR", "100");
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("INSUFFICIENT_FUNDS");
    expect((await wallet()).PLN).toBe("100.00");
    expect((await request(app).get("/api/transactions").set(bearer(token))).body.total).toBe(1); // tylko TOPUP
    expect((await trade("SELL", "USD", "1")).body.error.code).toBe("INSUFFICIENT_FUNDS");
  });

  it("walidacja: zla kwota, zla waluta, PLN, XDR, bardzo mala kwota", async () => {
    await topup("1000");
    expect((await trade("BUY", "EUR", "-1")).status).toBe(400);
    expect((await trade("BUY", "EUR", "1.005")).status).toBe(400);
    expect((await trade("BUY", "ZZZ", "1")).body.error.code).toBe("CURRENCY_NOT_SUPPORTED");
    expect((await trade("BUY", "PLN", "1")).body.error.code).toBe("CURRENCY_NOT_SUPPORTED");
    expect((await trade("BUY", "XDR", "1")).body.error.code).toBe("CURRENCY_NOT_SUPPORTED");
    expect((await trade("BUY", "JPY", "0.01")).body.error.code).toBe("AMOUNT_TOO_SMALL");
    expect((await trade("HOLD", "EUR", "1")).status).toBe(400);
  });

  it("kurs JPY o 6 miejscach: 1000 JPY po ask 0.025183 = 25.18 PLN", async () => {
    await topup("100");
    const res = await trade("BUY", "JPY", "1000").expect(201);
    expect(res.body.transaction).toMatchObject({ sourceAmount: "25.18", exchangeRate: "0.025183" });
  });
});

describe("kursy NBP a transakcje", () => {
  it("zmiana kursu nie zmienia danych historycznych", async () => {
    await topup("1000"); await trade("BUY", "EUR", "100");
    clock = new Date("2026-11-17T10:00:00Z"); // cache wygasl
    nbp.table = tableC("2026-11-17", "223/C/NBP/2026", { bid: "4.5000", ask: "4.6000" });
    const second = await trade("BUY", "EUR", "10").expect(201);
    expect(second.body.transaction.exchangeRate).toBe("4.600000");
    const hist = (await request(app).get("/api/transactions?type=BUY").set(bearer(token))).body.items;
    expect(hist.map((t: any) => t.exchangeRate)).toEqual(["4.600000", "4.450500"]);
    expect(hist[1].nbpTableNo).toBe("222/C/NBP/2026");
  });

  it("kurs starszy niz 5 dni (np. NBP padl, w bazie stara tabela) blokuje transakcje, ale nie przegladanie", async () => {
    await topup("1000");
    await trade("BUY", "EUR", "1").expect(201); // zasila cache i baze
    clock = new Date("2026-11-30T10:00:00Z"); // 14 dni pozniej, cache wygasl
    nbp.fail = true;
    const res = await trade("BUY", "EUR", "1");
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("RATES_UNAVAILABLE");
    const view = await request(app).get("/api/rates").set(bearer(token)).expect(200);
    expect(view.body.stale).toBe(true);
  });

  it("brak NBP i pusta baza: 503", async () => {
    nbp.fail = true;
    clock = new Date("2026-12-31T10:00:00Z");
    // swiezy proces bez cache: nowa aplikacja
    const fresh = makeApp({ now: () => clock });
    fresh.nbp.fail = true;
    const t = (await registerAndLogin(fresh.app)).accessToken;
    const res = await request(fresh.app).get("/api/rates").set(bearer(t));
    expect(res.status).toBe(503);
    await fresh.pool.end();
  });
});

describe("idempotentnosc", () => {
  it("powtorzone zadanie z tym samym kluczem nie wykonuje operacji ponownie", async () => {
    await topup("1000");
    const k = key();
    const a = await trade("BUY", "EUR", "100", k).expect(201);
    const b = await trade("BUY", "EUR", "100", k).expect(200);
    expect(b.body.replayed).toBe(true);
    expect(b.body.transaction.id).toBe(a.body.transaction.id);
    expect(await wallet()).toMatchObject({ PLN: "554.95", EUR: "100.00" });
  });
  it("ten sam klucz dla innej operacji -> 409", async () => {
    await topup("1000");
    const k = key();
    await trade("BUY", "EUR", "100", k).expect(201);
    expect((await trade("BUY", "EUR", "200", k)).body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
    expect((await trade("SELL", "EUR", "100", k)).body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
  });
  it("rownolegle zadania z tym samym kluczem daja jedna transakcje", async () => {
    await topup("1000");
    const k = key();
    const rs = await Promise.all(Array.from({ length: 6 }, () => trade("BUY", "EUR", "10", k)));
    expect(rs.every((r) => [200, 201].includes(r.status))).toBe(true);
    expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
    expect((await wallet()).EUR).toBe("10.00");
  });
});

describe("spojnosc i wspolbieznosc", () => {
  it("10 rownoleglych zakupow za 445.05 przy 1000 PLN: dokladnie 2 sukcesy, saldo nigdy ujemne", async () => {
    await topup("1000");
    const rs = await Promise.all(Array.from({ length: 10 }, () => trade("BUY", "EUR", "100")));
    expect(rs.filter((r) => r.status === 201)).toHaveLength(2);
    expect(rs.filter((r) => r.status === 422)).toHaveLength(8);
    expect(await wallet()).toMatchObject({ PLN: "109.90", EUR: "200.00" });
  });

  it("rownolegle kupno i sprzedaz tego samego uzytkownika nie powoduja zakleszczenia", async () => {
    await topup("5000"); await trade("BUY", "EUR", "500");
    const ops = Array.from({ length: 12 }, (_, i) => (i % 2 ? trade("BUY", "EUR", "5") : trade("SELL", "EUR", "5")));
    const rs = await Promise.all(ops);
    expect(rs.every((r) => r.status === 201)).toBe(true);
    expect((await wallet()).EUR).toBe("500.00");
  });

  it("suma sald zgadza sie z historia (ksiegowosc)", async () => {
    await topup("2000"); await trade("BUY", "EUR", "150"); await trade("SELL", "EUR", "20"); await trade("BUY", "USD", "30");
    const { rows } = await pool.query(`
      SELECT
        COALESCE(sum(CASE WHEN target_currency='PLN' THEN target_amount END),0) - COALESCE(sum(CASE WHEN source_currency='PLN' AND type<>'TOPUP' THEN source_amount END),0) AS pln_net
      FROM transactions`);
    expect((await wallet()).PLN).toBe(Number(rows[0].pln_net).toFixed(2));
  });

  it("historia transakcji jest niemodyfikowalna (trigger w bazie)", async () => {
    await topup("100");
    await expect(pool.query("UPDATE transactions SET source_amount = 1")).rejects.toThrow(/append-only/);
    await expect(pool.query("DELETE FROM transactions")).rejects.toThrow(/append-only/);
  });

  it("uzytkownik nie widzi cudzych danych", async () => {
    await topup("100");
    const other = (await registerAndLogin(app)).accessToken;
    const h = await request(app).get("/api/transactions").set(bearer(other)).expect(200);
    expect(h.body.total).toBe(0);
    const w = await request(app).get("/api/wallet").set(bearer(other)).expect(200);
    expect(w.body.balances).toEqual([{ currency: "PLN", amount: "0.00" }]);
  });
});

describe("portfel i historia", () => {
  it("wycena portfela po kursie bid i paginacja historii", async () => {
    await topup("1000"); await trade("BUY", "EUR", "100");
    const w = (await request(app).get("/api/wallet").set(bearer(token))).body;
    expect(w.estimatedTotalPln).toBe("991.18"); // 554.95 + 100*4.3623
    for (let i = 0; i < 3; i++) await trade("BUY", "USD", "1");
    const p1 = (await request(app).get("/api/transactions?pageSize=2&page=1").set(bearer(token))).body;
    const p2 = (await request(app).get("/api/transactions?pageSize=2&page=2").set(bearer(token))).body;
    expect(p1.total).toBe(5); expect(p1.items).toHaveLength(2); expect(p2.items).toHaveLength(2);
    const usd = (await request(app).get("/api/transactions?currency=usd").set(bearer(token))).body;
    expect(usd.total).toBe(3);
  });
});
