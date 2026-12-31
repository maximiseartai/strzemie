import type { Page } from '@playwright/test';
import { NAZWY_POMYLEK, POMYLKI } from '@strzemie/silnik';
import { policzPomylki, type MozliwaPomylka } from '../src/pomylka/licz.ts';
import { zdanieWyboru } from '../src/pomylka/slowa.ts';
import { bezUwag } from './axe.ts';
import { jestObok } from './lista.ts';
import { STARTOWA } from './silnik.ts';
import { expect, odpowiedz, piksele, test, zamknijGrupe } from './zaplecze.ts';

const LISTA = policzPomylki(STARTOWA);

const mozliwa = (id: MozliwaPomylka['id']): MozliwaPomylka => LISTA.find((p): p is MozliwaPomylka => p.ok && p.id === id)!;

const naEkranie = (tekst: string): string => tekst.replaceAll('fi ', '⌀');

const zProjektu = (page: Page) => page.getByRole('group', { name: 'Belka jak w projekcie', exact: true });

const pomylona = (page: Page) => page.getByRole('group', { name: 'Belka z pomyłką', exact: true });

const zPomylka = (page: Page) => page.getByRole('figure').filter({ has: pomylona(page) });

const suwak = (page: Page) => page.getByRole('slider', { name: 'Obciążenie obu belek' });

const skutek = (page: Page) => page.getByRole('status').filter({ hasText: mozliwa('coDrugieStrzemie').skutek });

const KOLEJNE_CHWILE = ['obciążenie z projektu', 'tuż przed pęknięciem', 'po pęknięciu'] as const;

const BEZ_RUCHU = { contextOptions: { reducedMotion: 'reduce' } } as const;

const BELKA_NA_OBRAZIE = { od: 0.35, do: 0.75 };

const POD_BELKA_NA_OBRAZIE = { od: 0.78, do: 1 };

const ROZOWY_OD = 15;

const NAJMNIEJSZE_OKNO = { width: 1280, height: 640 };

async function przejdzDoPomylki(page: Page): Promise<void> {
  const wejscie = page.getByRole('button', { name: 'Błąd na budowie' });

  if (!(await jestObok(odpowiedz(page), wejscie))) await zamknijGrupe(page);

  await wejscie.click();
  await expect(page.getByRole('heading', { name: 'Co, jeśli na budowie ktoś się pomyli?' })).toBeVisible();
}

async function otworzPomylke(page: Page): Promise<void> {
  await page.goto('/');
  await przejdzDoPomylki(page);
}

async function odPoczatku(page: Page): Promise<void> {
  await suwak(page).fill('0');
  await suwak(page).focus();
}

async function doPekniecia(page: Page): Promise<void> {
  for (const chwila of KOLEJNE_CHWILE) await test.step(chwila, () => page.keyboard.press('ArrowRight'));

  await expect(skutek(page)).toHaveCount(1);
}

async function rozowePiksele(page: Page, pas: { od: number; do: number }): Promise<number> {
  const { x, y, width, height } = (await pomylona(page).boundingBox())!;
  const png = await piksele(page, { clip: { x: x + width * 0.2, y: y + height * pas.od, width: width * 0.6, height: height * (pas.do - pas.od) } });

  return page.evaluate(async ({ obraz, rozowyOd }) => {
    const mapa = await createImageBitmap(await (await fetch(`data:image/png;base64,${obraz}`)).blob());
    const plotno = new OffscreenCanvas(mapa.width, mapa.height).getContext('2d')!;
    plotno.drawImage(mapa, 0, 0);
    const { data } = plotno.getImageData(0, 0, mapa.width, mapa.height);

    return data.reduce((ile, czerwony, i) => (i % 4 === 0 && czerwony - data[i + 1]! > rozowyOd ? ile + 1 : ile), 0);
  }, { obraz: png, rozowyOd: ROZOWY_OD });
}

test.describe('ruch przy wejściu', () => {
  test.use({ viewport: NAJMNIEJSZE_OKNO });

  test('druga belka zjeżdża spod pierwszej, traci co drugie strzemię i staje obok', async ({ page }) => {
    await otworzPomylke(page);
    await expect(zProjektu(page)).toBeVisible();
    await expect(zPomylka(page)).toHaveAttribute('data-etap', 'stoi');

    const [gora, dol] = [(await zProjektu(page).boundingBox())!, (await pomylona(page).boundingBox())!];
    expect(dol.y).toBeGreaterThanOrEqual(gora.y + gora.height - 1);
    expect(dol.width).toBeCloseTo(gora.width, 0);
  });
});

test('ten sam ciężar rośnie na obu belkach, a o wyniku program mówi dopiero, gdy belka z pomyłką pęknie', async ({ page }) => {
  await otworzPomylke(page);
  await expect(skutek(page)).toHaveCount(0);

  await page.getByRole('button', { name: 'Nie, pęknie nagle' }).click();
  await expect.poll(async () => Number(await suwak(page).inputValue())).toBeGreaterThan(20);
  await page.getByRole('button', { name: 'Zatrzymaj' }).click();
  const stoi = await suwak(page).inputValue();
  await expect(page.getByRole('button', { name: 'Dokładaj dalej' })).toBeVisible();
  expect(await suwak(page).inputValue()).toBe(stoi);
  await expect(skutek(page)).toHaveCount(0);

  await odPoczatku(page);
  await expect(suwak(page)).toHaveAttribute('aria-valuetext', 'Tylko ciężar własny');
  await expect(zPomylka(page)).not.toContainText('Pękła');
  await doPekniecia(page);

  await expect(zPomylka(page)).toContainText(/Pękła przy \d+%/);
  await expect(page.getByText(mozliwa('coDrugieStrzemie').liczba)).toBeVisible();
  await expect(page.getByText(zdanieWyboru('nagle', mozliwa('coDrugieStrzemie').bezOstrzezenia.po))).toBeVisible();
  await expect(page.getByRole('list', { name: /na 10 pęka bez ostrzeżenia|na 10 belek pęka bez ostrzeżenia/ })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(skutek(page)).toHaveCount(0);
});

test.describe('mniej ruchu', () => {
  test.use({ ...BEZ_RUCHU, rysujBryle: true });

  test('druga belka od razu stoi obok, a po brakującym zbrojeniu został tylko ślad w belce', async ({ page }) => {
    await otworzPomylke(page);
    await expect(zPomylka(page)).toHaveAttribute('data-etap', 'stoi');
    await expect(zPomylka(page)).toHaveCSS('transition-duration', '0s');

    for (const id of ['coDrugieStrzemie', 'zgubionyPret'] as const) {
      await page.getByRole('radio', { name: NAZWY_POMYLEK[id] }).check();
      await expect.poll(() => rozowePiksele(page, BELKA_NA_OBRAZIE)).toBeGreaterThan(200);
      expect(await rozowePiksele(page, POD_BELKA_NA_OBRAZIE)).toBe(0);
    }
  });

  test('zamiast filmu są kolejne nieruchome chwile', async ({ page }) => {
    await otworzPomylke(page);
    await page.getByRole('button', { name: 'Pokaż od razu' }).click();

    const dalej = page.getByRole('button', { name: 'Następna chwila' });
    await expect(dalej).toBeVisible();

    while (await jestObok(page.getByRole('heading', { name: 'Co, jeśli na budowie ktoś się pomyli?' }), dalej)) await dalej.click();

    await expect(page.getByRole('button', { name: 'Od nowa' })).toBeVisible();
    await expect(page.getByText(mozliwa('coDrugieStrzemie').skutek)).toBeVisible();
  });

  test('pomyłkę wybiera się strzałkami, a Esc wraca do belki, która się nie zmieniła', async ({ page, serwer }) => {
    await page.goto('/');
    const przedtem = await odpowiedz(page).textContent();
    await przejdzDoPomylki(page);
    await expect(page.getByRole('radio')).toHaveCount(POMYLKI.length);
    await expect(zPomylka(page)).toContainText(naEkranie(mozliwa('coDrugieStrzemie').zmiana));
    await page.getByRole('radio', { name: NAZWY_POMYLEK.coDrugieStrzemie }).focus();

    for (const id of ['gorneNaDole', 'zgubionyPret', 'pretyOsiadly'] as const) {
      await page.keyboard.press('ArrowDown');
      await expect(page.getByRole('radio', { name: NAZWY_POMYLEK[id] })).toBeChecked();
      await expect(zPomylka(page)).toContainText(naEkranie(mozliwa(id).zmiana));
    }

    await page.keyboard.press('Escape');
    await expect(odpowiedz(page)).toHaveText(przedtem!);
    expect(await serwer.lista()).toEqual([]);
  });

  test('strona nie ma błędów dostępności', async ({ page }) => {
    await otworzPomylke(page);
    await expect(zPomylka(page)).toHaveAttribute('data-etap', 'stoi');
    await bezUwag(page, 'Błąd na budowie', { takzeLekkie: true });
  });

  test('strona nie ma błędów dostępności także po pęknięciu', async ({ page }) => {
    await otworzPomylke(page);
    await page.getByRole('button', { name: 'Pokaż od razu' }).click();
    await odPoczatku(page);
    await doPekniecia(page);
    await bezUwag(page, 'Błąd na budowie po pęknięciu', { takzeLekkie: true });
  });

  test('suwak złapany myszą nie dostaje ramki, a złapany klawiszem Tab dostaje', async ({ page }) => {
    await otworzPomylke(page);
    await page.getByRole('button', { name: 'Pokaż od razu' }).click();
    await suwak(page).click();
    await expect(suwak(page)).toBeFocused();
    await expect(suwak(page)).toHaveCSS('outline-style', 'none');

    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(suwak(page)).toBeFocused();
    await expect(suwak(page)).toHaveCSS('outline-style', 'solid');
  });
});

for (const okno of [{ width: 1366, height: 690 }, NAJMNIEJSZE_OKNO]) {
  test.describe(`okno laptopa ${okno.width} na ${okno.height}`, () => {
    test.use({ ...BEZ_RUCHU, viewport: okno });

    test('obie belki, suwak i odpowiedź widać naraz, bez przewijania', async ({ page }) => {
      await otworzPomylke(page);
      const belki = [zProjektu(page), pomylona(page)];

      await expect(zPomylka(page)).toHaveAttribute('data-etap', 'stoi');
      await expect(page.getByRole('radio').last()).toBeInViewport({ ratio: 1 });

      for (const rzecz of [...belki, page.getByRole('button', { name: 'Pokaż od razu' })]) await expect(rzecz).toBeInViewport({ ratio: 1 });

      await page.getByRole('button', { name: 'Nie, pęknie nagle' }).click();
      await odPoczatku(page);
      await doPekniecia(page);

      for (const rzecz of [...belki, suwak(page), skutek(page)]) await expect(rzecz).toBeInViewport({ ratio: 1 });
    });
  });
}
