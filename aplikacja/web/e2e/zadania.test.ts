/** Zadanie dla studentów: od belki na ekranie do klucza, a potem link i sprawdzanie liczb po stronie studenta. */
import { readFile } from 'node:fs/promises';
import { AxeBuilder } from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { analizuj } from '@strzemie/silnik';
import { kolejka, zadanieZTekstu, type Wariant, type Zadanie } from '@strzemie/zadania';
import { kartki } from './papier.ts';
import { expect, menuBelki, otworzGrupe, test, wpisz, zMenu } from './zaplecze.ts';

const liczba = (page: Page, nazwa: string): Locator => page.getByRole('button', { name: new RegExp(`^${nazwa}: `) });
const naglowek = (page: Page): Locator => page.getByRole('main').getByRole('heading', { level: 1 });
const czesc = (page: Page, nazwa: 'Dane' | 'Pytania' | 'Klucz'): Locator => page.getByRole('navigation', { name: 'Części zadania' }).getByRole('button', { name: new RegExp(`^${nazwa}`) });

async function zmieniaj(page: Page, nazwa: string): Promise<void> {
  await liczba(page, nazwa).click();
  // Poprzednie okienko bywa jeszcze w trakcie zamykania.
  await expect(page.locator('[role="dialog"][data-open]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** Pobrany plik i belki, które powinny z niego wyjść, policzone tu jeszcze raz. */
async function pobierz(page: Page, przycisk: string): Promise<{ tresc: string; nazwa: string }> {
  const [plik] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: przycisk }).click()]);
  return { tresc: await readFile(await plik.path(), 'utf8'), nazwa: plik.suggestedFilename() };
}
function zPliku(tresc: string, ile: number): { zadanie: Zadanie; warianty: readonly Wariant[] } {
  const w = zadanieZTekstu(tresc);
  if (!w.ok) throw new Error(w.powod);
  const k = kolejka(w.zadanie);
  k.doNumeru(ile);
  return { zadanie: w.zadanie, warianty: k.warianty };
}

async function bezNaruszen(page: Page, ekran: string): Promise<void> {
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect.soft(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 160)}`)), ekran).toEqual([]);
}

const poPolsku = (v: number): string => String(Number(v.toPrecision(3))).replace('.', ',');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(menuBelki(page)).toBeVisible();
});

test('wykładowca: od belki do kartek, klucza i arkusza', async ({ page }) => {
  await zMenu(page, 'Zadanie dla studentów');
  await expect(naglowek(page)).toHaveText('Kliknij liczbę, która ma być inna u każdego');
  await expect(page.getByRole('button', { name: 'Drukuj kartki i klucz' })).toBeDisabled();

  await liczba(page, 'Rozpiętość AB').click();
  const okno = page.getByRole('dialog');
  await wpisz(okno.getByRole('textbox', { name: 'Od, m' }), '5,5');
  await wpisz(okno.getByRole('textbox', { name: 'Co, m' }), '0,5');
  await page.keyboard.press('Escape');
  await expect(liczba(page, 'Rozpiętość AB')).toHaveText('L: 5,5 do 7\u202fm');
  await expect(naglowek(page)).toHaveText('4 różne belki');
  for (const n of ['Użytkowe', 'Wysokość', 'Beton']) await zmieniaj(page, n);
  await expect(naglowek(page)).toHaveText(/^(Około )?4[0-9]0 różnych belek$/);
  await expect(page.getByRole('region', { name: 'Przykłady' }).getByRole('img')).toHaveCount(3);

  await page.getByRole('textbox', { name: 'Tytuł zadania' }).fill('Belka, zginanie');
  await czesc(page, 'Pytania').click();
  await page.getByRole('checkbox', { name: /Siła poprzeczna obliczeniowa/ }).check();
  await page.getByRole('button', { name: 'Dodaj: Błąd' }).scrollIntoViewIfNeeded();
  await czesc(page, 'Klucz').click();
  await expect(page.getByRole('textbox', { name: 'Od numeru' })).toBeInViewport();
  await expect(page.getByRole('row')).toHaveCount(31);

  const { warianty, zadanie } = zPliku((await pobierz(page, 'Zapisz zadanie')).tresc, 60);
  expect(zadanie.pytania.map((p) => p.wielkosc)).toEqual(['M_Ed', 'V_Ed', 'ksi', 'A_s1']);
  const csv = await pobierz(page, 'Zapisz do arkusza');
  expect(csv.nazwa).toBe('Belka, zginanie, klucz 1 do 30.csv');
  // Bez znacznika na początku polski Excel zepsułby litery z ogonkami i ξ.
  expect(csv.tresc.charCodeAt(0)).toBe(0xfeff);
  const wiersze = csv.tresc.trim().split('\r\n').map((w) => w.split(';'));
  expect(wiersze[0]).toEqual(['Numer', 'L [m]', 'q [kN/m]', 'h [mm]', 'beton', 'M_Ed [kNm]', 'V_Ed [kN]', 'ξ_eff', 'A_s1 [cm²]']);
  expect(wiersze).toHaveLength(31);
  expect(Number(wiersze[7]![5]!.replace(',', '.'))).toBeCloseTo(warianty[6]!.wyniki.M_Ed!, 3);
  await expect(page.getByRole('row', { name: /^7 / })).toContainText(warianty[6]!.wyniki.M_Ed!.toPrecision(4).replace('.', ','));

  await page.getByRole('button', { name: 'Drukuj kartki i klucz' }).click();
  await expect(page.getByRole('article')).toHaveCount(30);
  const kartka = page.getByRole('article', { name: 'Kartka numer 7', exact: true });
  await expect(kartka).toContainText(`L = ${String(warianty[6]!.parametry.L).replace('.', ',')}`);
  await expect(kartka).not.toContainText(warianty[6]!.wyniki.M_Ed!.toPrecision(4).replace('.', ','));
  await page.getByRole('group', { name: 'Co drukować' }).getByRole('button', { name: 'Klucz' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Następna grupa' }).click();
  await expect(page.getByRole('row')).toHaveCount(31);
  await expect(page.getByRole('row', { name: /^31 / })).toContainText(warianty[30]!.wyniki.M_Ed!.toPrecision(4).replace('.', ','));
  // Po odświeżeniu nic nie ginie.
  await page.waitForTimeout(700);
  await page.reload();
  await zMenu(page, 'Zadanie dla studentów');
  await page.getByRole('button', { name: /^Belka, zginanie/ }).click();
  await expect(czesc(page, 'Klucz')).toContainText('numery 31 do 60');
});

test('papier: 30 stojących kartek i klucz na jednej leżącej', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'PDF robi tylko Chromium.');
  // Kartka jest szersza niż telefon, a tu liczy się papier.
  await page.setViewportSize({ width: 1200, height: 900 });
  await zMenu(page, 'Zadanie dla studentów');
  for (const n of ['Rozpiętość AB', 'Użytkowe', 'Wysokość']) await zmieniaj(page, n);
  await page.getByRole('button', { name: 'Drukuj kartki i klucz' }).click();
  await expect(page.getByRole('article')).toHaveCount(30);
  // Treść mieści się na papierze, bo reszty nikt by nie zobaczył.
  const wystaje = async (): Promise<number> => {
    await page.emulateMedia({ media: 'print' });
    const ile = await page.locator('article').evaluateAll((k) => k.filter((e) => e.scrollHeight > e.clientHeight + 1).length);
    await page.emulateMedia({ media: null });
    return ile;
  };
  expect(await wystaje()).toBe(0);
  expect(await kartki(page)).toEqual(Array(30).fill({ szerokosc: 210, wysokosc: 297 }));
  await page.getByRole('group', { name: 'Co drukować' }).getByRole('button', { name: 'Klucz' }).click();
  expect(await wystaje()).toBe(0);
  expect(await kartki(page)).toEqual([{ szerokosc: 297, wysokosc: 210 }]);
});

test('student: link, numer, a potem odpowiedzi krok po kroku', async ({ page, drugieOkno, browserName, context }) => {
  await zMenu(page, 'Zadanie dla studentów');
  for (const n of ['Rozpiętość AB', 'Użytkowe', 'Wysokość']) await zmieniaj(page, n);
  const { tresc } = await pobierz(page, 'Pobierz plik');
  const { zadanie, warianty } = zPliku(tresc, 7);
  const { wyniki, parametry } = warianty[6]!;
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Skopiuj link' }).click();
  // Bez zgody na schowek link stoi w pasku adresu.
  await expect(page.getByText(/^(Skopiowano link|Link jest w pasku adresu)$/)).toBeVisible();
  const wPasku = page.url().includes('#zadanie=');
  const link = wPasku ? page.url() : browserName === 'chromium' ? await page.evaluate(() => navigator.clipboard.readText()) : null;
  const s = drugieOkno;
  const otworz = async () => {
    if (link) return void await s.goto(link);
    // Webkit oddaje schowek tylko człowiekowi, więc student dostaje to samo w pliku.
    await s.goto('/');
    await zMenu(s, 'Zadanie dla studentów');
    await s.getByRole('button', { name: 'Inne zadania' }).click();
    await s.locator('input[type="file"][aria-label="Plik zadania"]').setInputFiles({ name: 'zadanie.json', mimeType: 'application/json', buffer: Buffer.from(tresc) });
  };
  await otworz();
  // Kod strony i zadanie z linku przychodzą po starcie programu.
  await expect(naglowek(s)).toHaveText('Wpisz swój numer z listy', { timeout: 20_000 });
  await wpisz(s.getByRole('textbox', { name: 'Numer na liście' }), '7');
  await expect(naglowek(s)).toHaveText('Belka numer 7');
  await expect(s.getByRole('region', { name: 'Belka' })).toContainText(`L = ${String(parametry.L).replace('.', ',')}`);
  // Program nie zdradza wyniku sam.
  await expect(s.getByRole('main')).not.toContainText(wyniki.M_Ed!.toPrecision(4).replace('.', ','));

  const odpowiedzi = s.getByRole('list', { name: 'Twoje liczby' }).getByRole('listitem');
  const wpiszOdp = async (nr: number, v: number, zdanie: string | RegExp) => {
    await wpisz(odpowiedzi.nth(nr).getByRole('textbox'), poPolsku(v));
    await expect(odpowiedzi.nth(nr).getByRole('status')).toHaveText(zdanie);
  };
  expect(zadanie.pytania.map((p) => p.wielkosc)).toEqual(['M_Ed', 'ksi', 'A_s1']);
  await wpiszOdp(0, wyniki.M_Ed! * 1000, 'Zła jednostka: liczba jest 1\u202f000 razy za duża.');
  // Zły moment, a dalej wszystko dobrze.
  const M = 1.3 * wyniki.M_Ed!;
  const mi = (1.3 * (1 - (1 - wyniki.ksi!) ** 2)) / 2;
  const ksi = 1 - Math.sqrt(1 - 2 * mi);
  await wpiszOdp(0, M, 'Nie zgadza się.');
  await wpiszOdp(1, ksi, 'Ten krok jest dobry. Błąd jest wcześniej, w MEd.');
  await wpiszOdp(2, (1.3 * wyniki.A_s1! * (1 - wyniki.ksi! / 2)) / (1 - ksi / 2), 'Ten krok jest dobry. Błąd jest wcześniej, w MEd.');
  await expect(naglowek(s)).toHaveText('Pierwsza pomyłka jest w MEd');
  await wpiszOdp(0, wyniki.M_Ed!, 'Zgadza się.');
  await wpiszOdp(1, wyniki.ksi!, 'Zgadza się.');
  await wpiszOdp(2, wyniki.A_s1!, 'Zgadza się.');
  await expect(naglowek(s)).toHaveText('Wszystko się zgadza');
  // Numer i liczby czekają na komputerze studenta, gdy otworzy to samo jeszcze raz.
  await s.waitForTimeout(300);
  await s.goto('about:blank');
  await otworz();
  await expect(naglowek(s)).toHaveText('Wszystko się zgadza', { timeout: 20_000 });
  await expect(s.getByRole('textbox', { name: 'Numer na liście' })).toHaveValue('7');
});

test('typowy błąd ma nazwę, a wykładowca wie, że nikt go nie zauważy', async ({ page }) => {
  await zMenu(page, 'Zadanie dla studentów');
  for (const n of ['Rozpiętość AB', 'Użytkowe']) await zmieniaj(page, n);
  await czesc(page, 'Pytania').click();
  await page.getByRole('checkbox', { name: /Względna wysokość strefy/ }).uncheck();
  const gamma = page.getByRole('region', { name: 'Typowe błędy' }).getByRole('listitem').filter({ hasText: /1,5 zamiast 1,4/ });
  await expect(gamma).toContainText('Żadne pytanie go nie wykryje.');
  await gamma.getByRole('button', { name: /^Zapytaj o/ }).click();
  await expect(gamma).toContainText(/^.*Widać go w/);

  await page.getByRole('button', { name: 'Dodaj: Błąd' }).click();
  await wpisz(page.getByRole('textbox', { name: 'Zła wartość' }), '1,2');
  await page.getByRole('button', { name: 'Dodaj błąd' }).click();
  await expect(page.getByRole('checkbox', { name: 'γC = 1,2' })).toBeChecked();

  await czesc(page, 'Klucz').click();
  const { warianty } = zPliku((await pobierz(page, 'Zapisz zadanie')).tresc, 1);
  const bezCiezaru = analizuj({ ...warianty[0]!.dane, ciezarWlasny: false });
  await page.getByRole('button', { name: 'Zobacz numer 1 tak jak student' }).click();
  const pierwsza = page.getByRole('list', { name: 'Twoje liczby' }).getByRole('listitem').first();
  await wpisz(pierwsza.getByRole('textbox'), poPolsku(bezCiezaru.ok ? Math.max(...bezCiezaru.analiza.sgn.Mmax) : NaN));
  await expect(pierwsza.getByRole('status')).toHaveText('Typowy błąd: pominięty ciężar własny.');
  await page.getByRole('button', { name: 'Wróć do układania' }).click();
  await expect(page.getByRole('row')).toHaveCount(31);
});

test('poprawiona belka, rozdane kartki i zły plik', async ({ page }) => {
  await zMenu(page, 'Zadanie dla studentów');
  for (const n of ['Rozpiętość AB', 'Użytkowe']) await zmieniaj(page, n);
  await pobierz(page, 'Pobierz plik');
  await zmieniaj(page, 'Wysokość');
  await expect(page.getByText('Rozdane numery mają teraz inne dane.')).toBeVisible();
  await page.getByRole('button', { name: 'Wróć do rozdanych' }).click();
  await expect(liczba(page, 'Wysokość')).toHaveText('500\u202fmm');

  await page.getByRole('button', { name: 'Wróć do belki' }).click();
  await otworzGrupe(page, 'Kształt');
  await wpisz(page.getByRole('textbox', { name: /^Wysokość/ }).first(), '600');
  await zMenu(page, 'Zadanie dla studentów');
  await page.getByRole('button', { name: 'Weź belkę z ekranu' }).click();
  await expect(liczba(page, 'Wysokość')).toHaveText('600\u202fmm');
  await expect(liczba(page, 'Użytkowe')).toHaveText(/^q: /);

  await page.getByRole('button', { name: 'Inne zadania' }).click();
  await page.locator('input[type="file"][aria-label="Plik zadania"]').setInputFiles({
    name: 'zly.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'strzemie-zadanie', wersja: 1, tytul: '<img src=x onerror=alert(1)>', element: 'belka', wzor: {}, parametry: {}, dane: { 'przekroj.b': '=alert(1)' }, dopuszczalne: {}, pytania: [], typoweBledy: [], zapis: { poprzeczna: 'V', cyfry: 4 }, ziarno: 1 })),
  });
  await expect(page.getByText('Nie można otworzyć pliku „zly.json”')).toBeVisible();
});

test('każdy ekran zadania przechodzi axe', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'axe czyta drzewo strony, które w obu przeglądarkach jest to samo.');
  await zMenu(page, 'Zadanie dla studentów');
  await bezNaruszen(page, 'pusta');
  for (const n of ['Rozpiętość AB', 'Użytkowe']) await zmieniaj(page, n);
  await liczba(page, 'Beton').click();
  await bezNaruszen(page, 'okienko z wartościami');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'Przykłady' })).toBeVisible();
  await bezNaruszen(page, 'dane');
  await czesc(page, 'Pytania').click();
  await page.getByRole('button', { name: 'Dodaj: Błąd' }).click();
  await bezNaruszen(page, 'pytania');
  await czesc(page, 'Klucz').click();
  await expect(page.getByRole('row')).toHaveCount(31);
  await bezNaruszen(page, 'klucz');
  await page.getByRole('button', { name: 'Drukuj kartki i klucz' }).click();
  await bezNaruszen(page, 'kartki');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Zobacz numer 2 tak jak student' }).click();
  await wpisz(page.getByRole('list', { name: 'Twoje liczby' }).getByRole('textbox').first(), '3');
  await bezNaruszen(page, 'student');
});
