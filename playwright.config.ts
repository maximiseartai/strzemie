import { defineConfig } from '@playwright/test';

const CI = Boolean(process.env.CI);

const KARTA_GRAFICZNA = ['--use-angle=metal', '--ignore-gpu-blocklist'];

const PROCESOR_LICZY_TYLKO_BRYLE_A_NIE_CALA_STRONE = ['--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'];

const OBRAZ = process.platform === 'darwin' ? KARTA_GRAFICZNA : PROCESOR_LICZY_TYLKO_BRYLE_A_NIE_CALA_STRONE;

const PASKI_PRZEWIJANIA_WIDAC_JAK_NA_WINDOWSIE = ['--hide-scrollbars'];

const KOMPUTER = { viewport: { width: 1440, height: 900 } };

const MALY_LAPTOP = { viewport: { width: 1264, height: 607 } };

const UKLAD_MALEGO_LAPTOPA = /maly-laptop\.test\.ts$/;

export default defineConfig({
  testDir: 'aplikacja/web/e2e',
  globalSetup: ['./narzedzia/przegladarki/jeden-projekt-naraz.ts', './aplikacja/web/e2e/zbuduj.ts'],
  fullyParallel: true,
  workers: 2,
  forbidOnly: CI,
  timeout: CI ? 150_000 : 30_000,
  expect: { timeout: CI ? 20_000 : 7_000 },
  reporter: CI ? [['github'], ['list']] : 'list',
  use: { actionTimeout: CI ? 20_000 : 7_000, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', testIgnore: UKLAD_MALEGO_LAPTOPA, use: { browserName: 'chromium', ...KOMPUTER, launchOptions: { args: OBRAZ, ignoreDefaultArgs: PASKI_PRZEWIJANIA_WIDAC_JAK_NA_WINDOWSIE } } },
    { name: 'maly-laptop', testMatch: UKLAD_MALEGO_LAPTOPA, use: { browserName: 'chromium', ...MALY_LAPTOP, launchOptions: { args: OBRAZ, ignoreDefaultArgs: PASKI_PRZEWIJANIA_WIDAC_JAK_NA_WINDOWSIE } } },
  ],
});
