import { defineConfig } from '@playwright/test';

const CI = Boolean(process.env.CI);

const KARTA_GRAFICZNA = ['--use-angle=metal', '--ignore-gpu-blocklist'];

const PROCESOR_LICZY_TYLKO_BRYLE_A_NIE_CALA_STRONE = ['--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'];

const OBRAZ = process.platform === 'darwin' ? KARTA_GRAFICZNA : PROCESOR_LICZY_TYLKO_BRYLE_A_NIE_CALA_STRONE;

const KOMPUTER = { viewport: { width: 1440, height: 900 } };

export default defineConfig({
  testDir: 'aplikacja/web/e2e',
  globalSetup: './aplikacja/web/e2e/zbuduj.ts',
  fullyParallel: true,
  forbidOnly: CI,
  timeout: CI ? 150_000 : 30_000,
  expect: { timeout: CI ? 20_000 : 7_000 },
  reporter: CI ? [['github'], ['list']] : 'list',
  use: { actionTimeout: CI ? 20_000 : 7_000, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', ...KOMPUTER, launchOptions: { args: OBRAZ } } },
    // axe czyta drzewo strony, które w obu przeglądarkach jest to samo. Różnią się tylko pułapki fokusu z Base UI, a te nie są nasze.
    { name: 'webkit', testIgnore: /dostepnosc/, use: { browserName: 'webkit', ...KOMPUTER } },
    { name: 'telefon', use: { browserName: 'chromium', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, launchOptions: { args: OBRAZ } } },
  ],
});
