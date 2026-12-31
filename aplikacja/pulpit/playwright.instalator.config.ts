import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e/instalator',
  globalSetup: ['../../narzedzia/przegladarki/pulpit.ts'],
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  timeout: 180_000,
  expect: { timeout: 30_000 },
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  outputDir: 'test-results',
});
