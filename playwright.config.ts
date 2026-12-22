import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./apps/web/test",
  fullyParallel: true,
  workers: 2,
  timeout: 45_000,
  expect: { timeout: 15_000 },
  use: { baseURL: "http://127.0.0.1:3100", trace: "retain-on-failure" },
  webServer: {
    command: "pnpm --filter @chatops/web dev --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { CHATOPS_TEST_OUTPUT: "1" },
  },
});
