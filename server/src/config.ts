import { z } from "zod";

const schema = z.object({
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, "JWT_SECRET musi miec min. 32 znaki"),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  NBP_BASE_URL: z.string().url().default("https://api.nbp.pl/api"),
  RATES_CACHE_TTL_SECONDS: z.coerce.number().int().nonnegative().default(600),
  RATES_MAX_AGE_DAYS: z.coerce.number().int().positive().default(5),
  BCRYPT_COST: z.coerce.number().int().min(4).max(14).default(12),
  RATE_LIMIT_ENABLED: z.enum(["true", "false"]).default("true"),
});

export type Config = z.infer<typeof schema>;
export const loadConfig = (env: NodeJS.ProcessEnv = process.env): Config => schema.parse(env);
