/** Każdy test ma własny serwer z pustą bazą w katalogu tymczasowym. Każde okno pilnuje konsoli i szerokości strony. */
import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, test as podstawa, type BrowserContext, type Locator, type Page } from '@playwright/test';
import type { Projekt } from '@strzemie/silnik';
import { jestObok } from './lista.ts';
import { REPO, SERWER_TESTOW } from './sciezki.ts';
import { wytrzyma, zSila } from './silnik.ts';
import { sluchajZdarzen } from './zdarzenia.ts';


export class Serwer {
  adres = '';
  private proces: ChildProcess | null = null;
  private readonly baza: string;
  constructor(baza: string) {
    this.baza = baza;
  }

  /** Za pierwszym razem port wybiera system. Po zatrzymaniu serwer wraca na ten sam. */
  async uruchom(): Promise<void> {
    const proces = spawn(process.execPath, [SERWER_TESTOW], {
      cwd: REPO, stdio: ['ignore', 'pipe', 'inherit'],
      env: { ...process.env, STRZEMIE_BAZA: this.baza, STRZEMIE_PORT: this.adres ? new URL(this.adres).port : '0' },
    });

    this.proces = proces;

    const [linia] = await Promise.race([
      once(proces.stdout, 'data') as Promise<[Buffer]>,
      once(proces, 'exit').then(([kod]) => { throw new Error(`Serwer nie wstał, kod ${String(kod)}.`); }),
    ]);

    this.adres = /http:\/\/localhost:\d+/.exec(String(linia))![0];
  }

  get plikAgenta(): string {
    return join(dirname(this.baza), 'agent.json');
  }

  async zakonczLagodnie(): Promise<number | null> {
    const koniec = once(this.proces!, 'exit') as Promise<[number | null]>;
    this.proces!.kill('SIGTERM');
    this.proces = null;

    return (await koniec)[0];
  }

  async zatrzymaj(): Promise<void> {
    if (!this.proces) return;
    const koniec = once(this.proces, 'exit');
    // Przeglądarka trzyma otwarte połączenie, na którego koniec serwer czekałby przy łagodnym zamknięciu.
    this.proces.kill('SIGKILL');
    this.proces = null;
    await koniec;
  }

  async lista(): Promise<{ id: string; nazwa: string; rewizja: number }[]> {
    return (await fetch(`${this.adres}/api/projekty`)).json() as Promise<{ id: string; nazwa: string; rewizja: number }[]>;
  }

  /** Ostatnio zapisany projekt, taki jaki leży w bazie. */
  async projekt(): Promise<Projekt> {
    const [ostatni] = await this.lista();
    const odp = await fetch(`${this.adres}/api/projekty/${ostatni!.id}`);

    return ((await odp.json()) as { projekt: Projekt }).projekt;
  }
}

/** Działa w przeglądarce. Sprawdza stronę cały czas, więc łapie też to, co wystaje tylko w połowie drogi. */
function pilnujSzerokosci(): void {
  let zgloszone = false;
  setInterval(() => {
    const strona = document.scrollingElement;

    if (zgloszone || !strona || strona.scrollWidth <= strona.clientWidth) return;
    zgloszone = true;
    const winny = [...document.body.querySelectorAll('*')].findLast((e) => e.getBoundingClientRect().right > strona.clientWidth + 0.5);
    console.error(`Strona przewija się w bok: ma ${strona.scrollWidth} px w oknie ${strona.clientWidth} px. Wystaje: ${winny?.outerHTML.slice(0, 200) ?? '?'}`);
  }, 100);
}

/** Działa w przeglądarce. Kto otwiera program pierwszy raz, najpierw wybiera, co policzyć, a testy belki zaczynają od belki. */
function bylTuJuz(): void {
  try {
    if (localStorage.getItem('strzemie.roboczy') === null) localStorage.setItem('strzemie.roboczy', 'null');
  } catch { /* przeglądarka bez pamięci od razu pokazuje belkę */ }
}

function bezPikseliBryly(): void {
  document.addEventListener('DOMContentLoaded', () => { document.documentElement.dataset['bryla'] = 'bez pikseli'; });

  for (const rysuj of ['drawArrays', 'drawElements', 'drawRangeElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
    Object.assign(WebGL2RenderingContext.prototype, { [rysuj]: () => undefined });
  }

  const rysujObraz = CanvasRenderingContext2D.prototype.drawImage as (this: CanvasRenderingContext2D, zrodlo: CanvasImageSource, ...miejsce: number[]) => void;

  CanvasRenderingContext2D.prototype.drawImage = function kopiujObraz(this: CanvasRenderingContext2D, zrodlo: CanvasImageSource, ...miejsce: number[]) {
    if (zrodlo instanceof HTMLCanvasElement && zrodlo.getContext('webgl2')) console.error('Program kopiuje obraz bryły, a ten test jej nie rysuje. Dodaj test.use({ rysujBryle: true }).');
    rysujObraz.call(this, zrodlo, ...miejsce);
  };
}

const BUDZET_TESTU_NA_GITHUBIE_S = 20;

interface Zaplecze {
  budzetCzasu: void;
  serwer: Serwer;
  rysujBryle: boolean;
  /** Pierwsze uruchomienie: program jeszcze nic nie pamięta. */
  pierwszyRaz: boolean;
  /** Komunikaty konsoli, które w tym teście są skutkiem tego, co robi test, na przykład wyłączonego serwera. */
  spodziewane: RegExp | null;
  /** Ta sama strona w innej przeglądarce, na przykład na drugim komputerze: bez wspólnej pamięci, pod tym samym adresem. */
  drugieOkno: Page;
}

/** Pilnuje konsoli i szerokości od otwarcia do końca testu. Zwraca sprawdzenie na koniec. */
async function pilnuj(okno: BrowserContext, { spodziewane, rysujBryle, pierwszyRaz }: Pick<Zaplecze, 'spodziewane' | 'rysujBryle' | 'pierwszyRaz'>): Promise<() => void> {
  const bledy: string[] = [];
  okno.on('console', (m) => { if (m.type() === 'error') bledy.push(m.text()); });
  okno.on('weberror', (e) => {
    const { message, stack } = e.error();
    bledy.push(stack || message);
  });
  await okno.addInitScript(pilnujSzerokosci);

  if (!pierwszyRaz) await okno.addInitScript(bylTuJuz);

  if (!rysujBryle) await okno.addInitScript(bezPikseliBryly);

  return () => expect(bledy.filter((b) => !spodziewane?.test(b)), 'błędy w konsoli i przewijanie strony w bok').toEqual([]);
}

export const test = podstawa.extend<Zaplecze>({
  budzetCzasu: [async ({}, use, info) => {
    const start = performance.now();
    await use();
    const trwalS = (performance.now() - start) / 1000;

    if (process.env.CI && info.status === 'passed') {
      expect(trwalS, `Test trwał ${trwalS.toFixed(0)} s, a wolno mu ${BUDZET_TESTU_NA_GITHUBIE_S} s. Podziel go na krótsze, niezależne testy.`).toBeLessThan(BUDZET_TESTU_NA_GITHUBIE_S);
    }
  }, { auto: true }],
  spodziewane: [null, { option: true }],
  rysujBryle: [false, { option: true }],
  pierwszyRaz: [false, { option: true }],
  // Playwright wymaga tu rozpakowania, nawet pustego.
  serwer: async ({}, use) => {
    const katalog = await mkdtemp(join(tmpdir(), 'strzemie-e2e-'));
    const serwer = new Serwer(join(katalog, 'baza.db'));
    await serwer.uruchom();
    await use(serwer);
    await serwer.zatrzymaj();
    await rm(katalog, { recursive: true, force: true });
  },
  baseURL: async ({ serwer }, use) => use(serwer.adres),
  context: async ({ context, spodziewane, rysujBryle, pierwszyRaz }, use, info) => {
    const dolaczZdarzenia = process.env['ZDARZENIA'] ? await sluchajZdarzen(context) : null;

    const bezBledow = await pilnuj(context, { spodziewane, rysujBryle, pierwszyRaz });
    await use(context);
    await dolaczZdarzenia?.(info);
    bezBledow();
  },
  drugieOkno: async ({ browser, baseURL, spodziewane, rysujBryle }, use) => {
    const okno = await browser.newContext({ baseURL: baseURL! });
    const bezBledow = await pilnuj(okno, { spodziewane, rysujBryle, pierwszyRaz: false });
    await use(await okno.newPage());
    await okno.close();
    bezBledow();
  },
});

export { expect };

// ---------------------------------------------------------------- droga po ekranach

export const odpowiedz = (page: Page): Locator => page.getByRole('region', { name: 'Odpowiedź' }).getByRole('heading', { level: 1 });

export const dane = (page: Page): Locator => page.getByRole('region', { name: 'Dane belki' });

export const wykres = (page: Page, nazwa: string): Locator => page.getByRole('img', { name: new RegExp(`^${nazwa}`) });

export async function otworzWidok(page: Page, nazwa: '3D' | 'Wykresy' | 'Próba' | 'Obliczenia'): Promise<void> {
  await page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: nazwa, exact: true }).click();
}

/** Menu pod nazwą belki. */
export const menuBelki = (page: Page): Locator => page.locator('header button[aria-haspopup="menu"]').first();

export async function zMenu(page: Page, nazwa: string): Promise<void> {
  await menuBelki(page).click();
  await page.getByRole('menuitem', { name: nazwa, exact: true }).click();
}

export async function otworzPrzyklad(page: Page, nazwa: string): Promise<void> {
  await zMenu(page, 'Przykładowe belki');
  await page.getByRole('button', { name: nazwa }).click();

  if (test.info().project.use.hasTouch) await page.getByRole('button', { name: 'Otwórz belkę' }).click();
}

/** Nazwę zmienia się w miejscu, po wybraniu tego z menu. */
export async function zmienNazwe(page: Page, nazwa: string): Promise<void> {
  await zMenu(page, 'Zmień nazwę');
  await wpisz(page.getByRole('textbox', { name: 'Nazwa belki' }), nazwa);
}

/** Na telefonie wydruki są w menu belki. */
export async function doDruku(page: Page, nazwa: 'Notka z obliczeniami' | 'Rozrysowanie prętów' | 'Opis obliczeń' | 'Rysunek zbrojenia'): Promise<void> {
  const drukuj = page.getByRole('banner').getByRole('button', { name: 'Drukuj' });
  await ((await jestObok(menuBelki(page), drukuj)) ? drukuj : menuBelki(page)).click();
  await page.getByRole('menuitem', { name: nazwa, exact: true }).click();
}

/** Następny krok pod odpowiedzią przy belce, która wytrzyma. */
export async function ileUniesie(page: Page): Promise<void> {
  const krok = page.getByRole('button', { name: 'Ile jeszcze uniesie' });

  // Na telefonie otwarta grupa zajmuje jego miejsce.
  if (!(await jestObok(odpowiedz(page), krok))) await zamknijGrupe(page);
  await krok.click();
}

/** Zakładka prawego paska. */
export async function otworzSzczegoly(page: Page, nazwa: 'Widok' | 'Przekrój' | 'Norma'): Promise<void> {
  const pasek = page.getByRole('complementary', { name: 'Szczegóły' });

  if (!(await jestObok(page.getByRole('banner'), pasek))) await page.getByRole('banner').getByRole('button', { name: 'Widok', exact: true }).click();
  await pasek.getByRole('tab', { name: nazwa }).click();
}

/** Na co patrzy otwarty przekrój. Wybiera się to z listy nad rysunkiem. */
export async function pokazWPrzekroju(page: Page, co: 'Naprężenia' | 'Naprężenia w punkcie' | 'Faza I i II' | 'Rdzeń' | 'Pożar'): Promise<void> {
  await page.getByRole('combobox', { name: 'Co pokazuje przekrój' }).click();
  await page.getByRole('option').filter({ has: page.getByText(co, { exact: true }) }).click();
}

export async function otworzGrupe(page: Page, nazwa: 'Długość i podpory' | 'Kształt' | 'Materiały' | 'Zbrojenie' | 'Obciążenia'): Promise<void> {
  const naglowek = dane(page).getByRole('button', { name: new RegExp(`^${nazwa}( |$)`) }).and(page.locator('[aria-keyshortcuts]'));

  if ((await naglowek.getAttribute('aria-expanded')) !== 'true') await naglowek.click();
  await expect(naglowek).toHaveAttribute('aria-expanded', 'true');
}

/** Na telefonie przyciski przy odpowiedzi widać dopiero wtedy, gdy żadna grupa nie zajmuje ekranu. */
export async function zamknijGrupe(page: Page): Promise<void> {
  const otwarta = dane(page).locator('[aria-keyshortcuts][aria-expanded="true"]');
  await otwarta.click();
  await expect(otwarta).toHaveCount(0);
}

/** Enter zatwierdza wartość, tak jak robi to człowiek. */
export async function wpisz(pole: Locator, wartosc: string): Promise<void> {
  await pole.fill(wartosc);
  await pole.press('Enter');
}

/** Zmienia siłę „Słup na belce” w belce startowej i sprawdza nową odpowiedź. */
export async function ustawSile(page: Page, P: number): Promise<void> {
  await otworzGrupe(page, 'Obciążenia');
  await wpisz(page.getByRole('textbox', { name: 'Słup na belce, wartość, kN' }), String(P));
  await expect(odpowiedz(page)).toHaveText(wytrzyma(zSila({ P })));
}

/** Czeka, aż program sam zapisze belkę, i zwraca ją z bazy. */
export async function zapisana(page: Page, serwer: Serwer): Promise<Projekt> {
  // W węższym oknie napisu nie widać, ale zapis dzieje się tak samo.
  await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();

  return serwer.projekt();
}

/** Czas jednej klatki, ms. Maszyna w CI nie ma karty graficznej i dzieli procesor z innymi, więc tam pilnujemy tylko, żeby ruch nie urósł kilka razy. */
export const KLATKA = process.env.CI ? 100 : 16;

export const poKlatkach = (page: Page, ile: number): Promise<void> => page.evaluate((razem) => new Promise<void>((gotowe) => {
  let klatek = 0;
  const nastepna = () => { if (++klatek === razem) gotowe(); else requestAnimationFrame(nastepna); };

  requestAnimationFrame(nastepna);
}), ile);

export const przerwaWGescie = (page: Page, ms: number): Promise<void> => page.waitForTimeout(ms);

export async function piksele(co: Page | Locator, opcje: Parameters<Page['screenshot']>[0] = {}): Promise<string> {
  const strona = 'page' in co ? co.page() : co;
  expect(await strona.evaluate(() => document.documentElement.dataset['bryla']), 'ten test czyta obraz, więc potrzebuje test.use({ rysujBryle: true })').toBeUndefined();

  return (await co.screenshot(opcje)).toString('base64');
}

/** Czeka, aż odczyt przestanie się zmieniać. Na klatki, a nie na czas, bo na wolnej maszynie jedna klatka trwa prawie sekundę. */
export async function ustoi<T>(page: Page, odczyt: () => Promise<T>, takiSam: (a: T, b: T) => boolean = (a, b) => a === b): Promise<T> {
  let poprzedni = await odczyt();
  await expect.poll(async () => {
    await poKlatkach(page, 5);

    const bryla = await brylaMaKadrSwojegoMiejsca(page);
    const teraz = await odczyt();
    const stoi = bryla && takiSam(teraz, poprzedni);
    poprzedni = teraz;

    return stoi;
  }).toBe(true);

  return poprzedni;
}

const brylaMaKadrSwojegoMiejsca = (page: Page): Promise<boolean> => page.locator('canvas[data-kadr]').evaluateAll((obrazy) => obrazy.every((o) => {
  const [szer, wys] = o.dataset.kadr!.split(' ').map(Number);
  const { clientWidth, clientHeight } = o.parentElement!;

  return clientWidth === 0 || (Math.abs(szer! - clientWidth) < 1 && Math.abs(wys! - clientHeight) < 1);
}));

/** Miejsce rzeczy, gdy już stoi. Uchwyt na bryle ustawia się dopiero w narysowanej klatce. */
export const poRuchu = (page: Page, co: Locator) => ustoi(page, async () => (await co.boundingBox())!, (a, b) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5);

/** Przeciągnięcie myszą, a na ekranie dotykowym palcem. */
export async function przeciagnij(page: Page, od: Locator, dx: number, dy: number): Promise<void> {
  const r = await poRuchu(page, od);
  const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
  const kroki = Array.from({ length: 8 }, (_, i) => ({ x: x + (dx * (i + 1)) / 8, y: y + (dy * (i + 1)) / 8 }));

  if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) {
    const cdp = await page.context().newCDPSession(page);
    const dotyk = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await dotyk('touchStart', [{ x, y }]);

    for (const k of kroki) await dotyk('touchMove', [k]);
    await dotyk('touchEnd', []);
    await cdp.detach();

    return;
  }

  await page.mouse.move(x, y);
  await page.mouse.down();

  for (const k of kroki) await page.mouse.move(k.x, k.y);
  await page.mouse.up();
}
