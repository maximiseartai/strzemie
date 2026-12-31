import { defineConfig } from '@playwright/test';

const CI = Boolean(process.env.CI);

/** Testy zbudowanej aplikacji. Najpierw `npm run spakuj`. Okna nie pokazują się na ekranie, a każdy test ma własne dane. */
export default defineConfig({
  testDir: 'e2e',
  testIgnore: 'instalator/**',
  globalSetup: ['../../narzedzia/przegladarki/pulpit.ts', './e2e/przygotuj.ts'],
  fullyParallel: true,
  forbidOnly: CI,
  workers: CI ? 3 : 2,
  timeout: CI ? 120_000 : 30_000,
  expect: { timeout: CI ? 30_000 : 7_000 },
  reporter: CI ? [['github'], ['list']] : 'list',
  outputDir: 'test-results',
});
