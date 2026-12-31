import { defineConfig } from '@playwright/test';

const CI = Boolean(process.env.CI);
/** Bryła rysuje się przez WebGL. Na Macu robi to karta graficzna, a maszyna bez karty liczy obraz procesorem. */
const OBRAZ = process.platform === 'darwin' ? ['--use-angle=metal', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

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
    { name: 'chromium', testIgnore: UKLAD_MALEGO_LAPTOPA, use: { browserName: 'chromium', ...KOMPUTER, launchOptions: { args: OBRAZ } } },
    { name: 'maly-laptop', testMatch: UKLAD_MALEGO_LAPTOPA, use: { browserName: 'chromium', ...MALY_LAPTOP, launchOptions: { args: OBRAZ } } },
  ],
});
