import { Pool } from "pg";
import { migrate } from "../src/migrate";

export const TEST_DB = process.env.TEST_DATABASE_URL ?? "postgresql://kantor:kantor@localhost:5432/kantor_test";

export default async function setup() {
  const pool = new Pool({ connectionString: TEST_DB });
  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate(pool);
  await pool.end();
}
