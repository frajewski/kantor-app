import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { bearer, makeApp, registerAndLogin, reset, tableC } from "./helpers";

let clock = new Date("2026-11-16T10:00:00Z");
let app: ReturnType<typeof makeApp>["app"], pool: ReturnType<typeof makeApp>["pool"], nbp: ReturnType<typeof makeApp>["nbp"];
beforeEach(async () => {
  clock = new Date("2026-11-16T10:00:00Z");
  ({ app, pool, nbp } = makeApp({ now: () => clock }));   // swiezy proces: pusty cache w pamieci
  await reset(pool);
});
afterEach(() => pool.end());

describe("kursy", () => {
  it("zwraca tabele C bez XDR i zapisuje ja w bazie", async () => {
    const { accessToken } = await registerAndLogin(app);
    const res = await request(app).get("/api/rates").set(bearer(accessToken)).expect(200);
    expect(res.body.tableNo).toBe("222/C/NBP/2026");
    expect(res.body.stale).toBe(false);
    expect(res.body.rates.map((r: any) => r.code).sort()).toEqual(["EUR", "JPY", "USD"]);
    expect((await pool.query("SELECT count(*)::int AS n FROM exchange_rates")).rows[0].n).toBe(3);
  });

  it("cache: kolejne zapytania w TTL nie wola NBP", async () => {
    const { accessToken } = await registerAndLogin(app);
    nbp.calls = 0;
    // pierwszy raz po resecie cache procesu mogl juz byc wypelniony, wiec liczymy tylko przyrost po 2. i 3. zapytaniu
    await request(app).get("/api/rates").set(bearer(accessToken)).expect(200);
    const after1 = nbp.calls;
    await request(app).get("/api/rates").set(bearer(accessToken)).expect(200);
    await request(app).get("/api/rates/EUR").set(bearer(accessToken)).expect(200);
    expect(nbp.calls).toBe(after1);
  });

  it("awaria NBP po wygasnieciu cache: kursy z bazy z flaga stale", async () => {
    const { accessToken } = await registerAndLogin(app);
    await request(app).get("/api/rates").set(bearer(accessToken)).expect(200);
    clock = new Date("2026-11-16T11:00:00Z"); // cache wygasl (TTL 10 min)
    nbp.fail = true;
    const res = await request(app).get("/api/rates").set(bearer(accessToken)).expect(200);
    expect(res.body.stale).toBe(true);
    expect(res.body.rates.find((r: any) => r.code === "EUR").ask).toBe("4.450500");
  });

  it("archiwum: walidacja zakresu (<=93 dni) i formatu dat", async () => {
    const { accessToken } = await registerAndLogin(app);
    const h = (q: string) => request(app).get(`/api/rates/EUR/history?${q}`).set(bearer(accessToken));
    expect((await h("from=2026-11-01&to=2026-11-15")).body.items).toHaveLength(1);
    expect((await h("from=2026-01-01&to=2026-11-15")).status).toBe(400);
    expect((await h("from=2026-11-15&to=2026-11-01")).status).toBe(400);
    expect((await h("from=abc&to=2026-11-01")).status).toBe(400);
    expect((await request(app).get("/api/rates/XYZ/history?from=2026-11-01&to=2026-11-02").set(bearer(accessToken))).status).toBe(422);
  });
});
