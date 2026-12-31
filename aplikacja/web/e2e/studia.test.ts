/** To, co oddaje się na zajęciach: reakcje z równowagi, wzory w przedziałach i wymiarowanie. Oczekiwane liczby są policzone tutaj, na kartce. */
import type { Page } from '@playwright/test';
import { jestObok, teksty } from './lista.ts';
import { dane, expect, otworzGrupe, otworzWidok, test, wpisz, zamknijGrupe } from './zaplecze.ts';

/** Belka startowa: 6 m, ciężar własny 0,3·0,5·25, warstwy 8, użytkowe 10 kN/m i 30 kN w x = 2 m. */
const [L, q, P, a] = [6, 0.3 * 0.5 * 25 + 8 + 10, 30, 2];
const RA = (q * L) / 2 + (P * (L - a)) / L;
const RB = q * L + P - RA;
const pl = (v: number, miejsca: number) => v.toFixed(miejsca).replace('.', ',').replace('-', '−');

async function rozwin(page: Page, nazwa: string): Promise<void> {
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('button', { name: nazwa }).click();
}
const krok = (page: Page, nazwa: string) => page.getByRole('listitem').filter({ has: page.getByRole('button', { name: nazwa, exact: true }) });

test('reakcje z równań równowagi, a sens każdej litery w dymku', async ({ page }) => {
  await page.goto('/');
  await rozwin(page, 'Układ i reakcje');
  await expect(krok(page, 'Statycznie wyznaczalna').getByRole('strong')).toHaveText('0');
  await expect(krok(page, 'Reakcja A').getByRole('strong')).toHaveText(`${pl(RA, 2)} kN`);
  await expect(krok(page, 'Reakcja B').getByRole('strong')).toHaveText(`${pl(RB, 2)} kN`);
  await expect(krok(page, 'Suma sił w pionie').getByRole('strong')).toHaveText('0 kN');
  await page.getByRole('button', { name: 'Reakcja A', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Reakcja A' })).toContainText('podpiera belkę');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Krok po kroku' }).click();
  await expect(page.getByText('Krok 1 z 4')).toBeVisible();
});

test('belka niewyznaczalna mówi, jaką metodą liczy program, i pokazuje, że równowaga się zgadza', async ({ page }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Długość i podpory');
  await page.getByRole('button', { name: /^Podpora A/ }).click();
  await dane(page).getByRole('group', { name: 'Rodzaj podpory' }).getByRole('button', { name: 'Utwierdzenie', exact: true }).click();
  await zamknijGrupe(page);
  await rozwin(page, 'Układ i reakcje');
  await expect(krok(page, 'Statycznie niewyznaczalna, 1 raz').getByRole('strong')).toHaveText('1');
  await expect(page.getByText('równaniem trzech momentów')).toBeVisible();
  for (const nazwa of ['Suma sił w pionie', 'Suma momentów']) await expect(krok(page, nazwa).getByRole('strong')).toHaveText(/^0\skNm?$/);
});

test('wzory w przedziałach z zerem siły poprzecznej i największym momentem', async ({ page }) => {
  await page.goto('/');
  await rozwin(page, 'Siły w przedziałach');
  const drugi = page.getByRole('listitem').filter({ hasText: '2,00 ≤ x ≤ 6,00 m' });
  const V2 = RA - q * a - P;
  await expect(drugi.getByRole('math').first()).toContainText(`${pl(V2, 2)}−${pl(q, 2)}⋅(x−2)`);
  const x0 = a + V2 / q;
  const M = RA * x0 - (q * x0 ** 2) / 2 - P * (x0 - a);
  await expect(drugi.getByRole('row', { name: /ekstremum/ })).toHaveText(new RegExp(`^${pl(x0, 2)}.*0,0${pl(M, 1)}$`));
});

test('wymiarowanie od momentu do prętów, a przy innym kształcie jedno zdanie dlaczego nie', async ({ page }) => {
  await page.goto('/');
  await rozwin(page, 'Wymiarowanie na zginanie');
  const liczba = async (nazwa: string) => Number((await krok(page, nazwa).getByRole('strong').textContent())!.replace(',', '.').replace(/[^\d.]/g, ''));
  const mu = await liczba('Mi, względny moment');
  const ksi = 1 - Math.sqrt(1 - 2 * mu);
  expect(await liczba('Ksi, względna wysokość strefy ściskanej')).toBeCloseTo(ksi, 3);
  // C30/37 z γ_C = 1,4, d = 457 mm, stal 500 MPa.
  const As = (ksi * 300 * 457 * (30 / 1.4)) / (500 / 1.15) / 100;
  expect(await liczba('Potrzebne pręty rozciągane')).toBeCloseTo(As, 1);
  await expect(page.getByText(`Wystarczy ${Math.ceil(As / Math.PI)}⌀20`)).toBeVisible();
  await otworzWidok(page, '3D');
  await otworzGrupe(page, 'Kształt');
  await dane(page).getByRole('button', { name: 'Trapezowy' }).click();
  await zamknijGrupe(page);
  await rozwin(page, 'Wymiarowanie na zginanie');
  await expect(page.getByText('Te wzory są dla prostokąta i teownika')).toBeVisible();
});

test('strzemiona od siły do rozstawu: cot θ zmienia rozstaw, a jedno kliknięcie wstawia go do belki', async ({ page }) => {
  await page.goto('/');
  await rozwin(page, 'Projektowanie strzemion');
  const tabela = page.getByRole('table', { name: 'Strzemiona przy podporach' });
  const komorka = async (nr: number) => Number((await tabela.getByRole('row', { name: /^Podpora A/ }).getByRole('cell').nth(nr).textContent())!.replace(',', '.'));
  // C30/37 z γ_C = 1,4, d = 457 mm i 4⌀20 na całej długości, stal 500 MPa, dwuramienne ⌀8.
  const [d, b, fck, Asl, Asw] = [457, 300, 30, 4 * Math.PI * 100, 2 * Math.PI * 16];
  const VRdc = (0.18 / 1.4) * (1 + Math.sqrt(200 / d)) * Math.cbrt((100 * Asl * fck) / (b * d)) * b * d * 1e-3;
  const s = (cot: number, V: number) => (Asw / (V * 1e3)) * 0.9 * d * (500 / 1.15) * cot;
  const V = await komorka(0);
  expect(await komorka(1)).toBeCloseTo(VRdc, 1);
  expect(Math.abs((await komorka(2)) - s(2, V))).toBeLessThan(1.5);
  await page.getByRole('group', { name: 'Pochylenie krzyżulców, cot θ' }).getByRole('button', { name: '1', exact: true }).click();
  await expect.poll(() => komorka(2)).toBe(Math.floor(s(1, V)));
  await expect(krok(page, 'Pochylenie krzyżulców').getByRole('strong')).toHaveText('1');
  await expect(page.getByText(/na odcinku 0,7\d.m od osi podpory, a dalej co 300.mm/)).toBeVisible();
  await page.getByRole('button', { name: 'Wstaw do belki' }).click();
  await expect(page.getByText('Takie są już w belce.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Wstaw do belki' })).toHaveCount(0);
  await expect(tabela.getByRole('row', { name: /^Podpora A/ })).toContainText('⌀8 co 175');
  // Zmiana cot θ i wstawienie to dwa osobne kroki cofania.
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.getByRole('button', { name: 'Wstaw do belki' })).toBeVisible();
  await expect(krok(page, 'Pochylenie krzyżulców').getByRole('strong')).toHaveText('1');
});

test('zapis z ćwiczeń zmienia litery, zostawia liczby i jest pamiętany przez przeglądarkę, a nie przez belkę', async ({ page }) => {
  await page.goto('/');
  await rozwin(page, 'Wymiarowanie na zginanie');
  const wybor = page.getByRole('group', { name: 'Oznaczenia w obliczeniach' });
  const wyniki = async () => (await teksty(page.getByRole('listitem').getByRole('strong'))).sort();
  const przed = await wyniki();
  await wybor.getByRole('button').last().click();
  await expect(krok(page, 'A zero, względny moment').getByRole('math').first()).toContainText('A0');
  await expect(krok(page, 'Mi, względny moment')).toHaveCount(0);
  expect(await wyniki()).toEqual(przed);
  // Na telefonie cofanie jest w menu, więc tam wystarcza to, że liczby zostały.
  const cofnij = page.getByRole('button', { name: 'Cofnij' });
  if (await jestObok(page.getByRole('banner'), cofnij)) await expect(cofnij).toBeDisabled();
  await page.reload();
  await rozwin(page, 'Wymiarowanie na zginanie');
  await expect(krok(page, 'A zero, względny moment')).toBeVisible();
});

test('pręty, które nie mieszczą się w jednym rzędzie, pokazują każde podejście z nowym d', async ({ page }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Obciążenia');
  await wpisz(page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' }), '200');
  await zamknijGrupe(page);
  await rozwin(page, 'Wymiarowanie na zginanie');
  const podejscia = page.getByRole('table', { name: 'Kolejne podejścia do doboru prętów' });
  await expect(podejscia.getByRole('row', { name: /^1 rząd/ })).toContainText(/43,0457,0.*> 300$/);
  const d = (await podejscia.getByRole('row').last().getByRole('cell').nth(1).textContent())!;
  await expect(podejscia.getByRole('row').last()).toContainText('≤ 300');
  await expect(krok(page, 'Wysokość użyteczna').getByRole('strong')).toHaveText(`${d}\u202fmm`);
});

test('rozpiętość ze światła: krok prowadzi do pól, a szersze oparcie nie rusza światła', async ({ page }) => {
  await page.goto('/');
  await rozwin(page, 'Układ i reakcje');
  const rozpietosc = krok(page, 'Rozpiętość efektywna').getByRole('strong');
  await expect(rozpietosc).toHaveText('6\u202fm');
  await page.getByRole('button', { name: 'Wpisz światło i oparcia' }).click();
  await wpisz(dane(page).getByRole('textbox', { name: /^Światło/ }), '6');
  await expect(rozpietosc).toHaveText('6,250\u202fm');
  await wpisz(dane(page).getByRole('textbox', { name: /^Oparcie B/ }), '400');
  await expect(rozpietosc).toHaveText('6,325\u202fm');
  await expect(dane(page).getByRole('textbox', { name: /^Światło/ })).toHaveValue('6,000');
  await expect(dane(page).getByRole('textbox', { name: /^Długość/ })).toHaveValue(/^6,3[23]$/);
});

test('wymiary wstępne: stopień zbrojenia i szerokość dają wysokość, a wybrany wiersz wstawia się do belki', async ({ page }) => {
  await page.goto('/');
  await rozwin(page, 'Wymiary wstępne');
  const tabela = page.getByRole('table', { name: 'Wysokość belki dla każdej szerokości' });
  const M = Number((await page.getByText(/^M_?Ed.*kNm$/).first().textContent())!.replace(/[^\d,]/g, '').replace(',', '.'));
  const d = (ro: number, b: number) => { const xi = (ro * (500 / 1.15)) / (30 / 1.4); return Math.sqrt((M * 1e6) / (xi * (1 - xi / 2) * (30 / 1.4) * b)); };
  const wiersz = (b: number) => tabela.getByRole('row').filter({ has: page.getByRole('button', { name: `Szerokość ${b} mm` }) });
  await expect(wiersz(250).getByRole('cell').first()).toHaveText(d(0.01, 250).toFixed(0));
  await page.getByRole('group', { name: 'Założony stopień zbrojenia, %' }).getByRole('button', { name: '1,5' }).click();
  await expect(wiersz(250).getByRole('cell').first()).toHaveText(d(0.015, 250).toFixed(0));
  await page.getByRole('button', { name: 'Szerokość 200 mm' }).click();
  await page.getByRole('button', { name: 'Wstaw do belki' }).click();
  await expect(page.getByText(/Belka ma (już te wymiary|teraz 200 × \d+.mm)/)).toBeVisible();
});

test('rysy i ugięcie dwiema drogami: składniki uproszczenia, a dokładny rachunek o jedno kliknięcie dalej', async ({ page }) => {
  await page.goto('/');
  await rozwin(page, 'Rysy i ugięcie dwiema drogami');
  const tabela = page.getByRole('table', { name: 'Rysy i ugięcie, uproszczenie i dokładny rachunek' });
  await expect(tabela.getByRole('row', { name: /^Rysy/ })).toContainText(/⌀20 ≤ ⌀2\d,\d.*≤ 0,30\smm/);
  await tabela.getByRole('button', { name: 'Ugięcie, przęsło 1' }).click();
  const wynik = async (nazwa: string) => Number((await krok(page, nazwa).getByRole('strong').textContent())!.replace(',', '.'));
  expect(await wynik('Smukłość')).toBeCloseTo(6000 / 457, 2);
  const iloczyn = (await wynik('Podstawowa smukłość graniczna')) * (await wynik('Wpływ szerokiej półki')) * (await wynik('Wpływ rozpiętości ponad 7 m')) * (await wynik('Wpływ naprężenia w stali'));
  expect(await wynik('Graniczna smukłość')).toBeCloseTo(iloczyn, 1);
  await page.getByRole('button', { name: 'Dokładny rachunek', exact: true }).click();
  await expect(page.locator('[data-sprawdzenie="sgu-ugiecie-1"]').getByRole('button', { name: 'Ugięcie w czasie' })).toBeVisible();
});
