import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { klimatRamy } from '@strzemie/klimat';
import { jestZKlimatu, ramaWKombinacjach, wczytajDokument, zestawienieRygli, type Uklad } from '@strzemie/uklady';
import { narzedzie, naEkranie, Reka, rysunek } from './rysownik.ts';
import { expect, odpowiedz, otworzWidok, test, ustoi, wpisz, type Serwer } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const p = (x: number, y: number) => ({ x, y, z: 0 });

const schematy = (page: Page) => page.getByRole('region', { name: 'Schematy' });

const wiersz = (page: Page, nazwa: string | RegExp) => schematy(page).getByRole('button', { name: nazwa });

const pole = (page: Page, nazwa: string | RegExp) => page.getByRole('textbox', { name: nazwa });

const uklad = (page: Page, nazwa: RegExp) => page.getByRole('group', { name: 'Układ obciążenia' }).getByRole('button', { name: nazwa });

async function zapisana(page: Page, serwer: Serwer): Promise<Uklad> {
  await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();
  const d = wczytajDokument(await serwer.projekt());

  if (d.rodzaj !== 'uklad') throw new Error('To nie jest rama.');

  return d.uklad;
}

async function wybierz(page: Page, lista: string, opcja: RegExp | string): Promise<void> {
  await page.getByRole('combobox', { name: lista }).click();
  await page.getByRole('option', { name: opcja }).click();
}

async function naKlimat(page: Page, karta: 'Rama' | 'Rama z projektu'): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: karta, exact: true }).click();
  await page.getByRole('button', { name: 'Śnieg i wiatr' }).click();
  await expect(odpowiedz(page)).toHaveText(/^Śnieg do .*, wiatr do/);
}

const stoi = (page: Page) => ustoi(page, () => rysunek(page).getAttribute('data-kamera'));

const najM = (u: Uklad): number => {
  const r = ramaWKombinacjach(u);

  if (!r.ok) throw new Error();

  return Math.max(...zestawienieRygli(r).flatMap((w) => [w.ML, w.MP, w.Mmax].map((k) => Math.abs(k.wartosc))));
};

const zgodneZNorma = (u: Uklad): void => {
  const k = klimatRamy(u, u.klimat!);

  if (!k.ok) throw new Error(k.powod);
  expect(u.obciazenia.filter((o) => jestZKlimatu(u.przypadki.find((q) => q.id === o.przypadek)!))).toEqual(k.obciazenia);
};

test('od miejscowości do obwiedni: śnieg i wiatr trafiają na ramę same i wykluczają się same', async ({ page, serwer }) => {
  await naKlimat(page, 'Rama z projektu');
  await wybierz(page, 'Miejscowość', 'Suwałki');
  await expect(page.getByRole('combobox', { name: 'Strefa śniegu' })).toContainText('4');
  await expect(pole(page, /^Wysokość nad morzem/)).toHaveValue('186');
  await wpisz(pole(page, /^Rozstaw ram/), '5');
  await expect(odpowiedz(page)).toHaveText(/^Śnieg do 6,4\s*kN\/m/);
  await expect(page.getByRole('img', { name: 'SN1, Śnieg równy' })).toContainText('6,4');
  await page.getByRole('button', { name: 'Zastąp śnieg i wiatr na ramie' }).click();
  await expect(wiersz(page, 'Obwiednia')).toHaveAttribute('aria-pressed', 'true');
  const u = await zapisana(page, serwer);
  expect(u.klimat).toMatchObject({ miejscowosc: 'Suwałki', snieg: { strefa: 4 }, hala: { rozstaw: 5 } });
  expect(new Set(u.przypadki.filter((q) => q.dzialanie !== 'G').map((q) => `${q.dzialanie} ${q.grupa}`))).toEqual(new Set(['B undefined', 'snieg snieg', 'wiatr wiatr']));
  zgodneZNorma(u);
  await expect(odpowiedz(page)).toContainText(najM(u).toFixed(1).replace('.', ','));
  await expect(schematy(page).getByRole('button', { name: /^WIATR\d+ .*mnożnik/ })).toHaveCount(1);
});

test('wartość własna jest podpisana, wchodzi do kroków i da się z niej wrócić', async ({ page }) => {
  await naKlimat(page, 'Rama');
  await wybierz(page, 'Miejscowość', 'Kielce');
  await wybierz(page, 'Strefa śniegu', /^2/);
  await expect(page.getByRole('combobox', { name: 'Strefa śniegu, własna' })).toContainText('2');
  await page.getByRole('button', { name: 'Wróć do wartości domyślnej: strefa 3' }).click();
  await expect(page.getByRole('combobox', { name: 'Strefa śniegu', exact: true })).toContainText('3');
  await page.getByRole('button', { name: 'Więcej', exact: true }).click();
  await wpisz(pole(page, /^Śnieg na gruncie/), '2');
  await expect(pole(page, /^Śnieg na gruncie, własny/)).toHaveValue('2');
  await expect(odpowiedz(page)).toHaveText(/^Śnieg do 9,6\s*kN\/m/);
  await page.getByRole('button', { name: 'Śnieg na dachu' }).click();
  await expect(page.getByText('PN-EN 1991-1-3, 4.1', { exact: true })).toBeVisible();
  await expect(page.getByText(/załączników z 2010 r\. nie sprawdziliśmy u źródła/)).toBeVisible();
  await page.getByRole('button', { name: /^Wróć do wartości domyślnej: 1,20/ }).click();
  await expect(odpowiedz(page)).toHaveText(/^Śnieg do 5,8\s*kN\/m/);
  await page.keyboard.press('Escape');
  await expect(rysunek(page)).toBeVisible();
});

test('układ poprawiony ręką jest oznaczony, zostaje przy zmianach i wraca do policzonego', async ({ page, serwer }) => {
  await naKlimat(page, 'Rama z projektu');
  await page.getByRole('button', { name: /na ramie$/ }).click();
  await wiersz(page, /^SN1/).click();
  await page.getByRole('button', { name: /^Obciążenia/ }).click();
  await page.getByRole('button', { name: /^Obciążenie, rygiel GH/ }).click();
  await wpisz(pole(page, 'Na początku, kN/m'), '9');
  await page.keyboard.press('Escape');
  await expect(wiersz(page, /^SN1 .*własny/)).toBeVisible();
  await page.getByRole('button', { name: 'Śnieg i wiatr' }).click();
  await wpisz(pole(page, /^Rozstaw ram/), '4');
  await expect.poll(async () => {
    const u = await zapisana(page, serwer);

    return [u.klimat!.hala.rozstaw, ...u.obciazenia.flatMap((o) => (o.przypadek === 'SN1' && 'q1' in o ? [o.q1] : []))];
  }).toEqual([4, 9, expect.closeTo(4.32, 6)]);
  await page.getByRole('button', { name: /Wróć do policzonego/ }).click();
  await expect.poll(async () => (await zapisana(page, serwer)).przypadki.every((q) => q.dzialanie === 'G' || q.dzialanie === 'B' || jestZKlimatu(q))).toBe(true);
  zgodneZNorma(await zapisana(page, serwer));
});

test('schematy palcem: rama, obwiednia i dwa śniegi bez myszy', async ({ page, isMobile, serwer }) => {
  test.skip(!isMobile, 'Tylko na ekranie dotykowym.');
  await page.goto('/');
  await page.getByRole('button', { name: 'Narysuj sam' }).tap();
  await expect(rysunek(page)).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  const dotyk = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...punkty: readonly (readonly [number, number])[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: punkty.map(([x, y], id) => ({ x, y, id })) });
  const stuknij = async (x: number, y: number) => { await stoi(page); const gdzie = await naEkranie(page, p(x, y)); await dotyk('touchStart', gdzie); await dotyk('touchEnd'); };

  const pociagnij = async (a: readonly [number, number], b: readonly [number, number]) => {
    await stoi(page);
    const [od, dokad] = [await naEkranie(page, p(...a)), await naEkranie(page, p(...b))];
    await dotyk('touchStart', od);

    for (let i = 1; i <= 5; i++) await dotyk('touchMove', [od[0] + ((dokad[0] - od[0]) * i) / 5, od[1] + ((dokad[1] - od[1]) * i) / 5]);
    await dotyk('touchEnd');
  };

  for (const [ile, a, b] of [[1, [0, 0], [0, 3]], [2, [0, 3], [4, 3]], [3, [4, 3], [4, 0]]] as const) {
    await pociagnij(a, b);
    await expect(rysunek(page)).toHaveAttribute('aria-label', new RegExp(`prętów: ${ile}`));
  }

  await narzedzie(page, 'Podpora').tap();

  for (const x of [0, 4]) await stuknij(x, 0);
  await narzedzie(page, 'Podpora').tap();
  await page.getByRole('button', { name: 'Śnieg i wiatr' }).tap();
  await page.getByRole('button', { name: 'Połóż na ramie' }).tap();
  await expect(odpowiedz(page)).toHaveText(/^Moment do/);

  for (const q of [6, 11]) {
    await schematy(page).getByRole('button', { name: /Schemat$/ }).tap();
    await page.getByRole('menuitem', { name: 'Śnieg' }).tap();
    await page.getByRole('button', { name: 'Połóż obciążenie' }).tap();
    await stuknij(1.4, 3);
    await wpisz(pole(page, 'Wartość, kN/m'), String(q));
    await narzedzie(page, 'Obciążenie').tap();
    await expect(narzedzie(page, 'Obciążenie')).toHaveAttribute('aria-pressed', 'false');
    await expect(rysunek(page).getByText(new RegExp(`^${q}\\s*kN/m$`))).toBeVisible();
  }

  const u = await zapisana(page, serwer);
  const reka = u.przypadki.filter((q) => q.dzialanie === 'snieg' && !jestZKlimatu(q));
  expect(reka.map((q) => q.grupa)).toEqual(['snieg', 'snieg']);
  expect(reka.map((q) => u.obciazenia.flatMap((o) => (o.przypadek === q.id && 'q1' in o ? [o.q1] : [])))).toEqual([[6], [11]]);
});

test.describe('mysz', () => {
  test.beforeEach(({ isMobile }) => { test.skip(isMobile, 'Palec ma własny test.'); });

  test('węzeł w ręku zmienia halę, a śnieg i wiatr idą za nią, razem w jednym kroku cofania', async ({ page, serwer }) => {
    await naKlimat(page, 'Rama');
    await page.getByRole('button', { name: /na ramie$/ }).click();
    await stoi(page);
    const przed = await zapisana(page, serwer);
    const r = new Reka(page);
    await page.keyboard.press('Escape');

    for (const x of [6, 0]) await r.pociagnij(await naEkranie(page, p(x, 4)), await naEkranie(page, p(x, 5)));
    await expect.poll(async () => {
      const u = await zapisana(page, serwer);
      const k = klimatRamy(u, u.klimat!);

      return k.ok && k.dane.hala;
    }).toMatchObject({ okap: 5, dach: { rodzaj: 'plaski' } });
    zgodneZNorma(await zapisana(page, serwer));

    for (let i = 0; i < 2; i++) await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(async () => (await zapisana(page, serwer)).obciazenia).toEqual(przed.obciazenia);
  });

  test('rygiel ze słupkiem w przęśle to jeden wiersz tabeli i jedna belka', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Rama', exact: true }).click();
    await stoi(page);
    const r = new Reka(page);
    await r.klawisz('r');
    await r.pociagnij(await naEkranie(page, p(2, 4)), await naEkranie(page, p(2, 5)));
    await r.klawisz('Escape');
    await r.klawisz('Escape');
    await expect(rysunek(page)).toHaveAttribute('aria-label', /prętów: 5/);
    await page.getByRole('button', { name: 'Obwiednia kombinacji' }).click();
    await otworzWidok(page, 'Obliczenia');
    const rygle = page.getByRole('region', { name: 'Rygle', exact: true }).getByRole('rowheader');
    await expect(rygle).toHaveText(['Rygiel CD']);
    await page.getByRole('button', { name: /^Rygiel CD, moment w przęśle/ }).click();
    await expect(odpowiedz(page)).toHaveText(/^Rygiel CD/);
    await expect(page.getByRole('button', { name: /^Długość i podpory/ })).toContainText(/6(,0+)?\s*m/);
  });

  test('uderzenie wchodzi do obwiedni kombinacją wyjątkową', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Rama z projektu' }).click();
    await schematy(page).getByRole('button', { name: /Schemat$/ }).click();
    await page.getByRole('menuitem', { name: /^Wyjątkowe/ }).click();
    await narzedzie(page, 'Siła').click();
    const r = new Reka(page);
    await stoi(page);
    const [x, y] = await naEkranie(page, p(0, 1.2));
    await r.pociagnij([x, y], [x + 60, y]);
    await r.pisz('900');
    await r.klawisz('Enter');

    for (let i = 0; i < 2; i++) await r.klawisz('Escape');
    await wiersz(page, 'Obwiednia').click();
    await expect(wiersz(page, /^WYJ1 .*mnożnik 1$/)).toBeVisible();
    await r.najedz(await naEkranie(page, p(0, 1.2)));
    await expect(page.locator('[data-kombinacja]')).toContainText('1·WYJ1, kombinacja wyjątkowa');
  });
});

test('dostępność: śnieg i wiatr, z krokami i rzadszymi polami', async ({ page }) => {
  await naKlimat(page, 'Rama z projektu');
  await page.getByRole('button', { name: 'Wiatr', exact: true }).click();
  await uklad(page, /^WIATR\s*3\b/).click();
  await page.getByRole('button', { name: 'Więcej', exact: true }).click();
  await page.getByRole('button', { name: 'Wiatr w poprzek hali' }).click();
  await expect(page.getByText('PN-EN 1991-1-4, tabl. 7.1').first()).toBeVisible();
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} | ${n.any[0]?.message ?? v.help}`))).toEqual([]);
});
