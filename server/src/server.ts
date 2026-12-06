import "dotenv/config";
import { createApp } from "./app";
import { loadConfig } from "./config";
import { createPool } from "./db";
import { migrate } from "./migrate";
import { HttpNbpClient } from "./nbp";

async function main() {
  const config = loadConfig();
  const pool = createPool(config.DATABASE_URL);
  const applied = await migrate(pool);
  if (applied.length) console.log("Zastosowano migracje:", applied.join(", "));
  const app = createApp({ config, pool, nbp: new HttpNbpClient(config.NBP_BASE_URL) });
  app.listen(config.PORT, "0.0.0.0", () => console.log(`Kantor API nasluchuje na :${config.PORT}`));
}
main().catch((e) => { console.error(e); process.exit(1); });
