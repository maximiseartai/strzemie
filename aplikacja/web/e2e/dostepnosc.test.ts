/** Każdy ekran przechodzi axe-core bez poważnych naruszeń, na komputerze i na telefonie. */
import { bezUwag } from './axe.ts';
import { dane, doDruku, expect, ileUniesie, menuBelki, odpowiedz, otworzGrupe, otworzSzczegoly, otworzWidok, pokazWPrzekroju, test, wpisz, zMenu, zamknijGrupe, zapisana, zmienNazwe } from './zaplecze.ts';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('slider', { name: 'Miejsce przekroju' })).toBeVisible();
});

test('belka: odpowiedź, grupy danych, strop i pożar', async ({ page }) => {
  await bezUwag(page, 'start');
  await odpowiedz(page).getByRole('button').click();
  await bezUwag(page, 'warunki');
  await odpowiedz(page).getByRole('button').click();

  for (const g of ['Długość i podpory', 'Kształt', 'Materiały', 'Zbrojenie', 'Obciążenia'] as const) {
    await otworzGrupe(page, g);
    await bezUwag(page, `grupa ${g}`);
    await zamknijGrupe(page);
  }

  await otworzGrupe(page, 'Obciążenia');
  await wpisz(page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' }), '1');
  await page.getByRole('button', { name: 'Dodaj: Strop' }).click();
  await page.getByRole('button', { name: /^Warstwy/ }).click();
  await bezUwag(page, 'strop z warstwami');
  await page.getByRole('button', { name: /^Sprawdź pożar/ }).click();
  await bezUwag(page, 'pożar');
});

test('widoki belki i panele', async ({ page }) => {
  await otworzWidok(page, 'Wykresy');
  await expect(page.getByRole('img', { name: /^Moment zginający/ })).toBeVisible();
  await bezUwag(page, 'wykresy');
  await page.getByRole('button', { name: /^Obwiednia/ }).click();
  await bezUwag(page, 'obwiednia');
  await page.getByRole('button', { name: 'Tabela' }).click();
  await bezUwag(page, 'tabela sił');
  // Drugi przycisk o tej nazwie jest zakładką na górze.
  await page.getByRole('main').getByRole('button', { name: 'Wykresy' }).click();
  await page.getByRole('button', { name: 'Linie wpływu' }).click();
  await bezUwag(page, 'linia wpływu');
  await page.getByRole('button', { name: /^1.kN\/m na/ }).first().click();
  await bezUwag(page, 'linia wpływu z obciążeniem rozłożonym');
  await otworzWidok(page, 'Próba');
  await page.getByRole('button', { name: 'Przekrój i wytrzymałości' }).click();
  await bezUwag(page, 'próba');
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('button', { name: /^Zginanie/ }).click();
  await bezUwag(page, 'obliczenia');
  for (const nazwa of ['Układ i reakcje', 'Siły w przedziałach', 'Wymiary wstępne', 'Wymiarowanie na zginanie', 'Projektowanie strzemion', 'Rysy i ugięcie dwiema drogami']) await page.getByRole('button', { name: nazwa }).click();
  await bezUwag(page, 'obliczenia ze studiów');
  await otworzWidok(page, '3D');
  await page.getByRole('slider', { name: 'Miejsce przekroju' }).press('Enter');
  await page.getByRole('button', { name: 'Siły i pręty' }).click();
  await bezUwag(page, 'przekrój: naprężenia');
  await pokazWPrzekroju(page, 'Naprężenia w punkcie');
  await bezUwag(page, 'naprężenia w punkcie');
  await pokazWPrzekroju(page, 'Faza I i II');
  await bezUwag(page, 'faza I i II');
  await pokazWPrzekroju(page, 'Rdzeń');
  await page.getByRole('button', { name: 'Charakterystyki' }).click();
  await bezUwag(page, 'rdzeń przekroju');
  await otworzSzczegoly(page, 'Norma');
  await bezUwag(page, 'norma');
  await otworzSzczegoly(page, 'Widok');
  await bezUwag(page, 'widok');
});

test('belka zginana w dwóch kierunkach', async ({ page }) => {
  await otworzGrupe(page, 'Obciążenia');
  await page.getByRole('button', { name: /^Słup na belce/ }).click();
  await dane(page).getByRole('combobox', { name: 'Kierunek' }).click();
  await page.getByRole('option', { name: 'Pod kątem' }).click();
  await bezUwag(page, 'kierunek i uchwyt kąta');
  await zamknijGrupe(page);
  await otworzWidok(page, 'Wykresy');
  await page.getByRole('button', { name: 'Z góry' }).click();
  await bezUwag(page, 'wykresy z góry');
  await page.getByRole('button', { name: 'Tabela' }).click();
  await bezUwag(page, 'tabela sił z góry');
  await otworzWidok(page, '3D');
  await page.getByRole('slider', { name: 'Miejsce przekroju' }).press('Enter');
  await page.getByRole('button', { name: 'Siły i pręty' }).click();
  await bezUwag(page, 'przekrój z pochyloną osią');
});

test('podpory, przeguby i belka, która nie stoi', async ({ page }) => {
  await otworzGrupe(page, 'Długość i podpory');
  await page.getByRole('button', { name: /^Podpora B,/ }).click();
  await page.getByRole('button', { name: 'Rzadsze podpory' }).click();
  await page.getByRole('group', { name: 'Rodzaj podpory' }).getByRole('button', { name: 'Utwierdzenie sprężyste' }).click();
  await page.getByRole('button', { name: 'Policz ze słupa' }).click();
  await bezUwag(page, 'podpora i sztywność ze słupa');
  await dane(page).getByRole('button', { name: 'Dodaj: Przegub' }).click();
  await expect(page.getByRole('group', { name: 'Rodzaj przegubu' })).toBeVisible();
  await bezUwag(page, 'przegub');
  await page.getByRole('button', { name: /^Podpora B,/ }).click();
  await page.getByRole('group', { name: 'Rodzaj podpory' }).getByRole('button', { name: 'Przegubowa przesuwna' }).click();
  await expect(odpowiedz(page)).toHaveText('Nie da się policzyć');
  await bezUwag(page, 'belka, która nie stoi, w danych');
  await zamknijGrupe(page);
  await bezUwag(page, 'belka, która nie stoi, na bryle');
  await otworzWidok(page, 'Wykresy');
  await expect(page.locator('[data-mechanizm]')).toBeVisible();
  await bezUwag(page, 'belka, która nie stoi, na schemacie');
});

test('belka, która pęka, i belka, której nie da się policzyć', async ({ page }) => {
  await otworzGrupe(page, 'Obciążenia');
  await wpisz(page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' }), '200');

  if (page.viewportSize()!.width < 768) await zamknijGrupe(page);
  await expect(odpowiedz(page)).toHaveText('Belka pęknie. Gdzie?');
  await bezUwag(page, 'pytanie');
  await page.getByRole('button', { name: 'Pokaż od razu' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Zgadnij, gdzie' })).toBeVisible();
  await bezUwag(page, 'pęknięta');
  await page.getByRole('button', { name: 'Zaproponuj zmiany' }).click();
  await expect(page.getByRole('radio').first()).toBeVisible({ timeout: 20_000 });
  await bezUwag(page, 'propozycje');
  await page.keyboard.press('Escape');
  await otworzGrupe(page, 'Długość i podpory');
  await page.getByRole('button', { name: /^Podpora B/ }).click();
  await dane(page).getByRole('button', { name: /^Usuń/ }).click();
  await expect(odpowiedz(page)).toHaveText('Nie da się policzyć');
  await bezUwag(page, 'nie da się policzyć');
});

test('okna: projekty, przykłady, porównanie, notka', async ({ page, serwer }) => {
  await menuBelki(page).click();
  await bezUwag(page, 'menu');
  await page.keyboard.press('Escape');
  await zmienNazwe(page, 'Podciąg');
  await zapisana(page, serwer);
  await zMenu(page, 'Projekty');
  await expect(page.getByRole('dialog').getByRole('button', { name: /^Podciąg/ })).toBeVisible();
  await bezUwag(page, 'projekty');
  await page.keyboard.press('Escape');
  await zMenu(page, 'Przykładowe belki');
  // Zamykane menu nie może zabrać fokusu oknu, które otworzyło, bo Esc trafiałby obok niego.
  await expect(page.getByRole('dialog')).toBeFocused();
  await bezUwag(page, 'przykłady');
  await page.keyboard.press('Escape');
  await otworzGrupe(page, 'Kształt');
  await dane(page).getByRole('button', { name: 'Porównaj kształty' }).click();
  await bezUwag(page, 'porównanie');
  await page.keyboard.press('Escape');
  await doDruku(page, 'Notka z obliczeniami');
  await expect(page.getByRole('article')).toHaveCount(1);
  await bezUwag(page, 'notka');
  await page.getByRole('button', { name: 'Więcej stron' }).click();
  await bezUwag(page, 'więcej stron notki');
});

test('strony z menu', async ({ page }) => {
  await ileUniesie(page);
  await expect(odpowiedz(page)).toHaveText(/^Uniesie jeszcze/);
  await page.getByRole('checkbox', { name: 'Belka już stoi' }).check();
  await odpowiedz(page).getByRole('button').click();
  await bezUwag(page, 'ile uniesie');
  await doDruku(page, 'Rozrysowanie prętów');
  await bezUwag(page, 'pręty');
  await page.getByRole('slider', { name: /^Koniec prętów/ }).first().focus();
  await bezUwag(page, 'koniec pręta w fokusie');
  await page.getByRole('button', { name: 'Drukuj rysunek' }).click();
  await bezUwag(page, 'wydruk prętów');
  await page.keyboard.press('Escape');
  await zMenu(page, 'Dokładność programu');
  const dowody = page.getByRole('navigation', { name: 'Dowody' }).getByRole('button');
  await expect(dowody).toHaveCount(5);

  for (const d of await dowody.all()) {
    await d.click();
    await bezUwag(page, `sprawdzenie: ${await d.textContent()}`);
  }
});

test('znajdź belkę i szybki algorytm', async ({ page }) => {
  await zMenu(page, 'Znajdź belkę');
  await expect(page.getByText(/^Silnik sprawdził/)).toBeVisible({ timeout: 20_000 });
  await bezUwag(page, 'znajdź belkę');
  await page.getByRole('button', { name: 'Ceny przykładowe' }).click();
  await bezUwag(page, 'ceny');
  await page.getByRole('button', { name: 'Więcej' }).click();
  await bezUwag(page, 'więcej o szukaniu');
  await wpisz(page.getByRole('textbox', { name: /^Nie wyższa niż/ }), '250');
  await expect(odpowiedz(page)).toHaveText('Żadna belka nie wystarcza');
  await bezUwag(page, 'żadna belka');
  await page.getByRole('button', { name: 'Szybki algorytm', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Belek na sekundę, w jednym wątku' })).toBeVisible();

  for (const nazwa of [/^Kod szybkiego/, /^Test na/, /^Kod A, B/]) await page.getByRole('button', { name: nazwa }).click();
  await bezUwag(page, 'szybki algorytm');
});

test('przemieszczenia i metoda sił', async ({ page }) => {
  await zMenu(page, 'Mechanika budowli');
  await expect(page.getByRole('slider', { name: 'Punkt na konstrukcji' })).toBeVisible();
  await bezUwag(page, 'przemieszczenie punktu');
  await page.getByRole('combobox', { name: 'Układ', exact: true }).click();
  await page.getByRole('option', { name: 'Rama z ukośnym słupem' }).click();
  await page.getByRole('combobox', { name: 'Metoda', exact: true }).click();
  await page.getByRole('option', { name: 'Metoda sił', exact: true }).click();
  await bezUwag(page, 'metoda sił, wybór więzi');
  await page.getByRole('group', { name: 'Układy podstawowe' }).getByRole('button').first().click();

  for (const id of ['stopien', 'niezmiennosc', 'stany', 'wspolczynniki', 'rownania', 'nalozenie', 'kontrola']) await page.locator(`[data-krok-metody="${id}"] h3 button`).click();
  await bezUwag(page, 'metoda sił, wszystkie kroki');
  await page.getByRole('button', { name: 'Krok po kroku' }).click();
  await bezUwag(page, 'metoda sił, krok do odgadnięcia');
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
  await bezUwag(page, 'temperatura jednego pręta i szkic wypadkowej');
  await wybierz('Metoda', 'Reakcje i siły wewnętrzne');
  await grupa(/^Sztywność/).click();
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  await page.locator('[data-krok-metody] h3 button[aria-expanded="false"]').evaluateAll((kroki) => { for (const k of kroki) (k as HTMLElement).click(); });
  await bezUwag(page, 'siły wewnętrzne z profilami, wszystkie kroki');
  await page.getByRole('button', { name: /^Wróć do belki/ }).click();
  await zMenu(page, 'Dowolny przekrój');
  await page.getByRole('group', { name: 'Na co patrzę' }).getByRole('button', { name: 'Naprężenia' }).click();
  await page.getByRole('button', { name: 'Wzdłuż, w bok i skręcanie' }).click();
  await wpisz(page.getByRole('textbox', { name: 'Moment skręcający, kNm' }), '0,3');
  await page.getByRole('button', { name: 'Wzory i podstawienia' }).click();
  await bezUwag(page, 'skręcanie przekroju i wzory dla punktu');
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
      await bezUwag(page, `${metoda}, na początku`);
      await page.getByRole('button', { name: ruch, exact: typeof ruch === 'string' }).click();
      // Ruch bez końca zatrzymujemy, bo inaczej każda chwila ma inny obraz.
      const stop = page.getByRole('button', { name: 'Zatrzymaj' });

      if (await stop.isVisible()) await stop.click();
      await wszystkieKroki();
      await bezUwag(page, `${metoda}, wszystkie kroki`);
    }
  });
}
