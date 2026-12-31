/** Mechanika budowli: cała droga na belce i na ramie, myszą i z klawiatury. Oczekiwane liczby liczy ten sam pakiet, a jego sprawdza Python. */
import type { Locator, Page } from '@playwright/test';
import { czteryCyfry, metodaSil, odPrzyczyn, pracaUkladu, przygotujPrzemieszczenie, rownania, ruchPunktu, wedlugPrzyczyn, wPunkcie, wspolczynnik } from '@strzemie/metody';
import { policzUklad, type Uklad } from '@strzemie/uklady';
import { koduj } from '@strzemie/edycja/kod';
import { PRZYKLADY } from '../src/przemieszczenia/zadania.ts';
import { ile } from './lista.ts';
import { expect, przeciagnij, test, zMenu } from './zaplecze.ts';

const tekst = (v: number) => czteryCyfry(v);

function wynikWUkladzie(uklad: Uklad, pret: string): string {
  const wynik = policzUklad(wedlugPrzyczyn(uklad));

  if (!wynik.ok) throw new Error(wynik.uwagi[0]!.tresc);

  const N = wPunkcie(odPrzyczyn(wynik, ['sily']), wynik.model.numerPreta.get(pret)!, 'N', 0);

  return Math.abs(N).toFixed(2);
}

async function otworz(page: Page, uklad?: string, metoda?: 'Metoda sił'): Promise<void> {
  await page.goto('/');
  await zMenu(page, 'Mechanika budowli');
  if (uklad) await wybierz(page, 'Układ', uklad);
  if (metoda) await wybierz(page, 'Metoda', metoda);
}
async function wybierz(page: Page, lista: string, opcja: string): Promise<void> {
  await page.getByRole('combobox', { name: lista, exact: true }).click();
  await page.getByRole('option', { name: opcja, exact: true }).click();
}
const odpowiedz = (page: Page) => page.getByRole('region', { name: 'Odpowiedź' });
const krok = (page: Page, id: string) => page.locator(`[data-krok-metody="${id}"]`);
const otworzKrok = async (page: Page, id: string) => {
  const naglowek = krok(page, id).locator('h3 button');
  if ((await naglowek.getAttribute('aria-expanded')) !== 'true') await naglowek.click();
  await expect(naglowek).toHaveAttribute('aria-expanded', 'true');
};

const kolor = (gdzie: Locator, wlasciwosc: 'stroke' | 'borderBottomColor') => gdzie.first().evaluate((el, w) => getComputedStyle(el)[w], wlasciwosc);

/** Uchwyt siły X jest ostatnim kółkiem w swojej grupie. */
const uchwyt = (sila: Locator) => sila.locator('circle').last();

test('belka z programu: punkt idzie po belce, a składowe i kroki zmieniają się razem z nim', async ({ page }) => {
  await otworz(page);
  const punkt = page.getByRole('slider', { name: 'Punkt na konstrukcji' });
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(/^Punkt K przesunie się o [\d,]+\smm w dół$/);
  const przed = await odpowiedz(page).getByRole('heading').textContent();
  await punkt.press('Home');
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(/^Punkt A nie ruszy się, 0\smm/);
  for (let i = 0; i < 4; i++) await punkt.press('Shift+ArrowRight');
  await expect(punkt).toHaveAttribute('aria-valuenow', '2');
  await expect(odpowiedz(page).getByRole('heading')).not.toHaveText(przed!);
  await przeciagnij(page, punkt.locator('circle').last(), 40, 0);
  await expect(punkt).not.toHaveAttribute('aria-valuenow', '2');
});

test('rama: tabela z formularza, podział na figury bez zmiany sumy i wskazana figura na obu wykresach', async ({ page }) => {
  await otworz(page, 'Rama z przegubem');
  const z = przygotujPrzemieszczenie(PRZYKLADY.ramaPrzegub.uklad(), { wezel: 'B' });
  if (!z.ok) throw new Error('rama ma stać');
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(`Punkt B przesunie się o ${tekst(1000 * ruchPunktu(z, ['sily'], 'poziomo'))} mm w prawo`.replace(' mm', '\u202fmm'));
  const suma = krok(page, 'mnozenie').locator('tfoot b');
  const przed = await suma.textContent();
  const wiersze = krok(page, 'mnozenie').locator('tbody tr');
  const ileWierszy = await ile(wiersze);
  await page.getByRole('button', { name: 'Podziel inaczej' }).click();
  await expect(wiersze).not.toHaveCount(ileWierszy);
  const podzial = page.getByRole('slider', { name: 'Miejsce podziału na figury' });
  const pole = await wiersze.first().textContent();
  for (let i = 0; i < 3; i++) await podzial.press('ArrowRight');
  await expect(wiersze.first()).not.toHaveText(pole!);
  await expect(suma).toHaveText(przed!);
  await wiersze.first().getByRole('button').focus();
  await expect(krok(page, 'mnozenie').locator('[data-czynna]').first()).toBeAttached();
  // Klik w inną składową w tabeli rozpisuje właśnie ją.
  await otworzKrok(page, 'wynik');
  await krok(page, 'wynik').getByRole('button', { name: `${tekst(1000 * ruchPunktu(z, ['sily'], 'pionowo'))}\u202fmm` }).click();
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(/w dół$/);

  await otworzKrok(page, 'praca');
  await expect(krok(page, 'praca')).toContainText(tekst(pracaUkladu(z.wynik).zewnetrznaKJ));
  await expect(krok(page, 'praca')).toContainText('To twierdzenie Clapeyrona.');
});

test('trzy przyczyny osobno i razem', async ({ page }) => {
  await otworz(page, 'Rama ze słupem i ryglem');
  const dane = page.getByRole('region', { name: 'Dane zadania' });
  await dane.getByRole('button', { name: /^Temperatura/ }).click();
  await page.getByRole('button', { name: 'Dodaj: Temperatura' }).click();
  await dane.getByRole('button', { name: /^Osiadanie podpór/ }).click();
  await wybierz(page, 'Podpora', 'Podpora C');
  const wDol = page.getByRole('textbox', { name: 'W dół, mm' });
  await wDol.fill('12');
  await wDol.press('Enter');
  await otworzKrok(page, 'wynik');
  await expect(krok(page, 'wynik').getByRole('row')).toHaveCount(5);
  await page.getByRole('button', { name: 'Osiadanie', exact: true }).click();
  await otworzKrok(page, 'pozostale');
  await expect(krok(page, 'pozostale').getByRole('row')).toHaveCount(2);
  // Cofanie oddaje dane zadania, a nie belkę.
  await page.getByRole('button', { name: /^Cofnij/ }).click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.getByRole('button', { name: 'Osiadanie', exact: true })).toHaveCount(0);
});

test('własna konstrukcja z temperaturą: panel pokazuje to samo, co jest w wyniku', async ({ page }) => {
  const { obciazenia, ...rama } = PRZYKLADY.rama.uklad();
  const ogrzany = { id: 't1', przypadek: 'P', rodzaj: 'temperatura', prety: ['BC'], roznica: 20, rownomierna: -10 };
  await page.goto(`/#konstrukcja=${await koduj({ ...rama, obciazenia: [...obciazenia, ogrzany] })}`);
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(/w ryglu BC$/);
  await zMenu(page, 'Mechanika budowli');
  const dane = page.getByRole('region', { name: 'Dane zadania' });
  await dane.getByRole('button', { name: 'Temperatura 1 pręt' }).click();
  await expect(dane.getByRole('textbox', { name: 'Góra minus dół na BC, °C' })).toHaveValue('20');
  await otworzKrok(page, 'wynik');
  await expect(krok(page, 'wynik').getByRole('row', { name: /^Temperatura/ })).toBeVisible();
  await dane.getByRole('button', { name: 'Bez temperatury' }).click();
  await dane.getByRole('button', { name: 'Temperatura', exact: true }).click();
  await expect(dane.getByRole('button', { name: 'Temperatura brak' })).toBeVisible();
  await expect(krok(page, 'wynik').getByRole('row', { name: /^Temperatura/ })).toHaveCount(0);
});

test('metoda sił na ramie: zdjęta podpora, ciągnięte X i zamknięta szczelina', async ({ page }) => {
  await otworz(page, 'Rama ze słupem i ryglem', 'Metoda sił');
  const m = metodaSil(PRZYKLADY.rama.uklad(), [{ co: 'podpora', wezel: 'C', ruch: 'y' }])!;
  const X = rownania(m, ['sily']).X[0]!;
  await expect(odpowiedz(page).getByRole('heading')).toHaveText('Statycznie niewyznaczalny 1 raz');
  await expect(krok(page, 'nalozenie')).toContainText('najpierw układ podstawowy');
  const wiez = page.getByRole('button', { name: 'Zdejmij więź pionową w C' });
  await wiez.click();
  await expect(wiez).toHaveAttribute('aria-pressed', 'true');
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(/^Szczelina [\d,]+\u202fmm$/);

  const sila = page.getByRole('slider', { name: /^Siła X1/ });
  await przeciagnij(page, uchwyt(sila), 0, -30);
  const wReku = Number(await sila.getAttribute('aria-valuenow'));
  expect(wReku).toBeGreaterThan(0.2 * X);
  expect(wReku).toBeLessThan(0.8 * X);
  // Ręka i koniec rygla idą razem, więc druga taka sama droga dokłada tyle samo siły.
  await przeciagnij(page, uchwyt(sila), 0, -15);
  expect(Number(await sila.getAttribute('aria-valuenow'))).toBeCloseTo(1.5 * wReku, 0);
  await sila.press('End');
  await expect(sila).toHaveAttribute('aria-valuetext', `X₁ = ${tekst(X)}\u202fkN, szczelina zamknięta`);
  await expect(odpowiedz(page).getByRole('heading')).toContainText('Szczelina zamknięta');

  await page.getByRole('button', { name: 'Pokaż wykresy końcowe' }).click();
  await expect(krok(page, 'nalozenie').locator('h3 button')).toHaveAttribute('aria-expanded', 'true');
  await expect(krok(page, 'nalozenie').getByRole('group', { name: 'Wykres M po nałożeniu' })).toBeVisible();
  await otworzKrok(page, 'kontrola');
  await expect(krok(page, 'kontrola')).toContainText('Do 1% największego składnika to zaokrąglenie');
});

test('metoda sił na belce: przeguby nad podporami, dwa kąty i jedno zamknięcie', async ({ page }) => {
  await otworz(page, 'Belka na trzech podporach', 'Metoda sił');
  await page.getByRole('group', { name: 'Układy podstawowe' }).getByRole('button', { name: 'Bez więzi: M A i M B' }).click();
  const m = metodaSil(PRZYKLADY.belka.uklad(), [{ co: 'podpora', wezel: 'A', ruch: 'wokolZ' }, { co: 'koniec', pret: 'AB', koniec: 'do', ruch: 'obrot' }])!;
  await expect(page.getByRole('slider', { name: /^Siła X2/ })).toHaveAttribute('aria-valuetext', /kąt/);
  await otworzKrok(page, 'wspolczynniki');
  await expect(krok(page, 'wspolczynniki').getByRole('group', { name: 'Współczynnik do rozpisania' }).getByRole('button').first()).toContainText(tekst(wspolczynnik(m, 0, 0) * m.EI));
  await page.getByRole('button', { name: 'Zamknij szczeliny' }).click();
  await expect(odpowiedz(page).getByRole('heading')).toHaveText('Szczeliny zamknięte');
  const { X } = rownania(m, ['sily']);
  for (const [i, x] of X.entries()) await expect(page.getByRole('slider', { name: new RegExp(`^Siła X${i + 1}`) })).toHaveAttribute('aria-valuetext', new RegExp(`= ${tekst(x)}\u202fkNm`));
});

test('zdjęta więź konieczna puszcza układ w ruch, a przycisk ją oddaje', async ({ page }) => {
  await otworz(page, 'Rama ze słupem i ryglem', 'Metoda sił');
  await page.getByRole('button', { name: 'Zdejmij więź pionową w C' }).click();
  await page.getByRole('button', { name: 'Zdejmij więź, która trzyma obrót, w A' }).click();
  await expect(odpowiedz(page).getByRole('heading')).toHaveText('Układ się rusza');
  const ruch = page.locator('[data-mechanizm]');
  const klatka = await ruch.getAttribute('d');
  await expect.poll(() => ruch.getAttribute('d')).not.toBe(klatka);
  await page.getByRole('button', { name: 'Wstaw ją z powrotem' }).click();
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(/^Szczelina/);
});

test('krok po kroku: następny krok jest zakryty, a własny wynik dostaje ocenę', async ({ page }) => {
  await otworz(page, 'Rama ze słupem i ryglem', 'Metoda sił');
  await page.getByRole('group', { name: 'Układy podstawowe' }).getByRole('button').first().click();
  await page.getByRole('button', { name: 'Krok po kroku' }).click();
  await expect(krok(page, 'rownania')).toContainText('zakryty');
  const moj = page.getByRole('textbox', { name: 'Twój wynik' });
  await moj.fill('2');
  await page.getByRole('button', { name: 'Sprawdź' }).click();
  await expect(krok(page, 'stopien').getByRole('status')).toHaveText(/Wychodzi co innego/);
  await moj.fill('1');
  await page.getByRole('button', { name: 'Sprawdź' }).click();
  await expect(krok(page, 'stopien').getByRole('status')).toHaveText(/^Zgadza się/);
  await page.getByRole('button', { name: 'Odsłoń' }).click();
  await expect(krok(page, 'stopien')).toContainText('utwierdzenia');
  await expect(krok(page, 'niezmiennosc').getByRole('button', { name: 'Odsłoń' })).toBeVisible();
});

test('kratownica: siły w prętach, tabela prętów i dobór rury', async ({ page }) => {
  await otworz(page, 'Kratownica');
  await expect(krok(page, 'mnozenie').getByRole('columnheader', { name: 'Pręt' })).toBeVisible();
  await page.getByRole('region', { name: 'Dane zadania' }).getByRole('button', { name: /^Sztywność/ }).click();
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Wszystkie pręty' })).toContainText(/Naprężenie [\d,]+\sMPa, pręt D2/);
  await expect(page.getByRole('combobox', { name: 'Profil, Wszystkie pręty' })).toHaveText(/^RK /);
});

test('δ w jednym wierszu trafia do schowka, a stan ma ten sam kolor na wykresie i pod symbolem', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await otworz(page, 'Belka na trzech podporach', 'Metoda sił');
  await krok(page, 'podstawowy').getByRole('button', { name: /^Bez więzi/ }).first().click();
  await otworzKrok(page, 'stany');
  const wykres = krok(page, 'stany').locator('figure[data-stan="1"]');
  expect(await kolor(wykres.locator('figcaption .stan-1'), 'borderBottomColor')).toBe(await kolor(wykres.locator('svg path[class*="kontur"]'), 'stroke'));
  await otworzKrok(page, 'wspolczynniki');
  const wiersz = krok(page, 'wspolczynniki').getByRole('group', { name: 'To samo w jednym wierszu' });
  await wiersz.getByRole('button', { name: 'Kopiuj' }).click();
  await expect(wiersz.getByRole('button', { name: 'Skopiowane' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^δ11 = \(.+\) \/ EI = .+ \/ EI$/);
});

test('rama z przegubem: tarcze, dowód niezmienności i siły, które przegub oddaje obu tarczom', async ({ page }) => {
  await otworz(page, 'Rama z przegubem');
  await wybierz(page, 'Metoda', 'Reakcje i siły wewnętrzne');
  await otworzKrok(page, 'niezmiennosc');
  await expect(krok(page, 'niezmiennosc').getByLabel(/^Tarcze: I z prętów .+; II z prętów/)).toBeVisible();
  await expect(krok(page, 'niezmiennosc')).toContainText('Przeguby A, E i G nie leżą na jednej prostej');
  await otworzKrok(page, 'wPrzegubach');
  const wiersze = krok(page, 'wPrzegubach').getByRole('row', { name: /^G/ });
  await expect(wiersze).toHaveCount(2);
  await expect(wiersze.first()).toContainText('−4,875\u202fkN');
  await expect(wiersze.last()).toContainText('4,875\u202fkN');
});

test('metoda Rittera: przekrój wybranego pręta daje tę samą siłę co metoda węzłów', async ({ page }) => {
  await otworz(page, 'Kratownica');
  await wybierz(page, 'Metoda', 'Reakcje i siły wewnętrzne');
  await otworzKrok(page, 'ritter');
  const ritter = krok(page, 'ritter');
  await ritter.getByRole('button', { name: 'K2', exact: true }).click();
  await expect(ritter.getByLabel(/^Przekrój przez pręty K2/)).toBeVisible();
  const wynik = wynikWUkladzie(PRZYKLADY.kratownica.uklad(), 'K2');
  await expect(ritter).toContainText(wynik.replace('.', ','));
  await ritter.getByRole('button', { name: 'S1', exact: true }).click();
  await expect(ritter).toContainText('Policz go metodą węzłów');
});

test('rama z dwoma profilami: grupy, stosunek sztywności, dobór i naprężenia w obu', async ({ page }) => {
  await otworz(page, 'Rama z ukośnym słupem', 'Metoda sił');
  await page.getByRole('region', { name: 'Dane zadania' }).getByRole('button', { name: /^Sztywność/ }).click();
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  const [slupy, rygiel] = [page.getByRole('region', { name: 'Grupa 1' }), page.getByRole('region', { name: 'Grupa 2' })];
  await expect(slupy.getByRole('heading')).toHaveText('Grupa 1 AB, CD');
  await wybierz(page, 'Rodzina profili, Grupa 2', 'HEB');
  await wybierz(page, 'Profil, Grupa 2', 'HEB 320');
  await expect(rygiel).toContainText(/I = 30\s820\scm⁴/);
  await page.getByRole('textbox', { name: 'Dopuszczalne σ, MPa' }).fill('5');
  await page.keyboard.press('Enter');
  await expect(rygiel).toContainText('za duże');
  await page.getByRole('textbox', { name: 'Dopuszczalne σ, MPa' }).fill('150');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Dobierz profile' }).click();
  await expect(page.getByText('za duże')).toHaveCount(0);
  // Układ podstawowy odsłania kroki: stosunek sztywności przed współczynnikami i naprężenia na końcu.
  await krok(page, 'podstawowy').getByRole('button', { name: /^Bez więzi/ }).first().click();
  await expect(krok(page, 'profile').locator('h3')).toContainText('EI');
  await otworzKrok(page, 'naprezenia');
  await expect(krok(page, 'naprezenia').getByRole('heading', { level: 4 })).toHaveCount(2);
  await expect(krok(page, 'naprezenia')).toContainText('Każda grupa mieści się');
  const sigma = (await krok(page, 'naprezenia').locator('h3').textContent())!.match(/σ[^;]*MPa/)![0];
  // Pręt przechodzi do drugiej grupy, a ⌘Z go oddaje.
  await rygiel.getByRole('button', { name: 'CD', exact: true }).click();
  await expect(slupy.getByRole('heading')).toHaveText('Grupa 1 AB');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(slupy.getByRole('heading')).toHaveText('Grupa 1 AB, CD');
  await wybierz(page, 'Rodzina profili, Grupa 1', 'Z innych tablic');
  await expect(slupy.getByRole('textbox', { name: 'Moment I, cm⁴' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+z');
  await wybierz(page, 'Metoda', 'Metoda przemieszczeń');
  await expect(krok(page, 'profile')).toBeVisible();
  await expect(krok(page, 'naprezenia').locator('h3')).toContainText(sigma);
  await wybierz(page, 'Metoda', 'Metoda przemieszczeń, macierzowo');
  await expect(krok(page, 'naprezenia').locator('h3')).toContainText('MPa');
});

test('⌘Z przy rozwiniętej liście cofa ostatnią zmianę zadania, a nie tekst w polu obok', async ({ page }) => {
  await otworz(page, 'Rama z ukośnym słupem', 'Metoda sił');
  await page.getByRole('region', { name: 'Dane zadania' }).getByRole('button', { name: /^Sztywność/ }).click();
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  const dopuszczalne = page.getByRole('textbox', { name: 'Dopuszczalne σ, MPa' });
  const slupy = page.getByRole('region', { name: 'Grupa 1' }).getByRole('heading');

  for (const mpa of ['5', '150']) {
    await dopuszczalne.fill(mpa);
    await page.keyboard.press('Enter');
  }

  await page.getByRole('region', { name: 'Grupa 2' }).getByRole('button', { name: 'CD', exact: true }).click();
  await expect(slupy).toHaveText('Grupa 1 AB');
  await page.getByRole('combobox', { name: 'Rodzina profili, Grupa 1', exact: true }).click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('ControlOrMeta+z');

  await expect(slupy).toHaveText('Grupa 1 AB, CD');
  await expect(dopuszczalne).toHaveValue('150');
});

test('zapis z innej uczelni zmienia litery, a nie liczby', async ({ page }) => {
  await otworz(page, 'Belka na trzech podporach', 'Metoda sił');
  await expect(krok(page, 'stopien')).toContainText('SSN');
  await wybierz(page, 'Oznaczenia z uczelni', 'Wrocław');
  await expect(krok(page, 'stopien')).not.toContainText('SSN');
  await expect(page.getByRole('button', { name: 'V', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('każde równanie obu metod mówi słowami, czego dotyczy', async ({ page }) => {
  await otworz(page, 'Rama z ukośnym słupem', 'Metoda sił');
  await page.getByRole('group', { name: 'Układy podstawowe' }).getByRole('button').first().click();
  await otworzKrok(page, 'znaczenie');
  await expect(krok(page, 'znaczenie')).toContainText(/, więc (przesuwy|obroty) od X₁.* i obciążenia dają razem zero\./);

  await wybierz(page, 'Metoda', 'Metoda przemieszczeń');
  await otworzKrok(page, 'znaczenie');
  await expect(krok(page, 'znaczenie')).toContainText('naprawdę nie ma, więc jej moment musi być zerem');
  await krok(page, 'znaczenie').getByRole('button', { name: 'Równanie 3' }).click();
  await expect(krok(page, 'znaczenie')).toContainText('naprawdę nie ma, więc jej siła musi być zerem');
});

test('twierdzenie redukcyjne: krok z wyprowadzeniem pojawia się razem z układem podstawowym', async ({ page }) => {
  await otworz(page, 'Rama ze słupem i ryglem');
  await expect(krok(page, 'redukcyjne')).toHaveCount(0);
  await otworzKrok(page, 'jednostkowy');
  await krok(page, 'jednostkowy').getByRole('button', { name: 'Twierdzenie redukcyjne' }).click();
  await otworzKrok(page, 'redukcyjne');
  await expect(krok(page, 'redukcyjne')).toContainText('a tam prawdziwy układ się nie rusza');
});

test('rama i belka na literach: współczynniki, momenty i prawa strona układu macierzowego', async ({ page }) => {
  await otworz(page, 'Rama ze słupem i ryglem');
  await wybierz(page, 'Metoda', 'Metoda przemieszczeń');
  await otworzKrok(page, 'literyRamy');
  await expect(krok(page, 'literyRamy').getByRole('heading', { name: 'Momenty na końcach prętów' })).toBeVisible();

  await wybierz(page, 'Układ', 'Belka na trzech podporach');
  await wybierz(page, 'Metoda', 'Metoda przemieszczeń, macierzowo');
  await otworzKrok(page, 'prawaStrona');
  await expect(krok(page, 'prawaStrona').getByRole('region', { name: 'Wektor prawej strony na literach' })).toBeVisible();
});

test('drugi zapis z Poznania: litery w obu metodach i wybór, który zostaje po powrocie', async ({ page }) => {
  await otworz(page, 'Belka na trzech podporach', 'Metoda sił');
  await wybierz(page, 'Oznaczenia z uczelni', 'Poznań, z tarczami');
  await otworzKrok(page, 'stopien');
  await expect(krok(page, 'stopien')).toContainText('tarcze, czyli części między przegubami');
  await wybierz(page, 'Metoda', 'Metoda przemieszczeń');
  await expect(krok(page, 'skn')).toContainText('SGN');
  await otworzKrok(page, 'rownania');
  await expect(krok(page, 'rownania')).toContainText('Razy EJ');
  await expect(krok(page, 'rownania')).not.toContainText('EI');

  await page.reload();
  await zMenu(page, 'Mechanika budowli');
  await expect(page.getByRole('combobox', { name: 'Oznaczenia z uczelni', exact: true })).toContainText('z tarczami');
});

test('temperatura po obu stronach jednego pręta, a potem znowu jak przy reszcie', async ({ page }) => {
  await otworz(page, 'Rama z ukośnym słupem');
  const dane = page.getByRole('region', { name: 'Dane zadania' });
  await dane.getByRole('button', { name: /^Temperatura/ }).click();
  await page.getByRole('button', { name: 'Dodaj: Temperatura' }).click();
  await wybierz(page, 'Pręt do temperatury', 'Pręt CD');
  const prawa = page.getByRole('textbox', { name: 'Z prawej, °C' });
  await expect(prawa).toHaveValue('25');
  await prawa.fill('40');
  await prawa.press('Enter');
  await expect(dane.getByRole('button', { name: /^Temperatura/ })).toContainText(/40, 25 i −5\s°C/);
  await expect(page.getByRole('group', { name: 'Konstrukcja po przemieszczeniu' }).getByText('40°')).toBeVisible();
  await page.getByRole('button', { name: 'Jak przy reszcie' }).click();
  await expect(prawa).toHaveValue('25');
});

test('przegub: obrót każdej strony osobno i wzajemny, każdy ze swoim momentem jednostkowym', async ({ page }) => {
  await otworz(page, 'Rama z przegubem');
  const z = przygotujPrzemieszczenie(PRZYKLADY.ramaPrzegub.uklad(), { wezel: 'G' });
  if (!z.ok) throw new Error('rama ma stać');
  const punkt = page.getByRole('slider', { name: 'Punkt na konstrukcji' });
  // Strzałka staje na każdym mijanym węźle: B, a po nim G.
  await punkt.press('Home');
  for (let i = 0; i < 20 && !(await punkt.getAttribute('aria-valuetext'))!.startsWith('węzeł G'); i++) await punkt.press('Shift+ArrowRight');
  const odczyt = page.getByRole('group', { name: 'Przemieszczenie punktu' });
  const mrad = (k: 'obrot:BG' | 'obrot:GC' | 'obrot:') => `${tekst(Math.abs(1000 * ruchPunktu(z, ['sily'], k)))}\u202fmrad`;
  await odczyt.getByRole('button', { name: /^φBG/ }).click();
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(new RegExp(`^Pręt BG przy G obróci się o ${mrad('obrot:BG')}`));
  await odczyt.getByRole('button', { name: /^φGC/ }).click();
  await expect(odpowiedz(page).getByRole('heading')).toContainText(mrad('obrot:GC'));
  await odczyt.getByRole('button', { name: /^Δφ/ }).click();
  await expect(odpowiedz(page).getByRole('heading')).toHaveText(`W przegubie G pręty obrócą się względem siebie o ${mrad('obrot:')}`);
  await expect(krok(page, 'jednostkowy')).toContainText('Para momentów 1 w przegubie');
  await otworzKrok(page, 'wynik');
  await expect(krok(page, 'wynik').getByRole('columnheader')).toHaveText(['Przyczyna', 'poziomo', 'pionowo', 'obrót BG', 'obrót GC', 'obrót wzajemny', 'wypadkowa']);
});

test('wypadkowa: strzałka z kątem, a klik prowadzi do szkicu ze składowymi', async ({ page }) => {
  await otworz(page, 'Rama z przegubem');
  const z = przygotujPrzemieszczenie(PRZYKLADY.ramaPrzegub.uklad(), { wezel: 'B' });
  if (!z.ok) throw new Error('rama ma stać');
  const [u, v] = [ruchPunktu(z, ['sily'], 'poziomo'), ruchPunktu(z, ['sily'], 'pionowo')];
  const kat = `${tekst(Number(((Math.atan2(Math.abs(v), Math.abs(u)) * 180) / Math.PI).toPrecision(3)))}°`;
  await page.getByRole('group', { name: 'Przemieszczenie punktu' }).getByRole('button', { name: `δ ${tekst(1000 * Math.hypot(u, v))}\u202fmm ${kat} do poziomu` }).click();
  await expect(krok(page, 'wynik').getByRole('img', { name: `Punkt B przesuwa się o ${tekst(1000 * Math.hypot(u, v))}\u202fmm w prawo i w dół, ${kat} od poziomu` })).toBeInViewport();
  // Belka z obciążeniem pionowym idzie prosto w dół, więc wypadkowa niczego by nie dodała.
  await wybierz(page, 'Układ', 'Belka na trzech podporach');
  await expect(page.getByRole('group', { name: 'Przemieszczenie punktu' }).getByRole('button', { name: /^δ/ })).toHaveCount(0);
});

test('klik w wypadkową kończy się przy szkicu także wtedy, gdy krok rozwija się długo', async ({ page }) => {
  await otworz(page, 'Rama z przegubem');
  await page.addStyleTag({ content: '* { transition: height 2s linear !important; }' });
  await page.getByRole('group', { name: 'Przemieszczenie punktu' }).getByRole('button', { name: /^δ/ }).click();
  await expect(krok(page, 'wynik').getByRole('img', { name: /^Punkt B przesuwa się/ })).toBeInViewport({ ratio: 1 });
});
