/** Ściana i płyta na dwóch prawdziwych zadaniach: belka-ściana z ECP 6.8 i płyta krzyżowo zbrojona z research/22c, zadanie 15. */
import type { Page } from '@playwright/test';
import type { Plyta, Powierzchnia, Tarcza } from '@strzemie/powierzchnie';
import { odczytaj, teksty } from './lista.ts';
import { expect, menuBelki, odpowiedz, otworzWidok, przeciagnij, test, wpisz, zMenu, type Serwer } from './zaplecze.ts';

test.use({ pierwszyRaz: true });
type Px = [number, number];
interface Kamera { az: number; el: number; s: number; srodek: { x: number; y: number; z: number }; cx: number; cy: number }

const rysunek = (page: Page) => page.getByRole('group', { name: /^Rysunek (ściany|płyty)/ });
const przycisk = (page: Page, nazwa: string | RegExp) => page.getByRole('button', { name: nazwa, exact: true });
const zapisana = async <P extends Powierzchnia>(page: Page, serwer: Serwer): Promise<P> => {
  await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();
  return (await serwer.projekt()) as unknown as P;
};
/** Gdzie na ekranie jest punkt ściany albo płyty, z tej samej kamery, którą widać. */
async function naEkranie(page: Page, x: number, y: number, plyta = false): Promise<Px> {
  const [k, r] = await rysunek(page).evaluate((el) => [JSON.parse(el.getAttribute('data-kamera')!), el.getBoundingClientRect().toJSON()] as [Kamera, { x: number; y: number }]);
  const [sa, ca, se, ce] = [Math.sin(k.az), Math.cos(k.az), Math.sin(k.el), Math.cos(k.el)];
  const [dx, dy, dz] = plyta ? [x - k.srodek.x, -k.srodek.y, -y - k.srodek.z] : [x - k.srodek.x, y - k.srodek.y, -k.srodek.z];
  return [r.x + k.cx + k.s * (ca * dx - sa * dz), r.y + k.cy - k.s * (-sa * se * dx + ce * dy - ca * se * dz)];
}
async function otworz(page: Page, karta: 'Ściana' | 'Płyta'): Promise<void> {
  await page.goto('/');
  await przycisk(page, karta).click();
  await expect(rysunek(page)).toBeVisible();
  await expect(odpowiedz(page)).toHaveText(karta === 'Ściana' ? 'Jedna nitka niesie 81\u202fkN' : 'Płyta ugina się o 4,9\u202fmm');
}
/** Na ekranie startowym też jest przycisk „Ściana”, więc czekamy, aż ten ekran zniknie. */
async function pustaKartka(page: Page): Promise<void> {
  await przycisk(page, 'Narysuj sam').click();
  await expect(przycisk(page, 'Narysuj sam')).toHaveCount(0);
}
const wPodporach = (page: Page) => teksty(page.locator('[data-nitek]'));
/** Reakcje i nitki, takie jak stoją pod podporami. */
const PO_DZIESIEC = ['810,0\u202fkN10 nitek', '810,0\u202fkN10 nitek'];
const okno = (p: Powierzchnia) => { const [o] = p.otwory; return o?.ksztalt === 'wielokat' ? o.naroza.map((v) => [v.x, v.y]) : []; };
const tylkoMysza = () => test.beforeEach(({ isMobile }) => { test.skip(isMobile, 'Palec ma własny test.'); });

test.describe('ściana', () => {
  tylkoMysza();

  test('nitki policzone w podporze dają jej reakcję, a przesunięte okno je rozsuwa, bez zmiany sumy', async ({ page, serwer }) => {
    await otworz(page, 'Ściana');
    await expect(page.locator('[data-nitki] path')).toHaveCount(20);
    await expect.poll(async () => await wPodporach(page)).toEqual(PO_DZIESIEC);
    const przed = await odczytaj(page.locator('[data-nitki] path'), (l) => l.map((e) => e.getAttribute('d')));
    const [a, b] = [await naEkranie(page, 2.7, 1.5), await naEkranie(page, 2, 1.3)];
    await page.mouse.move(...a);
    await page.mouse.down();
    await page.mouse.move(...b, { steps: 8 });
    // Wynik przychodzi, zanim ktoś puści okno.
    await expect.poll(async () => { const po = await odczytaj(page.locator('[data-nitki] path'), (l) => l.map((e) => e.getAttribute('d'))); return po.filter((d, i) => d !== przed[i]).length; }).toBeGreaterThan(10);
    await page.mouse.up();
    await expect.poll(async () => await wPodporach(page)).toEqual(PO_DZIESIEC);
    const p = await zapisana<Tarcza>(page, serwer);
    expect(okno(p)[0]![0]).toBeCloseTo(1.3, 1);
    expect(okno(p)[0]![1]).toBeCloseTo(0.8, 1);
    // Całe przeciągnięcie to jedno cofnięcie.
    await page.keyboard.press('ControlOrMeta+z');
    await expect.poll(async () => okno(await zapisana<Tarcza>(page, serwer))[0]).toEqual([2, 1]);
    await expect(page.getByRole('button', { name: /^Cofnij/ })).toBeDisabled();
  });

  test('okno idzie za ręką w tej samej klatce, także wtedy, gdy wynik jeszcze się liczy', async ({ page }) => {
    await otworz(page, 'Ściana');
    const [x, y] = await naEkranie(page, 2.7, 1.5);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 12, y);
    const { zmiany, czas } = await rysunek(page).evaluate((el, [px, py]) => {
      const stan = () => el.querySelector('[data-otwor]')!.getAttribute('d')!;
      let [poprzedni, ile] = [stan(), 0];
      const start = performance.now();
      const razy = 20;
      for (let i = 1; i <= razy; i++) {
        el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: px + 12 + i * 9, clientY: py }));
        const teraz = stan();
        if (teraz !== poprzedni) ile++;
        poprzedni = teraz;
      }
      return { zmiany: ile, czas: (performance.now() - start) / razy };
    }, [x, y] as const);
    await page.mouse.up();
    expect(zmiany).toBe(20);
    // Wspólna maszyna nie nadaje się do mierzenia milisekund, więc tam pilnujemy tylko rzędu wielkości.
    expect(czas, 'jeden ruch mieści się w klatce').toBeLessThan(process.env.CI ? 100 : 16);
  });

  test('kratownica z ECP 6.8: wieszaki po 405 kN, ciągnięty węzeł zmienia kilogramy, a podpowiedź da się przywrócić', async ({ page, serwer }) => {
    await otworz(page, 'Ściana');
    await przycisk(page, 'Kratownica').click();
    await expect(odpowiedz(page)).toHaveText('Ściągi ważą 78\u202fkg');
    const sily = () => odczytaj(page.locator('[data-pret]'), (l) => l.map((e) => Number(e.getAttribute('data-sila'))));
    expect((await sily()).filter((n) => n === 405)).toHaveLength(2);
    // Kto tylko patrzy, niczego nie zmienia w dokumencie.
    await expect(page.getByText('Zapisano', { exact: true })).toHaveCount(0);
    const gorny = page.locator('[data-wezel]').filter({ has: page.locator('circle') });
    const srodki = await odczytaj(gorny, (l) => l.map((e) => { const r = e.querySelector('circle')!.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] as [number, number]; }));
    const [x, y] = srodki.toSorted((a, b) => a[1] - b[1] || a[0] - b[0])[0]!;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, (await naEkranie(page, 1.5, 2.25))[1], { steps: 5 });
    await page.mouse.up();
    // Siły w pasie rosną, a wieszaki są krótsze, więc razem jest niewiele ciężej: 4657/z + 810·z przy z = 2,09 zamiast 2,47 m.
    await expect(odpowiedz(page)).toHaveText('Ściągi ważą 79\u202fkg');
    await expect(page.getByText(/^1\u202fkg więcej niż podpowiedź\./)).toBeVisible();
    expect((await zapisana<Tarcza>(page, serwer)).kratownica?.prety).toHaveLength(8);
    // Sam jeden węzeł, z Alt, psuje równowagę. Przekątną zasłania okno, więc zostaje podpowiedź od nowa.
    const [u, v] = (await odczytaj(page.locator('[data-wezel] circle'), (l) => l.map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] as [number, number]; }))).toSorted((a, b) => a[1] - b[1] || a[0] - b[0])[0]!;
    await page.mouse.move(u, v);
    await page.keyboard.down('Alt');
    await page.mouse.down();
    await page.mouse.move(u, v - 40, { steps: 4 });
    await page.mouse.up();
    await page.keyboard.up('Alt');
    await expect(odpowiedz(page)).toHaveText('Kratownica nie jest w równowadze');
    await przycisk(page, 'Podpowiedz od nowa').click();
    await expect(odpowiedz(page)).toHaveText('Ściągi ważą 78\u202fkg');
    await otworzWidok(page, 'Obliczenia');
    await expect(page.getByRole('heading', { name: 'Ściana jako kratownica' })).toBeVisible();
    // Zbrojenie wieszaka ze źródła: 1035 mm².
    await expect(page.getByText('1\u202f035\u202fmm²')).toBeVisible();
  });

  test('od pustej kartki: obrys z liczb, dwa słupy, obciążenie i drzwi', async ({ page, serwer }) => {
    await page.goto('/');
    await pustaKartka(page);
    await przycisk(page, 'Ściana').click();
    await expect(odpowiedz(page)).toHaveText('Narysuj ścianę');
    await page.mouse.click(...(await naEkranie(page, 0, 0)));
    await expect(page.getByText('Wskaż przeciwległy róg albo koniec krawędzi.')).toBeVisible();
    await page.keyboard.type('6 3');
    await page.keyboard.press('Enter');
    await expect(odpowiedz(page)).toHaveText('Dodaj podpory');
    await przycisk(page, 'Postaw na dwóch słupach').click();
    await expect(odpowiedz(page)).toHaveText('Stoi. Dodaj obciążenie');
    await przycisk(page, 'Obciąż górną krawędź').click();
    await expect(odpowiedz(page)).toHaveText('Jedna nitka niesie 30\u202fkN');
    await page.waitForTimeout(400);
    await page.keyboard.press('r');
    await page.mouse.move(...(await naEkranie(page, 2.5, -0.3)));
    await page.mouse.down();
    await page.mouse.move(...(await naEkranie(page, 3.5, 2)), { steps: 5 });
    await page.mouse.up();
    await expect(rysunek(page)).toHaveAttribute('aria-label', /naroży: 8, otworów: 0/);
    await expect(odpowiedz(page)).toHaveText('Jedna nitka niesie 30\u202fkN');
    const p = await zapisana<Tarcza>(page, serwer);
    expect(p.obrys.map((v) => [v.x, v.y])).toEqual([[0, 0], [2.5, 0], [2.5, 2], [3.5, 2], [3.5, 0], [6, 0], [6, 3], [0, 3]]);
  });

  test('obrys róg po rogu zamyka się na pierwszym, a okno wycina ten sam gest', async ({ page, serwer }) => {
    await page.goto('/');
    await pustaKartka(page);
    await przycisk(page, 'Ściana').click();
    await expect(odpowiedz(page)).toHaveText('Narysuj ścianę');
    for (const [x, y] of [[0, 0], [5, 0], [5, 2], [3, 2], [3, 3], [0, 3], [0, 0]] as const) await page.mouse.click(...(await naEkranie(page, x, y)));
    await expect(rysunek(page)).toHaveAttribute('aria-label', /naroży: 6/);
    await page.waitForTimeout(400);
    await page.keyboard.press('r');
    for (const [x, y] of [[1, 1], [2, 2]] as const) await page.mouse.click(...(await naEkranie(page, x, y)));
    await expect(rysunek(page)).toHaveAttribute('aria-label', /otworów: 1/);
    expect(okno(await zapisana<Tarcza>(page, serwer))).toEqual([[1, 1], [2, 1], [2, 2], [1, 2]]);
    // Wpisana liczba przesuwa okno dokładnie.
    await wpisz(page.getByRole('region', { name: 'Okno' }).getByRole('textbox', { name: 'Od lewej, m' }), '0,75');
    await expect.poll(async () => okno(await zapisana<Tarcza>(page, serwer))[0]).toEqual([0.75, 1]);
  });

  test('ściana na samych rolkach odjeżdża, a jeden przycisk ją zatrzymuje', async ({ page }) => {
    await otworz(page, 'Ściana');
    await page.mouse.click(...(await naEkranie(page, 0.2, -0.08)));
    await przycisk(page, 'Przesuwna').click();
    await expect(odpowiedz(page)).toHaveText('Ściana się nie trzyma');
    await expect(page.getByText('Ściana może odjechać w bok')).toBeVisible();
    await expect(page.locator('[data-nitek]')).toHaveCount(0);
    const obraz = async () => (await rysunek(page).locator('canvas').screenshot()).toString('base64');
    const pierwszy = await obraz();
    await expect.poll(async () => (await obraz()) !== pierwszy).toBe(true);
    await przycisk(page, 'Zablokuj w poziomie').click();
    await expect(odpowiedz(page)).toHaveText('Jedna nitka niesie 81\u202fkN');
  });

  test('kreska przez ścianę pokazuje naprężenie na całej wysokości i idzie za ręką', async ({ page }) => {
    await otworz(page, 'Ściana');
    await otworzWidok(page, 'Wykresy');
    await expect(page.getByText('Naprężenie w poprzek kreski, MPa')).toBeVisible();
    // Moment w środku z równowagi: 810·2,5 − 300·2,7²/2 = 931,5 kNm.
    const moment = page.locator('dl div').filter({ hasText: 'Moment' }).locator('dd');
    await expect(moment).toHaveText(/^93[01],\d\u202fkNm$/);
    const kreska = page.getByRole('slider', { name: 'Kreska' });
    await kreska.focus();
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(kreska).toHaveAttribute('aria-valuetext', /^1,70 m/);
    await expect(moment).toHaveText(/^78\d,\d\u202fkNm$/);
  });
});

test.describe('płyta', () => {
  tylkoMysza();

  test('zadanie 15: moment 0,0368·q·l², a naroża, których nic nie trzyma, naprawdę się unoszą', async ({ page, serwer }) => {
    await otworz(page, 'Płyta');
    await expect(page.getByText(/^3[23],\d\u202fkN$/).first()).toBeVisible();
    await przycisk(page, 'Tylko leżą').click();
    await expect(odpowiedz(page)).toHaveText('Płyta ugina się o 5,8\u202fmm');
    await expect(page.getByText(/^1,6\u202fmm w górę$/)).toBeAttached();
    expect((await zapisana<Plyta>(page, serwer)).podpory.every((v) => v.rodzaj !== 'slup' && v.tylkoDociska)).toBe(true);
    await przycisk(page, 'Naroża trzymane').click();
    await przycisk(page, 'Momenty').click();
    // 0,0368 · 10 · 36 = 13,2.
    await expect(odpowiedz(page)).toHaveText('Moment do 13,2\u202fkNm na metr');
    await przycisk(page, 'Pręty').click();
    await expect(page.locator('[data-prety="x: ⌀10 co 180"]')).toBeAttached();
    await expect(odpowiedz(page)).toHaveText('Dołem ⌀10 co 170\u202fmm');
    await otworzWidok(page, 'Obliczenia');
    await expect(page.getByRole('button', { name: /^Dołem wzdłuż x\s*⌀10 co 180/ })).toBeVisible();
  });

  test('siła w punkcie: trzy siatki dają trzy rosnące liczby, a na polu przestają rosnąć', async ({ page, serwer }) => {
    await otworz(page, 'Płyta');
    await page.keyboard.press('s');
    await page.mouse.click(...(await naEkranie(page, 3, 3, true)));
    const blok = page.getByRole('region', { name: 'Szczyt pod siłą' });
    await expect(blok.getByRole('heading')).toHaveText('Szczyt pod siłą nic nie znaczy');
    const liczby = async () => (await teksty(blok.locator('dd strong'), 3)).map((t) => Number(t.replace(',', '.')));
    await expect.poll(async () => (await liczby()).length, { timeout: 20_000 }).toBe(3);
    const [a, b, c] = (await liczby()) as [number, number, number];
    expect(b / a).toBeGreaterThan(1.08);
    expect(c / b).toBeGreaterThan(1.08);
    await przycisk(page, 'Postaw siłę na polu 200 × 200\u202fmm').click();
    await expect(blok.getByRole('heading')).toHaveText('Moment pod siłą ma teraz wartość');
    await expect.poll(async () => (await liczby()).length, { timeout: 20_000 }).toBe(3);
    const po = (await liczby()) as [number, number, number];
    expect(po[2] / po[1]).toBeLessThan(1.03);
    expect((await zapisana<Plyta>(page, serwer)).obciazenia.at(-1)).toMatchObject({ rodzaj: 'sila', P: 100, slad: { a: 200, b: 200 } });
  });
});

test('zapis, plik i link niosą całą ścianę, także do drugiej przeglądarki, a obok niej na liście stoi belka', async ({ page, serwer, drugieOkno, context, browserName, isMobile }) => {
  test.skip(browserName !== 'chromium' || isMobile, 'Tylko Chromium oddaje testowi schowek.');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await otworz(page, 'Ściana');
  await page.mouse.click(...(await naEkranie(page, 2.7, 1.5)));
  await wpisz(page.getByRole('region', { name: 'Okno' }).getByRole('textbox', { name: 'Od lewej, m' }), '1,2');
  const wzor = await zapisana<Tarcza>(page, serwer);
  await page.reload();
  await expect(rysunek(page)).toHaveAttribute('aria-label', /otworów: 1/);
  await expect(odpowiedz(page)).toHaveText('Jedna nitka niesie 81\u202fkN');
  await zMenu(page, 'Skopiuj link do ściany');
  await expect(page.getByText('Skopiowano link')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toContain('#powierzchnia=');
  await drugieOkno.goto(link);
  await expect(odpowiedz(drugieOkno)).toHaveText('Jedna nitka niesie 81\u202fkN');
  await drugieOkno.getByRole('button', { name: 'Zapisz u siebie' }).click();
  await expect.poll(async () => (await serwer.lista()).length).toBe(2);
  expect({ ...((await serwer.projekt()) as unknown as Tarcza), nazwa: '' }).toEqual({ ...wzor, nazwa: '' });
  await zMenu(page, 'Nowa belka');
  await expect(odpowiedz(page)).toHaveText(/^Belka wytrzyma/);
  await zMenu(page, 'Projekty');
  await page.getByRole('dialog').getByRole('button', { name: /^Ściana z oknem\s*(dzisiaj|otwarty)/ }).first().click();
  await expect(rysunek(page)).toBeVisible();
  await expect(menuBelki(page)).toHaveText('Ściana z oknem');
});

test.describe('bez zapisu', () => {
  test.use({ spodziewane: /Failed to load resource|due to access control checks/ });

  test('ze stropu wraca się do zmienionej ściany, w tym widoku, w którym została', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Ta sama droga co na komputerze.');
    // Zmiana nie ma gdzie się zapisać, więc program proponuje powrót.
    await page.route('**/api/**', (r) => r.abort());
    await otworz(page, 'Ściana');
    await page.mouse.click(...(await naEkranie(page, 2.7, 1.5)));
    await wpisz(page.getByRole('region', { name: 'Okno' }).getByRole('textbox', { name: 'Od lewej, m' }), '1,2');
    await otworzWidok(page, 'Wykresy');
    await zMenu(page, 'Nowa konstrukcja');
    await przycisk(page, 'Strop').click();
    await expect(page.getByRole('button', { name: 'Rzut' })).toHaveAttribute('aria-current', 'page');
    await przycisk(page, 'Wróć do tamtej').click();
    await expect(page.getByRole('button', { name: 'Wykresy' })).toHaveAttribute('aria-current', 'page');
    await otworzWidok(page, '3D');
    await expect(rysunek(page)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Cofnij/ })).toBeEnabled();
  });
});

test.describe('palec', () => {
  test.beforeEach(({ isMobile }) => { test.skip(!isMobile, 'Mysz ma własne testy.'); });

  test('okno idzie za palcem, liczby w podporach zostają, a kratownica wraca po puszczeniu', async ({ page, serwer }) => {
    await otworz(page, 'Ściana');
    await przeciagnij(page, page.locator('[data-otwor]'), -45, 12);
    await expect.poll(async () => await wPodporach(page)).toEqual(PO_DZIESIEC);
    const [lewy] = okno(await zapisana<Tarcza>(page, serwer));
    expect(lewy![0]).toBeLessThan(1.6);
    await expect(page.getByRole('region', { name: 'Okno' })).toBeVisible();
    await rysunek(page).focus();
    await page.keyboard.press('Escape');
    await przycisk(page, 'Kratownica').tap();
    await expect(odpowiedz(page)).toHaveText(/^Ściągi ważą \d+\u202fkg$/);
    await otworzWidok(page, 'Wykresy');
    await expect(page.getByText('Naprężenie w poprzek kreski, MPa')).toBeVisible();
  });
});
