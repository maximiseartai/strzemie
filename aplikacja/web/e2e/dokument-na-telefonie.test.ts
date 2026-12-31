import type { Locator, Page } from '@playwright/test';

import { jestObok, kazdy, odczytaj, teksty } from './lista.ts';
import { expect, menuBelki, otworzWidok, test, ustoi } from './zaplecze.ts';

const RYSUNKI: ReadonlySet<string> = new Set(['3D', 'Rzut']);

const NAJMNIEJ_OKNA_NA_DOKUMENT = 0.5;

const KARTY = ['Belka', 'Słup', 'Stopa', 'Strop', 'Ściana', 'Płyta', 'Rama', 'Rama z projektu', 'Kratownica'] as const;

test.use({ pierwszyRaz: true, viewport: { width: 390, height: 844 } });

async function zmierz(obszar: HTMLElement | SVGElement, najmniejOkna: number): Promise<string[]> {
  interface Pole { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

  interface Napis { readonly el: Element; readonly cale: Pole; readonly widoczne: Pole }

  const UKRYTE_DLA_OKA = '.tylko-czytnik, .katex-mathml, script, style, title, option';
  const PODPIS_DLA_CZYTNIKA = 'inset(50%)';
  const wOknie = obszar.closest('[role=dialog]') ?? document.body;
  const CZESC_OKNA_NA_KROK = 0.8;
  const NAJWYZEJ_KROKOW = 40;
  const bledy = new Set<string>();

  const miara = {
    pole: (r: DOMRect): Pole => ({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }),
    styl: (e: Element) => getComputedStyle(e),
    klatka: () => new Promise<void>((gotowe) => { requestAnimationFrame(() => { requestAnimationFrame(() => { gotowe(); }); }); }),
  };

  const wspolne = (a: Pole, b: Pole): Pole => ({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });
  const przewijany = (e: Element): boolean => /auto|scroll/.test(miara.styl(e).overflowY) && e.scrollHeight > e.clientHeight + 1;

  function okienko(el: Element, znane: Map<Element, Pole>): Pole {
    const znane0 = znane.get(el);

    if (znane0) return znane0;
    const wyzej = el.parentElement ? okienko(el.parentElement, znane) : { x0: 0, y0: 0, x1: innerWidth, y1: innerHeight };
    const { overflowX, overflowY } = miara.styl(el);
    const przycina = el !== document.body && el !== document.documentElement && (overflowX !== 'visible' || overflowY !== 'visible');
    const wynik = przycina ? wspolne(wyzej, miara.pole(el.getBoundingClientRect())) : wyzej;
    znane.set(el, wynik);

    return wynik;
  }

  function napisy(korzen: Element): Napis[] {
    const wynik: Napis[] = [];
    const znane = new Map<Element, Pole>();
    const spacer = document.createTreeWalker(korzen, NodeFilter.SHOW_TEXT);
    const zakres = document.createRange();

    for (let w = spacer.nextNode(); w; w = spacer.nextNode()) {
      const el = w.parentElement;

      if (!el || !w.textContent?.trim() || el.closest(UKRYTE_DLA_OKA) || miara.styl(el).clipPath === PODPIS_DLA_CZYTNIKA || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      zakres.selectNodeContents(w);

      for (const r of zakres.getClientRects()) {
        if (r.width < 1 || r.height < 1) continue;
        wynik.push({ el, cale: miara.pole(r), widoczne: wspolne(miara.pole(r), okienko(el, znane)) });
      }
    }

    return wynik;
  }

  const cytat = ({ el }: Napis): string => `„${(el.textContent ?? '').trim().slice(0, 40)}”`;

  function zapiszZakryte(): void {
    for (const napis of napisy(wOknie)) {
      const { x0, y0, x1, y1 } = napis.widoczne;

      if (x1 - x0 < 2 || y1 - y0 < (napis.cale.y1 - napis.cale.y0) * 0.6 || miara.styl(napis.el).pointerEvents === 'none') continue;
      const naWierzchu = document.elementFromPoint((x0 + x1) / 2, (y0 + y1) / 2);

      if (!naWierzchu || naWierzchu.contains(napis.el) || obszar.contains(naWierzchu) === obszar.contains(napis.el)) continue;
      bledy.add(obszar.contains(napis.el) ? `na dokumencie leży ${naWierzchu.tagName.toLowerCase()} „${(naWierzchu.textContent ?? '').trim().slice(0, 30)}” i zakrywa ${cytat(napis)}` : `dokument zakrywa ${cytat(napis)}`);
    }
  }

  const { height } = obszar.getBoundingClientRect();

  if (height < najmniejOkna * innerHeight) bledy.add(`dokument ma ${Math.round(height)} px wysokości z ${innerHeight}`);

  const przewijaki = [obszar, ...obszar.querySelectorAll('*')].filter(przewijany).toSorted((a, b) => b.clientHeight - a.clientHeight);
  const [przewijak] = przewijaki;
  const droga = przewijak ? przewijak.scrollHeight - przewijak.clientHeight : 0;
  const krok = Math.max((przewijak?.clientHeight ?? 1) * CZESC_OKNA_NA_KROK, droga / NAJWYZEJ_KROKOW);

  for (let y = 0; y < droga + krok; y += krok) {
    if (przewijak) przewijak.scrollTop = Math.min(y, droga);
    await miara.klatka();
    zapiszZakryte();
  }

  for (const doKonca of przewijaki) doKonca.scrollTop = doKonca.scrollHeight;
  await miara.klatka();

  const ostatni = napisy(obszar).toSorted((a, b) => b.cale.y1 - a.cale.y1)[0];

  if (!ostatni) bledy.add('w dokumencie nie ma tekstu');
  else if (ostatni.cale.y1 - ostatni.widoczne.y1 > 1 || ostatni.widoczne.y1 <= ostatni.widoczne.y0) bledy.add(`do końca nie da się dojechać, ostatnie jest ${cytat(ostatni)}`);

  return [...bledy];
}

async function sprawdz(obszar: Locator, nazwa: string, najmniejOkna = 0): Promise<void> {
  await expect(obszar, nazwa).toBeVisible();
  await ustoi(obszar.page(), () => odczytaj(obszar, ([e]) => `${e!.scrollHeight} ${e!.getBoundingClientRect().height} ${e!.textContent}`));
  expect.soft(await obszar.evaluate(zmierz, najmniejOkna), nazwa).toEqual([]);
}

async function widokiDokumenty(page: Page): Promise<void> {
  const zakladki = page.getByRole('navigation', { name: 'Widok' }).getByRole('button');

  for (const nazwa of await teksty(zakladki)) {
    if (RYSUNKI.has(nazwa)) continue;
    const zakladka = zakladki.filter({ hasText: nazwa });
    await zakladka.click();
    await expect(zakladka).toHaveAttribute('aria-current', 'page');
    await sprawdz(page.locator('[data-dokument]'), nazwa, NAJMNIEJ_OKNA_NA_DOKUMENT);
  }
}

async function sniegIWiatr(page: Page): Promise<void> {
  await otworzWidok(page, '3D');
  const przycisk = page.getByRole('main').getByRole('button', { name: 'Śnieg i wiatr', exact: true });

  if (!(await jestObok(menuBelki(page), przycisk))) return;
  await przycisk.click();
  await sprawdz(page.locator('[data-dokument]'), 'śnieg i wiatr', NAJMNIEJ_OKNA_NA_DOKUMENT);
}

async function szczegoly(page: Page): Promise<void> {
  await otworzWidok(page, '3D');
  await page.getByRole('banner').getByRole('button', { name: 'Widok', exact: true }).click();
  const pasek = page.getByRole('complementary', { name: 'Szczegóły' });

  for (const zakladka of await kazdy(pasek.getByRole('tab'))) {
    await zakladka.click();
    await sprawdz(pasek.getByRole('tabpanel'), `szczegóły, ${await zakladka.textContent()}`);
  }
}

async function opis(page: Page): Promise<void> {
  await menuBelki(page).click();
  const wydruk = page.getByRole('menuitem', { name: /^(?:Opis obliczeń|Notka z obliczeniami)$/ });

  if (!(await jestObok(page.getByRole('menuitem'), wydruk))) return;
  await wydruk.click();
  const okno = page.getByRole('dialog');
  await expect(okno.getByRole('article').first()).toBeVisible();
  await sprawdz(okno, 'opis');
}

for (const karta of KARTY) {
  test(`${karta}: każdy dokument da się na telefonie przewinąć do końca i nic na nim nie leży`, async ({ page }) => {
    test.skip(test.info().project.name === 'chromium', 'To samo mierzy projekt „telefon”, który ma też palec.');
    await page.goto('/');
    await page.getByRole('button', { name: karta, exact: true }).click();
    await expect(menuBelki(page)).toBeVisible();
    await widokiDokumenty(page);
    await sniegIWiatr(page);
    await szczegoly(page);
    await opis(page);
  });
}
