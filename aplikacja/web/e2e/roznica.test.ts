/** Skąd różnica: wpisany wynik, tabela ze schowka, plik z Robota i żebro na podciągu. Oczekiwane liczby są policzone tutaj, na kartce. */
import { readFileSync } from 'node:fs';
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { dane, expect, menuBelki, odpowiedz, test, zapisana, zMenu } from './zaplecze.ts';

/** Belka startowa: 6 m, ciężar własny 0,3·0,5·25, warstwy 8, użytkowe 10 kN/m i stałe 30 kN w x = 2 m. */
const [L, g, q, P, a] = [6, 0.3 * 0.5 * 25 + 8, 10, 30, 2];
/** Największy moment i reakcja A przy danych współczynnikach. Zero siły poprzecznej leży za siłą skupioną. */
function sily(gG: number, gQ: number): { M: number; R: number } {
  const [w, F] = [gG * g + gQ * q, gG * P];
  const R = (w * L) / 2 + (F * (L - a)) / L;
  const x = (R - F) / w;
  return { M: R * x - (w * x ** 2) / 2 - F * (x - a), R };
}
const M610ab = Math.max(sily(1.35, 1.05).M, sily(0.85 * 1.35, 1.5).M);
const { M: M610, R: R610 } = sily(1.35, 1.5);
const pl = (v: number, miejsca: number) => v.toFixed(miejsca).replace('.', ',');

const pole = (page: Page, nazwa: RegExp | string) => page.getByRole('textbox', { name: nazwa });
const powody = (page: Page) => page.getByRole('list', { name: 'Powody, które pasują' }).getByRole('button');
const wykres = (page: Page) => page.getByRole('img', { name: /^(Moment zginający|Potrzebne pręty|Nośność|Siła poprzeczna)/ });
const plik = (nazwa: string) => ({ name: `${nazwa}.str`, mimeType: 'text/plain', buffer: readFileSync(new URL(`../../../pakiety/silnik/testy/pliki-str/${nazwa}.str`, import.meta.url)) });

test('wpisany moment prowadzi do kombinacji 6.10, a przełącznik przesuwa linię na cudzy wynik', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Porównaj z innym wynikiem');
  await expect(odpowiedz(page)).toHaveText('Wpisz wynik z innego programu albo z kartki');
  // Zanim ktoś cokolwiek wpisze, można sprawdzić, ile zmienia każdy powód.
  await expect(page.getByRole('list', { name: 'Wszystkie powody' }).getByRole('button', { name: /^Inna kombinacja/ })).toContainText('+10,6%');
  await pole(page, /^Moment w przęśle/).fill(pl(M610, 1));
  await expect(odpowiedz(page)).toHaveText('Najpewniej: inna kombinacja obciążeń');
  await expect(wykres(page)).toHaveAccessibleName(new RegExp(`twój wynik ${pl(M610, 1)}.*Strzemię ${pl(M610ab, 1)}`));
  // Sama proporcja to nie dowód: tak samo wygląda źle wpisane obciążenie.
  await expect(page.getByText(`obciążenie większe o ${pl((M610 / M610ab - 1) * 100, 1)}%`)).toBeVisible();
  await expect(page.getByText(new RegExp(`Reakcja\\sA powinna wtedy wyjść ${pl(R610, 1)}`))).toBeVisible();
  const linia = wykres(page).locator('path[class*="linia"]');
  const przed = await linia.getAttribute('d');
  const cudza = await wykres(page).locator('path[class*="cudza"]').getAttribute('d');
  await powody(page).click();
  await expect(powody(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(linia).toHaveAttribute('d', cudza!);
  await powody(page).click();
  await expect(linia).toHaveAttribute('d', przed!);
});

test('moment i reakcja spoza listy powodów: program mówi, że nie wie', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Porównaj z innym wynikiem');
  await pole(page, /^Moment w przęśle/).fill(pl(M610ab * 1.23, 1));
  await pole(page, /^Reakcja A/).fill('121');
  await expect(odpowiedz(page)).toHaveText('Żaden znany powód nie pasuje');
  await expect(powody(page)).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Wszystkie powody' }).getByRole('button', { name: /^Bez ciężaru własnego/ })).toBeVisible();
});

test('ten sam wynik nie dostaje powodu, a tekst zamiast liczby ma komunikat', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Porównaj z innym wynikiem');
  await pole(page, /^Moment w przęśle/).fill(String(Math.round(M610ab)));
  await expect(odpowiedz(page)).toHaveText('To ten sam wynik');
  await pole(page, /^Moment w przęśle/).fill('sto');
  await expect(page.getByText('To nie jest liczba.')).toBeVisible();
  await page.getByRole('button', { name: 'Dodaj: Inna liczba' }).click();
  await page.getByRole('menuitem', { name: 'Nośność w przęśle' }).click();
  await expect(pole(page, /^Nośność w przęśle/)).toBeFocused();
});

test('tabela z programu, w którym plus rozciąga górę, i sprawdzenie przekroju pod jej siłami', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Porównaj z innym wynikiem');
  await page.getByRole('button', { name: 'Wklej tabelę' }).click();
  const [w, F, R] = [1.35 * g + 1.5 * q, 1.35 * P, R610];
  const wiersze = Array.from({ length: 13 }, (_, i) => i / 2).map((x) => [x, -(R * x - (w * x ** 2) / 2 - F * Math.max(0, x - a)), x < a ? R - w * x : R - w * x - F].map((v) => pl(v, 2)).join('\t'));
  await pole(page, 'Tabela z siłami').fill(['x [m]\tMy [kNm]\tVz [kN]', ...wiersze].join('\n'));
  await expect(page.getByText('Odczytano 13 wierszy.')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Dodatni moment rozciąga' }).getByRole('button', { name: 'Górę' })).toHaveAttribute('aria-pressed', 'true');
  await expect(odpowiedz(page)).toHaveText('Najpewniej: inna kombinacja obciążeń');
  await expect(page.getByText(/^Ten przekrój wytrzyma sił/)).toContainText('zginanie');
  await page.getByRole('button', { name: 'Usuń tabelę' }).click();
  await expect(pole(page, /^Moment w przęśle/)).toBeVisible();
});

test('belka z pliku .str otwiera się z przegubem i obciążeniami', async ({ page, serwer }) => {
  await page.goto('/');
  await zMenu(page, 'Belka z Robota');
  await page.getByLabel('Plik z Robota').setInputFiles(plik('belka-z-przegubem'));
  await expect(odpowiedz(page)).toHaveText(/^Belka 15,00\sm, 4 podpory$/);
  await page.getByRole('button', { name: 'Otwórz belkę' }).click();
  await expect(dane(page)).toBeVisible();
  const p = await zapisana(page, serwer);
  expect(p.belka.podpory.map((s) => s.x)).toEqual([0, 5, 10, 15]);
  expect(p.belka.przeguby).toMatchObject([{ x: 6.5 }]);
  expect(p.przekroj).toEqual({ ksztalt: 'prostokat', b: 300, h: 550 });
});

test('rama z pliku: wybór prętów i pytanie o obciążenie, którego nazwa nic nie mówi', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Belka z Robota');
  const rama = plik('rama');
  await page.getByLabel('Plik z Robota').setInputFiles({ ...rama, buffer: Buffer.from(rama.buffer.toString('utf8').replace('Q1', 'przypadek trzeci')) });
  await expect(page.getByRole('heading', { name: 'Czym są te obciążenia?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Otwórz belkę' })).toBeDisabled();
  await page.getByRole('combobox', { name: 'Rodzaj obciążenia: przypadek trzeci' }).click();
  await page.getByRole('option', { name: 'Użytkowe B: biura' }).click();
  await expect(page.getByRole('button', { name: 'Otwórz belkę' })).toBeEnabled();
  await page.getByRole('button', { name: /^Pręt 7/ }).click();
  await expect(odpowiedz(page)).toHaveText(/^Belka 4,00\sm/);
});

test('uszkodzony plik mówi, której linii nie rozumie, a plik upuszczony na bryłę otwiera tę samą stronę', async ({ page }) => {
  await page.goto('/');
  await expect(menuBelki(page)).toBeVisible();
  const { buffer } = plik('uszkodzony');
  const dt = await page.evaluateHandle((tekst) => { const d = new DataTransfer(); d.items.add(new File([tekst], 'uszkodzony.str')); return d; }, buffer.toString('utf8'));
  await page.dispatchEvent('main', 'drop', { dataTransfer: dt });
  await expect(page.getByRole('list', { name: 'Czego nie zrozumiałem' })).toContainText('Linia 9. Węzeł to numer i dwie współrzędne.');
});

test('żebro hali z liczbami wykładowcy: trzy powody naraz, każdy z własnym przełącznikiem', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Przykładowe belki');
  const karta = page.getByRole('button', { name: 'Strop hali, żebro' });
  await karta.click();
  // Na dotyku pierwsze stuknięcie pokazuje opis, a belkę otwiera przycisk w nim.
  const otworz = page.getByRole('button', { name: 'Otwórz belkę' });
  if (await otworz.isVisible()) await otworz.click();
  await expect(menuBelki(page)).toContainText('Strop hali, żebro');
  await zMenu(page, 'Porównaj z innym wynikiem');
  // Liczby z projektu na Politechnice Wrocławskiej (research/22c, rozdział 4). Moment w osi podpory, a niżej w jej licu.
  await pole(page, /^Moment w przęśle 1/).fill('150,1');
  await pole(page, /^Moment nad B/).fill('-186,2');
  await page.getByRole('button', { name: 'Dodaj: Inna liczba' }).click();
  await page.getByRole('menuitem', { name: 'Moment w przęśle 2' }).click();
  await pole(page, /^Moment w przęśle 2/).fill('108,3');
  await expect(odpowiedz(page)).toHaveText('Trzy powody naraz');
  await expect(powody(page)).toHaveText([/^Inna kombinacja obciążeńSamo 6\.10b/, /^Ciężar z innym współczynnikiem w każdym przęśle$/, /^Moment w osi podpory/]);
  const linia = wykres(page).locator('path[class*="linia"]').last();
  const cudza = await wykres(page).locator('path[class*="cudza"]').last().getAttribute('d');
  for (const nr of [0, 1, 2]) {
    await expect(linia).not.toHaveAttribute('d', cudza!);
    await powody(page).nth(nr).click();
  }
  await expect(linia).toHaveAttribute('d', cudza!);
  await pole(page, /^Moment nad B/).fill('-162');
  await expect(odpowiedz(page)).toHaveText('Dwa powody naraz');
  await expect(powody(page)).toHaveText([/^Inna kombinacja obciążeń/, /^Ciężar z innym współczynnikiem/]);
});

test('moment nad podciągiem wraca, gdy podciąg jest wyższy', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Przykładowe belki');
  await page.getByRole('button', { name: 'Dlaczego w Robocie zniknął moment nad podciągiem?' }).click();
  await expect(odpowiedz(page)).toHaveText('Dlaczego w Robocie zniknął moment nad podciągiem?');
  const suwak = page.getByRole('slider', { name: 'Wysokość podciągu, mm' });
  const zdanie = page.getByRole('region', { name: 'Odpowiedź' }).getByRole('paragraph').first();
  // Tabela z research/23, rozdział 7: 300 × 500 daje 12 i 99, a 400 × 1500 daje 100 i 68 kNm.
  await expect(zdanie).toContainText(/Moment w osi podciągu to 12 zamiast 103\skNm, a w przęśle 99 zamiast 67/);
  await suwak.fill('1500');
  await expect(zdanie).toContainText(/to 100 zamiast 103\skNm, a w przęśle 68/);
  await suwak.fill('500');
  await page.getByRole('checkbox', { name: 'Płyta pracuje razem z podciągiem' }).check();
  await expect(zdanie).toContainText(/to 57 zamiast 103/);
});

test('strony przechodzą axe bez poważnych naruszeń', async ({ page }) => {
  await page.goto('/');
  const zbadaj = async (ekran: string) => {
    await page.waitForTimeout(600);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect.soft(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 160)}`)), ekran).toEqual([]);
  };
  await zMenu(page, 'Porównaj z innym wynikiem');
  await zbadaj('pusta');
  await pole(page, /^Moment w przęśle/).fill(pl(M610, 1));
  await powody(page).click();
  await zbadaj('włączony powód');
  await page.getByRole('button', { name: 'Co zmienia każdy powód' }).click();
  await zbadaj('wszystkie powody');
  await page.getByRole('button', { name: 'Wklej tabelę' }).click();
  await pole(page, 'Tabela z siłami').fill('x;M\n0;0\n3;150\n4;abc\n6;0');
  await zbadaj('tabela');
  await zMenu(page, 'Belka z Robota');
  await zbadaj('Robot bez pliku');
  await page.getByLabel('Plik z Robota').setInputFiles(plik('uszkodzony'));
  await zbadaj('Robot z plikiem');
  await zMenu(page, 'Przykładowe belki');
  await page.getByRole('button', { name: 'Dlaczego w Robocie zniknął moment nad podciągiem?' }).click();
  await zbadaj('podciąg');
});
