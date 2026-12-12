import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import os from "node:os";
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45000,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:5174",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
    viewport: { width: 1536, height: 960 },
  },
  webServer: [
    {
      command: "uv run uvicorn apps.api.main:app --host 127.0.0.1 --port 8766",
      cwd: path.resolve(import.meta.dirname, "../.."),
      url: "http://127.0.0.1:8766/api/health",
      reuseExistingServer: false,
      env: {
        FIREFLY_DATA_DIR: path.join(os.tmpdir(), `firefly-e2e-${Date.now()}`),
      },
    },
    {
      command: "pnpm exec vite --host 127.0.0.1 --port 5174",
      url: "http://127.0.0.1:5174",
      reuseExistingServer: false,
      env: { FIREFLY_API_URL: "http://127.0.0.1:8766" },
    },
  ],
});
