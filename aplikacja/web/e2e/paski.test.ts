/** Dwa paski po bokach: ciągnięcie za krawędź, zapadka, klawiatura, pamięć i ciasne okno. Belka ma zawsze co najmniej 480 px. */
import type { Locator, Page } from '@playwright/test';
import { dane, expect, odpowiedz, otworzSzczegoly, otworzWidok, test, zMenu } from './zaplecze.ts';

const lewy = (page: Page): Locator => page.locator('#lewy-pasek');
const prawy = (page: Page): Locator => page.locator('#prawy-pasek');
const krawedz = (page: Page, nazwa: 'Szerokość danych' | 'Szerokość szczegółów' | 'Wysokość szczegółów'): Locator => page.getByRole('separator', { name: nazwa });
const przycisk = (page: Page, nazwa: string | RegExp): Locator => page.getByRole('banner').getByRole('button', { name: nazwa });

const maSzerokosc = (pasek: Locator, px: number) => expect.poll(async () => Math.round((await pasek.boundingBox())?.width ?? 0)).toBe(px);
/** Pasek wjechał na swoje miejsce: jego krawędź stoi tam, gdzie kończy się okno. */
const wszedl = (pasek: Locator, x: number) => expect.poll(async () => Math.round((await pasek.boundingBox())?.x ?? -1)).toBe(x);

/** Chwyta krawędź w połowie wysokości i wiezie ją przez kolejne miejsca, bez puszczania. */
async function chwyc(page: Page, k: Locator) {
  const r = (await k.boundingBox())!;
  const start = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  return {
    wiez: (dx: number, dy = 0) => page.mouse.move(start.x + dx, start.y + dy, { steps: 5 }),
    pusc: () => page.mouse.up(),
  };
}
async function ciagnij(page: Page, k: Locator, dx: number, dy = 0): Promise<void> {
  const reka = await chwyc(page, k);
  await reka.wiez(dx, dy);
  await reka.pusc();
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('slider', { name: 'Miejsce przekroju' })).toBeVisible();
});

test.describe('komputer', () => {
  test.skip(({ viewport }) => viewport!.width < 768, 'Na telefonie krawędzi się nie ciągnie.');

  test('krawędź idzie za myszą, trzyma minimum i maksimum, a poniżej połowy minimum pasek znika i wraca w tym samym ruchu', async ({ page }) => {
    const k = krawedz(page, 'Szerokość danych');
    await maSzerokosc(lewy(page), 320);
    await ciagnij(page, k, 80);
    await maSzerokosc(lewy(page), 400);
    await expect(k).toHaveAttribute('aria-valuenow', '400');
    await ciagnij(page, k, 400);
    await maSzerokosc(lewy(page), 480);
    await k.dblclick();
    await maSzerokosc(lewy(page), 320);

    const reka = await chwyc(page, k);
    await reka.wiez(-140);
    await maSzerokosc(lewy(page), 280);
    await expect(lewy(page)).toBeVisible();
    await reka.wiez(-200);
    await expect(lewy(page)).toBeHidden();
    await reka.wiez(-100);
    await expect(lewy(page)).toBeVisible();
    await maSzerokosc(lewy(page), 280);
    await reka.wiez(40);
    await maSzerokosc(lewy(page), 360);
    await reka.wiez(-300);
    await reka.pusc();
    await expect(lewy(page)).toBeHidden();
    // Wraca do szerokości sprzed ciągnięcia, a nie do minimum, przez które przeszedł.
    await przycisk(page, 'Pokaż dane').click();
    await maSzerokosc(lewy(page), 320);
  });

  test('prawy pasek: przycisk mówi, co zrobi, krawędź i zapadka działają tak samo, a po powrocie jest ta sama zakładka', async ({ page }) => {
    await expect(prawy(page)).toBeHidden();
    await przycisk(page, /^Widok$/).click();
    await expect(page.getByRole('tab', { name: 'Widok', selected: true })).toBeVisible();
    await wszedl(prawy(page), 1080);
    const k = krawedz(page, 'Szerokość szczegółów');
    await ciagnij(page, k, -100);
    await maSzerokosc(prawy(page), 460);
    await page.getByRole('tab', { name: 'Norma' }).click();
    const reka = await chwyc(page, k);
    await reka.wiez(320);
    await expect(prawy(page)).toBeHidden();
    await expect(przycisk(page, /^Widok$/)).toBeVisible();
    await reka.wiez(60);
    await reka.pusc();
    await expect(page.getByRole('tab', { name: 'Norma', selected: true })).toBeVisible();
    await maSzerokosc(prawy(page), 400);
    await k.dblclick();
    await maSzerokosc(prawy(page), 360);
    await przycisk(page, /^Schowaj$/).click();
    await expect(prawy(page)).toBeHidden();
  });

  test('z klawiatury: strzałki, Shift, Home, End i Enter, który oddaje fokus przyciskowi', async ({ page }) => {
    const l = krawedz(page, 'Szerokość danych');
    await l.press('ArrowRight');
    await maSzerokosc(lewy(page), 336);
    await l.press('Shift+ArrowRight');
    await maSzerokosc(lewy(page), 400);
    await l.press('End');
    await maSzerokosc(lewy(page), 480);
    await l.press('Home');
    await maSzerokosc(lewy(page), 280);
    await expect(l).toHaveAttribute('aria-valuemin', '280');
    await l.press('Enter');
    await expect(lewy(page)).toBeHidden();
    await expect(przycisk(page, 'Pokaż dane')).toBeFocused();
    await page.keyboard.press('Enter');
    await maSzerokosc(lewy(page), 280);

    await page.keyboard.press('BracketRight');
    const p = krawedz(page, 'Szerokość szczegółów');
    await maSzerokosc(prawy(page), 360);
    await p.press('ArrowLeft');
    await maSzerokosc(prawy(page), 376);
    await p.press('Enter');
    await expect(prawy(page)).toBeHidden();
    await expect(przycisk(page, /^Widok$/)).toBeFocused();
  });

  test('skróty chowają paski i zmieniają widoki, a klawisz grupy przywraca schowane dane', async ({ page }) => {
    await page.keyboard.press('BracketLeft');
    await expect(lewy(page)).toBeHidden();
    // Najważniejsza rzecz w programie nie znika razem z paskiem.
    await expect(przycisk(page, 'Wytrzyma, zapas 37%')).toBeVisible();
    await page.keyboard.press('d');
    await expect(dane(page).getByRole('textbox', { name: /^Długość/ })).toBeFocused();
    await page.keyboard.press('Escape');
    await page.keyboard.press('BracketRight');
    await page.getByRole('tab', { name: 'Przekrój' }).click();
    await page.keyboard.press('ControlOrMeta+Backslash');
    await expect(lewy(page)).toBeHidden();
    await expect(prawy(page)).toBeHidden();
    await page.keyboard.press('ControlOrMeta+Backslash');
    await expect(lewy(page)).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Przekrój', selected: true })).toBeVisible();
    for (const [klawisz, nazwa] of [['Alt+Digit2', 'Wykresy'], ['Alt+Digit4', 'Obliczenia'], ['Alt+Digit1', '3D']] as const) {
      await page.keyboard.press(klawisz);
      await expect(page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: nazwa, exact: true })).toHaveAttribute('aria-current', 'page');
    }
    await page.keyboard.press('Escape');
    await expect(prawy(page)).toBeHidden();
  });

  test('szerokość i schowany pasek są pamiętane, a prawy po otwarciu programu zawsze czeka zamknięty', async ({ page }) => {
    await ciagnij(page, krawedz(page, 'Szerokość danych'), 64);
    await page.keyboard.press('BracketRight');
    await wszedl(prawy(page), 1080);
    await ciagnij(page, krawedz(page, 'Szerokość szczegółów'), -40);
    await page.keyboard.press('BracketLeft');
    await expect(lewy(page)).toBeHidden();
    await page.reload();
    await expect(przycisk(page, 'Pokaż dane')).toBeVisible();
    await expect(lewy(page)).toBeHidden();
    await expect(prawy(page)).toBeHidden();
    await page.keyboard.press('BracketLeft');
    await page.keyboard.press('BracketRight');
    await maSzerokosc(lewy(page), 384);
    await maSzerokosc(prawy(page), 400);
  });

  for (const [opis, zapis] of [['uszkodzony tekst', '{"lewy": 20'], ['zły typ', '{"lewy":"szeroki","prawy":null,"dol":[],"lewySchowany":"tak"}'], ['liczby spoza zakresu', '{"lewy":-5,"prawy":1e9}'], ['inna rzecz', '7']] as const) {
    test(`zapis w pamięci przeglądarki nie psuje ekranu: ${opis}`, async ({ page }) => {
      await page.evaluate((z) => localStorage.setItem('strzemie-paski', z), zapis);
      await page.reload();
      await expect(odpowiedz(page)).toBeVisible();
      const szerokosc = Math.round((await lewy(page).boundingBox())!.width);
      expect([280, 320]).toContain(szerokosc);
      await page.keyboard.press('BracketRight');
      const p = Math.round((await prawy(page).boundingBox())!.width);
      expect([360, 560]).toContain(p);
    });
  }

  test('bez dostępu do pamięci przeglądarki paski działają, tylko niczego nie pamiętają', async ({ browser, serwer }) => {
    const okno = await browser.newContext({ baseURL: serwer.adres, viewport: { width: 1440, height: 900 } });
    await okno.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Odmowa', 'SecurityError'); } }));
    const strona = await okno.newPage();
    const bledy: string[] = [];
    strona.on('pageerror', (e) => bledy.push(String(e)));
    await strona.goto('/');
    await expect(odpowiedz(strona)).toBeVisible();
    await ciagnij(strona, krawedz(strona, 'Szerokość danych'), 80);
    await maSzerokosc(lewy(strona), 400);
    expect(bledy.filter((b) => b.includes('Odmowa'))).toEqual([]);
    await okno.close();
  });

  test('w ciasnym oknie belka ma co najmniej 480 px, a po jego poszerzeniu wybrane szerokości wracają', async ({ page }) => {
    await ciagnij(page, krawedz(page, 'Szerokość danych'), 100);
    await page.keyboard.press('BracketRight');
    await wszedl(prawy(page), 1080);
    await ciagnij(page, krawedz(page, 'Szerokość szczegółów'), -100);
    await maSzerokosc(prawy(page), 460);
    await page.setViewportSize({ width: 1200, height: 800 });
    // Najpierw ustępuje prawy, do swojego minimum, potem lewy.
    await maSzerokosc(prawy(page), 320);
    await maSzerokosc(lewy(page), 400);
    await page.setViewportSize({ width: 1100, height: 800 });
    await maSzerokosc(prawy(page), 320);
    await maSzerokosc(lewy(page), 300);
    await expect(krawedz(page, 'Szerokość danych')).toHaveAttribute('aria-valuemax', '300');
    await page.setViewportSize({ width: 1440, height: 900 });
    await maSzerokosc(lewy(page), 420);
    await maSzerokosc(prawy(page), 460);
  });

  test('w średnim oknie szczegóły leżą pod belką, a ich krawędź jest pozioma', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 1000 });
    await otworzSzczegoly(page, 'Przekrój');
    const k = krawedz(page, 'Wysokość szczegółów');
    await expect(k).toHaveAttribute('aria-orientation', 'horizontal');
    const wysokosc = (px: number) => expect.poll(async () => Math.round((await prawy(page).boundingBox())?.height ?? 0)).toBe(px);
    await wysokosc(320);
    await expect.poll(async () => { const r = (await prawy(page).boundingBox())!; return Math.round(r.y + r.height); }).toBe(1000);
    // Leżą obok danych, a nie na nich.
    expect(Math.round((await prawy(page).boundingBox())!.x)).toBe(320);
    await ciagnij(page, k, 0, -100);
    await wysokosc(420);
    await k.press('End');
    await wysokosc(600);
    await k.press('Home');
    await wysokosc(200);
    await ciagnij(page, k, 0, 150);
    await expect(prawy(page)).toBeHidden();
  });

  test('strona z menu ma te same paski: pytanie z lewej chowa się tym samym przyciskiem', async ({ page }) => {
    await page.getByRole('button', { name: 'Ile jeszcze uniesie' }).click();
    await expect(odpowiedz(page)).toHaveText(/^Uniesie jeszcze/);
    await ciagnij(page, krawedz(page, 'Szerokość danych'), 60);
    await maSzerokosc(lewy(page), 380);
    await przycisk(page, 'Schowaj dane').click();
    await expect(lewy(page)).toBeHidden();
    await expect(page.getByRole('slider', { name: 'Słup na belce, położenie' })).toBeVisible();
  });
});

test('zakładka „Widok”: legenda ją otwiera, kolor zmienia belkę, a kierunek wraca do bryły z innego widoku', async ({ page }) => {
  await page.getByRole('button', { name: /^Wytężenie/ }).click();
  const widok = page.getByRole('tabpanel', { name: 'Widok' });
  await widok.getByText('Rysy').click();
  await expect(widok.getByRole('radio', { name: 'Rysy' })).toBeChecked();
  await expect(page.getByRole('button', { name: /^Rysy/ })).toBeVisible();
  await widok.getByText('Moment').click();
  await expect(widok.getByRole('checkbox', { name: 'Moment' })).toBeChecked();
  const uchwyt = page.getByRole('slider', { name: 'Miejsce przekroju' });
  const zUkosa = (await uchwyt.boundingBox())!;
  await otworzWidok(page, 'Wykresy');
  await widok.getByRole('button', { name: 'Z góry' }).click();
  await expect(page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: '3D' })).toHaveAttribute('aria-current', 'page');
  await expect(uchwyt).toBeVisible();
  await expect.poll(async () => { const r = (await uchwyt.boundingBox())!; return Math.hypot(r.x - zUkosa.x, r.y - zUkosa.y); }).toBeGreaterThan(8);
});

test('„Patrz” zaznacza stronę, z której widać belkę, a obrót ręką zdejmuje zaznaczenie', async ({ page }) => {
  await otworzSzczegoly(page, 'Widok');
  const kierunek = (nazwa: string) => page.getByRole('group', { name: 'Patrz' }).getByRole('button', { name: nazwa });
  await expect(kierunek('Z ukosa')).toHaveAttribute('aria-pressed', 'true');
  await kierunek('Z boku').click();
  await expect(kierunek('Z boku')).toHaveAttribute('aria-pressed', 'true');
  await expect(kierunek('Z ukosa')).toHaveAttribute('aria-pressed', 'false');
  // Przybliżenie nie zmienia strony, a obrót tak. Strzałka obraca tak samo jak ręka.
  const bryla = page.getByRole('group', { name: 'Belka w trzech wymiarach' });
  await bryla.press('+');
  await expect(kierunek('Z boku')).toHaveAttribute('aria-pressed', 'true');
  await bryla.press('ArrowLeft');
  await expect(page.getByRole('group', { name: 'Patrz' }).locator('[aria-pressed="true"]')).toHaveCount(0);
});

test('strona z menu ma nazwę i powrót do widoku, z którego ktoś przyszedł', async ({ page }) => {
  await otworzWidok(page, 'Wykresy');
  for (const wroc of [() => page.getByRole('button', { name: /^Wróć do belki/ }).click(), () => page.keyboard.press('Escape')]) {
    await zMenu(page, 'Dokładność programu');
    await expect(lewy(page).locator('[aria-current="page"]')).toHaveText('Dokładność programu');
    // Esc w zamykającym się menu należy jeszcze do menu.
    await expect(page.getByRole('menu')).toHaveCount(0);
    await wroc();
    await expect(page.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: 'Wykresy' })).toHaveAttribute('aria-current', 'page');
  }
});

test('zanim powstanie bryła, w jej miejscu stoi rysunek tej samej belki', async ({ page }) => {
  let puscBryle = () => {};
  const czeka = new Promise<void>((r) => { puscBryle = r; });
  await page.route('**/assets/Bryla-*.js', async (r) => { await czeka; await r.continue(); });
  await page.reload();
  const szkic = page.getByRole('main').getByRole('img', { name: 'Schemat belki: Belka stropowa' });
  await expect(szkic).toBeVisible();
  puscBryle();
  await expect(page.getByRole('slider', { name: 'Miejsce przekroju' })).toBeVisible();
  await expect(szkic).toHaveCount(0);
});

test.describe('telefon', () => {
  test.skip(({ viewport }) => viewport!.width >= 768, 'Tylko układ telefonu.');

  test('pod belką jest jedno miejsce: dane, grupa albo szczegóły, a krawędzi nie ma', async ({ page }) => {
    await expect(page.getByRole('separator', { name: /szczegółów|danych/ })).toHaveCount(0);
    await expect(dane(page)).toBeVisible();
    await przycisk(page, /^Widok$/).click();
    await expect(prawy(page)).toBeVisible();
    await expect(dane(page)).toBeHidden();
    await expect(page.getByRole('button', { name: 'Ile jeszcze uniesie' })).toBeHidden();
    await przycisk(page, /^Schowaj$/).click();
    await expect(dane(page)).toBeVisible();
    await dane(page).getByRole('button', { name: /^Zbrojenie/ }).click();
    await expect(dane(page).getByRole('button', { name: /^Materiały/ })).toBeHidden();
    await przycisk(page, /^Widok$/).click();
    await expect(dane(page)).toBeHidden();
  });

  test('ze strony z menu „Widok” wraca do belki, a każdy przycisk da się trafić palcem', async ({ page }) => {
    await page.getByRole('button', { name: 'Ile jeszcze uniesie' }).click();
    await expect(odpowiedz(page)).toHaveText(/^Uniesie jeszcze/);
    await przycisk(page, /^Widok$/).click();
    await expect(page.getByRole('tab', { name: 'Widok', selected: true })).toBeVisible();
    await expect(page.getByRole('slider', { name: 'Miejsce przekroju' })).toBeVisible();
    const male = await page.evaluate(() => [...document.querySelectorAll('button, [role="tab"], label')].flatMap((e) => {
      const r = e.getBoundingClientRect();
      const pole = getComputedStyle(e, '::before');
      const wysokosc = r.height + (pole.position === 'absolute' ? -2 * Number.parseFloat(pole.top) || 0 : 0);
      return r.height > 0 && wysokosc < 43.5 ? [`${e.textContent} ${wysokosc}`] : [];
    }));
    expect(male).toEqual([]);
  });
});
