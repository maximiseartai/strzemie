/** Konstrukcja z prętów od pierwszego uruchomienia: rysowanie, cofanie, rygiel jako belka, zapis i link. */
import type { Page } from '@playwright/test';
import type { Uklad } from '@strzemie/uklady';
import { odczytaj } from './lista.ts';
import { narzedzie, naEkranie, Reka, rysunek } from './rysownik.ts';
import { expect, KLATKA, menuBelki, odpowiedz, otworzWidok, test, ustoi, wpisz, zMenu, type Serwer } from './zaplecze.ts';

test.use({ pierwszyRaz: true });
const p = (x: number, y: number, z = 0) => ({ x, y, z });
const zapisany = async (page: Page, serwer: Serwer): Promise<Uklad> => {
  await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();
  return (await serwer.projekt()) as unknown as Uklad;
};
const tylkoMysza = () => test.beforeEach(({ isMobile }) => { test.skip(isMobile, 'Palec ma własny test.'); });

/** Rama z zadania: dwa słupy 4 m i rygiel 6 m na przegubach, 20 kN/m i siła 10 kN w bok. */
async function rama(page: Page): Promise<Reka> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Narysuj sam' }).click();
  await expect(rysunek(page)).toBeVisible();
  const r = new Reka(page);
  for (const q of [p(0, 0), p(0, 4), p(6, 4), p(6, 0)]) await r.kliknij(await naEkranie(page, q));
  await r.klawisz('Escape');
  await r.klawisz('u');
  for (const q of [p(0, 0), p(6, 0)]) await r.kliknij(await naEkranie(page, q));
  await r.klawisz('q');
  await r.kliknij(await naEkranie(page, p(2.4, 4)));
  await r.pisz('20');
  await r.klawisz('Enter');
  await r.klawisz('s');
  const [x, y] = await naEkranie(page, p(0, 4));
  await r.pociagnij([x, y], [x + 60, y + 4]);
  await r.klawisz('Escape');
  await r.klawisz('Escape');
  return r;
}

test.describe('mysz', () => {
  tylkoMysza();

  test('pierwszy raz program pyta, co policzyć, a belka i powrót są takie jak dotąd', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Co chcesz policzyć?' })).toBeVisible();
    // Kto odszedł bez wyboru, znowu widzi pytanie.
    await page.reload();
    await page.getByRole('button', { name: 'Belka', exact: true }).click();
    await expect(odpowiedz(page)).toHaveText(/^Belka wytrzyma, zapas \d+%$/);
    await expect(menuBelki(page)).toHaveText('Belka stropowa');
    await expect(page.getByRole('button', { name: 'Ile jeszcze uniesie' })).toBeVisible();
    await page.reload();
    await expect(odpowiedz(page)).toHaveText(/^Belka wytrzyma/);
    await zMenu(page, 'Nowa konstrukcja');
    await expect(page.getByRole('button', { name: 'Kratownica' })).toBeVisible();
  });

  test('w trakcie rysowania zdanie mówi, co dalej, a konstrukcja, która się nie trzyma, kołysze się i ma poprawkę', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Narysuj sam' }).click();
    await expect(odpowiedz(page)).toHaveText('Narysuj pierwszy pręt');
    const r = new Reka(page);
    for (const q of [p(0, 0), p(0, 4), p(6, 4), p(6, 0)]) await r.kliknij(await naEkranie(page, q));
    await r.klawisz('Escape');
    await expect(odpowiedz(page)).toHaveText('Dodaj podpory');
    await r.klawisz('u');
    await r.kliknij(await naEkranie(page, p(0, 0)));
    await expect(odpowiedz(page)).toHaveText('Konstrukcja się nie trzyma');
    await expect(page.getByText('Brakuje więzi: 1.')).toBeVisible();
    const obraz = async () => (await rysunek(page).locator('canvas').screenshot()).toString('base64');
    const pierwsza = await obraz();
    await expect.poll(async () => (await obraz()) !== pierwsza).toBe(true);
    await page.getByRole('button', { name: 'Zatrzymaj ruch' }).click();
    await page.getByRole('button', { name: 'Utwierdź A' }).click();
    await expect(odpowiedz(page)).toHaveText('Stoi. Dodaj obciążenie');
    await expect(page.getByText('Statycznie wyznaczalna.')).toBeVisible();
  });

  test('każdy krok da się cofnąć i ponowić, aż do pustej kartki', async ({ page, serwer }) => {
    await rama(page);
    await expect(odpowiedz(page)).toHaveText('Moment do 71,5 kNm w ryglu BC');
    const pelna = await zapisany(page, serwer);
    const stany: string[] = [];
    const cofnij = page.getByRole('button', { name: /^Cofnij/ });
    while (await cofnij.isEnabled()) {
      stany.push((await rysunek(page).getAttribute('aria-label'))!);
      await page.keyboard.press('ControlOrMeta+z');
    }
    // Trzy pręty, dwie podpory, obciążenie, jego wartość i siła: osiem kroków, każdy osobno.
    expect(stany.map((s) => s.match(/\d+/g)!.join())).toEqual(['3,2,2', '3,2,1', '3,2,1', '3,2,0', '3,1,0', '3,0,0', '2,0,0', '1,0,0']);
    await expect(odpowiedz(page)).toHaveText('Narysuj pierwszy pręt');
    for (let i = 0; i < stany.length; i++) await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(odpowiedz(page)).toHaveText('Moment do 71,5 kNm w ryglu BC');
    expect(await zapisany(page, serwer)).toEqual(pelna);
  });

  test('ciągnięty węzeł zmienia obraz, wykres i zdanie w tej samej klatce, a Esc w połowie niczego nie psuje', async ({ page }) => {
    await rama(page);
    await page.getByRole('banner').getByRole('button', { name: 'Widok', exact: true }).click();
    await page.getByRole('group', { name: 'Rysunek na konstrukcji' }).getByText('Moment zginający').click();
    await page.waitForTimeout(400);
    const [x, y] = await naEkranie(page, p(6, 4));
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 20, y, { steps: 3 });
    const { zmiany, czas } = await rysunek(page).evaluate((el, [px, py]) => {
      const stan = () => [el.querySelector('svg:not([data-siatka])')!.innerHTML, document.querySelector('[aria-label="Odpowiedź"] h1')!.textContent].join('\n');
      let [poprzedni, ile] = [stan(), 0];
      const start = performance.now();
      const razy = 12;
      for (let i = 1; i <= razy; i++) {
        el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: px + 20 + i * 45, clientY: py }));
        const teraz = stan();
        if (teraz !== poprzedni) ile++;
        poprzedni = teraz;
      }
      return { zmiany: ile, czas: (performance.now() - start) / razy };
    }, [x, y] as const);
    expect(zmiany, 'każdy krok siatki od razu widać').toBeGreaterThan(8);
    // Wspólna maszyna nie nadaje się do mierzenia milisekund, więc tam pilnujemy tylko rzędu wielkości.
    expect(czas, 'jeden ruch mieści się w klatce').toBeLessThan(KLATKA);
    await page.mouse.up();
    await page.keyboard.press('ControlOrMeta+z');
    await expect(odpowiedz(page)).toHaveText('Moment do 71,5 kNm w ryglu BC');
  });

  test('rygiel otwiera się jak belka z siłami z ramy, a zmiana przekroju wraca do ramy i cofa się jednym krokiem', async ({ page, serwer }) => {
    await rama(page);
    await page.getByRole('button', { name: 'Otwórz rygiel BC jak belkę' }).click();
    await expect(odpowiedz(page)).toHaveText(/^Rygiel BC wytrzyma, zapas \d+%$/);
    await expect(page.getByRole('button', { name: 'Zmień przykładowe zbrojenie' })).toBeVisible();
    await expect(page.getByText('smukłości rygla program jeszcze nie sprawdza')).toBeVisible();
    // Samo obejrzenie pręta niczego w ramie nie zmienia.
    expect((await zapisany(page, serwer)).elementy).toBeUndefined();
    await otworzWidok(page, 'Wykresy');
    await expect(page.getByRole('img', { name: /^Moment zginający/ })).toHaveAttribute('aria-label', /71,5/);
    await otworzWidok(page, '3D');
    await page.getByRole('button', { name: /^Kształt/ }).click();
    await wpisz(page.getByRole('textbox', { name: /^Wysokość/ }), '700');
    await expect.poll(async () => (await zapisany(page, serwer)).przekroje.map((s) => (s.rodzaj === 'ksztalt' ? s.ksztalt.h : 0))).toEqual([300, 700]);
    await page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: 'Konstrukcja' }).click();
    await expect(odpowiedz(page)).toHaveText('Moment do 82,1 kNm w ryglu BC');
    await expect(page.getByRole('region', { name: 'Rygiel BC' })).toContainText('Rygiel BC wytrzyma');
    await page.keyboard.press('ControlOrMeta+z');
    await expect(odpowiedz(page)).toHaveText('Moment do 71,5 kNm w ryglu BC');
  });

  test('przeciążony rygiel pęka jak belka, a rama mówi o tym czerwonym zdaniem', async ({ page }) => {
    await rama(page);
    await page.getByRole('button', { name: 'Otwórz rygiel BC jak belkę' }).click();
    await expect(odpowiedz(page)).toHaveText(/^Rygiel BC wytrzyma/);
    await page.getByRole('button', { name: /^Obciążenia/ }).click();
    await wpisz(page.getByRole('textbox', { name: 'Obciążenie, wartość, kN/m' }), '30');
    await expect(odpowiedz(page)).toHaveText('Rygiel BC nie spełnia normy, choć by nie pękł');
    await wpisz(page.getByRole('textbox', { name: 'Obciążenie, wartość, kN/m' }), '90');
    await expect(odpowiedz(page)).toHaveText('Rygiel BC pęknie. Gdzie?');
    await page.getByRole('button', { name: 'Pokaż od razu' }).click();
    await expect(odpowiedz(page)).toHaveText(/^Rygiel BC pęka/);
    await page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: 'Konstrukcja' }).click();
    await expect(odpowiedz(page)).toHaveText('Rygiel BC nie wytrzyma');
    await expect(rysunek(page)).toBeVisible();
  });

  test('zapis, plik i link niosą całą konstrukcję, także do drugiej przeglądarki', async ({ page, serwer, drugieOkno, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'Tylko Chromium oddaje testowi schowek.');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await rama(page);
    const wzor = await zapisany(page, serwer);
    await page.reload();
    await expect(odpowiedz(page)).toHaveText('Moment do 71,5 kNm w ryglu BC');
    await zMenu(page, 'Skopiuj link do konstrukcji');
    await expect(page.getByText('Skopiowano link')).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(link).toContain('#konstrukcja=');
    await drugieOkno.goto(link);
    await expect(odpowiedz(drugieOkno)).toHaveText('Moment do 71,5 kNm w ryglu BC');
    await drugieOkno.getByRole('button', { name: 'Zapisz u siebie' }).click();
    await expect.poll(async () => (await serwer.lista()).length).toBe(2);
    expect({ ...((await serwer.projekt()) as unknown as Uklad), nazwa: '' }).toEqual({ ...wzor, nazwa: '' });
    await zMenu(page, 'Nowa belka');
    await expect(odpowiedz(page)).toHaveText(/^Belka wytrzyma/);
    await zMenu(page, 'Projekty');
    await page.getByRole('dialog').getByRole('button', { name: /^Konstrukcja\s*(dzisiaj|otwarty)/ }).first().click();
    await expect(odpowiedz(page)).toHaveText('Moment do 71,5 kNm w ryglu BC');
  });

  test('wymiar zmieniony liczbą rozsuwa ramę, a Tab prowadzi do następnego', async ({ page, serwer }) => {
    await rama(page);
    const [x, y] = await naEkranie(page, p(3, 0));
    await page.mouse.click(x, y + 60);
    await page.keyboard.type('8');
    await page.keyboard.press('Enter');
    expect((await zapisany(page, serwer)).wezly.map((w) => [w.x, w.y])).toEqual([[0, 0], [0, 4], [8, 4], [8, 0]]);
    await expect(page.getByRole('group', { name: 'Narzędzia' })).toBeVisible();
  });
});

test.describe('trzy osie', () => {
  tylkoMysza();

  test('pióro idzie w trzech kierunkach bez przełączania płaszczyzny, a węzeł i siła trzymają się osi', async ({ page, serwer }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Narysuj sam' }).click();
    await expect(rysunek(page)).toBeVisible();
    await page.keyboard.press('0');
    await expect(page.getByText('Zacznij od rzutu na podłodze albo od słupa w górę.')).toBeVisible();
    await page.waitForTimeout(400);
    const r = new Reka(page);
    for (const q of [p(0, 0), p(0, 3), p(4, 3), p(4, 3, -3), p(4, 0, -3)]) {
      await r.kliknij(await naEkranie(page, q));
      await page.waitForTimeout(300);
    }
    await r.klawisz('Escape');
    expect((await zapisany(page, serwer)).wezly.map((w) => [w.x, w.y, w.z])).toEqual([[0, 0, 0], [0, 3, 0], [4, 3, 0], [4, 3, -3], [4, 0, -3]]);
    await r.klawisz('u');
    await page.getByRole('group', { name: 'Rodzaj podpory' }).getByRole('button', { name: 'Utwierdzenie', exact: true }).click();
    for (const q of [p(0, 0), p(4, 0, -3)]) await r.kliknij(await naEkranie(page, q));
    await r.klawisz('s');
    const [a, b] = [await naEkranie(page, p(4, 3)), await naEkranie(page, p(4, 3, -1))];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    await r.pociagnij(a, [a[0] + ((b[0] - a[0]) / d) * 60, a[1] + ((b[1] - a[1]) / d) * 60]);
    await expect(page.getByRole('group', { name: 'Kierunek' }).getByRole('button', { name: 'W głąb' })).toHaveAttribute('aria-pressed', 'true');
    await r.klawisz('Escape');
    await r.klawisz('Escape');
    // Węzeł złapany i pociągnięty w górę zostaje na swojej pionowej osi.
    const [g, h] = [await naEkranie(page, p(4, 3, -3)), await naEkranie(page, p(4, 4, -3))];
    await r.pociagnij(g, h);
    const u = await zapisany(page, serwer);
    expect(u.wezly.find((w) => w.id === 'D')).toMatchObject({ x: 4, y: 4, z: -3 });
    expect(u.obciazenia).toMatchObject([{ rodzaj: 'silaWezla', wezel: 'C', kat: -180 + 90 }]);
    await expect(odpowiedz(page)).toHaveText(/^Moment do/);
  });

  test('rama powielona w głąb staje się przestrzenna, a rygiel nadal otwiera się jak belka', async ({ page, serwer }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Rama', exact: true }).click();
    await page.getByRole('button', { name: 'Powiel w głąb' }).click();
    await expect(rysunek(page)).toHaveAttribute('aria-label', /prętów: 8, podpór: 4/);
    expect((await zapisany(page, serwer)).ruchy).toBeUndefined();
    await page.getByRole('button', { name: /^Otwórz rygiel/ }).click();
    await expect(odpowiedz(page)).toHaveText(/^Rygiel [A-Z]+ wytrzyma/);
    await page.keyboard.press('Escape');
    await expect(rysunek(page)).toBeVisible();
  });
});

test('kratownica ma ściskanie i rozciąganie kolorem i nie otwiera prętów jak belek', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Kratownica' }).click();
  await expect(odpowiedz(page)).toHaveText('Ściskanie do 120,0 kN w pręcie JK');
  await expect(page.getByText('Statycznie wyznaczalna.')).toBeVisible();
  await expect(page.getByRole('button', { name: /ściskanie .*rozciąganie/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /jak belkę/ })).toHaveCount(0);
});

test('palec: pociągnięcie rysuje pręt, drugi palec go przerywa, a cele mają 44 px', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Tylko na ekranie dotykowym.');
  await page.goto('/');
  await page.getByRole('button', { name: 'Narysuj sam' }).tap();
  await expect(rysunek(page)).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  const dotyk = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...punkty: readonly (readonly [number, number])[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: punkty.map(([x, y], id) => ({ x, y, id })) });
  const stuknij = async (x: number, y: number) => { await dotyk('touchStart', await naEkranie(page, p(x, y))); await dotyk('touchEnd'); };
  const [a, b] = [await naEkranie(page, p(1, 0)), await naEkranie(page, p(1, 3))];
  await dotyk('touchStart', a);
  for (let i = 1; i <= 6; i++) await dotyk('touchMove', [a[0] + ((b[0] - a[0]) * i) / 6, a[1] + ((b[1] - a[1]) * i) / 6]);
  await expect(rysunek(page).locator('[data-dymek]')).toHaveText('3 m');
  await dotyk('touchEnd');
  await expect(rysunek(page)).toHaveAttribute('aria-label', /prętów: 1/);
  // Pręt zaczęty jednym palcem znika, gdy drugi zaczyna przybliżać.
  await dotyk('touchStart', [120, 300]);
  await dotyk('touchMove', [150, 260]);
  await dotyk('touchStart', [150, 260], [260, 380]);
  for (let i = 1; i <= 5; i++) await dotyk('touchMove', [150 - 4 * i, 260 - 4 * i], [260 + 4 * i, 380 + 4 * i]);
  await dotyk('touchEnd');
  await expect(rysunek(page)).toHaveAttribute('aria-label', /prętów: 1/);
  await expect(page.getByText(/^Wskaż/)).toHaveCount(0);
  const gora = async () => (await rysunek(page).boundingBox())!.y;
  const przed = await gora();
  await stuknij(1, 3);
  await expect(page.getByText(/^Wskaż następny koniec/)).toBeVisible();
  // Zdanie nad rysunkiem się zmieniło, a rysunek stoi, więc palec trafia tam, gdzie celował.
  expect(await gora()).toBe(przed);
  // Drugie szybkie dotknięcie tego samego miejsca na ekranie kończy, choć obraz właśnie podjeżdża, bo konstrukcja przestała się mieścić.
  const dwaRazy = await naEkranie(page, p(3, 3));
  for (const przerwa of [150, 0]) {
    await dotyk('touchStart', dwaRazy);
    await dotyk('touchEnd');
    await page.waitForTimeout(przerwa);
  }
  await expect(rysunek(page)).toHaveAttribute('aria-label', /prętów: 2/);
  await narzedzie(page, 'Podpora').tap();
  await ustoi(page, () => rysunek(page).getAttribute('data-kamera'));
  await stuknij(1, 0);
  await expect(odpowiedz(page)).toHaveText('Konstrukcja się nie trzyma');
  const male = await odczytaj(page.getByRole('button'), (l) => l.filter((e) => (e as HTMLElement).offsetParent !== null).map((e) => [(e.textContent || e.getAttribute('aria-label'))!.trim(), Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().height)] as const).filter(([, w, h]) => w < 44 || h < 44));
  expect(male).toEqual([]);
});
