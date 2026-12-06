import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { globalSetup: ["tests/globalSetup.ts"], fileParallelism: false, testTimeout: 20000, hookTimeout: 20000 },
});
