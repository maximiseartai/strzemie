/** Każdy ekran przechodzi axe-core bez poważnych naruszeń, na komputerze i na telefonie. */
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, odpowiedz, otworzGrupe, otworzWidok, test, wpisz, zamknijGrupe, zapisana, zMenu, dane } from './zaplecze.ts';

/** Wszystkie naruszenia na wszystkich ekranach naraz, każde z miejscem, żeby jedno nie zasłaniało następnych. */
async function zbadaj(page: Page, ekran: string): Promise<void> {
  // W połowie wysuwania kolory są półprzezroczyste i kontrast wychodzi za mały.
  await page.evaluate(async () => {
    const wRuchu = () => document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity);
    for (let spokojne = 0; spokojne < 3; spokojne = wRuchu() ? 0 : spokojne + 1) await new Promise(requestAnimationFrame);
  });
  const { violations } = await new AxeBuilder({ page }).analyze();
  const powazne = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} | ${n.html.slice(0, 160)} | ${n.any[0]?.message ?? n.all[0]?.message ?? v.help}`));
  expect.soft(powazne, ekran).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('slider', { name: 'Miejsce przekroju' })).toBeVisible();
});

test('belka: odpowiedź, grupy danych, strop i pożar', async ({ page }) => {
  await zbadaj(page, 'start');
  await odpowiedz(page).getByRole('button').click();
  await zbadaj(page, 'warunki');
  await odpowiedz(page).getByRole('button').click();
  for (const g of ['Belka', 'Przekrój', 'Materiały', 'Zbrojenie', 'Obciążenia'] as const) {
    await otworzGrupe(page, g);
    await zbadaj(page, `grupa ${g}`);
    await zamknijGrupe(page);
  }
  await otworzGrupe(page, 'Obciążenia');
  await wpisz(page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' }), '1');
  await page.getByRole('button', { name: 'Dodaj strop' }).click();
  await page.getByRole('button', { name: /^Warstwy/ }).click();
  await zbadaj(page, 'strop z warstwami');
  await page.getByRole('button', { name: /^Sprawdź pożar/ }).click();
  await zbadaj(page, 'pożar');
});

test('widoki belki i panele', async ({ page }) => {
  await otworzWidok(page, 'Wykresy');
  await expect(page.getByRole('img', { name: /^Moment zginający/ })).toBeVisible();
  await zbadaj(page, 'wykresy');
  await page.getByRole('button', { name: 'Tabela' }).click();
  await zbadaj(page, 'tabela sił');
  await otworzWidok(page, 'Próba');
  await page.getByRole('button', { name: 'Przekrój i wytrzymałości' }).click();
  await zbadaj(page, 'próba');
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('button', { name: /^Zginanie/ }).click();
  await zbadaj(page, 'obliczenia');
  await otworzWidok(page, '3D');
  await page.getByRole('slider', { name: 'Miejsce przekroju' }).press('Enter');
  await page.getByRole('button', { name: 'Szczegóły' }).click();
  await zbadaj(page, 'panel przekroju');
  await page.getByRole('button', { name: 'Rdzeń', exact: true }).click();
  await page.getByRole('button', { name: 'Szczegóły' }).click();
  await zbadaj(page, 'rdzeń przekroju');
  await zMenu(page, 'Dla specjalisty');
  await zbadaj(page, 'dla specjalisty');
});

test('belka zginana w dwóch kierunkach', async ({ page }) => {
  await otworzGrupe(page, 'Obciążenia');
  await page.getByRole('button', { name: /^Słup na belce/ }).click();
  await dane(page).getByRole('combobox', { name: 'Kierunek' }).click();
  await page.getByRole('option', { name: 'Pod kątem' }).click();
  await zbadaj(page, 'kierunek i uchwyt kąta');
  await zamknijGrupe(page);
  await otworzWidok(page, 'Wykresy');
  await page.getByRole('button', { name: 'Z góry' }).click();
  await zbadaj(page, 'wykresy z góry');
  await page.getByRole('button', { name: 'Tabela' }).click();
  await zbadaj(page, 'tabela sił z góry');
  await otworzWidok(page, '3D');
  await page.getByRole('slider', { name: 'Miejsce przekroju' }).press('Enter');
  await page.getByRole('button', { name: 'Szczegóły' }).click();
  await zbadaj(page, 'przekrój z pochyloną osią');
});

test('belka, która pęka, i belka, której nie da się policzyć', async ({ page }) => {
  await otworzGrupe(page, 'Obciążenia');
  await wpisz(page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' }), '200');
  if (page.viewportSize()!.width < 768) await zamknijGrupe(page);
  await expect(odpowiedz(page)).toHaveText('Belka pęknie. Gdzie?');
  await zbadaj(page, 'pytanie');
  await page.getByRole('button', { name: 'Pokaż od razu' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Zgadnij, gdzie' })).toBeVisible();
  await zbadaj(page, 'pęknięta');
  await page.getByRole('button', { name: 'Zaproponuj zmiany' }).click();
  await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 20_000 });
  await zbadaj(page, 'propozycje');
  await page.keyboard.press('Escape');
  await otworzGrupe(page, 'Belka');
  await page.getByRole('button', { name: /^Podpora B/ }).click();
  await dane(page).getByRole('button', { name: /^Usuń/ }).click();
  await expect(odpowiedz(page)).toHaveText('Nie da się policzyć');
  await zbadaj(page, 'nie da się policzyć');
});

test('okna: projekty, przykłady, porównanie, notka', async ({ page, serwer }) => {
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await zbadaj(page, 'menu');
  await page.keyboard.press('Escape');
  await wpisz(page.getByRole('textbox', { name: 'Nazwa projektu' }), 'Podciąg');
  await zapisana(page, serwer);
  await zMenu(page, 'Projekty');
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Podciąg/ })).toBeVisible();
  await zbadaj(page, 'projekty');
  await page.keyboard.press('Escape');
  await zMenu(page, 'Przykładowe belki');
  await zbadaj(page, 'przykłady');
  await page.keyboard.press('Escape');
  await otworzGrupe(page, 'Przekrój');
  await dane(page).getByRole('button', { name: 'Porównaj' }).click();
  await zbadaj(page, 'porównanie');
  await page.keyboard.press('Escape');
  await zMenu(page, 'Notka do druku');
  await expect(page.getByRole('article')).toHaveCount(1);
  await zbadaj(page, 'notka');
  await page.getByRole('button', { name: 'Więcej stron' }).click();
  await zbadaj(page, 'więcej stron notki');
});

test('strony z menu', async ({ page }) => {
  await zMenu(page, 'Ile jeszcze uniesie');
  await expect(odpowiedz(page)).toHaveText(/^Uniesie jeszcze/);
  await page.getByRole('checkbox', { name: 'Belka już stoi' }).check();
  await odpowiedz(page).getByRole('button').click();
  await zbadaj(page, 'ile uniesie');
  await zMenu(page, 'Pręty na budowę');
  await zbadaj(page, 'pręty');
  await page.getByRole('button', { name: 'Drukuj' }).click();
  await zbadaj(page, 'wydruk prętów');
  await page.keyboard.press('Escape');
  await zMenu(page, 'Dokładność programu');
  const dowody = page.getByRole('navigation', { name: 'Dowody' }).getByRole('button');
  await expect(dowody).toHaveCount(5);
  for (const d of await dowody.all()) {
    await d.click();
    await zbadaj(page, `sprawdzenie: ${await d.textContent()}`);
  }
});
