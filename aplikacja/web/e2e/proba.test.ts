import type { Page } from '@playwright/test';
import { proba } from '@strzemie/silnik';
import { pl, STARTOWA, zSila } from './silnik.ts';
import { expect, otworzGrupe, otworzWidok, test, wpisz, zamknijGrupe } from './zaplecze.ts';

function zbadaj(projekt = STARTOWA) {
  const wynik = proba(projekt, { materialy: 'srednie' });
  if (!wynik.ok) throw new Error(wynik.powod);
  const { zdarzenia, mnoznikGraniczny } = wynik.proba;
  return { mnoznikGraniczny, zdarzenie: (rodzaj: string) => zdarzenia.find((z) => z.rodzaj === rodzaj)! };
}

/** 8 i 10 kN/m na 6 m oraz 30 kN. */
const RAZEM = 138;
const obciazenie = (mnoznik: number) => `Obciążenie ${pl(RAZEM * mnoznik, 0)} kN, ${pl(100 * mnoznik, 0)}% tego, co wpisałeś`;

const suwak = (page: Page) => page.getByRole('slider', { name: 'Obciążenie' });
const film = (page: Page) => page.getByRole('slider', { name: 'Chwila pęknięcia' });
const przycisk = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
/** Położenie suwaka jako wielokrotność obciążenia z projektu. */
const mnoznik = async (page: Page): Promise<number> => Number(await suwak(page).inputValue()) / 100;

test('próba zaczyna się od belki bez obciążenia, dokłada je do pęknięcia i mówi, ile wytrzymała', async ({ page }) => {
  const { mnoznikGraniczny } = zbadaj();
  await page.goto('/');
  await otworzWidok(page, 'Próba');
  await expect(page.getByText('Belka bez obciążenia', { exact: true })).toBeVisible();
  await expect(suwak(page)).toHaveValue('0');
  await expect(film(page)).toBeHidden();

  await przycisk(page, 'Dokładaj obciążenie').click();
  await expect.poll(() => mnoznik(page)).toBeGreaterThan(0.2);
  // Zatrzymane stoi, a ten sam przycisk rusza dalej z tego samego miejsca.
  await przycisk(page, 'Zatrzymaj').click();
  const stoi = await mnoznik(page);
  await expect(page.getByText(obciazenie(stoi))).toBeVisible();
  expect(await mnoznik(page)).toBe(stoi);
  await przycisk(page, 'Dokładaj obciążenie').click();
  await expect.poll(() => mnoznik(page)).toBeGreaterThan(stoi);

  // Od pęknięcia płynie czas, więc pojawia się drugi suwak, a obciążenie zostaje na końcu swojej osi.
  await expect(film(page)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Belka pęka', { exact: true })).toBeVisible();
  expect(await mnoznik(page)).toBeCloseTo(mnoznikGraniczny, 6);
  await expect(przycisk(page, 'Od nowa')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(`Wytrzymała ${pl(RAZEM * mnoznikGraniczny, 0)} kN, ${pl(mnoznikGraniczny, 1)} razy więcej, niż wpisałeś.`)).toBeVisible();
  await expect(page.getByText(/^Pękła w \d,\d\d\sm, bo /)).toBeVisible();

  await przycisk(page, 'Od nowa').click();
  await expect(film(page)).toBeHidden();
  await expect.poll(() => mnoznik(page)).toBeLessThan(1);
});

test('przystanki prowadzą do zdarzeń z silnika, a przy pęknięciu widać, jak belka pęka', async ({ page }) => {
  const { zdarzenie, mnoznikGraniczny } = zbadaj();
  await page.goto('/');
  await otworzWidok(page, 'Próba');
  for (const [nazwa, rodzaj] of [['Pręty płyną', 'uplastycznienie'], ['Pierwsza rysa', 'zarysowanie']] as const) {
    await przycisk(page, nazwa).click();
    // Program staje odrobinę za zdarzeniem, żeby było je już widać.
    await expect(page.getByText(obciazenie(zdarzenie(rodzaj).mnoznik * 1.002))).toBeVisible();
    await expect(page.getByText(zdarzenie(rodzaj).opis, { exact: true })).toBeVisible();
  }
  await przycisk(page, '100% to tyle, ile wpisałeś').click();
  await expect(page.getByText(`Obciążenie ${RAZEM} kN, tyle, ile wpisałeś`)).toBeVisible();

  // Strzałki przeskakują po tych samych miejscach, a za ostatnim zaczyna się film.
  await suwak(page).press('ArrowRight');
  await expect(page.getByText(zdarzenie('uplastycznienie').opis, { exact: true })).toBeVisible();
  await suwak(page).press('ArrowRight');
  await expect(film(page)).toBeVisible();
  await suwak(page).press('ArrowLeft');
  await expect(film(page)).toBeHidden();
  await suwak(page).press(' ');
  await expect(przycisk(page, 'Zatrzymaj')).toBeVisible();
  await suwak(page).press(' ');

  await przycisk(page, 'Pęka').click();
  await expect(przycisk(page, 'Od nowa')).toBeVisible({ timeout: 20_000 });
  // Film da się przewinąć, a cofnięcie obciążenia oddaje całą belkę.
  await film(page).fill('300');
  await expect(przycisk(page, 'Puść dalej')).toBeVisible();
  await suwak(page).fill('50');
  await expect(film(page)).toBeHidden();
  await expect(page.getByText(obciazenie(0.5))).toBeVisible();
  expect(mnoznikGraniczny).toBeGreaterThan(1);
});

test('liczby przy strzałkach zmieniają się w tej samej klatce co suwak', async ({ page }) => {
  await page.goto('/');
  await otworzWidok(page, 'Próba');
  await przycisk(page, 'Dokładaj obciążenie').click();
  await expect.poll(() => mnoznik(page)).toBeGreaterThan(0.05);
  const klatki = await page.evaluate(() => new Promise<{ suwak: number; sila: number }[]>((gotowe) => {
    const zebrane: { suwak: number; sila: number }[] = [];
    const klatka = () => {
      const suwak = Number(document.querySelector<HTMLInputElement>('input[aria-label="Obciążenie"]')!.value) / 100;
      const napis = [...document.querySelectorAll('[data-widoczna]')].map((e) => e.textContent!.replace(/\s/g, '')).find((t) => /\dkN$/.test(t));
      zebrane.push({ suwak, sila: napis ? parseFloat(napis.replace(',', '.')) : Number.NaN });
      if (zebrane.length === 40) gotowe(zebrane);
      else requestAnimationFrame(klatka);
    };
    requestAnimationFrame(klatka);
  }));
  expect(klatki.at(-1)!.suwak).toBeGreaterThan(klatki[0]!.suwak);
  // Słup waży 30 kN, a na ekranie jest jedno miejsce po przecinku.
  for (const { suwak: m, sila } of klatki) expect(Math.abs(sila - 30 * m)).toBeLessThan(0.0501);
});

test('kto dociągnie obciążenie po wykresie do końca i puści, widzi, jak belka pęka', async ({ page }) => {
  await page.goto('/');
  await otworzWidok(page, 'Próba');
  await expect(suwak(page)).toBeVisible();
  const r = (await page.getByRole('img', { name: /^Ugięcie/ }).boundingBox())!;
  await page.mouse.move(r.x + 0.3 * r.width, r.y + 10);
  await page.mouse.down();
  await expect.poll(() => mnoznik(page)).toBeGreaterThan(0.4);
  await page.mouse.move(r.x + r.width + 20, r.y + r.height + 20, { steps: 6 });
  await expect(film(page)).toBeVisible();
  await page.mouse.up();
  await expect(przycisk(page, 'Od nowa')).toBeVisible({ timeout: 20_000 });
});

test('belka słabsza od obciążenia pęka, zanim dojdzie do tego, co wpisał użytkownik', async ({ page }) => {
  const { mnoznikGraniczny } = zbadaj(zSila({ P: 200 }));
  await page.goto('/');
  await otworzGrupe(page, 'Obciążenia');
  await wpisz(page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' }), '200');
  await zamknijGrupe(page);
  await otworzWidok(page, 'Próba');
  await expect(suwak(page)).toHaveAttribute('max', '100');
  await przycisk(page, '100% to tyle, ile wpisałeś').click();
  await expect(page.getByText(`Wytrzymała tylko ${pl(308 * mnoznikGraniczny, 0)} kN, ${pl(100 * mnoznikGraniczny, 0)}% tego, co wpisałeś.`)).toBeVisible({ timeout: 20_000 });
});

test.describe('kto prosi system o mniej ruchu', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  test('przechodzi tym samym przyciskiem od przystanku do przystanku', async ({ page }) => {
    const { zdarzenie } = zbadaj();
    await page.goto('/');
    await otworzWidok(page, 'Próba');
    const dalej = przycisk(page, 'Dokładaj obciążenie');
    await dalej.click();
    await expect(page.getByText(zdarzenie('zarysowanie').opis, { exact: true })).toBeVisible();
    await dalej.click();
    await expect(page.getByText(`Obciążenie ${RAZEM} kN, tyle, ile wpisałeś`)).toBeVisible();
    await dalej.click();
    await expect(page.getByText(zdarzenie('uplastycznienie').opis, { exact: true })).toBeVisible();
    await dalej.click();
    await expect(page.getByText(/^Pękła w /)).toBeVisible();
    await przycisk(page, 'Od nowa').click();
    await expect(page.getByText('Belka bez obciążenia', { exact: true })).toBeVisible();
  });
});
