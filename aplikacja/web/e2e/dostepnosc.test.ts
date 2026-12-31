/** Każdy ekran przechodzi axe-core bez poważnych naruszeń, na komputerze i na telefonie. */
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { dane, doDruku, expect, ileUniesie, menuBelki, odpowiedz, otworzGrupe, otworzSzczegoly, otworzWidok, pokazWPrzekroju, test, wpisz, zMenu, zamknijGrupe, zapisana, zmienNazwe } from './zaplecze.ts';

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
  for (const g of ['Długość i podpory', 'Kształt', 'Materiały', 'Zbrojenie', 'Obciążenia'] as const) {
    await otworzGrupe(page, g);
    await zbadaj(page, `grupa ${g}`);
    await zamknijGrupe(page);
  }
  await otworzGrupe(page, 'Obciążenia');
  await wpisz(page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' }), '1');
  await page.getByRole('button', { name: 'Dodaj: Strop' }).click();
  await page.getByRole('button', { name: /^Warstwy/ }).click();
  await zbadaj(page, 'strop z warstwami');
  await page.getByRole('button', { name: /^Sprawdź pożar/ }).click();
  await zbadaj(page, 'pożar');
});

test('widoki belki i panele', async ({ page }) => {
  await otworzWidok(page, 'Wykresy');
  await expect(page.getByRole('img', { name: /^Moment zginający/ })).toBeVisible();
  await zbadaj(page, 'wykresy');
  await page.getByRole('button', { name: /^Obwiednia/ }).click();
  await zbadaj(page, 'obwiednia');
  await page.getByRole('button', { name: 'Tabela' }).click();
  await zbadaj(page, 'tabela sił');
  // Drugi przycisk o tej nazwie jest zakładką na górze.
  await page.getByRole('main').getByRole('button', { name: 'Wykresy' }).click();
  await page.getByRole('button', { name: 'Linie wpływu' }).click();
  await zbadaj(page, 'linia wpływu');
  await page.getByRole('button', { name: /^1.kN\/m na/ }).first().click();
  await zbadaj(page, 'linia wpływu z obciążeniem rozłożonym');
  await otworzWidok(page, 'Próba');
  await page.getByRole('button', { name: 'Przekrój i wytrzymałości' }).click();
  await zbadaj(page, 'próba');
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('button', { name: /^Zginanie/ }).click();
  await zbadaj(page, 'obliczenia');
  for (const nazwa of ['Układ i reakcje', 'Siły w przedziałach', 'Wymiary wstępne', 'Wymiarowanie na zginanie', 'Projektowanie strzemion', 'Rysy i ugięcie dwiema drogami']) await page.getByRole('button', { name: nazwa }).click();
  await zbadaj(page, 'obliczenia ze studiów');
  await otworzWidok(page, '3D');
  await page.getByRole('slider', { name: 'Miejsce przekroju' }).press('Enter');
  await page.getByRole('button', { name: 'Siły i pręty' }).click();
  await zbadaj(page, 'przekrój: naprężenia');
  await pokazWPrzekroju(page, 'Naprężenia w punkcie');
  await zbadaj(page, 'naprężenia w punkcie');
  await pokazWPrzekroju(page, 'Faza I i II');
  await zbadaj(page, 'faza I i II');
  await pokazWPrzekroju(page, 'Rdzeń');
  await page.getByRole('button', { name: 'Charakterystyki' }).click();
  await zbadaj(page, 'rdzeń przekroju');
  await otworzSzczegoly(page, 'Norma');
  await zbadaj(page, 'norma');
  await otworzSzczegoly(page, 'Widok');
  await zbadaj(page, 'widok');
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
  await page.getByRole('button', { name: 'Siły i pręty' }).click();
  await zbadaj(page, 'przekrój z pochyloną osią');
});

test('podpory, przeguby i belka, która nie stoi', async ({ page }) => {
  await otworzGrupe(page, 'Długość i podpory');
  await page.getByRole('button', { name: /^Podpora B,/ }).click();
  await page.getByRole('button', { name: 'Rzadsze podpory' }).click();
  await page.getByRole('group', { name: 'Rodzaj podpory' }).getByRole('button', { name: 'Utwierdzenie sprężyste' }).click();
  await page.getByRole('button', { name: 'Policz ze słupa' }).click();
  await zbadaj(page, 'podpora i sztywność ze słupa');
  await dane(page).getByRole('button', { name: 'Dodaj: Przegub' }).click();
  await expect(page.getByRole('group', { name: 'Rodzaj przegubu' })).toBeVisible();
  await zbadaj(page, 'przegub');
  await page.getByRole('button', { name: /^Podpora B,/ }).click();
  await page.getByRole('group', { name: 'Rodzaj podpory' }).getByRole('button', { name: 'Przegubowa przesuwna' }).click();
  await expect(odpowiedz(page)).toHaveText('Nie da się policzyć');
  await zbadaj(page, 'belka, która nie stoi, w danych');
  await zamknijGrupe(page);
  await zbadaj(page, 'belka, która nie stoi, na bryle');
  await otworzWidok(page, 'Wykresy');
  await expect(page.locator('[data-mechanizm]')).toBeVisible();
  await zbadaj(page, 'belka, która nie stoi, na schemacie');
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
  await otworzGrupe(page, 'Długość i podpory');
  await page.getByRole('button', { name: /^Podpora B/ }).click();
  await dane(page).getByRole('button', { name: /^Usuń/ }).click();
  await expect(odpowiedz(page)).toHaveText('Nie da się policzyć');
  await zbadaj(page, 'nie da się policzyć');
});

test('okna: projekty, przykłady, porównanie, notka', async ({ page, serwer }) => {
  await menuBelki(page).click();
  await zbadaj(page, 'menu');
  await page.keyboard.press('Escape');
  await zmienNazwe(page, 'Podciąg');
  await zapisana(page, serwer);
  await zMenu(page, 'Projekty');
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Podciąg/ })).toBeVisible();
  await zbadaj(page, 'projekty');
  await page.keyboard.press('Escape');
  await zMenu(page, 'Przykładowe belki');
  // Zamykane menu nie może zabrać fokusu oknu, które otworzyło, bo Esc trafiałby obok niego.
  await expect(page.getByRole('dialog')).toBeFocused();
  await zbadaj(page, 'przykłady');
  await page.keyboard.press('Escape');
  await otworzGrupe(page, 'Kształt');
  await dane(page).getByRole('button', { name: 'Porównaj kształty' }).click();
  await zbadaj(page, 'porównanie');
  await page.keyboard.press('Escape');
  await doDruku(page, 'Notka z obliczeniami');
  await expect(page.getByRole('article')).toHaveCount(1);
  await zbadaj(page, 'notka');
  await page.getByRole('button', { name: 'Więcej stron' }).click();
  await zbadaj(page, 'więcej stron notki');
});

test('strony z menu', async ({ page }) => {
  await ileUniesie(page);
  await expect(odpowiedz(page)).toHaveText(/^Uniesie jeszcze/);
  await page.getByRole('checkbox', { name: 'Belka już stoi' }).check();
  await odpowiedz(page).getByRole('button').click();
  await zbadaj(page, 'ile uniesie');
  await doDruku(page, 'Rozrysowanie prętów');
  await zbadaj(page, 'pręty');
  await page.getByRole('slider', { name: /^Koniec prętów/ }).first().focus();
  await zbadaj(page, 'koniec pręta w fokusie');
  await page.getByRole('button', { name: 'Drukuj rysunek' }).click();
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

test('znajdź belkę i szybki algorytm', async ({ page }) => {
  await zMenu(page, 'Znajdź belkę');
  await expect(page.getByText(/^Silnik sprawdził/)).toBeVisible({ timeout: 20_000 });
  await zbadaj(page, 'znajdź belkę');
  await page.getByRole('button', { name: 'Ceny przykładowe' }).click();
  await zbadaj(page, 'ceny');
  await page.getByRole('button', { name: 'Więcej' }).click();
  await zbadaj(page, 'więcej o szukaniu');
  await wpisz(page.getByRole('textbox', { name: /^Nie wyższa niż/ }), '250');
  await expect(odpowiedz(page)).toHaveText('Żadna belka nie wystarcza');
  await zbadaj(page, 'żadna belka');
  await page.getByRole('button', { name: 'Szybki algorytm', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Belek na sekundę, w jednym wątku' })).toBeVisible();
  for (const nazwa of [/^Kod szybkiego/, /^Test na/, /^Kod A, B/]) await page.getByRole('button', { name: nazwa }).click();
  await zbadaj(page, 'szybki algorytm');
});

test('przemieszczenia i metoda sił', async ({ page }) => {
  await zMenu(page, 'Mechanika budowli');
  await expect(page.getByRole('slider', { name: 'Punkt na konstrukcji' })).toBeVisible();
  await zbadaj(page, 'przemieszczenie punktu');
  await page.getByRole('combobox', { name: 'Układ', exact: true }).click();
  await page.getByRole('option', { name: 'Rama z ukośnym słupem' }).click();
  await page.getByRole('combobox', { name: 'Metoda', exact: true }).click();
  await page.getByRole('option', { name: 'Metoda sił', exact: true }).click();
  await zbadaj(page, 'metoda sił, wybór więzi');
  await page.getByRole('group', { name: 'Układy podstawowe' }).getByRole('button').first().click();
  for (const id of ['stopien', 'niezmiennosc', 'stany', 'wspolczynniki', 'rownania', 'nalozenie', 'kontrola']) await page.locator(`[data-krok-metody="${id}"] h3 button`).click();
  await zbadaj(page, 'metoda sił, wszystkie kroki');
  await page.getByRole('button', { name: 'Krok po kroku' }).click();
  await zbadaj(page, 'metoda sił, krok do odgadnięcia');
});

test('siły wewnętrzne, profile, temperatura pręta i skręcanie przekroju', async ({ page }) => {
  await zMenu(page, 'Mechanika budowli');
  const wybierz = async (lista: string, opcja: string) => {
    await page.getByRole('combobox', { name: lista, exact: true }).click();
    await page.getByRole('option', { name: opcja, exact: true }).click();
  };
  const grupa = (nazwa: RegExp) => page.getByRole('region', { name: 'Dane zadania' }).getByRole('button', { name: nazwa });
  await wybierz('Układ', 'Rama z przegubem');
  await grupa(/^Temperatura/).click();
  await page.getByRole('button', { name: 'Dodaj: Temperatura' }).click();
  await wybierz('Pręt do temperatury', 'Pręt EC');
  await page.locator('[data-krok-metody="wynik"] h3 button').click();
  await zbadaj(page, 'temperatura jednego pręta i szkic wypadkowej');
  await wybierz('Metoda', 'Reakcje i siły wewnętrzne');
  await grupa(/^Sztywność/).click();
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  await page.locator('[data-krok-metody] h3 button[aria-expanded="false"]').evaluateAll((kroki) => { for (const k of kroki) (k as HTMLElement).click(); });
  await zbadaj(page, 'siły wewnętrzne z profilami, wszystkie kroki');
  await page.getByRole('button', { name: /^Wróć do belki/ }).click();
  await zMenu(page, 'Dowolny przekrój');
  await page.getByRole('group', { name: 'Na co patrzę' }).getByRole('button', { name: 'Naprężenia' }).click();
  await page.getByRole('button', { name: 'Wzdłuż, w bok i skręcanie' }).click();
  await wpisz(page.getByRole('textbox', { name: 'Moment skręcający, kNm' }), '0,3');
  await page.getByRole('button', { name: 'Wzory i podstawienia' }).click();
  await zbadaj(page, 'skręcanie przekroju i wzory dla punktu');
});

/** Każda metoda na belce i na ramie, ze wszystkimi krokami naraz. Kroki, które czekają na ruch, otwierają się po nim. */
for (const uklad of ['Belka na trzech podporach', 'Rama ze słupem i ryglem']) {
  test(`metody z mechaniki budowli: ${uklad}`, async ({ page }) => {
    await zMenu(page, 'Mechanika budowli');
    const wybierz = async (lista: string, opcja: string) => {
      await page.getByRole('combobox', { name: lista, exact: true }).click();
      await page.getByRole('option', { name: opcja, exact: true }).click();
    };
    const wszystkieKroki = () => page.locator('[data-krok-metody] h3 button[aria-expanded="false"]:not([disabled])').evaluateAll((kroki) => { for (const k of kroki) (k as HTMLElement).click(); });
    await wybierz('Układ', uklad);
    for (const [metoda, ruch] of [['Metoda przemieszczeń', /^Zwolnij/], ['Metoda przemieszczeń, macierzowo', 'Skreśl podpory'], ['Nośność graniczna', 'Znajdź najmniejszy'], ['Drgania z masami', 'Siła']] as const) {
      await wybierz('Metoda', metoda);
      await zbadaj(page, `${metoda}, na początku`);
      await page.getByRole('button', { name: ruch, exact: typeof ruch === 'string' }).click();
      // Ruch bez końca zatrzymujemy, bo inaczej każda chwila ma inny obraz.
      const stop = page.getByRole('button', { name: 'Zatrzymaj' });
      if (await stop.isVisible()) await stop.click();
      await wszystkieKroki();
      await zbadaj(page, `${metoda}, wszystkie kroki`);
    }
  });
}
