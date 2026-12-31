import type { Page } from '@playwright/test';
import { proba, ruchZniszczenia, zbudujModel } from '@strzemie/silnik';
import { pl, STARTOWA, wytrzyma, zSila } from './silnik.ts';
import { expect, odpowiedz, otworzGrupe, otworzWidok, przeciagnij, test, wpisz, zamknijGrupe, zMenu } from './zaplecze.ts';

/** Przy tej sile belka pęka także na średnich wytrzymałościach. */
const ZA_DUZO = zSila({ P: 200 });

function miejscePekniecia(): string {
  const wynik = proba(ZA_DUZO, { materialy: 'srednie' });
  if (!wynik.ok || wynik.proba.mnoznikGraniczny >= 1) throw new Error('Belka z testu ma pęknąć.');
  return pl(ruchZniszczenia(zbudujModel(ZA_DUZO), wynik.proba).x, 2);
}

const WYWROC_SIE_PRZED_ODDANIEM_FILMU = `
  const oddaj = self.postMessage.bind(self);
  self.postMessage = (wiadomosc, opcje) => {
    if (wiadomosc.wynik?.co === 'ruch') throw new Error('Film się nie policzył.');
    oddaj(wiadomosc, opcje);
  };
`;

async function przeciaz(page: Page): Promise<void> {
  await otworzGrupe(page, 'Obciążenia');
  await wpisz(page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' }), '200');
}

test('przeciążona belka pyta, gdzie pęknie, pokazuje to i mówi, gdzie pękła, a cofnięcie oddaje całą belkę', async ({ page }) => {
  await page.goto('/');
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));
  await przeciaz(page);
  await expect(odpowiedz(page)).toHaveText('Belka pęknie. Gdzie?');
  await przeciagnij(page, page.getByRole('slider', { name: 'Miejsce pęknięcia' }), 40, 0);
  await expect(odpowiedz(page)).toHaveText('Belka pęka: beton się kruszy');
  await expect(page.getByRole('button', { name: 'Zatrzymaj' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Jeszcze raz' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/^Twój wybór: \d,\d\d\sm\./)).toContainText(`ękła w ${miejscePekniecia()} m, bo tam zgina się najmocniej`);
  await page.getByRole('button', { name: /^Cofnij/ }).click();
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));
  await expect(page.getByRole('slider', { name: 'Chwila pęknięcia' })).toBeHidden();
  await expect(page.getByRole('slider', { name: 'Miejsce przekroju' })).toBeVisible();
});

test('kto przeciążył belkę, zanim program zdążył ją zbadać, też dostaje pytanie', async ({ page }) => {
  // Na wolnym urządzeniu pierwsze badanie trwa dłużej niż wpisanie liczby.
  let pusc = () => {};
  const gotowe = new Promise<void>((r) => { pusc = r; });
  await page.route(/zniszczenie\.worker/, async (r) => { await gotowe; await r.continue(); });
  await page.goto('/');
  await przeciaz(page);
  await expect(odpowiedz(page)).toHaveText('Belka nie wytrzyma');
  pusc();
  await expect(odpowiedz(page)).toHaveText('Belka pęknie. Gdzie?');
});

test('kto pominął pytanie, następnym razem od razu widzi pęknięcie i może wrócić do zgadywania', async ({ page }) => {
  await page.goto('/');
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));
  await przeciaz(page);
  await page.getByRole('button', { name: 'Pokaż od razu' }).click();
  await expect(odpowiedz(page)).toHaveText('Belka pęka: beton się kruszy');
  // Escape w trakcie ruchu przechodzi od razu do końca.
  await page.keyboard.press('Escape');
  await expect(page.getByText(`Pękła w ${miejscePekniecia()} m`)).toBeVisible();
  await page.getByRole('button', { name: /^Cofnij/ }).click();
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));
  await page.getByRole('button', { name: /^Ponów/ }).click();
  await expect(odpowiedz(page)).toHaveText('Belka pęka: beton się kruszy');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Zgadnij, gdzie' }).click();
  await expect(odpowiedz(page)).toHaveText('Belka pęknie. Gdzie?');
});

test('gdy obliczenie filmu się wywróci, pod belką stoi, gdzie i dlaczego pęka, a zmiana belki znowu działa', async ({ page }) => {
  await page.route(/zniszczenie\.worker/, async (r) => {
    const kod = await r.fetch();
    await r.fulfill({ response: kod, body: `${WYWROC_SIE_PRZED_ODDANIEM_FILMU}\n${await kod.text()}` });
  });
  await page.goto('/');
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));
  await przeciaz(page);
  await page.getByRole('button', { name: 'Pokaż od razu' }).click();
  await expect(odpowiedz(page)).toHaveText('Belka pęka: beton się kruszy');
  await expect(page.getByText(`Pęka w ${miejscePekniecia()} m, bo tam zgina się najmocniej`)).toContainText('Filmu nie ma, bo nie udało się go policzyć');
  await page.getByRole('button', { name: /^Cofnij/ }).click();
  await expect(odpowiedz(page)).toHaveText(wytrzyma(STARTOWA));
  await expect(page.getByText('Filmu nie ma, bo nie udało się go policzyć')).toBeHidden();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('belka utwierdzona w obu ścianach też pęka na oczach, zamiast zostawić pustą stronę', async ({ page }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Długość i podpory');
  for (const p of ['A', 'B']) {
    await page.getByRole('button', { name: new RegExp(`^Podpora ${p}, `) }).click();
    await page.getByRole('group', { name: 'Rodzaj podpory' }).getByRole('button', { name: 'Utwierdzenie', exact: true }).click();
  }
  await zamknijGrupe(page);
  await otworzGrupe(page, 'Obciążenia');
  await wpisz(page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' }), '400');
  await page.getByRole('button', { name: 'Pokaż od razu' }).click();
  await expect(odpowiedz(page)).toHaveText(/^Belka pęka: /);
  await page.keyboard.press('Escape');
  await expect(page.getByText(/^Pękła /)).toBeVisible();
  await page.reload();
  await expect(odpowiedz(page)).toHaveText(/^Belka pęka: /);
});

for (const [nazwa, gdzie] of [['Belka Gerbera', /^Pękła w \d,\d\d\sm, bo /], ['Połowa belki z łyżwą', /^Pękła przy łyżwie, bo /]] as const) {
  test(`${nazwa}: przeciążona pęka na oczach, a próba prowadzi ją do końca tak jak zwykłą`, async ({ page }) => {
    await page.goto('/');
    await zMenu(page, 'Przykładowe belki');
    const belka = page.getByRole('button', { name: new RegExp(nazwa) });
    await belka.click();
    await otworzGrupe(page, 'Obciążenia');
    await wpisz(page.getByRole('textbox', { name: 'Użytkowe, wartość, kN/m' }), '120');
    await page.getByRole('button', { name: 'Pokaż od razu' }).click();
    await expect(odpowiedz(page)).toHaveText('Belka pęka: beton się kruszy');
    await expect(page.getByRole('button', { name: 'Zatrzymaj' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByText(gdzie)).toBeVisible();

    await otworzWidok(page, 'Próba');
    await page.getByRole('button', { name: 'Pęka', exact: true }).click();
    await expect(page.getByRole('slider', { name: 'Chwila pęknięcia' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Od nowa', exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(gdzie)).toBeVisible();
  });
}

test.describe('z ekranu startowego', () => {
  test.use({ pierwszyRaz: true });

  test('płyta stropu przeciążona w danych stropu leży pęknięta, gdy ktoś ją otworzy, a mniejsze obciążenie oddaje całą', async ({ page }) => {
    const widok = (nazwa: 'Rzut' | '3D') => page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: nazwa, exact: true }).click();

    const plytaPrzyUzytkowym = async (q: string): Promise<void> => {
      await wpisz(page.getByRole('textbox', { name: 'Użytkowe, kN/m²' }), q);
      await widok('3D');
      await page.getByRole('region', { name: 'Elementy stropu' }).getByRole('button', { name: /^Płyta stropu/ }).click();
    };

    await page.goto('/');
    await page.getByRole('button', { name: 'Strop', exact: true }).click();
    await plytaPrzyUzytkowym('30');
    await expect(odpowiedz(page)).toHaveText(/^Płyta stropu pęka: /);
    await expect(page.getByRole('slider', { name: 'Chwila pęknięcia' })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/^Pękła w \d+,\d\d\sm, bo /)).toBeVisible();
    await page.getByRole('button', { name: 'Jeszcze raz' }).click();
    await expect(page.getByRole('button', { name: 'Zatrzymaj' })).toBeVisible();
    await expect(page.getByText('Tego nie udało się narysować.')).toBeHidden();
    await page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: 'Strop hali' }).click();
    await widok('Rzut');
    await plytaPrzyUzytkowym('6');
    await expect(page.getByRole('slider', { name: 'Miejsce przekroju' })).toBeVisible();
  });
});
