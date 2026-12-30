/** Słup od karty na starcie: zadanie z zajęć, ciąganie siły, punktu i prętów, zapis i link, słup z ramy i słup pod belką. */
import { AxeBuilder } from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import type { ElementSlup, Uklad } from '@strzemie/uklady';
import { rysunek } from './rysownik.ts';
import { expect, menuBelki, odpowiedz, otworzGrupe, otworzWidok, przeciagnij, test, wpisz, zMenu, type Serwer } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const krzywa = (page: Page): Locator => page.getByRole('group', { name: /^Krzywa nośności/ });
const grupa = async (page: Page, nazwa: string): Promise<void> => {
  const wiersz = page.getByRole('region', { name: 'Dane słupa' }).getByRole('button', { name: new RegExp(`^${nazwa}( |$)`) }).and(page.locator('[aria-keyshortcuts]'));
  if ((await wiersz.count()) === 0) await page.locator('[aria-keyshortcuts][aria-expanded="true"]').click();
  if ((await wiersz.getAttribute('aria-expanded')) !== 'true') await wiersz.click();
};
const pole = (page: Page, nazwa: string): Locator => page.getByRole('region', { name: 'Dane słupa' }).getByRole('textbox', { name: nazwa });
const wybierz = async (page: Page, lista: string, opcja: string): Promise<void> => {
  await page.getByRole('combobox', { name: lista, exact: true }).click();
  await page.getByRole('option').filter({ has: page.getByText(opcja, { exact: true }) }).click();
  // Zamykana lista znika przez chwilę, a następna ma te same pozycje.
  await expect(page.getByRole('option')).toHaveCount(0);
};
async function nowySlup(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Słup', exact: true }).click();
  await expect(odpowiedz(page)).toHaveText(/^Słup wytrzyma, zapas \d+%$/);
}
const zapisany = async (page: Page, serwer: Serwer): Promise<Uklad> => {
  await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();
  return (await serwer.projekt()) as unknown as Uklad;
};
const prety = (page: Page): Locator => page.locator('[data-pret]');

/**
 * Projekt stropu hali z Politechniki Wrocławskiej, słup 450 × 450 z C25/30 i 4⌀32. Nośność przy tej sile, 85,4 kNm, potwierdza structuralcodes 0.8.0
 * w testach silnika, a najmniejszy moment to 4463 · 0,02 = 89,3 kNm. Słup jest o włos za słaby.
 */
async function hala(page: Page): Promise<void> {
  await nowySlup(page);
  await grupa(page, 'Wysokość i podpory');
  await wpisz(pole(page, 'Wysokość, m'), '4,15');
  for (const os of ['Oś y', 'Oś z']) await wybierz(page, os, 'Podana');
  for (const i of [0, 1]) await wpisz(pole(page, 'l₀, m').nth(i), '2,449');
  await grupa(page, 'Kształt');
  await wpisz(pole(page, 'Szerokość b, mm'), '450');
  await wpisz(pole(page, 'Wysokość h, mm'), '450');
  await grupa(page, 'Materiały');
  await wybierz(page, 'Beton', 'C25/30');
  await grupa(page, 'Zbrojenie');
  await wpisz(pole(page, 'Wzdłuż boku b, szt.'), '2');
  await wpisz(pole(page, 'Wzdłuż boku h, szt.'), '2');
  await wybierz(page, 'Średnica', '⌀32');
  await wpisz(pole(page, 'Otulina strzemion, mm'), '21,5');
  await grupa(page, 'Siły');
  await wpisz(pole(page, 'Siła N, kN'), '4463,1');
  await wpisz(pole(page, 'Moment na górze, kNm'), '12,6');
  await wpisz(pole(page, 'Moment na dole, kNm'), '-1,9');
}

test('zadanie z Wrocławia: słup hali jest o włos za słaby, a dobór znajduje pręty, które wystarczą', async ({ page, isMobile }) => {
  await hala(page);
  await expect(odpowiedz(page)).toHaveText('Słup nie wytrzyma');
  if (!isMobile) await page.getByRole('button', { name: 'Oś y' }).click();
  await expect(krzywa(page)).toHaveAccessibleName(isMobile ? /nośność przy tej sile/ : /razem z drugim rzędem 89,3\s*kNm, nośność przy tej sile 85,4\s*kNm$/);
  if (isMobile) await page.locator('[aria-keyshortcuts][aria-expanded="true"]').click();
  await page.getByRole('button', { name: 'Dobierz pręty' }).click();
  await expect(odpowiedz(page)).toHaveText(/^Słup wytrzyma/);
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('button', { name: /^Zginanie wokół osi y/ }).click();
  await expect(page.getByText('Najmniejszy mimośród').first()).toBeVisible();
});

test('słup zapisuje się sam, wraca po odświeżeniu i otwiera się z linku na drugim komputerze', async ({ page, serwer, context, browserName, drugieOkno }) => {
  await hala(page);
  const u = await zapisany(page, serwer);
  expect(u.przekroje[0]).toMatchObject({ rodzaj: 'ksztalt', ksztalt: { b: 450, h: 450 } });
  expect((u.elementy![0] as ElementSlup).zbrojenie.prety).toMatchObject({ dol: { liczba: 2, srednica: 32 } });
  await page.reload();
  await expect(odpowiedz(page)).toHaveText('Słup nie wytrzyma');
  test.skip(browserName !== 'chromium', 'Tylko Chromium pozwala testowi czytać schowek.');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await zMenu(page, 'Skopiuj link do słupa');
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('#');
  await drugieOkno.goto(await page.evaluate(() => navigator.clipboard.readText()));
  await expect(odpowiedz(drugieOkno)).toHaveText('Słup nie wytrzyma');
  await expect(krzywa(drugieOkno)).toBeVisible();
});

test('siła, punkt na krzywej i pręt idą za ręką, a każde pociągnięcie to jeden krok cofania', async ({ page, isMobile }) => {
  await nowySlup(page);
  const start = await krzywa(page).getAttribute('aria-label');
  const cofnij = async () => { await page.getByRole('button', { name: /^Cofnij/ }).click(); await expect(krzywa(page)).toHaveAttribute('aria-label', start!); };
  await przeciagnij(page, page.locator('[data-uchwyt="gora"] rect'), 14, 0);
  await expect(krzywa(page)).not.toHaveAttribute('aria-label', start!);
  await cofnij();
  await przeciagnij(page, page.locator('g[data-uchwyt="punkt"]'), 50, -30);
  await expect(krzywa(page)).not.toHaveAttribute('aria-label', start!);
  await cofnij();
  if (isMobile) await grupa(page, 'Zbrojenie');
  await expect(prety(page)).toHaveCount(8);
  const zNaroza = prety(page).first();
  await przeciagnij(page, zNaroza, -90, 0);
  await expect.poll(() => prety(page).count()).toBeGreaterThan(8);
  await expect(krzywa(page)).not.toHaveAttribute('aria-label', start!);
  await cofnij();
  await expect(prety(page)).toHaveCount(8);
});

test('ciągnięty pręt zmienia krzywą, liczbę prętów i odpowiedź w tej samej klatce, a ślad poprzedniej krzywej zostaje do puszczenia', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Mysz i palec idą tą samą drogą.');
  await nowySlup(page);
  const r = (await prety(page).first().boundingBox())!;
  const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 12, y, { steps: 3 });
  const [przed, po] = await page.evaluate(([x0, y0]) => {
    const zbierz = () => ({ krzywa: document.querySelector('[data-krzywa]')!.getAttribute('d'), pretow: document.querySelectorAll('[data-pret]').length, zdanie: document.querySelector('h1')!.textContent });
    const przedtem = zbierz();
    document.querySelector('[data-pret]')!.closest('svg')!.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientX: x0! - 110, clientY: y0! }));
    // Bez czekania: wszystko ma być na ekranie, zanim zdarzenie się skończy.
    return [przedtem, zbierz()] as const;
  }, [x, y]);
  expect(po.krzywa).not.toBe(przed.krzywa);
  expect(po.pretow).toBeGreaterThan(przed.pretow);
  expect(po.zdanie).not.toBe(przed.zdanie);
  await page.mouse.move(x - 110, y);
  await page.mouse.up();
  await expect(prety(page)).toHaveCount(po.pretow);
});

test('wskazany punkt krzywej ma nazwę z zajęć, a strzałki działają tak samo jak ręka', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Podgląd jest dla myszy.');
  await nowySlup(page);
  await page.getByRole('button', { name: 'Oś y' }).click();
  const k = (await krzywa(page).locator('[data-krzywa]').boundingBox())!;
  await page.mouse.move(k.x + k.width / 2 + 3, k.y + 3);
  await expect(krzywa(page).getByText('Samo ściskanie')).toBeVisible();
  const uchwyt = page.locator('g[data-uchwyt="punkt"]');
  const przed = await uchwyt.getAttribute('aria-label');
  await uchwyt.focus();
  await uchwyt.press('ArrowRight');
  await expect(uchwyt).not.toHaveAttribute('aria-label', przed!);
  await prety(page).first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(prety(page)).toHaveCount(10);
});

test('próba: obciążenie rośnie do końca nośności, a suwak prowadzi dalej do wyboczenia', async ({ page }) => {
  await nowySlup(page);
  const zapas = Number(/(\d+)%/.exec((await odpowiedz(page).textContent())!)![1]);
  await otworzWidok(page, 'Próba');
  await page.getByRole('button', { name: 'Dokładaj obciążenie' }).click();
  await expect(page.getByRole('button', { name: 'Od początku' })).toBeVisible({ timeout: 15_000 });
  // Zapas z odpowiedzi i koniec próby to ta sama liczba.
  await expect(page.getByRole('region', { name: 'Obciążenie' }).getByText(new RegExp(`^${100 + zapas}% sił`))).toBeVisible();
  await page.getByRole('button', { name: 'Wyboczenie' }).click();
  await expect(page.getByText(/^Słup się wybacza/)).toBeVisible();
  const suwak = page.getByRole('slider', { name: 'Obciążenie' });
  await suwak.press('Home');
  await expect(page.getByText('Słup bez obciążenia')).toBeVisible();
});

test('trzy drogi do długości wyboczeniowej stoją obok siebie, a kliknięta liczy słup od nowa', async ({ page, serwer }) => {
  await nowySlup(page);
  await grupa(page, 'Wysokość i podpory');
  await page.getByRole('button', { name: /^Wspornik/ }).click();
  await otworzWidok(page, 'Wykresy');
  const drogi = page.getByRole('group', { name: 'Trzy drogi do długości wyboczeniowej' });
  await expect(drogi.getByRole('button', { name: /^Rysunek 5.7, l₀ 10,00/ })).toHaveAttribute('aria-pressed', 'true');
  await drogi.getByRole('button', { name: /^Podatność węzłów, l₀ 10,91/ }).click();
  await expect(drogi.getByRole('button', { name: /^Podatność węzłów/ })).toHaveAttribute('aria-pressed', 'true');
  expect(((await zapisany(page, serwer)).elementy![0] as ElementSlup).wyboczenie?.pion).toEqual({ droga: 'wezly' });
});

test('słup kliknięty w ramie otwiera się jak rygiel, a jego zbrojenie wraca do ramy', async ({ page, serwer }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rama', exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
  await page.getByRole('button', { name: /^Pręty/ }).click();
  await page.getByRole('button', { name: /^Słup AC/ }).click();
  await expect(page.getByText(/program jeszcze nie sprawdza/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Otwórz jak słup' }).click();
  await expect(odpowiedz(page)).toHaveText(/^Słup AC wytrzyma/);
  await expect(page.getByText(/Pręty są przykładowe/)).toBeVisible();
  await page.getByRole('button', { name: 'Dobierz pręty' }).click();
  await expect(page.getByText(/Pręty są przykładowe/)).toHaveCount(0);
  expect((await zapisany(page, serwer)).elementy).toMatchObject([{ rodzaj: 'slup', prety: ['AC'] }]);
  await page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: 'Rama', exact: true }).click();
  await expect(rysunek(page)).toBeVisible();
  // Rama wie już, że ten słup wytrzyma, a cofnięcie zdejmuje z niego pręty.
  await expect(page.getByText(/^Słup AC wytrzyma/)).toBeVisible();
  await page.getByRole('button', { name: /^Cofnij/ }).click();
  await expect(page.getByText(/^Słup AC wytrzyma/)).toHaveCount(0);
});

test('słup pod belką dostaje jej reakcję, a powrót oddaje belkę', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Belka', exact: true }).click();
  await otworzGrupe(page, 'Długość i podpory');
  await page.getByRole('button', { name: /^Podpora/ }).first().click();
  const reakcja = /([\d,]+)\s*kN$/.exec((await page.locator('dt', { hasText: 'Reakcja' }).first().locator('xpath=following-sibling::dd').innerText()).trim())![1]!;
  await page.getByRole('button', { name: 'Policz słup pod belką' }).click();
  await expect(odpowiedz(page)).toHaveText(/^Słup /);
  await expect(krzywa(page)).toHaveAccessibleName(new RegExp(`Siła ${reakcja}`));
  await page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: 'Belka stropowa' }).click();
  await expect(odpowiedz(page)).toHaveText(/^Belka wytrzyma/);
  await expect(menuBelki(page)).toHaveText('Belka stropowa');
});

test('stopa pod słupem dostaje jego siły, a powrót oddaje ten sam słup', async ({ page }) => {
  await nowySlup(page);
  const slup = await odpowiedz(page).innerText();
  await page.getByRole('button', { name: 'Policz stopę' }).click();
  await expect(odpowiedz(page)).toHaveText(/^Stopa /);
  await expect(page.getByRole('region', { name: 'Dane stopy' }).getByRole('button', { name: /^Siły ze słupa/ })).toHaveText(/1\s?400/);
  await page.getByRole('button', { name: 'Słup', exact: true }).first().click();
  await expect(odpowiedz(page)).toHaveText(slup);
  await expect(page.getByRole('button', { name: 'Policz stopę' })).toBeVisible();
});

test('bez uwag o dostępności na każdym widoku słupa', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'axe czyta drzewo strony, które w obu przeglądarkach jest to samo.');
  const bezUwag = async () => {
    await page.waitForTimeout(350);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect.soft(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} | ${n.any[0]?.message ?? v.help}`))).toEqual([]);
  };
  await nowySlup(page);
  await bezUwag();
  for (const nazwa of ['Wysokość i podpory', 'Kształt', 'Materiały', 'Zbrojenie', 'Siły']) {
    await grupa(page, nazwa);
    await bezUwag();
  }
  await page.locator('[aria-keyshortcuts][aria-expanded="true"]').click();
  await odpowiedz(page).getByRole('button').click();
  await bezUwag();
  for (const widok of ['Wykresy', 'Próba', 'Obliczenia'] as const) {
    await otworzWidok(page, widok);
    await bezUwag();
  }
});
