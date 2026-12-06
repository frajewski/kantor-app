import bcrypt from "bcryptjs";
import crypto from "crypto";
import { NextFunction, Request, Response, Router } from "express";
import jwt, { SignOptions } from "jsonwebtoken";
import { Pool } from "pg";
import { z } from "zod";
import { Config } from "./config";
import { withTx } from "./db";
import { AppError } from "./errors";
import { asyncHandler } from "./http";

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(8, "Haslo musi miec min. 8 znakow").max(72),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
});
const loginSchema = z.object({ email: z.string().trim().toLowerCase(), password: z.string().min(1) });
const refreshSchema = z.object({ refreshToken: z.string().min(10) });

export interface TokenPair { accessToken: string; refreshToken: string; expiresIn: string }

export class AuthService {
  private dummyHash: string;
  constructor(private pool: Pool, private config: Config) {
    this.dummyHash = bcrypt.hashSync("dummy-password", config.BCRYPT_COST);
  }

  async register(input: z.infer<typeof registerSchema>) {
    const hash = await bcrypt.hash(input.password, this.config.BCRYPT_COST);
    try {
      return await withTx(this.pool, async (c) => {
        const { rows } = await c.query(
          `INSERT INTO users (email, password_hash, first_name, last_name) VALUES ($1, $2, $3, $4)
           RETURNING id, email, first_name AS "firstName", last_name AS "lastName", created_at AS "createdAt"`,
          [input.email, hash, input.firstName, input.lastName],
        );
        await c.query("INSERT INTO balances (user_id, currency_code, amount) VALUES ($1, 'PLN', 0)", [rows[0].id]);
        return rows[0];
      });
    } catch (e: any) {
      if (e.code === "23505") throw new AppError(409, "EMAIL_TAKEN", "Konto z tym adresem e-mail juz istnieje");
      throw e;
    }
  }

  async login(email: string, password: string): Promise<TokenPair> {
    const { rows } = await this.pool.query("SELECT id, password_hash FROM users WHERE email = $1", [email]);
    // porownanie wykonujemy zawsze, aby czas odpowiedzi nie zdradzal istnienia konta
    const ok = await bcrypt.compare(password, rows[0]?.password_hash ?? this.dummyHash);
    if (!rows[0] || !ok) throw new AppError(401, "INVALID_CREDENTIALS", "Nieprawidlowy e-mail lub haslo");
    return this.issue(this.pool, rows[0].id);
  }

  async refresh(token: string): Promise<TokenPair> {
    const hash = sha256(token);
    return withTx(this.pool, async (c) => {
      const { rows } = await c.query("SELECT id, user_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = $1 FOR UPDATE", [hash]);
      const t = rows[0];
      if (!t) throw new AppError(401, "UNAUTHORIZED", "Nieprawidlowy token odswiezania");
      if (t.revoked_at) {
        // ponowne uzycie uniewaznionego tokenu = podejrzenie kradziezy: konczymy wszystkie sesje
        await c.query("UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL", [t.user_id]);
        await c.query("COMMIT"); await c.query("BEGIN"); // utrwal uniewaznienie, pozniejszy ROLLBACK dotyczy juz pustej transakcji
        throw new AppError(401, "UNAUTHORIZED", "Token odswiezania zostal juz uzyty");
      }
      if (new Date(t.expires_at) < new Date()) throw new AppError(401, "UNAUTHORIZED", "Token odswiezania wygasl");
      await c.query("UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1", [t.id]);
      return this.issue(c, t.user_id);
    });
  }

  async logout(userId: string, token: string): Promise<void> {
    await this.pool.query("UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND user_id = $2 AND revoked_at IS NULL", [sha256(token), userId]);
  }

  async me(userId: string) {
    const { rows } = await this.pool.query(
      `SELECT id, email, first_name AS "firstName", last_name AS "lastName", created_at AS "createdAt" FROM users WHERE id = $1`, [userId]);
    if (!rows[0]) throw new AppError(401, "UNAUTHORIZED", "Konto nie istnieje");
    return rows[0];
  }

  private async issue(db: Pick<Pool, "query">, userId: string): Promise<TokenPair> {
    const accessToken = jwt.sign({}, this.config.JWT_SECRET, { subject: userId, algorithm: "HS256", expiresIn: this.config.ACCESS_TOKEN_TTL as SignOptions["expiresIn"] });
    const refreshToken = crypto.randomBytes(32).toString("base64url");
    const expires = new Date(Date.now() + this.config.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
    await db.query("INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)", [userId, sha256(refreshToken), expires]);
    return { accessToken, refreshToken, expiresIn: this.config.ACCESS_TOKEN_TTL };
  }
}

export function authenticate(config: Config) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const h = req.headers.authorization;
    if (!h?.startsWith("Bearer ")) return next(new AppError(401, "UNAUTHORIZED", "Brak tokenu dostepu"));
    try {
      const payload = jwt.verify(h.slice(7), config.JWT_SECRET, { algorithms: ["HS256"] });
      req.userId = String(payload.sub);
      next();
    } catch {
      next(new AppError(401, "UNAUTHORIZED", "Token dostepu jest nieprawidlowy lub wygasl"));
    }
  };
}

export function authRouter(auth: AuthService, requireAuth: ReturnType<typeof authenticate>, limiter: (req: Request, res: Response, next: NextFunction) => void): Router {
  const r = Router();
  r.post("/register", limiter, asyncHandler(async (req, res) => {
    res.status(201).json(await auth.register(registerSchema.parse(req.body)));
  }));
  r.post("/login", limiter, asyncHandler(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    res.json(await auth.login(email, password));
  }));
  r.post("/refresh", asyncHandler(async (req, res) => {
    res.json(await auth.refresh(refreshSchema.parse(req.body).refreshToken));
  }));
  r.post("/logout", requireAuth, asyncHandler(async (req, res) => {
    await auth.logout(req.userId!, refreshSchema.parse(req.body).refreshToken);
    res.status(204).end();
  }));
  return r;
}
