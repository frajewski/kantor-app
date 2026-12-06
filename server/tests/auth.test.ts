import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { bearer, makeApp, registerAndLogin, reset } from "./helpers";

const { app, pool } = makeApp();
beforeEach(() => reset(pool));
afterAll(() => pool.end());

describe("auth", () => {
  it("rejestruje uzytkownika, zaklada saldo PLN=0 i nie zapisuje jawnego hasla", async () => {
    const res = await request(app).post("/api/auth/register").send({ email: "A@Example.com", password: "Haslo1234", firstName: "Jan", lastName: "K" });
    expect(res.status).toBe(201);
    expect(res.body.email).toBe("a@example.com");
    expect(res.body.passwordHash).toBeUndefined();
    const u = (await pool.query("SELECT password_hash FROM users")).rows[0];
    expect(u.password_hash).toMatch(/^\$2[aby]\$/);
    expect(u.password_hash).not.toContain("Haslo1234");
    const b = (await pool.query("SELECT currency_code, amount::text FROM balances")).rows;
    expect(b).toEqual([{ currency_code: "PLN", amount: "0.00" }]);
  });

  it("odrzuca duplikat e-maila (409) i slabe dane (400)", async () => {
    const body = { email: "a@example.com", password: "Haslo1234", firstName: "J", lastName: "K" };
    await request(app).post("/api/auth/register").send(body).expect(201);
    expect((await request(app).post("/api/auth/register").send(body)).body.error.code).toBe("EMAIL_TAKEN");
    const bad = await request(app).post("/api/auth/register").send({ ...body, email: "b@example.com", password: "short" });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("logowanie: bledne haslo i nieistniejace konto daja ten sam blad 401", async () => {
    await registerAndLogin(app, "a@example.com");
    const wrong = await request(app).post("/api/auth/login").send({ email: "a@example.com", password: "zle-haslo" });
    const none = await request(app).post("/api/auth/login").send({ email: "nie@example.com", password: "Haslo1234" });
    expect(wrong.status).toBe(401);
    expect(none.status).toBe(401);
    expect(wrong.body.error).toEqual(none.body.error);
  });

  it("chroni endpointy: brak tokenu i falszywy token -> 401", async () => {
    await request(app).get("/api/me").expect(401);
    await request(app).get("/api/me").set(bearer("falszywy.token.xx")).expect(401);
    const { accessToken } = await registerAndLogin(app);
    const me = await request(app).get("/api/me").set(bearer(accessToken)).expect(200);
    expect(me.body.firstName).toBe("Jan");
  });

  it("refresh rotuje token; ponowne uzycie starego uniewaznia wszystkie sesje", async () => {
    const { refreshToken } = await registerAndLogin(app);
    const r1 = await request(app).post("/api/auth/refresh").send({ refreshToken }).expect(200);
    expect(r1.body.refreshToken).not.toBe(refreshToken);
    await request(app).post("/api/auth/refresh").send({ refreshToken }).expect(401); // reuse
    await request(app).post("/api/auth/refresh").send({ refreshToken: r1.body.refreshToken }).expect(401); // sesja zakonczona
  });

  it("logout uniewaznia refresh token", async () => {
    const { accessToken, refreshToken } = await registerAndLogin(app);
    await request(app).post("/api/auth/logout").set(bearer(accessToken)).send({ refreshToken }).expect(204);
    await request(app).post("/api/auth/refresh").send({ refreshToken }).expect(401);
  });
});
