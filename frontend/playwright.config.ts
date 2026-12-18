import { defineConfig, devices } from '@playwright/test'

// Runs against the full app (FastAPI serving the built frontend).
// Start it first: `cd backend && uv run uvicorn app.main:app --port 8000`.
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:8000',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL } }],
})
