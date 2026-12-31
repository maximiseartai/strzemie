import type { Page } from '@playwright/test';
import { czteryCyfry, najwiekszeUgiecie, odPrzyczyn, rownanieClebscha, wedlugPrzyczyn, zRownania } from '@strzemie/metody';
import { policzUklad } from '@strzemie/uklady';
import { PRZYKLADY } from '../src/przemieszczenia/zadania.ts';
import { bezUwag } from './axe.ts';
import { expect, przeciagnij, test, zMenu } from './zaplecze.ts';

const odpowiedz = (page: Page) => page.getByRole('region', { name: 'Odpowiedź' });

const krok = (page: Page, id: string) => page.locator(`[data-krok-metody="${id}"]`);

async function wybierz(page: Page, lista: string, opcja: string): Promise<void> {
  await page.getByRole('combobox', { name: lista, exact: true }).click();
  await page.getByRole('option', { name: opcja, exact: true }).click();
  await expect(page.getByRole('option')).toHaveCount(0);
}

async function otworz(page: Page, uklad: string): Promise<void> {
  await page.goto('/');
  await zMenu(page, 'Mechanika budowli');
  await wybierz(page, 'Układ', uklad);
  await wybierz(page, 'Metoda', 'Linia ugięcia');
}

function rownanie() {
  const wynik = policzUklad(wedlugPrzyczyn(PRZYKLADY.belkaZWysiegnikiem.uklad()));

  if (!wynik.ok) throw new Error('przykład jest zmienny');

  const r = rownanieClebscha(odPrzyczyn(wynik, ['sily']));

  if (!r.ok) throw new Error(r.powod);

  return r.rownanie;
}

test('linia ugięcia: od momentu jednym wzorem do ugięcia w punkcie wskazanym ręką', async ({ page }) => {
  const r = rownanie();
  await otworz(page, PRZYKLADY.belkaZWysiegnikiem.nazwa);
  await expect(odpowiedz(page).getByRole('heading')).toContainText(`${czteryCyfry(1000 * Math.abs(najwiekszeUgiecie(r).ugiecie))} mm`);

  await expect(krok(page, 'stale').locator('h3')).toContainText(czteryCyfry(r.niewiadome.find((n) => n.co === 'C')!.wartosc));
  await krok(page, 'warunki').locator('h3 button').click();
  await expect(krok(page, 'warunki').getByRole('row')).toHaveCount(1 + r.warunki.length);

  const alfa = page.getByRole('slider', { name: 'Punkt α' });
  await alfa.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await przeciagnij(page, alfa.locator('circle').last(), 60, 0);
  const x = Number(await alfa.getAttribute('aria-valuenow'));
  expect(x).toBeGreaterThan(2.7);
  await expect(odpowiedz(page)).toContainText(`w = ${czteryCyfry((1000 * zRownania(r, x, 2)) / r.EI)} mm`);
});

test('rama i zmienna sztywność: ekran mówi dlaczego, a przycisk pokazuje belkę', async ({ page }) => {
  await otworz(page, PRZYKLADY.rama.nazwa);
  await expect(odpowiedz(page)).toContainText('Jednym równaniem opisuje się prostą belkę.');
  await page.getByRole('button', { name: 'Pokaż na prostej belce' }).click();
  await expect(odpowiedz(page).getByRole('heading')).toContainText('Największe ugięcie');
});

test('z podanej linii ugięcia: obciążenie, siła poprzeczna w punkcie i zły zapis', async ({ page }) => {
  await otworz(page, PRZYKLADY.belkaZWysiegnikiem.nazwa);
  await page.getByRole('combobox', { name: 'Co jest dane' }).click();
  await page.getByRole('option', { name: 'Znam linię ugięcia' }).click();

  const wzor = page.getByRole('textbox', { name: /w\(x\)/ });
  await wzor.fill('3x^4 - 5x^3 + x^2');
  await expect(krok(page, 'odMomentuDoObciazenia').locator('h3')).toContainText('72');
  await expect(odpowiedz(page)).toContainText('siła poprzeczna T = −42 kN, a moment M = −8 kNm');

  await wzor.fill('3x^4 - y');
  await expect(page.getByText('Ugięcie belki zależy tylko od x.')).toBeVisible();
  await expect(odpowiedz(page).getByRole('heading')).toHaveText('Popraw wzór');
  await wzor.fill('3x^4');
  await bezUwag(page, 'linia ugięcia');
});

test('wynik na literach: dokładne ułamki, a po zmianie L te same ugięcia inaczej zapisane', async ({ page }) => {
  await otworz(page, PRZYKLADY.belkaZWysiegnikiem.nazwa);
  await page.getByRole('button', { name: 'Litery', exact: true }).click();

  const wzor = async (id: string) => krok(page, id).locator('h3 annotation').textContent();
  await expect(krok(page, 'stale').locator('h3 annotation')).toHaveText(String.raw`C = \frac{8\,qL^{3}}{9} - \frac{PL^{2}}{2},\; D = 0`);
  await expect(krok(page, 'wartosciUgiecia').locator('h3 annotation')).toHaveText(String.raw`w_\alpha = \frac{305\,qL^{4}}{384\,EI} - \frac{9\,PL^{3}}{16\,EI}`);

  await page.getByRole('textbox', { name: 'L to na rysunku, m' }).fill('6');
  await page.keyboard.press('Enter');
  await expect.poll(() => wzor('stale')).toContain(String.raw`\frac{8\,qL^{3}}{243}`);
  await expect(page.getByRole('region', { name: 'Odpowiedź' })).toContainText('od lewego końca');
  await bezUwag(page, 'linia ugięcia na literach');
});

test('z wykresu momentów: siła w załamaniu, a wygięty odcinek to obciążenie rozłożone', async ({ page }) => {
  await otworz(page, PRZYKLADY.belkaZWysiegnikiem.nazwa);
  await page.getByRole('combobox', { name: 'Co jest dane' }).click();
  await page.getByRole('option', { name: 'Znam wykres M' }).click();

  for (const [pole, wartosc] of [['Moment w punkcie 1, kNm', '3'], ['Moment w punkcie 2, kNm', '6'], ['Miejsce punktu 3, m', '3,5']] as const) {
    await page.getByRole('textbox', { name: pole }).fill(wartosc);
    await page.keyboard.press('Enter');
  }

  await expect(odpowiedz(page).getByRole('heading')).toHaveText('Na belce leży siła 5,5 kN w dół w x = 2 m');
  await page.getByRole('textbox', { name: 'Wygięcie za punktem 1, kNm' }).fill('4');
  await page.keyboard.press('Enter');
  await expect(odpowiedz(page).getByRole('heading')).toContainText('8 kN/m w dół od 0 do 2 m');
});

test('belka fikcyjna daje w punkcie to samo ugięcie co równanie linii ugięcia', async ({ page }) => {
  await otworz(page, PRZYKLADY.belkaZWysiegnikiem.nazwa);
  const fikcyjna = krok(page, 'fikcyjna');
  await fikcyjna.locator('h3 button').click();
  await expect(fikcyjna).toContainText('Wychodzi to samo co z równania linii ugięcia.');
  await expect(fikcyjna.getByRole('group', { name: 'Belka fikcyjna obciążona wykresem momentów' })).toBeVisible();
});

test('łuk kołowy: całka po kącie, a po dołożeniu podpory koniec nie rusza się w jej kierunku', async ({ page }) => {
  await otworz(page, PRZYKLADY.belkaZWysiegnikiem.nazwa);
  await wybierz(page, 'Metoda', 'Łuk kołowy');
  await page.getByRole('textbox', { name: 'Siła w dół P, kN' }).fill('20');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Poziomo' }).click();
  await expect(odpowiedz(page).getByRole('heading')).toHaveText('Koniec łuku przesunie się o 32 mm w lewo');
  await krok(page, 'calkaLuku').locator('h3 button').click();
  await expect(krok(page, 'calkaLuku').getByRole('row')).toHaveCount(3);

  await wybierz(page, 'Podpora na końcu', 'Podpora trzyma w poziomie');
  await expect(odpowiedz(page).getByRole('heading')).toHaveText('Koniec łuku nie ruszy się w tym kierunku');
  await expect(krok(page, 'nadliczbowaLuku')).toBeVisible();
});
