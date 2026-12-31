/** Projekt stropu od rzutu hali po siły na fundamencie: linie, droga siły, żebro jak belka, połączenie strzałką, zapis i link. */
import type { Page } from '@playwright/test';
import { stropHali, zTeczka, type Teczka } from '@strzemie/strop';
import { wroclaw } from '../../../pakiety/strop/testy/pomoc.ts';
import { odczytaj } from './lista.ts';
import { expect, KLATKA, odpowiedz, otworzWidok, przeciagnij, test, ustoi, wpisz, zMenu, type Serwer } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

interface Punkt { x: number; y: number; z: number }
const rysunek = (page: Page) => page.getByRole('group', { name: /^(Rzut stropu|Strop w przestrzeni)/ });
const widok = (page: Page, nazwa: string) => page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: nazwa, exact: true });
const wiersz = (page: Page, nazwa: string) => page.getByRole('region', { name: 'Elementy stropu' }).getByRole('button', { name: new RegExp(`^${nazwa} ?(×|[+\u2212\\d]|policzony|nieaktualny|dobierz)`) });
/** Liczby na stykach drogi siły, od góry stropu. */
const naStykach = (page: Page): Promise<string[]> => odczytaj(rysunek(page).locator('[data-styk]'), (l) => l.map((g) => [...g.querySelectorAll('text')].map((t) => t.textContent).join(' | ').replace(/\s/g, ' ')));
const zapisany = async (page: Page, serwer: Serwer): Promise<Teczka> => {
  await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();
  return zTeczka.parse(await serwer.projekt());
};

/** Gdzie na ekranie jest punkt stropu, z tej samej kamery, którą widać. */
async function naEkranie(page: Page, p: Punkt): Promise<[number, number]> {
  const [k, r] = await rysunek(page).evaluate((el) => [JSON.parse(el.getAttribute('data-kamera')!), el.getBoundingClientRect().toJSON()] as const);
  const [sa, ca, se, ce] = [Math.sin(k.az), Math.cos(k.az), Math.sin(k.el), Math.cos(k.el)];
  const [dx, dy, dz] = [p.x - k.srodek.x, p.y - k.srodek.y, p.z - k.srodek.z];
  return [r.x + k.cx + k.s * (ca * dx - sa * dz), r.y + k.cy - k.s * (-sa * se * dx + ce * dy - ca * se * dz)];
}

const obrazStropu = async (page: Page): Promise<string> => (await rysunek(page).screenshot()).toString('base64');

async function nowyStrop(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Strop', exact: true }).click();
  await expect(rysunek(page)).toHaveAttribute('aria-label', /^Rzut stropu/);
}
async function drogaSily(page: Page): Promise<void> {
  await nowyStrop(page);
  await page.getByRole('button', { name: 'Pokaż drogę siły' }).click();
  await expect(rysunek(page).locator('[data-styk]')).toHaveCount(5);
  await expect(odpowiedz(page)).toHaveText('Cały strop spełnia warunki');
  // Kamera przechyla się z rzutu do 3D, a strop się rozsuwa.
  await page.waitForTimeout(400);
}
/** Rusza wskaźnikiem w pętli i mierzy, ile trwa jeden ruch razem z narysowaniem zmiany. */
const ruchy = (page: Page, od: readonly [number, number], krok: readonly [number, number]) => rysunek(page).evaluate((el, [[x, y], [dx, dy]]) => {
  let [poprzedni, zmiany] = [el.querySelector('svg:not([data-siatka])')!.innerHTML, 0];
  const czasy: number[] = [];
  for (let i = 1; i <= 15; i++) {
    const start = performance.now();
    el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: x + i * dx, clientY: y + i * dy }));
    czasy.push(performance.now() - start);
    const teraz = el.querySelector('svg:not([data-siatka])')!.innerHTML;
    if (teraz !== poprzedni) zmiany++;
    poprzedni = teraz;
  }
  return { zmiany, czas: czasy.reduce((a, b) => a + b, 0) / czasy.length };
}, [od, krok] as const);

test('rzut: dwa warianty obok siebie, a przeciągnięta oś słupów od razu zmienia przęsła i beton', async ({ page, isMobile }) => {
  await nowyStrop(page);
  await expect(odpowiedz(page)).toHaveText('Podciągi w poprzek hali: 42,3 m³ betonu');
  const warianty = page.getByRole('group', { name: 'Wariant stropu' });
  await expect(warianty.getByText('43,7')).toBeVisible();
  if (!isMobile) {
    const os = page.getByRole('slider', { name: 'Oś słupów 1, m' });
    await expect(os).toHaveAttribute('aria-valuetext', /6,75/);
    const [a, b] = [await naEkranie(page, { x: 6.75, y: 0, z: 0 }), await naEkranie(page, { x: 7.5, y: 0, z: 0 })];
    await przeciagnij(page, os.locator('circle'), b[0] - a[0], b[1] - a[1]);
    await expect(os).toHaveAttribute('aria-valuetext', /7,50/);
    // Żebra pojechały za słupem, więc między nim a ścianą nadal są trzy równe pola.
    await expect(page.getByRole('slider', { name: 'Żebro 1, m' })).toHaveAttribute('aria-valuetext', /2,50/);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(os).toHaveAttribute('aria-valuetext', /6,75/);
  }
  await warianty.getByText('Wzdłuż hali').click();
  await expect(odpowiedz(page)).toHaveText('Podciągi wzdłuż hali: 43,7 m³ betonu');
  await expect(rysunek(page)).toHaveAttribute('aria-label', /Żebro 8, Podciąg 1, Słup 2/);
  await wpisz(page.getByRole('textbox', { name: 'Słupy pod podciągiem,' }), '3');
  await expect(rysunek(page)).toHaveAttribute('aria-label', /Podciąg 1, Słup 3/);
  // Powrót do pierwszego wariantu oddaje go takiego, jaki był, z jego wymiarami.
  await warianty.getByText('W poprzek hali').click();
  await expect(odpowiedz(page)).toHaveText('Podciągi w poprzek hali: 42,3 m³ betonu');
});

test('wpisany wymiar przęsła przesuwa linię', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Na telefonie wymiary zmienia się palcem i polami.');
  await nowyStrop(page);
  await rysunek(page).getByText('7,00').click();
  await wpisz(page.getByRole('textbox', { name: 'Przęsło, m' }), '6,5');
  await expect(page.getByRole('slider', { name: 'Podciąg B, m' })).toHaveAttribute('aria-valuetext', /13,13/);
});

test('strop z zajęć we Wrocławiu z pliku: klik w podłogę pokazuje na stykach liczby ze źródła', async ({ page }) => {
  await page.goto('/');
  await zMenu(page, 'Projekty');
  await page.locator('input[type="file"]').setInputFiles({ name: 'wroclaw.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(wroclaw())) });
  await expect(rysunek(page)).toHaveAttribute('aria-label', /^Strop w przestrzeni/);
  // Za pierwszym razem siła stoi od razu. Esc składa strop, a klik stawia ją we wskazanym miejscu.
  await expect(rysunek(page).locator('[data-styk]').first()).toBeVisible();
  // Menu i okno projektów znikają jeszcze przez chwilę i do końca trzymają klawiaturę. Robot wybiera plik szybciej niż one.
  await expect(page.locator('[role="dialog"], [role="menu"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(rysunek(page).locator('[data-styk]')).toHaveCount(0);
  await ustoi(page, () => obrazStropu(page));
  const gdzie = await naEkranie(page, { x: 2.3, y: 4.325, z: 6.4 });
  await page.mouse.click(...gdzie);
  // 8,26 i 15,89 kN/m oraz 80,82 i 129,25 kN stoją w obliczeniach prowadzącego (research/22c, 6.1).
  await expect.poll(async () => (await naStykach(page)).slice(0, 2)).toEqual(['stałe + zmienne | 8,3 + 15,9 kN/m', '80,8 + 129,2 kN']);
  await expect(page.getByRole('button', { name: /^Siła 1 kN na podłodze/ })).toHaveAttribute('aria-label', /2,(29|3\d)/);
  await otworzWidok(page, 'Obliczenia');
  const wierszTabeli = page.getByRole('region', { name: 'Siły na stykach' }).getByRole('row', { name: /^Płyta stropu, podpora B/ });
  await expect(wierszTabeli).toContainText('8,26');
  await expect(wierszTabeli).toContainText('15,89');
  await page.keyboard.press('ControlOrMeta+Backslash');
});

test('grubsza płyta: liczby rosną na każdym styku aż do gruntu, a potem widać, co przestało wystarczać', async ({ page, isMobile }) => {
  await drogaSily(page);
  const przed = await naStykach(page);
  // Pod stopą jest też jej beton, 72 kN, i zasypka obok słupa, 71 kN.
  expect(przed.at(-1)).toMatch(/476,4 \+ 477,2 kN \| 75% tej siły/);
  const uchwyt = page.getByRole('slider', { name: 'Grubość płyty, mm' });
  await przeciagnij(page, uchwyt.locator('circle').last(), 0, -36);
  await expect(uchwyt).toHaveAttribute('aria-valuenow', '160');
  const po = await naStykach(page);
  expect(po).toHaveLength(5);
  for (const t of po) expect(t).toMatch(/\+([89]|1\d)%/);
  // Żebro jest zespolone z podciągiem, więc jego rysy liczą się w licu i się mieszczą. Pierwszy zawodzi podciąg, na zginanie.
  await expect(odpowiedz(page)).toHaveText('Podciąg nie wytrzyma');
  await expect(wiersz(page, 'Podciąg').getByLabel('przekroczony')).toBeVisible();
  await expect(wiersz(page, 'Żebro').getByLabel('przekroczony')).toHaveCount(0);
  await expect(wiersz(page, 'Słup').getByLabel('policzony')).toBeVisible();
  // Dobór w tle naprawia wszystko naraz, aż po stopę, która musi urosnąć. Całość cofa się dwoma krokami.
  await page.getByRole('button', { name: 'Dobierz', exact: true }).click();
  await expect(odpowiedz(page)).toHaveText('Cały strop spełnia warunki', { timeout: 20_000 });
  await expect(page.getByText(/^Nowe wymiary: .*stopa\.$/)).toBeVisible();
  if (isMobile) return;
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(uchwyt).toHaveAttribute('aria-valuenow', '100');
});

test('siła, linia i grubość idą za ręką w jednej klatce', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Palec ma własny test.');
  await drogaSily(page);
  const zlap = async (l: ReturnType<Page['locator']>): Promise<[number, number]> => {
    const r = (await l.boundingBox())!;
    const p: [number, number] = [r.x + r.width / 2, r.y + r.height / 2];
    await page.mouse.move(...p);
    await page.mouse.down();
    await page.mouse.move(p[0] + 6, p[1] + 6, { steps: 2 });
    return [p[0] + 6, p[1] + 6];
  };
  const wyniki: Record<string, { zmiany: number; czas: number }> = {};
  wyniki['siła'] = await ruchy(page, await zlap(page.getByRole('button', { name: /^Siła 1 kN/ }).locator('circle').last()), [9, 4]);
  await page.mouse.up();
  wyniki['grubość'] = await ruchy(page, await zlap(page.getByRole('slider', { name: 'Grubość płyty, mm' }).locator('circle').last()), [0, -7]);
  await page.mouse.up();
  await page.keyboard.press('ControlOrMeta+z');
  await widok(page, 'Rzut').click();
  await page.waitForTimeout(400);
  wyniki['linia'] = await ruchy(page, await zlap(page.getByRole('slider', { name: 'Podciąg A, m' }).locator('circle')), [9, 0]);
  await page.mouse.up();
  console.log(Object.entries(wyniki).map(([co, w]) => `${co}: ${w.czas.toFixed(1)} ms`).join(', '));
  for (const [co, { zmiany, czas }] of Object.entries(wyniki)) {
    expect(zmiany, `${co}: każdy ruch od razu widać`).toBeGreaterThan(9);
    expect(czas, `${co}: jeden ruch mieści się w klatce`).toBeLessThan(KLATKA);
  }
});

test('żebro otwiera się jak belka z siłami z płyty, a wyższe żebro po powrocie dociąża podciąg', async ({ page, serwer }) => {
  await drogaSily(page);
  const przed = (await naStykach(page))[1]!;
  await wiersz(page, 'Żebro').click();
  await expect(odpowiedz(page)).toHaveText(/^Żebro 1 wytrzyma, zapas \d+%$/);
  await expect(page.getByText('Obciąża ją „Płyta stropu”.')).toBeVisible();
  await page.getByRole('button', { name: /^Obciążenia/ }).click();
  await expect(page.getByText('Płyta stropu, zmienne', { exact: true })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Obciążenia' }).getByRole('textbox')).toHaveCount(0);
  await page.getByRole('button', { name: /^Obciążenia/ }).click();
  await page.getByRole('button', { name: /^Długość i podpory/ }).click();
  await expect(page.getByRole('button', { name: 'Zmień na rzucie' })).toBeVisible();
  await page.getByRole('button', { name: /^Długość i podpory/ }).click();
  for (const w of ['Wykresy', 'Próba', 'Obliczenia', '3D'] as const) await otworzWidok(page, w);
  await page.getByRole('button', { name: /^Kształt/ }).click();
  await wpisz(page.getByRole('textbox', { name: /^Wysokość/ }), '700');
  await expect.poll(async () => (await zapisany(page, serwer)).elementy.flatMap((e) => (e.rodzaj === 'belka' ? [e.projekt.przekroj.h] : []))).toEqual([700, 650]);
  // Siły ze styków są w belce tylko do oglądania, więc w zapisie ich nie ma.
  expect((await zapisany(page, serwer)).elementy.flatMap((e) => (e.rodzaj === 'belka' ? e.projekt.obciazenia : []))).toEqual([]);
  await page.getByRole('button', { name: /^Kształt/ }).click();
  await page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: 'Strop hali' }).click();
  await expect(rysunek(page)).toHaveAttribute('aria-label', /^Strop w przestrzeni/);
  // Siła została tam, gdzie stała, więc od razu widać, o ile więcej dostaje podciąg.
  await expect.poll(async () => (await naStykach(page))[1]).toMatch(/\+\d+%/);
  expect((await naStykach(page))[1]).not.toBe(przed);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(async () => (await zapisany(page, serwer)).elementy.flatMap((e) => (e.rodzaj === 'belka' ? [e.projekt.przekroj.h] : []))).toEqual([500, 650]);
});

const wrocDoStropu = async (page: Page) => {
  await page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: 'Strop hali' }).click();
  await expect(rysunek(page)).toHaveAttribute('aria-label', /^Strop w przestrzeni/);
};
const slupStropu = (t: Teczka) => t.elementy.flatMap((e) => (e.rodzaj === 'slup' ? [e.slup] : []))[0]!;
const stopaStropu = (t: Teczka) => t.elementy.flatMap((e) => (e.rodzaj === 'stopa' ? [e.stopa] : []))[0]!;

test('słup ze stropu: ma jego siły, a zmiana zapisuje się w stropie i przetrwa odświeżenie', async ({ page, serwer }) => {
  await drogaSily(page);
  await expect(wiersz(page, 'Słup')).toContainText('47%');
  await wiersz(page, 'Słup').click();
  await expect(odpowiedz(page)).toHaveText('Słup 1 wytrzyma, zapas 87%');
  await expect(page.getByText('Najbardziej obciążona z 2 takich samych sztuk.', { exact: false })).toBeVisible();
  // Siła jest ta sama, którą strop podaje pod słupem: 1,35 · 333,4 + 1,5 · 477,2. Tutaj tylko się ją ogląda.
  await page.getByRole('button', { name: /^Siły/ }).click();
  await expect(page.getByRole('region', { name: 'Dane słupa' }).getByText('Siły są ze stropu, obliczeniowe i z ciężarem słupa.')).toBeVisible();
  await expect(page.getByRole('button', { name: /^N max 1.165,8 kN/ })).toBeVisible();
  await expect(page.getByRole('textbox', { name: /^Siła N/ })).toHaveCount(0);
  await page.getByRole('button', { name: /^Siły/ }).click();
  await page.getByRole('button', { name: /^Wysokość i podpory/ }).click();
  // Górę trzyma strop, więc wspornika się tu nie wybiera.
  await expect(page.getByRole('group', { name: 'Podparcie' }).getByText('Wspornik')).toHaveCount(0);
  await page.getByRole('button', { name: /^Wysokość i podpory/ }).click();
  for (const w of ['Wykresy', 'Próba', 'Obliczenia', '3D'] as const) await otworzWidok(page, w);
  await page.getByRole('button', { name: /^Kształt/ }).click();
  await wpisz(page.getByRole('textbox', { name: /^Szerokość b/ }), '250');
  await expect.poll(async () => slupStropu(await zapisany(page, serwer)).przekroj).toEqual({ ksztalt: 'prostokat', b: 250, h: 350 });
  // Na liście projektów jest jeden strop, a nie strop i osobny słup.
  expect((await serwer.lista()).map((p) => p.nazwa)).toEqual(['Strop hali']);
  await page.reload();
  await expect(rysunek(page)).toHaveAttribute('aria-label', /^Strop w przestrzeni/);
  await expect(wiersz(page, 'Słup')).not.toContainText('47%');
  await expect(wiersz(page, 'Słup')).toContainText(/\d%/);
  await wiersz(page, 'Słup').click();
  await expect(page.getByRole('button', { name: /^Kształt/ })).toContainText('250 × 350 mm');
  expect((await serwer.lista())).toHaveLength(1);
});

test('stopa ze stropu: siły spod słupa, własny grunt i wymiary, a po powrocie jeden krok cofania', async ({ page, serwer, isMobile }) => {
  await drogaSily(page);
  await expect(wiersz(page, 'Stopa')).toContainText('98%');
  await wiersz(page, 'Słup').click();
  await page.getByRole('button', { name: 'Policz stopę' }).click();
  await expect(odpowiedz(page)).toHaveText('Stopa spełnia warunki');
  // Siła na rysunku jest ze stropu, więc nie da się jej chwycić.
  await expect(page.getByRole('img', { name: /^Siła 1.35\d,\d kN/ })).toBeVisible();
  await expect(page.locator('[data-uchwyt="sila"]')).toHaveCount(0);
  await page.getByRole('button', { name: /^Kształt/ }).click();
  await expect(page.getByText('Ława', { exact: true })).toHaveCount(0);
  await wpisz(page.getByRole('textbox', { name: /^Szerokość B/ }), '2');
  await expect(odpowiedz(page)).toHaveText('Grunt nie wytrzyma nacisku');
  await page.getByRole('button', { name: /^Kształt/ }).click();
  await page.getByRole('button', { name: /^Grunt \d/ }).click();
  await wpisz(page.getByRole('textbox', { name: /^Opór gruntu/ }), '320');
  await page.keyboard.press('Escape');
  await expect(odpowiedz(page)).not.toHaveText('Grunt nie wytrzyma nacisku');
  await wrocDoStropu(page);
  await expect(wiersz(page, 'Stopa').getByLabel(/^(policzony|przekroczony)$/)).toBeVisible();
  const zapisana = stopaStropu(await zapisany(page, serwer));
  expect([zapisana.B, zapisana.L, zapisana.ustawienia]).toEqual([2, 2.4, { grunt: { rodzaj: 'opor', q: 320, wartosc: 'obliczeniowy', tarcie: 20 } }]);
  expect((await serwer.lista()).map((p) => p.nazwa)).toEqual(['Strop hali']);
  if (isMobile) return;
  await page.keyboard.press('ControlOrMeta+z');
  await expect(wiersz(page, 'Stopa')).toContainText('98%');
  await expect.poll(async () => stopaStropu(await zapisany(page, serwer)).B).toBe(2.4);
});

/** Tak wygląda strop zapisany, zanim słup i stopa dostały pręty. */
const bezPretowNaDole = (t: Teczka): Teczka => ({
  ...t, elementy: t.elementy.map((e) => {
    if (e.rodzaj === 'slup') { const { zbrojenie: _, ...slup } = e.slup; return { ...e, slup }; }
    if (e.rodzaj === 'stopa') { const { zbrojenie: _, ...stopa } = e.stopa; return { ...e, stopa: { ...stopa, B: 2, L: 2 } }; }
    return e;
  }),
});

test('strop bez prętów w słupie i stopie czeka na nie, a dobór idzie od płyty po stopę', async ({ page, serwer }) => {
  await page.goto('/');
  await zMenu(page, 'Projekty');
  await page.locator('input[type="file"]').setInputFiles({ name: 'strop.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bezPretowNaDole(stropHali()))) });
  await expect(odpowiedz(page)).toHaveText('Słup i stopa nie mają jeszcze prętów');
  for (const nazwa of ['Słup', 'Stopa']) await expect(wiersz(page, nazwa)).toContainText('dobierz pręty');
  await expect(page.locator('[role="dialog"], [role="menu"]')).toHaveCount(0);
  // Same pręty nie ruszają wymiarów, więc od razu widać, że grunt nie uniesie stopy 2 × 2 m.
  await page.getByRole('button', { name: 'Same pręty' }).click();
  await expect(odpowiedz(page)).toHaveText('Grunt nie wytrzyma nacisku', { timeout: 20_000 });
  await expect(wiersz(page, 'Słup').getByLabel('policzony')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Otwórz: stopa' })).toBeVisible();
  expect(stopaStropu(await zapisany(page, serwer))).toMatchObject({ B: 2, L: 2, wysokosc: 0.5 });
  await page.getByRole('button', { name: 'Dobierz', exact: true }).click();
  await expect(odpowiedz(page)).toHaveText('Cały strop spełnia warunki', { timeout: 20_000 });
  await expect(page.getByText('Nowe wymiary: stopa.')).toBeVisible();
  await page.getByRole('button', { name: /^Przekazywanie sił/ }).click();
  await expect(page.getByText(/^Słup dostaje z pasma o \d\d% mniej niż z reakcji belki ciągłej\.$/)).toBeVisible();
  // Każdy dobór to jeden krok.
  const cofnij = page.getByRole('button', { name: /^Cofnij/ });
  await cofnij.click();
  await expect(odpowiedz(page)).toHaveText('Grunt nie wytrzyma nacisku');
  await cofnij.click();
  await expect(odpowiedz(page)).toHaveText('Słup i stopa nie mają jeszcze prętów');
});

test('żebro dochodzi do podciągu z boku: strzemiona je podnoszą, a rzadsze już nie', async ({ page }) => {
  await drogaSily(page);
  await wiersz(page, 'Podciąg').click();
  await expect(odpowiedz(page)).toHaveText(/^Podciąg \d wytrzyma/);
  await page.getByRole('region', { name: 'Odpowiedź' }).getByRole('heading').getByRole('button').click();
  await expect(page.getByRole('button', { name: /^Podwieszenie obciążenia od dołu/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await wrocDoStropu(page);
  // Te same pręty płyty leżą nad żebrem, więc trzymają też jego półkę.
  await wiersz(page, 'Żebro').click();
  await otworzWidok(page, 'Obliczenia');
  await expect(page.getByText('Zginanie płyty w poprzek belki nie jest tu doliczone')).toHaveCount(0);
});

test('płyta ma pręty „⌀8 co 190”, a rozstaw zmienia nośność i tabelę z zajęć', async ({ page, serwer }) => {
  await drogaSily(page);
  await wiersz(page, 'Płyta stropu').click();
  await expect(odpowiedz(page)).toHaveText(/^Płyta stropu wytrzyma/);
  const zbrojenie = page.getByRole('button', { name: /^Zbrojenie/ });
  await expect(zbrojenie).toContainText('⌀8 co 190');
  await zbrojenie.click();
  const suwak = page.getByRole('slider', { name: 'Pręty dolne, rozstaw, mm' });
  // Średnica, rozstaw i kosz stoją w jednym wierszu i żadne nie wychodzi za pasek.
  const prawa = async (l: ReturnType<Page['locator']>) => { const r = (await l.boundingBox())!; return r.x + r.width; };
  expect(await prawa(page.getByRole('button', { name: 'Usuń: pręty dolne' }))).toBeLessThanOrEqual((await prawa(suwak)) + 1);
  await suwak.fill('250');
  await expect(odpowiedz(page)).toHaveText(/^Płyta stropu (nie|wytrzyma, ale)/);
  await wpisz(page.getByRole('textbox', { name: 'Pręty dolne co, mm' }), '150');
  await expect(odpowiedz(page)).toHaveText(/^Płyta stropu wytrzyma, zapas/);
  await zbrojenie.click();
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('button', { name: /^Wymiarowanie/ }).click();
  await expect(page.getByRole('row', { name: /^Przęsło 1 / })).toContainText('⌀8 co 150');
  await expect.poll(async () => { const e = (await zapisany(page, serwer)).elementy[0]!; return e.rodzaj === 'plyta' ? e.plyta.zbrojenie.prety.map((g) => g.rozstaw) : []; }).toEqual([150, 190]);
});

test('strzałka reakcji przeciągnięta na słup opiera na nim podciąg', async ({ page, serwer, isMobile }) => {
  test.skip(isMobile, 'Na telefonie podporę wybiera się z listy.');
  await drogaSily(page);
  await page.getByRole('button', { name: 'Dodaj: Element' }).click();
  await page.getByRole('menuitem', { name: 'Słup' }).click();
  await expect(page.getByRole('region', { name: 'Słup B' })).toBeVisible();
  await page.waitForTimeout(500);
  const nowy = await rysunek(page).evaluate((el) => { const r = [...el.querySelectorAll('[data-chwyt="reakcja"] circle')].at(-1)!.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2 - 70] as const; });
  // Podciąg wystaje spod płyty, więc da się w niego trafić na jego końcu.
  const koniec = await naEkranie(page, { x: 0.2, y: 5.45, z: 6.625 });
  await page.mouse.click(...koniec);
  const podciag = page.getByRole('region', { name: /^Podciąg \d$/ });
  await expect(podciag).toBeVisible();
  await page.waitForTimeout(300);
  const strzalka = page.getByRole('img', { name: /^Reakcja A:.*bez podparcia/ }).locator('circle').last();
  const r = (await strzalka.boundingBox())!;
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(...nowy, { steps: 8 });
  await expect(rysunek(page).getByText('Słup B')).toBeVisible();
  await page.mouse.up();
  await expect(podciag.getByRole('combobox', { name: 'A, opiera się na' })).toHaveText('Słup B');
  await expect.poll(async () => (await zapisany(page, serwer)).polaczenia.filter((p) => p.do.element === 'slup-2').map((p) => [p.z.element, p.z.podpora])).toEqual([['podciag', 'A']]);
  await expect(wiersz(page, 'Słup B')).toContainText('dobierz pręty');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(podciag.getByRole('combobox', { name: 'A, opiera się na' })).toHaveText('Ściana');
});

test('strop zapisuje się sam, wraca po odświeżeniu i otwiera się z linku na drugim komputerze', async ({ page, serwer, drugieOkno, context, browserName }) => {
  await drogaSily(page);
  await page.getByRole('slider', { name: 'Grubość płyty, mm' }).press('ArrowUp');
  const strop = await zapisany(page, serwer);
  expect(strop.elementy[0]).toMatchObject({ plyta: { grubosc: 110 } });
  await page.reload();
  await expect(rysunek(page)).toHaveAttribute('aria-label', /^Strop w przestrzeni/);
  await expect(page.getByRole('slider', { name: 'Grubość płyty, mm' })).toHaveAttribute('aria-valuenow', '110');
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await zMenu(page, 'Skopiuj link do stropu');
  await expect(page.getByText(/^(Skopiowano link|Link jest w pasku adresu)$/)).toBeVisible();
  const link = browserName === 'chromium' ? await page.evaluate(() => navigator.clipboard.readText()) : page.url();
  if (!/#strop=/.test(link)) return;
  expect(link.length, 'link mieści się w wiadomości').toBeLessThan(4000);
  await drugieOkno.goto(link);
  await expect(drugieOkno.getByRole('slider', { name: 'Grubość płyty, mm' })).toHaveAttribute('aria-valuenow', '110');
  await expect(drugieOkno.getByRole('button', { name: 'Zapisz u siebie' })).toBeVisible();
});

test('palec: dotknięcie podłogi stawia siłę, palec ją przesuwa, a dwa palce przybliżają', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Tylko na ekranie dotykowym.');
  await nowyStrop(page);
  await widok(page, '3D').tap();
  await expect(rysunek(page).locator('[data-styk]')).toHaveCount(5);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  const cdp = await page.context().newCDPSession(page);
  const dotyk = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...punkty: readonly (readonly [number, number])[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: punkty.map(([x, y], id) => ({ x, y, id })) });
  await dotyk('touchStart', await naEkranie(page, { x: 5, y: 4.325, z: 9 }));
  await dotyk('touchEnd');
  const sila = page.getByRole('button', { name: /^Siła 1 kN na podłodze/ });
  await expect(sila).toBeVisible();
  await expect(rysunek(page).locator('[data-styk]')).toHaveCount(5);
  await page.waitForTimeout(350);
  const przed = await sila.getAttribute('aria-label');
  await przeciagnij(page, sila.locator('circle').last(), 40, 8);
  expect(await sila.getAttribute('aria-label')).not.toBe(przed);
  const skala = async () => (JSON.parse((await rysunek(page).getAttribute('data-kamera'))!) as { s: number }).s;
  const s = await skala();
  const r = (await rysunek(page).boundingBox())!;
  const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
  await dotyk('touchStart', [x - 30, y], [x + 30, y]);
  for (let i = 1; i <= 5; i++) await dotyk('touchMove', [x - 30 - 8 * i, y], [x + 30 + 8 * i, y]);
  await dotyk('touchEnd');
  expect(await skala()).toBeGreaterThan(1.5 * s);
  await page.getByRole('button', { name: 'Cały strop' }).tap();
  const male = await odczytaj(page.getByRole('button'), (l) => l.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => [(e.textContent || e.getAttribute('aria-label'))!.trim(), Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().height)] as const).filter(([, w, h]) => w < 44 || h < 44));
  expect(male).toEqual([]);
});
