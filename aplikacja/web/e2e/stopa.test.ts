/**
 * Stopa od ekranu startowego: prawdziwe zadanie z zajęć, siła i krawędzie w ręku, zapis i link.
 *
 * Zadanie to stopa pod słupem hali z materiałów Politechniki Wrocławskiej, http://minch.pl/projekt/Hala%20zelbetowa.pdf, rozdz. 7. Rozwiązanie
 * sprawdza przebicie tylko na obwodzie, który cały leży poza stopą, a bliżej słupa beton jest wykorzystany w 108%.
 */
import type { Locator, Page } from '@playwright/test';
import type { ElementStopa, Uklad } from '@strzemie/uklady';
import { bezUwag } from './axe.ts';
import { expect, KLATKA, menuBelki, odpowiedz, otworzWidok, poRuchu, przeciagnij, test, wpisz, zMenu, type Serwer } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const uchwyt = (page: Page, co: string): Locator => page.locator(`[data-uchwyt="${co}"]`);
/** Pole, w które trafia mysz. */
const chwyt = (page: Page, co: 'sila' | 'bokL' | 'bokB' | 'wysokosc' | 'slup' | `warstwa-${number}`): Locator => uchwyt(page, co).locator('[class*="_pole_"]').first();
const zapisana = async (page: Page, serwer: Serwer): Promise<ElementStopa> => {
  await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();
  return ((await serwer.projekt()) as unknown as Uklad).elementy![0] as ElementStopa;
};
const otworz = async (page: Page): Promise<void> => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Stopa', exact: true }).click();
  await expect(odpowiedz(page)).toHaveText('Stopa spełnia warunki');
  await expect(chwyt(page, 'sila')).toBeVisible();
};
const wiersz = (page: Page, nazwa: string): Locator => page.getByRole('region', { name: 'Dane stopy' }).getByRole('button', { name: new RegExp(`^${nazwa}`) }).and(page.locator('[aria-keyshortcuts]'));
const pole = (page: Page, nazwa: string | RegExp): Locator => page.getByRole('region', { name: 'Dane stopy' }).getByRole('textbox', { name: nazwa }).first();
const wybierz = async (page: Page, nazwa: string, opcja: string): Promise<void> => {
  await page.getByRole('combobox', { name: nazwa }).click();
  await page.getByRole('option', { name: opcja, exact: true }).click();
};

/** Wpisuje zadanie z Wrocławia tak, jak przepisuje się je z kartki. */
async function wroclaw(page: Page): Promise<void> {
  await otworz(page);
  await wiersz(page, 'Kształt').click();
  await wpisz(pole(page, 'Długość L, m'), '2,3');
  await wpisz(pole(page, 'Szerokość B, m'), '2,3');
  await wpisz(pole(page, 'Wysokość, m'), '0,65');
  await wpisz(pole(page, 'Wzdłuż L, mm'), '450');
  await wpisz(pole(page, 'Wzdłuż B, mm'), '450');
  await wpisz(pole(page, 'Głębokość spodu, m'), '1,1');
  await wpisz(pole(page, /^Ciężar zasypki/), '18,5');
  await wpisz(pole(page, /^Posadzka nad stopą/), '6');
  await page.getByRole('checkbox', { name: 'Leży na stałe z obu stron' }).check();
  await wiersz(page, 'Grunt').click();
  await page.getByRole('button', { name: 'Znam φ i c' }).click();
  await wpisz(pole(page, /^Ciężar gruntu/), '18,5');
  await wpisz(pole(page, /^Kąt tarcia φ/), '32');
  await wiersz(page, 'Siły ze słupa').click();
  await page.getByRole('button', { name: 'Obliczeniowe' }).click();
  for (const [nazwa, v] of [['V', '4463'], ['M L', '12,6'], ['H L', '3,48'], ['M B', '12,6'], ['H B', '3,48']] as const) await wpisz(pole(page, new RegExp(`^${nazwa}, obliczeniowe`)), v);
  await wiersz(page, 'Zbrojenie').click();
  for (const nr of [0, 1]) await wpisz(page.getByRole('textbox', { name: 'Liczba prętów, szt.' }).nth(nr), '23');
  await page.getByRole('combobox', { name: 'Średnica' }).nth(1).click();
  await page.getByRole('option', { name: '⌀16 mm' }).click();
  await wiersz(page, 'Materiały').click();
  await wybierz(page, 'Stal', '34GS');
}

test('zadanie z Wrocławia: słup przebija stopę bliżej, niż sprawdza rozwiązanie, a wyższa stopa wystarcza', async ({ page, serwer }) => {
  test.slow();
  await wroclaw(page);
  await expect(odpowiedz(page)).toHaveText('Słup przebije stopę');
  await odpowiedz(page).getByRole('button').click();
  await expect(page.getByRole('button', { name: /^Przebicie 108%/ })).toBeVisible();
  // W źródle zbrojenie podzielono przez f_yk, więc 46,2 cm² nie wystarcza na 50,6 cm².
  await page.getByRole('button', { name: /^Zginanie wzdłuż L 1\d\d%/ }).click();
  await expect(page.getByRole('button', { name: /^Zbrojenie na zginanie/ })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('main').locator('[data-rozdzial="zginanie"] li').filter({ hasText: /^Zginanie wzdłuż L/ })).toContainText(/50,\d+ > 46,2/);

  await otworzWidok(page, 'Wykresy');
  const obwod = page.getByRole('region', { name: 'Przebicie' }).getByRole('slider', { name: 'Obwód przebicia' });
  await expect(obwod).toHaveAttribute('aria-valuetext', '0,39 m od słupa, beton wykorzystany w 108%');
  await otworzWidok(page, '3D');
  // Wyższa stopa: dwa razy 5 cm wyżej z klawiatury, a na końcu dobór znajduje najmniejszą.
  await uchwyt(page, 'wysokosc').focus();
  for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowUp');
  await expect(uchwyt(page, 'wysokosc')).toHaveAttribute('aria-valuetext', '0,75 m');
  await expect(odpowiedz(page)).not.toHaveText('Słup przebije stopę');
  await page.getByRole('button', { name: 'Dobierz najmniejszą' }).click();
  await expect(odpowiedz(page)).toHaveText('Stopa spełnia warunki', { timeout: 20_000 });
  const e = await zapisana(page, serwer);
  expect(e.stopa.stopnie).toHaveLength(1);
  expect(e.stopa.stopnie[0]!.h).toBeGreaterThan(0.65);
  expect(e.sily![0]!.sily).toEqual({ rodzaj: 'obliczeniowe', razem: { V: 4463, H: { L: 3.48, B: 3.48 }, M: { L: 12.6, B: 12.6 } } });
});

test('słabsza warstwa głębiej i strefa przemarzania zmieniają odpowiedź, a bez warstw osiadanie ma liczbę i mówi, skąd jest', async ({ page, serwer }) => {
  await otworz(page);
  const odpowiedzZOpisem = page.getByRole('region', { name: 'Odpowiedź' });
  await expect(odpowiedzZOpisem).toContainText(/Osiadanie, \d+,\d\smm, jest dla gruntu z tablic, bo nie podano warstw z badań\./);
  await wiersz(page, 'Kształt').click();
  await wybierz(page, 'Miejscowość', 'Suwałki');
  await expect(odpowiedzZOpisem).toContainText('grunt przemarza do 1,4 m');
  await wiersz(page, 'Grunt').click();
  await page.getByRole('button', { name: 'Znam φ i c' }).click();
  await page.getByRole('checkbox', { name: 'Słabsza warstwa głębiej' }).check();
  await wpisz(pole(page, /^Jej kąt tarcia/), '8');
  await expect(odpowiedz(page)).toHaveText('Słabsza warstwa nie wytrzyma nacisku');

  const { stopa, grunt } = await zapisana(page, serwer);
  expect(stopa.przemarzanie).toEqual({ glebokosc: 1.4, miejscowosc: 'Suwałki' });
  expect(grunt).toMatchObject({ rodzaj: 'parametry', slabsza: { fi: 8 } });
  await page.getByRole('checkbox', { name: 'Słabsza warstwa głębiej' }).uncheck();
  await expect(odpowiedz(page)).toHaveText('Stopa spełnia warunki');
});

test('profil gruntu: dwie słabsze warstwy, woda pod ciśnieniem i granica w ręku', async ({ page, serwer }) => {
  await otworz(page);
  await page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: 'Wpisz warstwy gruntu' }).click();
  await expect(page.getByRole('region', { name: 'Odpowiedź' })).not.toContainText('gruntu z tablic');
  await page.getByRole('region', { name: 'Dane stopy' }).getByRole('button', { name: /^Ił/ }).click();
  await wybierz(page, 'Rodzaj gruntu', 'Piasek średni, Ps');
  await page.getByRole('button', { name: 'Dodaj: Warstwa niżej' }).click();
  await wpisz(pole(page, /^Od terenu/), '2,2');
  await page.getByRole('button', { name: 'Dodaj: Warstwa niżej' }).click();
  await wpisz(pole(page, /^Od terenu/), '3,6');
  await page.getByRole('checkbox', { name: 'Woda pod ciśnieniem' }).check();
  await wpisz(pole(page, /^Ustabilizowana na/), '1');

  await otworzWidok(page, 'Wykresy');

  const profil = page.getByRole('region', { name: 'Grunt' });

  await expect(profil.getByRole('group', { name: /Glina piaszczysta od 2,2 m, Piasek średni od 3,6 m\. Decyduje strop warstwy na 2,2 m/ })).toBeVisible();
  await expect(profil.locator('[data-plaszczyzna]')).toHaveCount(3);
  await przeciagnij(page, chwyt(page, 'warstwa-1'), 0, 30);
  await expect(uchwyt(page, 'warstwa-1')).toHaveAttribute('aria-valuetext', /^(?:2,[3-9]|3,[0-5])\d? m pod terenem$/);

  const { grunt } = await zapisana(page, serwer);

  if (grunt.rodzaj !== 'profil') throw new Error(grunt.rodzaj);

  expect(grunt.warstwy.map(({ rodzaj }) => rodzaj)).toEqual(['piasekSredni', 'glinaPiaszczysta', 'piasekSredni']);
  expect(grunt.warstwy[1]!.strop).toBeGreaterThan(2.3);
  expect(grunt.warstwy[2]!.wodaUstabilizowana).toBe(1);

  await profil.getByRole('button', { name: /^Osiadanie \d+,\d\s*mm$/ }).click();
  await expect(profil.locator('[data-osiadanie]')).toContainText(/s = \d+,\d\s*mm, do \d,\d+\s*m/);
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('main').getByRole('button', { name: /^Głębsze warstwy/ }).click();
  await expect(page.getByRole('region', { name: 'Zestawienie warstw' }).getByRole('row')).toHaveCount(3);
  await expect(page.getByRole('main').locator('[data-rozdzial="warstwy"] h4')).toHaveText([/^Glina piaszczysta na/, /^Piasek średni na 3,6 m/]);
  await page.getByRole('main').getByRole('button', { name: /^Osiadanie/ }).click();
  await expect(page.getByRole('region', { name: 'Warstewki' }).getByRole('row').last()).toHaveText(/^Razem\d+,\d\d$/);
  await otworzWidok(page, 'Wykresy');
  await wpisz(pole(page, /^Ustabilizowana na/), '-3');
  await expect(odpowiedz(page)).toHaveText('Woda wypchnie dno wykopu');

  await page.getByRole('region', { name: 'Przebicie' }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('region', { name: 'Przebicie' }).getByRole('slider')).toBeInViewport();
});

test('siła w ręku odsuwa się od środka, część stopy się odrywa, a cofnięcie to jeden krok', async ({ page, serwer }) => {
  await otworz(page);
  await otworzWidok(page, 'Wykresy');
  const rzut = page.getByRole('region', { name: 'Rzut' });
  await expect(rzut.getByRole('group')).toHaveAttribute('aria-label', /dociska 100% podstawy, największy nacisk 276\s*kPa/);
  await przeciagnij(page, rzut.locator('[data-uchwyt="sila"] circle').last(), 60, 0);
  await expect(rzut.getByRole('group')).toHaveAttribute('aria-label', /dociska [4-9]\d% podstawy/);
  await expect(rzut.getByText(/^odrywa się \d+%$/)).toBeVisible();
  await expect(odpowiedz(page)).toHaveText('Grunt nie wytrzyma nacisku');
  const { sily } = await zapisana(page, serwer);
  const [{ sily: s }] = sily as [NonNullable<ElementStopa['sily']>[number]];
  if (s.rodzaj !== 'charakterystyczne') throw new Error();
  expect(s.stale.M.L).toBeGreaterThan(200);
  expect(s.stale.V).toBe(480);
  await page.getByRole('banner').getByRole('button', { name: /^Cofnij/ }).click();
  await expect(odpowiedz(page)).toHaveText('Stopa spełnia warunki');
});

test('krawędź, wysokość i słup na bryle idą za myszą', async ({ page }) => {
  await otworz(page);
  await przeciagnij(page, chwyt(page, 'bokB'), 10, 40);
  await expect(wiersz(page, 'Kształt')).toContainText(/2,6\s×\s(2,[1-9]|3)/);
  await przeciagnij(page, chwyt(page, 'wysokosc'), 0, -30);
  await expect(wiersz(page, 'Kształt')).toContainText(/×\s(0,[6-9]|1)/);
  await przeciagnij(page, chwyt(page, 'slup'), 30, -6);
  await expect(uchwyt(page, 'slup')).toHaveAttribute('aria-label', /przesunięty o 0,\d+ i/);
});

test.describe('mysz i klawiatura', () => {
  test('przeciągana siła zmienia bryłę, liczby i zdanie w tej samej klatce, a Esc w połowie niczego nie zostawia', async ({ page }) => {
    await otworz(page);
    const r = (await chwyt(page, 'sila').boundingBox())!;
    const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 6, y, { steps: 2 });
    const { zmiany, czas } = await uchwyt(page, 'sila').evaluate((el, [px, py]) => {
      const stan = () => [document.querySelector('[data-rysunek] svg')!.innerHTML, document.querySelector('[aria-label="Odpowiedź"]')!.textContent].join('\n');
      let [poprzedni, ile] = [stan(), 0];
      const start = performance.now();
      const razy = 20;
      for (let i = 1; i <= razy; i++) {
        el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: px + 6 + i * 8, clientY: py - i }));
        const teraz = stan();
        if (teraz !== poprzedni) ile++;
        poprzedni = teraz;
      }
      return { zmiany: ile, czas: (performance.now() - start) / razy };
    }, [x, y] as const);
    expect(zmiany, 'każdy ruch od razu widać').toBe(20);
    expect(czas, 'jeden ruch mieści się w klatce').toBeLessThan(KLATKA);
    await expect(odpowiedz(page)).toHaveText('Grunt nie wytrzyma nacisku');
    await page.keyboard.press('Escape');
    await expect(odpowiedz(page)).toHaveText('Stopa spełnia warunki');
    await page.mouse.up();
    await expect(page.getByRole('banner').getByRole('button', { name: /^Cofnij/ })).toBeDisabled();
  });

  test('siła idzie za kursorem jeden do jednego', async ({ page }) => {
    await otworz(page);
    await page.keyboard.press('3');
    const srodek = async () => { const r = await poRuchu(page, uchwyt(page, 'sila').locator('circle').last()); return [r.x + r.width / 2, r.y + r.height / 2] as const; };
    const [x, y] = await srodek();
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y + 45, { steps: 6 });
    const [x2, y2] = await srodek();
    expect(Math.abs(x2 - x - 60)).toBeLessThan(4);
    expect(Math.abs(y2 - y - 45)).toBeLessThan(4);
    await page.mouse.up();
  });

  test('obręcz przebicia odsuwa się od słupa, pokazuje obie liczby, a dwuklik wraca do najgorszego miejsca', async ({ page }) => {
    await otworz(page);
    await otworzWidok(page, 'Wykresy');
    const przebicie = page.getByRole('region', { name: 'Przebicie' });
    const suwak = przebicie.getByRole('slider', { name: 'Obwód przebicia' });
    const najgorszy = await suwak.getAttribute('aria-valuetext');
    await przeciagnij(page, suwak.locator('circle').last(), 150, 0);
    await expect(suwak).not.toHaveAttribute('aria-valuetext', najgorszy!);
    await otworzWidok(page, '3D');
    // Obręcz na bryle to ten sam obwód co na wykresie.
    await expect(uchwyt(page, 'obwod')).toHaveAttribute('aria-valuetext', (await suwakTekst(page))!);
    await uchwyt(page, 'obwod').focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
    await expect(uchwyt(page, 'obwod')).toContainText(/vEd 0,\d\d ≤ vRd 0,\d\d\s*MPa/);
    await page.keyboard.press('Escape');
    await otworzWidok(page, 'Wykresy');
    await suwak.locator('circle').last().dblclick();
    await expect(suwak).toHaveAttribute('aria-valuetext', najgorszy!);
  });
  const suwakTekst = (page: Page) => uchwyt(page, 'obwod').first().getAttribute('aria-valuetext');

  test('wspornik w licu albo 0,15 za licem: obie liczby widać przed wyborem', async ({ page, serwer }) => {
    await otworz(page);
    await otworzWidok(page, 'Wykresy');
    const wybor = page.getByRole('group', { name: 'Gdzie zaczyna się wspornik' });
    await expect(wybor.getByRole('button', { name: /^0,15 za licem 299,1/ })).toHaveAttribute('aria-pressed', 'true');
    await wybor.getByRole('button', { name: /^W licu 270,3/ }).click();
    await expect(page.getByRole('region', { name: 'Przekrój' }).getByText(/^M = 270,3/)).toBeVisible();
    expect((await zapisana(page, serwer)).opcje).toEqual({ przekroj: 'lico' });
  });

  test('zapis, odświeżenie i link niosą całą stopę do drugiej przeglądarki', async ({ page, serwer, drugieOkno, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await otworz(page);
    await wiersz(page, 'Kształt').click();
    await page.getByRole('button', { name: 'Stopa schodkowa' }).click();
    await wpisz(pole(page, 'Długość L, m'), '3');
    const wzor = await zapisana(page, serwer);
    await page.reload();
    await expect(wiersz(page, 'Kształt')).toContainText('3,0 × 2,0 × 0,5');
    await zMenu(page, 'Skopiuj link do konstrukcji');
    await expect(page.getByText('Skopiowano link')).toBeVisible();
    await drugieOkno.goto(await page.evaluate(() => navigator.clipboard.readText()));
    await expect(wiersz(drugieOkno, 'Kształt')).toContainText('3,0 × 2,0 × 0,5');
    await drugieOkno.getByRole('button', { name: 'Zapisz u siebie' }).click();
    await expect.poll(async () => (await serwer.lista()).length).toBe(2);
    expect(await zapisana(drugieOkno, serwer)).toEqual(wzor);
    // Z listy wraca się prosto do stopy, a nie do rysunku ramy.
    await zMenu(page, 'Nowa belka');
    await expect(odpowiedz(page)).toHaveText(/^Belka wytrzyma/);
    await zMenu(page, 'Projekty');
    await page.getByRole('dialog').getByRole('button', { name: /^Stopa pod słupem/ }).first().click();
    await expect(chwyt(page, 'sila')).toBeVisible();
    await expect(menuBelki(page)).toHaveText(/^Stopa pod słupem/);
  });

  test('ława: siły na metr, bez przebicia, a współczynniki gruntu mówią, skąd są', async ({ page }) => {
    await otworz(page);
    await page.keyboard.press('k');
    await page.getByRole('button', { name: 'Ława pod ścianą, pasek 1 m' }).click();
    await expect(odpowiedz(page)).toHaveText('Stopa spełnia warunki');
    await expect(uchwyt(page, 'obwod')).toHaveCount(0);
    await page.getByRole('banner').getByRole('button', { name: 'Widok', exact: true }).click();
    await page.getByRole('tab', { name: 'Norma' }).click();
    await expect(page.getByText('samego załącznika jeszcze nie otworzyliśmy')).toBeVisible();
    await otworzWidok(page, 'Obliczenia');
    await page.getByRole('button', { name: /^Nośność gruntu/ }).click();
    await expect(page.getByRole('main').getByText('samego załącznika jeszcze nie otworzyliśmy')).toHaveCount(2);
  });
});


test('dostępność: bryła', async ({ page }) => {
  await otworz(page);
  await bezUwag(page);
});

for (const wiersze of [['Kształt', 'Grunt', 'Siły ze słupa'], ['Zbrojenie', 'Materiały']]) {
  test(`dostępność: ${wiersze.join(', ')}`, async ({ page }) => {
    await otworz(page);

    for (const w of wiersze) {
      await wiersz(page, w).click();
      await bezUwag(page, w);
    }
  });
}

test('dostępność: grunt z φ i c, wykresy', async ({ page }) => {
  await otworz(page);
  await wiersz(page, 'Grunt').click();
  await page.getByRole('button', { name: 'Znam φ i c' }).click();
  await page.getByRole('checkbox', { name: 'Słabsza warstwa głębiej' }).check();
  await bezUwag(page);
  await wiersz(page, 'Grunt').click();
  await otworzWidok(page, 'Wykresy');
  await bezUwag(page);
});

test('dostępność: obliczenia i pasek obok nich', async ({ page }) => {
  await otworz(page);
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('button', { name: /^Przebicie/ }).click();
  await bezUwag(page);
  await page.getByRole('banner').getByRole('button', { name: 'Widok', exact: true }).click();
  await bezUwag(page);
  await page.getByRole('tab', { name: 'Norma' }).click();
  await bezUwag(page);
});

test('obliczenia stopy przewijają się kółkiem do samego końca, także nad otwartym paskiem', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await otworz(page);
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('banner').getByRole('button', { name: 'Widok', exact: true }).last().click();
  const koniec = page.getByRole('main').getByRole('button', { name: 'Założenia' });
  await expect(koniec).not.toBeInViewport();
  await page.getByRole('button', { name: /^Nośność gruntu/ }).hover();
  await page.mouse.wheel(0, 4000);
  await expect(koniec).toBeInViewport();
});
