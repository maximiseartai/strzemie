/** Dowolny przekrój bez belki: układa się go z klocków, a środek ciężkości, rdzeń i naprężenia idą za ręką. */
import type { Page } from '@playwright/test';
import { bezUwag } from './axe.ts';
import { expect, KLATKA, otworzGrupe, przeciagnij, test, zMenu } from './zaplecze.ts';

async function otworz(page: Page): Promise<void> {
  await page.goto('/');
  await zMenu(page, 'Dowolny przekrój');
  await expect(plansza(page)).toBeVisible();
  // Menu, które się zamyka, jest jeszcze chwilę na stronie i zasłania to, co pod nim.
  await expect(page.getByRole('menu')).toHaveCount(0);
}
const plansza = (page: Page) => page.getByRole('group', { name: /^Przekrój z klocków/ });
const klocek = (page: Page, nr: number) => page.locator(`g[data-klocek="${nr}"]`);
const kafelek = (page: Page, nazwa: string) => page.getByRole('group', { name: /^(Dołóż|Wytnij)$/ }).getByRole('button', { name: nazwa, exact: true });
const liczba = (page: Page, nazwa: string) => page.getByRole('table', { name: 'Charakterystyki przekroju' }).getByRole('row', { name: new RegExp(`^${nazwa}`) }).getByRole('cell');
const patrz = (page: Page, na: 'Klocki' | 'Rdzeń' | 'Naprężenia') => page.getByRole('group', { name: 'Na co patrzę' }).getByRole('button', { name: na }).click();
const gotowy = async (page: Page, nazwa: string) => {
  await page.getByRole('button', { name: 'Gotowe układy' }).click();
  await page.getByRole('group', { name: 'Gotowe układy' }).getByRole('button', { name: nazwa }).click();
};
/** Kursor stoi w pierwszym polu nowego klocka, a Enter prowadzi do następnego. */
async function wpisz(page: Page, ...wartosci: (string | null)[]): Promise<void> {
  for (const w of wartosci) {
    if (w !== null) await page.keyboard.type(w);
    await page.keyboard.press('Enter');
  }
}
const telefon = (page: Page) => page.evaluate(() => matchMedia('(pointer: coarse)').matches);

test('kto ma sam przekrój, trafia do niego w dwóch kliknięciach: z menu i z kształtu belki', async ({ page }) => {
  await otworz(page);
  await page.getByRole('button', { name: 'Wróć do belki (Esc)' }).click();
  await otworzGrupe(page, 'Kształt');
  await page.getByRole('button', { name: 'Dowolny przekrój, bez belki' }).click();
  await expect(plansza(page)).toBeVisible();
});

test('teownik z półkolem: trzy kafelki i liczby z klawiatury', async ({ page }) => {
  test.skip(test.info().project.name === 'telefon', 'Na telefonie kursor nie wchodzi sam do pola, bo zasłoniłby planszę klawiaturą.');
  await otworz(page);
  await page.getByRole('button', { name: 'Wyczyść' }).click();
  await expect(page.getByText('Dołóż pierwszy klocek albo weź gotowy układ.')).toBeVisible();
  await kafelek(page, 'Prostokąt').click();
  await wpisz(page, '60', '80');
  await kafelek(page, 'Prostokąt').click();
  await wpisz(page, '120', '20');
  await page.getByRole('button', { name: 'Odejmij', exact: true }).click();
  await kafelek(page, 'Półkole').click();
  await wpisz(page, '20');
  // A = 48 + 24 - π·2²/2, a środek leży na osi symetrii.
  await expect(liczba(page, 'Pole')).toHaveText('65,72');
  await expect(liczba(page, 'Środek od lewej')).toHaveText('6,000');
  await expect(liczba(page, 'Moment dewiacji')).toHaveText('0');
  await expect(klocek(page, 3)).toHaveAttribute('aria-label', 'Wycięcie 3, Półkole r 20, od lewej 40, od dołu 0 mm');
  await page.getByRole('button', { name: 'Wzory i podstawienia' }).click();
  await expect(page.getByRole('button', { name: 'Krok po kroku' })).toBeVisible();
  // Szerszy środnik zostaje na osi, a wycięcie razem z nim.
  await page.getByRole('list', { name: 'Klocki' }).getByRole('button', { name: /^1 Prostokąt/ }).click();
  await page.getByRole('textbox', { name: 'Szerokość, mm' }).fill('80');
  await expect(liczba(page, 'Moment dewiacji')).toHaveText('0');
});

test('chwycona półka przykleja się z powrotem do środnika, a cofnięcie to jeden krok', async ({ page }) => {
  await otworz(page);
  await przeciagnij(page, klocek(page, 2), 30, -60);
  await expect(page.getByText('Klocki się nie stykają')).toBeVisible();
  await expect(klocek(page, 2)).not.toHaveAttribute('aria-label', /od lewej 0, od dołu 60 mm/);
  // Celujemy 4 piksele obok, a ostatni kawałek robi przyklejanie.
  const material = async (nr: number) => (await klocek(page, nr).locator('path').last().boundingBox())!;
  const [srodnik, polka] = [await material(1), await material(2)];
  await przeciagnij(page, klocek(page, 2), srodnik.x + srodnik.width / 2 - polka.x - polka.width / 2 + 4, srodnik.y - polka.y - polka.height - 4);
  await expect(page.getByText('Klocki się nie stykają')).toHaveCount(0);
  await expect(klocek(page, 2)).toHaveAttribute('aria-label', 'Klocek 2, Prostokąt 60 × 20, od lewej 0, od dołu 60 mm');
  await page.getByRole('button', { name: /^Cofnij/ }).click();
  await expect(page.getByText('Klocki się nie stykają')).toBeVisible();
  await page.getByRole('button', { name: /^Cofnij/ }).click();
  await expect(liczba(page, 'Moment w pionie')).toHaveText('136,0');
});

test('środek ciężkości, osie i liczby zmieniają się w tej samej klatce co klocek', async ({ page }) => {
  test.skip(test.info().project.name === 'telefon');
  await otworz(page);
  await gotowy(page, 'C, L i I');
  const r = (await klocek(page, 3).boundingBox())!;
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width / 2 + 20, r.y + r.height / 2 + 20);
  // Zdarzenie i odczyt w jednym zadaniu przeglądarki, bez czekania na cokolwiek.
  const { przed, po, czas } = await klocek(page, 3).evaluate((el, [x, y]) => {
    const stan = () => ({
      klocek: el.querySelector('path')!.getAttribute('d'), osie: document.querySelector('[data-osie]')!.innerHTML,
      liczby: [...document.querySelectorAll('table[class*=tabela] td')].map((t) => t.textContent).join('|'),
    });
    const a = stan();
    const czasy = Array.from({ length: 30 }, (_, i) => {
      const t = performance.now();
      el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientX: x! + 40 + i, clientY: y! + 40 + i }));
      return performance.now() - t;
    });
    return { przed: a, po: stan(), czas: czasy.sort((p, q) => p - q)[15]! };
  }, [r.x + r.width / 2, r.y + r.height / 2]);
  expect(po.klocek).not.toBe(przed.klocek);
  expect(po.osie).not.toBe(przed.osie);
  expect(po.liczby).not.toBe(przed.liczby);
  // Klatka przy 60 Hz ma 16,7 ms. Zapas zostawia miejsce na malowanie i na wolniejszy komputer.
  expect(czas).toBeLessThan(KLATKA);
  await page.mouse.up();
});

test('klawiatura: strzałka przesuwa, R obraca, Delete usuwa, Esc odznacza, a dopiero potem wychodzi', async ({ page }) => {
  test.skip(test.info().project.name === 'telefon');
  await otworz(page);
  await klocek(page, 2).focus();
  await page.keyboard.press('Shift+ArrowUp');
  await expect(klocek(page, 2)).toHaveAttribute('aria-label', /od dołu 70 mm/);
  await page.keyboard.press('r');
  await expect(klocek(page, 2)).toHaveAttribute('aria-label', /od lewej 0, od dołu 50 mm/);
  await page.keyboard.press('Enter');
  await expect(klocek(page, 2)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(klocek(page, 2)).toHaveAttribute('aria-pressed', 'false');
  await klocek(page, 2).focus();
  await page.keyboard.press('Delete');
  await expect(klocek(page, 2)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(plansza(page)).toHaveCount(0);
});

test('zachodzące klocki i wycięcie w powietrzu są nazwane po numerach', async ({ page }) => {
  await otworz(page);
  await przeciagnij(page, klocek(page, 2), 0, 30);
  await expect(page.getByText(/^Klocki 1 i 2 zachodzą na siebie\. Wspólne [\d,]+ cm² liczy się dwa razy\.$/)).toBeVisible();
});

test('rdzeń: siłę się chwyta, a oba sposoby dają te same boki i wierzchołki', async ({ page }) => {
  await otworz(page);
  await patrz(page, 'Rdzeń');
  await expect(page.getByText('Cały przekrój jest ściskany.')).toBeVisible();
  await przeciagnij(page, page.locator('[data-uchwyt="sila"]'), 0, -70);
  await expect(page.getByText('Część przekroju jest rozciągana.')).toBeVisible();
  const kroki = page.getByRole('region', { name: 'Kroki wyznaczania rdzenia' });
  // Teownik ma sześć naroży otoczki. Siła w narożu (1; -5) cm: a_y = -1,667/1, a_z = -5,667/(-5).
  await expect(kroki.getByRole('row')).toHaveCount(7);
  await expect(kroki.getByRole('row', { name: /\(1,000; −5,000\)/ }).getByRole('cell')).toHaveText(['−1,667', '1,133']);
  await page.getByRole('button', { name: 'Pokaż pierwszy krok' }).click();
  await expect(kroki.getByRole('button', { pressed: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Oś wzdłuż boków' }).click();
  await expect(kroki.getByRole('row')).toHaveCount(7);
  await expect(kroki.getByRole('row', { name: /\(1,000; −5,000\) do \(−1,000; −5,000\)/ }).getByRole('cell')).toHaveText(['∞', '−5,000', '(0; 1,133)']);
});

test('naprężenia z zadania z Wrocławia, najgorszy punkt i dobór wymiaru', async ({ page }) => {
  await otworz(page);
  await patrz(page, 'Naprężenia');
  await page.getByRole('textbox', { name: 'Moment w pionie, kNm' }).fill('1,375');
  await page.getByRole('textbox', { name: 'Siła poprzeczna, kN' }).fill('-2,5');
  const tabela = page.getByRole('table', { name: 'Naprężenia w punktach, MPa' });
  await expect(tabela.getByRole('row')).toHaveCount(6);
  // Dolne włókno: 1,375·5/136 = 50,55 MPa. Styk półki i środnika: 10,11 i 2,21, z Hubera 10,81.
  await expect(tabela.getByRole('row', { name: /^E, najgorszy/ }).getByRole('cell')).toHaveText(['50,55', '0,00', '50,55', '50,55']);
  await expect(tabela.getByRole('row', { name: /^B/ }).getByRole('cell')).toHaveText(['−10,11', '2,21', '10,81', '11,03']);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wytrzyma');
  await page.getByRole('textbox', { name: 'Wytrzymałość f, MPa' }).fill('20');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nie wytrzyma');
  await page.getByRole('combobox', { name: 'Szukany wymiar' }).click();
  await page.getByRole('option', { name: '1. Prostokąt 20 × 60, wysokość' }).click();
  await page.getByRole('button', { name: 'Znajdź' }).click();
  await expect(page.getByText(/^Potrzeba [\d,]+ mm, więc wpisane jest \d+ mm\.$/)).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wytrzyma');
  // Punkt przesunięty ręką zostaje, a program potrafi wrócić do swoich.
  const punkt = page.locator('[data-uchwyt="punkt"]').nth(2);
  await punkt.scrollIntoViewIfNeeded();
  await przeciagnij(page, punkt, 0, 25);
  await page.getByRole('button', { name: 'Punkty z programu' }).click();
  await expect(page.getByRole('button', { name: 'Punkty z programu' })).toHaveCount(0);
});

test('przekrój zostaje po odświeżeniu, a cofanie nie rusza belki', async ({ page }) => {
  await otworz(page);
  await gotowy(page, 'Dwa ceowniki');
  await expect(liczba(page, 'Pole')).toHaveText('88,37');
  await page.reload();
  await zMenu(page, 'Dowolny przekrój');
  await expect(liczba(page, 'Pole')).toHaveText('88,37');
  await page.getByRole('button', { name: 'Wróć do belki (Esc)' }).click();
  if (!(await telefon(page))) await expect(page.getByRole('button', { name: /^Cofnij/ })).toBeDisabled();
});

test('palec przesuwa klocek, a nie stronę', async ({ page }) => {
  test.skip(test.info().project.name !== 'telefon');
  await otworz(page);
  const przed = (await plansza(page).boundingBox())!.y;
  await przeciagnij(page, klocek(page, 2), 20, 60);
  expect((await plansza(page).boundingBox())!.y).toBe(przed);
  await expect(klocek(page, 2)).toHaveAttribute('aria-pressed', 'true');
});

for (const na of ['Klocki', 'Rdzeń', 'Naprężenia'] as const) {
  test(`axe nie zgłasza nic w widoku ${na}`, async ({ page }) => {
    test.skip(test.info().project.name === 'webkit');
    await otworz(page);
    await gotowy(page, 'Strzałka');
    if (na === 'Klocki') await klocek(page, 2).click();
    await patrz(page, na);
    if (na === 'Rdzeń') await page.getByRole('button', { name: 'Pokaż pierwszy krok' }).click();
    await bezUwag(page, na, { takzeLekkie: true });
  });
}

test('pręt ściskany: dwie płaszczyzny, Euler albo Tetmajer-Jasiński i droga do siły krytycznej', async ({ page }) => {
  await otworz(page);
  await page.getByRole('button', { name: 'Ściskanie i wyboczenie' }).click();
  const karta = page.getByRole('region', { name: 'Ściskanie osiowe' });
  // Teownik z dwóch prostokątów 20 na 60: I_z = 40 cm⁴, A = 24 cm², więc i_z = 1,291 cm i λ_z = 300 / 1,291.
  await expect(karta.getByRole('heading', { level: 2 })).toHaveText(/^Wyboczy się wokół osi z przy sile 92,12\skN$/);
  await karta.getByRole('button', { name: 'Skąd wzór na σkr' }).click();
  await expect(karta.getByText('Smukłość zamiast długości')).toBeVisible();
  await expect(karta.getByRole('list').first().getByRole('listitem')).toHaveCount(7);
  await expect(karta).toContainText('Naprężenie krytyczne, Euler');
  await expect(karta.getByRole('textbox', { name: 'Granica proporcjonalności, MPa' })).toHaveValue('200');
  await bezUwag(page, 'Ściskanie osiowe', { tylko: 'section[aria-label="Ściskanie osiowe"]', takzeLekkie: true });
  await karta.getByRole('textbox', { name: 'Długość L, m' }).fill('1');
  await page.keyboard.press('Enter');
  await expect(karta).toContainText('Naprężenie krytyczne, Tetmajer-Jasiński');
  // Utwierdzenie w słabszej płaszczyźnie przenosi wyboczenie do drugiej.
  await karta.getByRole('combobox', { name: 'Końce, wokół osi z' }).click();
  await page.getByRole('option', { name: 'Dwa utwierdzenia, μ = 0,5' }).click();
  await expect(karta.getByRole('heading', { level: 2 })).toHaveText(/wokół osi y/);
  // Lista, która się zamyka, zasłania jeszcze przez chwilę następną.
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await karta.getByRole('combobox', { name: 'Końce, wokół osi y' }).click();
  await page.getByRole('option', { name: 'Inna μ' }).click();
  await karta.getByRole('textbox', { name: /^μ wokół osi y/ }).fill('0,2');
  await page.keyboard.press('Enter');
  await expect(karta.getByRole('heading', { level: 2 })).toHaveText(/wokół osi z/);
});

test('zginanie ze skręcaniem: osiem punktów prostokąta, dwie części τ i wzory dla wybranego punktu', async ({ page }) => {
  await otworz(page);
  await page.getByRole('button', { name: 'Wyczyść' }).click();
  await kafelek(page, 'Prostokąt').click();
  for (const [nazwa, wartosc] of [['Szerokość, mm', '60'], ['Wysokość, mm', '120']] as const) {
    await page.getByRole('textbox', { name: nazwa }).fill(wartosc);
    await page.keyboard.press('Enter');
  }
  await patrz(page, 'Naprężenia');
  // Na początku widać dwie siły, a reszta jest o jedno kliknięcie dalej.
  await expect(page.getByRole('textbox', { name: 'Moment skręcający, kNm' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Wzdłuż, w bok i skręcanie' }).click();
  for (const [nazwa, wartosc] of [['Siła rozciągająca, kN', '-40'], ['Moment w pionie, kNm', '3'], ['Moment w bok, kNm', '1'], ['Siła poprzeczna, kN', '12'], ['Moment skręcający, kNm', '0,8']] as const) {
    await page.getByRole('textbox', { name: nazwa }).fill(wartosc);
    await page.keyboard.press('Enter');
  }
  const tabela = page.getByRole('table', { name: 'Naprężenia w punktach, MPa' });
  await expect(tabela.getByRole('row')).toHaveCount(9);
  // C, prawe górne naroże: σ = 10·(−40/72 − 300/864·6 − 100/216·3), bez τ. D, środek prawego boku: τ_V = 1,5·12/72, τ_s = 80/(0,2459·12·36).
  await expect(tabela.getByRole('row', { name: /^C/ }).getByRole('cell')).toHaveText(['\u221240,28', '0,00', '0,00', '40,28', '40,28']);
  await expect(tabela.getByRole('row', { name: /^D/ }).getByRole('cell')).toHaveText(['\u221219,44', '2,50', '7,53', '21,31', '21,89']);
  await tabela.getByRole('button', { name: 'D', exact: true }).click();
  await page.getByRole('button', { name: 'Wzory i podstawienia' }).click();
  await expect(page.getByRole('heading', { name: 'Punkt D z bliska' })).toBeVisible();
  await expect(page.getByText('Wskaźnik na skręcanie')).toBeVisible();
  await expect(page.getByText('106,2')).not.toHaveCount(0);
});

test('przekrój, który przenosi tylko ściskanie: siła poza rdzeniem odrywa jego część', async ({ page }) => {
  await otworz(page);
  await patrz(page, 'Rdzeń');
  const mimosrod = page.getByRole('textbox', { name: 'Mimośród w górę, mm' });
  await mimosrod.fill('-40');
  await expect(page.getByText('Część przekroju jest rozciągana.')).toBeVisible();
  await page.getByRole('button', { name: 'Tylko ściskanie' }).click();
  await expect(page.getByText(/^Dociska [\d,]+% przekroju, reszta się odrywa\./)).toBeVisible();
  await mimosrod.fill('900');
  await expect(page.getByText('Siła wychodzi poza przekrój, więc nic jej nie zrównoważy.')).toBeVisible();
});

test('wyboczenie z pytaniem odwrotnym: skala przekroju, długość i momenty z treści zadania', async ({ page }) => {
  await otworz(page);
  await page.getByRole('button', { name: 'Ściskanie i wyboczenie' }).click();
  const karta = page.getByRole('region', { name: 'Ściskanie osiowe' });
  const pytanie = karta.getByRole('region', { name: 'Pytanie odwrotne' });

  await pytanie.getByRole('combobox', { name: 'Czego szukam' }).click();
  await page.getByRole('option', { name: 'Wszystkie wymiary naraz' }).click();
  await expect(pytanie.getByRole('status')).toContainText('Wszystkie wymiary naraz: 1,189 razy tyle');
  await expect(page.getByRole('listbox')).toHaveCount(0);

  await karta.getByRole('button', { name: 'Pole i momenty z treści zadania' }).click();

  for (const [nazwa, wartosc] of [['Pole A, cm²', '8'], ['Moment I wokół osi y, cm⁴', '30'], ['Moment I wokół osi z, cm⁴', '12']] as const) {
    await karta.getByRole('textbox', { name: nazwa }).fill(wartosc);
    await page.keyboard.press('Enter');
  }

  const sila = (Math.PI ** 2 * 210 * 12) / 100 / 3 ** 2;
  await expect(karta.getByRole('heading', { level: 2 })).toContainText(`${sila.toFixed(2).replace('.', ',')}`);

  await expect(pytanie.getByRole('combobox', { name: 'Czego szukam' })).toHaveText('Długość L');
  await expect(pytanie.getByRole('status')).toContainText(`Długość L: ${(3 / Math.SQRT2).toFixed(3).replace('.', ',')}`);
  await pytanie.getByRole('button', { name: /^Ustaw 2,12/ }).click();
  await expect(karta.getByRole('textbox', { name: 'Długość L, m' })).toHaveValue('2,12');
});

test('skręcana skrzynka: obok dokładnych naprężeń stoi wzór Bredta z zajęć', async ({ page }) => {
  await otworz(page);
  await page.getByRole('button', { name: 'Wyczyść' }).click();
  await kafelek(page, 'Prostokąt').click();

  for (const [nazwa, wartosc] of [['Szerokość, mm', '100'], ['Wysokość, mm', '160']] as const) {
    await page.getByRole('textbox', { name: nazwa }).fill(wartosc);
    await page.keyboard.press('Enter');
  }

  await page.getByRole('button', { name: 'Odejmij', exact: true }).click();
  await kafelek(page, 'Prostokąt').click();

  for (const [nazwa, wartosc] of [['Szerokość, mm', '88'], ['Wysokość, mm', '144'], ['Od lewej, mm', '6'], ['Od dołu, mm', '8']] as const) {
    await page.getByRole('textbox', { name: nazwa }).fill(wartosc);
    await page.keyboard.press('Enter');
  }

  await patrz(page, 'Naprężenia');
  await page.getByRole('button', { name: 'Wzdłuż, w bok i skręcanie' }).click();
  await page.getByRole('textbox', { name: 'Moment skręcający, kNm' }).fill('4');

  const najcienszaScianka = 4e6 / (2 * 94 * 152 * 6);
  await expect(page.getByRole('region', { name: 'Skręcanie ze wzoru dla cienkich ścianek' })).toContainText(`tak jak na zajęciach: ${najcienszaScianka.toFixed(2).replace('.', ',')} MPa`);

  const kat = page.getByRole('region', { name: 'Kąt skręcenia' });
  const naMetr = await kat.getByRole('heading').textContent();
  await kat.getByRole('textbox', { name: 'Długość pręta, m' }).fill('3');
  await page.keyboard.press('Enter');
  await expect(kat.getByRole('heading')).not.toHaveText(naMetr!);
  await expect(kat.getByRole('heading')).toHaveText(/^Koniec pręta obróci się o 0,\d+\srad$/);
});

test('pytania o przekrój: równe momenty, kąt siły, skręcanie i inna oś', async ({ page }) => {
  await otworz(page);
  await page.getByRole('button', { name: 'Pytania o przekrój' }).click();
  const karta = page.getByRole('region', { name: 'Pytania o przekrój' });

  const zapytaj = async (pytanie: string): Promise<void> => {
    await karta.getByRole('combobox', { name: 'Pytanie' }).click();
    await page.getByRole('option', { name: pytanie }).click();
  };

  await karta.getByRole('button', { name: /^Ustaw/ }).click();
  await expect(karta.getByRole('status')).toContainText('Wtedy każda oś przez środek jest główna.');
  await zapytaj('Przy jakim kącie siły oba σ są równe?');
  await expect(karta.getByRole('status')).toContainText('° od pionu');
  await zapytaj('Ile wynosi I względem innej osi?');
  await karta.getByRole('textbox', { name: 'Znany moment I₁, cm⁴' }).fill('288');
  await page.keyboard.press('Enter');
  await expect(karta.getByRole('status')).toHaveText(/^I₂ = 78(,0+)? cm⁴$/);
  await zapytaj('Czy siła w tym miejscu skręca pręt?');
  await expect(karta.getByRole('status')).toHaveText('Nie skręca. Siła przechodzi przez środek ścinania.');
  await karta.getByRole('textbox', { name: 'Linia siły od lewej krawędzi, mm' }).fill('10');
  await page.keyboard.press('Enter');
  await expect(karta.getByRole('status')).toContainText('Skręca.');
});

test('moment statyczny z całki dla wybranej figury, a w punkcie pełzanie i relaksacja', async ({ page }) => {
  await otworz(page);
  await gotowy(page, 'Strzałka');
  await page.getByRole('button', { name: 'Wzory i podstawienia' }).click();
  await page.getByRole('combobox', { name: 'Figura' }).click();
  await page.getByRole('option', { name: 'Półkole r 30' }).click();
  await expect(page.getByRole('region', { name: 'Moment statyczny z definicji' })).toContainText('18\u202fcm³');

  await patrz(page, 'Naprężenia');
  await page.getByRole('button', { name: 'Co się stanie po latach' }).click();
  const karta = page.getByRole('region', { name: 'Pełzanie i relaksacja' });
  await expect(karta.getByRole('heading')).toHaveText('Pełzanie');
  await expect(karta.getByRole('img', { name: /^Naprężenie zostaje/ })).toBeVisible();
  await karta.getByRole('button', { name: 'Długość stoi' }).click();
  await expect(karta.getByRole('heading')).toHaveText('Relaksacja');
  await expect(karta.getByRole('img', { name: /^Odkształcenie zostaje/ })).toBeVisible();
  await expect(karta).toContainText('spadnie 3,00 razy');
});
