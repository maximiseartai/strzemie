import type { Page } from '@playwright/test';
import type { Uklad } from '@strzemie/uklady';
import { PRZYKLADY } from '../src/przemieszczenia/zadania.ts';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { jestObok, teksty } from './lista.ts';
import { expect, odpowiedz, otworzWidok, test, zMenu } from './zaplecze.ts';

const GUBIONE = 'leży poza prętem i nie jest liczona';

function zPojazdemWystajacymPozaPret(uklad: Uklad): Uklad {
  const zamiast = uklad.obciazenia.find((o) => o.rodzaj === 'liniowe');

  return {
    ...uklad, obciazenia: uklad.obciazenia.map((o) => (o === zamiast
      ? { id: o.id, przypadek: o.przypadek, rodzaj: 'pojazd' as const, przejazd: false, prety: o.prety, x: o.x2 - 1, osie: [{ dx: 0, P: 20 }, { dx: 3, P: 20 }] } : o)),
  };
}

async function otworzDokument(page: Page, projekt: Uklad): Promise<void> {
  await page.addInitScript((kopia) => {
    if (sessionStorage.getItem('strzemie.roboczy') === null) localStorage.setItem('strzemie.roboczy', kopia);
  }, JSON.stringify({ projekt, zrodlo: null, zapisany: false }));

  await page.goto('/');
}

const ostrzezenia = (page: Page) => page.getByRole('list', { name: 'Ostrzeżenia' });

test('każda metoda, która liczy układ, pokazuje ostrzeżenie rachunku', async ({ page }) => {
  await otworzDokument(page, zPojazdemWystajacymPozaPret(PRZYKLADY.rama.uklad()));
  await zMenu(page, 'Mechanika budowli');

  const lista = page.getByRole('combobox', { name: 'Metoda', exact: true });
  const opcje = page.getByRole('option');
  await lista.click();
  await expect(opcje.last()).toBeVisible();
  const metody = await teksty(opcje);
  await page.keyboard.press('Escape');

  expect(metody.length).toBeGreaterThan(5);

  const wyborUkladu = page.getByRole('combobox', { name: 'Układ', exact: true });
  const zWlasnymiDanymi: { metoda: string; zdanie: string }[] = [];

  for (const metoda of metody) {
    await lista.click();
    await page.getByRole('option', { name: metoda, exact: true }).click();
    await expect(lista).toHaveText(metoda);

    if (await jestObok(lista, wyborUkladu)) await expect(ostrzezenia(page), metoda).toContainText(GUBIONE);
    else zWlasnymiDanymi.push({ metoda, zdanie: await odpowiedz(page).innerText() });
  }

  expect(zWlasnymiDanymi.map((q) => q.metoda)).toEqual(['Wypadkowa układu sił', 'Układ tarcz', 'Łuk kołowy', 'Płyta kołowa']);

  await wyborUkladu.click();
  await page.getByRole('option', { name: PRZYKLADY.rama.nazwa, exact: true }).click();
  await expect(ostrzezenia(page)).toHaveCount(0);

  for (const { metoda, zdanie } of zWlasnymiDanymi) {
    await lista.click();
    await page.getByRole('option', { name: metoda, exact: true }).click();
    await expect(odpowiedz(page), 'metoda bez wyboru układu nie zależy od układu').toHaveText(zdanie);
  }
});

test('rama ostrzega o osi pojazdu poza prętem, a rygiel, słup i stopa z tej ramy podają liczby bez niego i nie mówią, że wytrzymają', async ({ page }) => {
  await otworzDokument(page, zPojazdemWystajacymPozaPret(zbudujZaczatek('projekt')));
  await expect(odpowiedz(page)).toHaveText(/^Moment do/);
  await expect(ostrzezenia(page)).toContainText(GUBIONE);
  await otworzWidok(page, 'Obliczenia');

  const elementy = [
    { tabela: 'Rygle', przycisk: /^Rygiel DE, moment nad prawym słupem/, zdanie: /^Rygiel DE/ },
    { tabela: 'Słupy', przycisk: /^Słup BE, N max/, zdanie: /^Słup BE/ },
    { tabela: 'Stopy', przycisk: /^Otwórz stopę pod słupem B, N max/, zdanie: /^Stopa / },
  ];

  const kolumna = page.getByRole('region', { name: 'Odpowiedź' });

  for (const { tabela, przycisk, zdanie } of elementy) {
    await page.getByRole('region', { name: tabela, exact: true }).getByRole('button', { name: przycisk }).click();
    await expect(odpowiedz(page), tabela).toHaveText(zdanie);
    await expect(odpowiedz(page), 'liczba bez werdyktu „wytrzyma”').toHaveText(/bez pominiętego obciążenia ma .*\d/);
    await expect(kolumna, tabela).toContainText(GUBIONE);
    await kolumna.getByRole('button', { name: 'Rama z projektu' }).click();
  }
});
