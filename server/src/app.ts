import cors from "cors";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { Pool } from "pg";
import { AuthService, authenticate, authRouter } from "./auth";
import { Config } from "./config";
import { errorHandler } from "./http";
import { Ledger, transactionsRouter, walletRouter } from "./ledger";
import { NbpClient } from "./nbp";
import { RateService, ratesRouter } from "./rates";
import { AppError } from "./errors";

export interface Deps { config: Config; pool: Pool; nbp: NbpClient; now?: () => Date }

export function createApp({ config, pool, nbp, now }: Deps) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: "10kb" }));

  const requireAuth = authenticate(config);
  const limiter = config.RATE_LIMIT_ENABLED === "true"
    ? rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: true, legacyHeaders: false,
        handler: (_req, _res, next) => next(new AppError(429, "TOO_MANY_REQUESTS", "Zbyt wiele prob - sprobuj ponownie pozniej")) })
    : (_req: express.Request, _res: express.Response, next: express.NextFunction) => next();

  const auth = new AuthService(pool, config);
  const rates = new RateService(pool, nbp, config, now);
  const ledger = new Ledger(pool, rates);

  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/api/auth", authRouter(auth, requireAuth, limiter));
  app.get("/api/me", requireAuth, async (req, res, next) => { try { res.json(await auth.me(req.userId!)); } catch (e) { next(e); } });
  app.use("/api/rates", requireAuth, ratesRouter(rates));
  app.use("/api/wallet", requireAuth, walletRouter(ledger));
  app.use("/api/transactions", requireAuth, transactionsRouter(ledger));
  app.use((_req, _res, next) => next(new AppError(404, "NOT_FOUND", "Nie znaleziono zasobu")));
  app.use(errorHandler);
  return app;
}
