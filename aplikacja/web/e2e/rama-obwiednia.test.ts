/** Rama z projektu od schematów przez obwiednię do rygla, słupa i stopy, bez przepisania jednej liczby. Oczekiwane wartości liczy silnik, nie ekran. */
import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { miejscePreta, ramaWKombinacjach, skrajnaWMiejscu, wczytajDokument, zestawienieRygli, zestawienieSlupow, zestawienieStop, type ElementStopa, type Uklad } from '@strzemie/uklady';
import { naEkranie, Reka, rysunek } from './rysownik.ts';
import { expect, KLATKA, odpowiedz, otworzSzczegoly, otworzWidok, test, wpisz, type Serwer } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const p = (x: number, y: number) => ({ x, y, z: 0 });
const kN = (v: number) => Math.abs(v).toFixed(1).replace('.', ',');
const schematy = (page: Page) => page.getByRole('region', { name: 'Schematy' });
const wiersz = (page: Page, nazwa: string | RegExp) => schematy(page).getByRole('button', { name: nazwa });
const tabela = (page: Page, nazwa: 'Rygle' | 'Słupy' | 'Stopy') => page.getByRole('region', { name: nazwa, exact: true });
const dymek = (page: Page) => page.locator('[data-kombinacja]');

/** Rysunek po zmianie widoku dojeżdża na miejsce, a kliknięcie robota zdążyłoby przed nim. */
async function stoi(page: Page): Promise<void> {
  const kamera = () => rysunek(page).getAttribute('data-kamera');
  let przed: string | null = null;
  await expect.poll(async () => { const [stara, nowa] = [przed, await kamera()]; przed = nowa; return stara === nowa; }, { intervals: [80] }).toBe(true);
}
async function otworz(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rama z projektu' }).click();
  await expect(rysunek(page)).toBeVisible();
  await expect(odpowiedz(page)).toHaveText(/^Moment do/);
}
/** Dokument z bazy, przeczytany tak, jak czyta go program. */
async function zapisana(page: Page, serwer: Serwer): Promise<Uklad> {
  await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();
  const d = wczytajDokument(await serwer.projekt());
  if (d.rodzaj !== 'uklad') throw new Error('To nie jest rama.');
  return d.uklad;
}
const policz = (u: Uklad) => { const r = ramaWKombinacjach(u); if (!r.ok) throw new Error(r.uwagi[0]!.tresc); return r; };
const najM = (u: Uklad) => Math.max(...zestawienieRygli(policz(u)).flatMap((w) => [w.ML, w.MP, w.Mmax].map((k) => Math.abs(k.wartosc))));

test('pierwszy widok to obwiednia, a kombinacja największego momentu świeci na liście schematów', async ({ page }) => {
  await otworz(page);
  await expect(wiersz(page, 'Obwiednia')).toHaveAttribute('aria-pressed', 'true');
  await expect(wiersz(page, /^STA1 Ciężar własny mnożnik 1,/)).toBeVisible();
  // Z trzech śniegów i dwóch wiatrów działa najwyżej po jednym.
  await expect(schematy(page).getByRole('button', { name: /^SN\d .*mnożnik/ })).toHaveCount(1);
  await expect(schematy(page).getByRole('button', { name: /^WIATR\d .*mnożnik/ })).toHaveCount(1);
  await expect(page.getByText('Największy ze wszystkich kombinacji.')).toBeVisible();
});

test('kursor na wykresie podaje wartość i kombinację, a lista zapala te same schematy', async ({ page, isMobile, serwer }) => {
  await otworz(page);
  // Zapis pokazuje, na jakiej ramie liczyć oczekiwaną wartość.
  await wpisz(page.getByRole('textbox', { name: 'Stałe, kN/m' }), '30');
  const u = await zapisana(page, serwer);
  const r = policz(u);
  const nr = r.rama.model.numerPreta.get('DE')!;
  const oczekiwana = skrajnaWMiejscu(r, 'sgn', 'M', miejscePreta(r, nr, 3.6), 1).wartosc;
  const [x, y] = await naEkranie(page, p(3.6, 3.6));
  if (isMobile) await page.touchscreen.tap(x, y + 24);
  else await page.mouse.move(x, y + 24);
  await expect(dymek(page)).toContainText('·STA1 + ');
  // Kursor stoi co najwyżej o piksel obok, a szczyt paraboli jest płaski.
  const [, liczba] = /(-?[\d,]+)/.exec((await dymek(page).locator('b').textContent())!.replace('\u2212', '-'))!;
  expect(Math.abs(Number(liczba!.replace(',', '.')) - oczekiwana)).toBeLessThan(0.02 * oczekiwana);
  if (isMobile) return;
  const slowa = (await dymek(page).locator('span').textContent())!;
  for (const [, mnoznik, symbol] of slowa.matchAll(/([\d,]+)·([A-Z]+\d)/g)) await expect(wiersz(page, new RegExp(`^${symbol} .*mnożnik ${mnoznik}`))).toBeVisible();
  for (const symbol of ['STA1', 'STA2', 'EKSP1', 'SN1', 'SN2', 'SN3', 'WIATR1', 'WIATR2'].filter((s) => !slowa.includes(s))) await expect(wiersz(page, new RegExp(`^${symbol} [^,]*$`))).not.toContainText('mnożnik');
  await page.mouse.move(5, 5);
  await expect(dymek(page)).toHaveCount(0);
});

test('schemat pokazuje swoje obciążenie i wykres, a Esc wraca do obwiedni', async ({ page }) => {
  await otworz(page);
  await wiersz(page, /Śnieg większy z lewej/).click();
  await expect(page.getByText('SN2, śnieg większy z lewej. Bez współczynników.')).toBeVisible();
  await expect(rysunek(page).getByText(/^4,8\s*kN\/m$/)).toBeVisible();
  await expect(rysunek(page).getByText(/^2,4\s*kN\/m$/)).toBeVisible();
  await rysunek(page).focus();
  await page.keyboard.press('Escape');
  await expect(wiersz(page, 'Obwiednia')).toHaveAttribute('aria-pressed', 'true');
});

test('komórka zestawienia otwiera rygiel, słup i stopę z tą samą kombinacją, a powrót prowadzi do tabeli', async ({ page, serwer }) => {
  await otworz(page);
  await wpisz(page.getByRole('textbox', { name: 'Stałe, kN/m' }), '26');
  const r = policz(await zapisana(page, serwer));
  await otworzWidok(page, 'Obliczenia');
  const rygiel = zestawienieRygli(r).find((w) => w.pret === 'DE')!;
  const komorka = tabela(page, 'Rygle').getByRole('button', { name: /^Rygiel DE, moment nad prawym słupem/ });
  await expect(komorka).toContainText(kN(rygiel.MP.wartosc));
  await komorka.click();
  await expect(odpowiedz(page)).toHaveText(/^Rygiel DE/);
  await expect(page.getByText(/^Kombinacja: 1,\d+·STA1 \+ /)).toBeVisible();
  // Przekrój stoi w licu komórki, a siły w nim są z tej kombinacji.
  await otworzSzczegoly(page, 'Przekrój');
  await page.getByRole('button', { name: 'Siły i pręty' }).click();
  await expect(page.getByRole('complementary', { name: 'Szczegóły' })).toContainText(kN(rygiel.MP.wartosc));
  const wroc = page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: 'Rama z projektu' });
  await wroc.click();
  await expect(tabela(page, 'Rygle')).toBeVisible();

  const slupy = zestawienieSlupow(r).filter((w) => w.pret === 'BE');
  const Nmax = Math.max(...slupy.map((w) => -w.Nmax!.wartosc));
  const N = tabela(page, 'Słupy').getByRole('button', { name: /^Słup BE, N max/ });
  await expect(N).toContainText(kN(Nmax));
  await N.click();
  await expect(odpowiedz(page)).toHaveText(/^Słup BE/);
  await expect(page.getByRole('button', { name: /^Siły/ })).toContainText(kN(Nmax));
  await wroc.click();

  const V = Math.max(...zestawienieStop(r).filter((w) => w.wezel === 'B').flatMap((w) => w.zestawy.map((z) => z.sily.V)));
  const stopa = tabela(page, 'Stopy').getByRole('button', { name: /^Otwórz stopę pod słupem B, N max/ });
  await stopa.click();
  await expect(odpowiedz(page)).toHaveText('Stopa spełnia warunki');
  await expect(page.getByRole('button', { name: /^Siły ze słupa/ })).toContainText(kN(V));
  await wroc.click();
  await expect(tabela(page, 'Stopy')).toBeVisible();
});

test('zmiana w ramie sama dochodzi do stopy, a w dokumencie nie ma przepisanych sił', async ({ page, serwer }) => {
  await otworz(page);
  await otworzWidok(page, 'Obliczenia');
  await tabela(page, 'Stopy').getByRole('button', { name: /^Otwórz stopę pod słupem A, N max/ }).click();
  await expect(odpowiedz(page)).toHaveText('Stopa spełnia warunki');
  const przed = await page.getByRole('button', { name: /^Siły ze słupa/ }).textContent();
  await page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: 'Rama z projektu' }).click();
  await otworzWidok(page, '3D');
  await wiersz(page, /Użytkowe/).click();
  await page.getByRole('button', { name: /^Obciążenia/ }).click();
  await page.getByRole('button', { name: /^Obciążenie, rygiel DE/ }).click();
  await wpisz(page.getByRole('textbox', { name: 'Na początku, kN/m' }), '60');
  await page.keyboard.press('Escape');
  await otworzWidok(page, 'Obliczenia');
  await tabela(page, 'Stopy').getByRole('button', { name: /^Otwórz stopę pod słupem A, N max/ }).click();
  await expect(page.getByRole('button', { name: /^Siły ze słupa/ })).not.toHaveText(przed!);
  const u = await zapisana(page, serwer);
  const stopa = u.elementy!.find((e): e is ElementStopa => e.rodzaj === 'stopa')!;
  expect(stopa).toMatchObject({ wezel: 'A' });
  expect(stopa.sily).toBeUndefined();
  const V = Math.max(...zestawienieStop(policz(u)).filter((w) => w.wezel === 'A').flatMap((w) => w.zestawy.map((z) => z.sily.V)));
  await expect(page.getByRole('button', { name: /^Siły ze słupa/ })).toContainText(kN(V));
});

test('relacje i przechył są schowane, a zmienione zmieniają obwiednię', async ({ page, serwer }) => {
  await otworz(page);
  await expect(page.getByText('Relacje')).toHaveCount(0);
  await otworzSzczegoly(page, 'Norma');
  const pasek = page.getByRole('complementary', { name: 'Szczegóły' });
  await expect(pasek.getByRole('combobox', { name: 'Śnieg, SN1 do SN3' })).toContainText('Jeden naraz');
  await expect(pasek.getByRole('combobox', { name: /^Użytkowe B/ })).toContainText('Dowolnie');
  const bylo = await odpowiedz(page).textContent();
  await pasek.getByRole('combobox', { name: 'Odchyłka od pionu' }).click();
  await page.getByRole('option', { name: /1\/200/ }).click();
  await expect(pasek.getByText('To samo, co przesunięcie węzłów o y/200, w prawo i w lewo.')).toBeVisible();
  await expect(odpowiedz(page)).not.toHaveText(bylo!);
  await pasek.getByRole('combobox', { name: 'Śnieg, SN1 do SN3' }).click();
  await page.getByRole('option', { name: /Dowolnie/ }).click();
  const u = await zapisana(page, serwer);
  expect(u.obwiednia).toEqual({ przechyl: 'zajecia' });
  expect(u.przypadki.filter((q) => q.dzialanie === 'snieg').every((q) => q.grupa === undefined)).toBe(true);
  await expect(odpowiedz(page)).toContainText(kN(najM(u)));
});

test.describe('mysz', () => {
  test.beforeEach(({ isMobile }) => { test.skip(isMobile, 'Rysowanie palcem ma własne testy.'); });

  test('rama narysowana ręką dostaje obwiednię, a potem drugi śnieg z menu', async ({ page, serwer }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Narysuj sam' }).click();
    const r = new Reka(page);
    for (const q of [p(0, 0), p(0, 4), p(6, 4), p(6, 0)]) await r.kliknij(await naEkranie(page, q));
    await r.klawisz('Escape');
    await r.klawisz('u');
    for (const q of [p(0, 0), p(6, 0)]) await r.kliknij(await naEkranie(page, q));
    await r.klawisz('q');
    await r.kliknij(await naEkranie(page, p(2.4, 4)));
    await r.pisz('20');
    await r.klawisz('Enter');
    await r.klawisz('Escape');
    await r.klawisz('Escape');
    await page.getByRole('button', { name: /^Obciążenia/ }).click();
    await page.getByRole('checkbox', { name: 'Ciężar własny' }).check();
    await page.getByRole('button', { name: 'Obwiednia kombinacji' }).click();
    await expect(wiersz(page, 'Obwiednia')).toHaveAttribute('aria-pressed', 'true');
    for (const ile of [1, 2]) {
      await schematy(page).getByRole('button', { name: /Schemat$/ }).click();
      await page.getByRole('menuitem', { name: 'Śnieg' }).click();
      await page.getByRole('button', { name: 'Połóż obciążenie' }).click();
      await stoi(page);
      await r.kliknij(await naEkranie(page, p(2.4, 4)));
      await r.pisz(String(4 * ile));
      await r.klawisz('Enter');
      await r.klawisz('Escape');
      await r.klawisz('Escape');
    }
    await wiersz(page, 'Obwiednia').click();
    const u = await zapisana(page, serwer);
    expect(u.przypadki.filter((q) => q.dzialanie === 'snieg').map((q) => q.grupa)).toEqual(['snieg', 'snieg']);
    expect(u.obciazenia.map((o) => u.przypadki.find((q) => q.id === o.przypadek)!.dzialanie)).toEqual(['A', 'snieg', 'snieg']);
    await expect(odpowiedz(page)).toContainText(kN(najM(u)));
    // Dwa śniegi naraz dałyby 12 kN/m. W kombinacji jest większy z nich.
    await expect(wiersz(page, /^SN2 .*mnożnik/)).toBeVisible();
    await expect(wiersz(page, /^SN1 /)).not.toContainText('mnożnik');
  });

  test('węzeł w ręku przelicza obwiednię w tej samej klatce, a cofnięcie to jeden krok', async ({ page }) => {
    await otworz(page);
    const przed = await odpowiedz(page).textContent();
    const [x, y] = await naEkranie(page, p(12, 7.2));
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 20, y, { steps: 3 });
    const { zmiany, czas } = await rysunek(page).evaluate((el, [px, py]) => {
      const stan = () => el.querySelector('svg')!.innerHTML;
      let [poprzedni, ile] = [stan(), 0];
      const start = performance.now();
      const razy = 12;
      for (let i = 1; i <= razy; i++) {
        el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: px + 20 + (i % 2 ? 60 : 0) + i * 12, clientY: py }));
        const teraz = stan();
        if (teraz !== poprzedni) ile++;
        poprzedni = teraz;
      }
      return { zmiany: ile, czas: (performance.now() - start) / razy };
    }, [x, y] as const);
    expect(zmiany).toBeGreaterThan(8);
    expect(czas, 'ruch, obwiednia i podpisy mieszczą się w klatce').toBeLessThan(KLATKA);
    await page.mouse.up();
    await expect(odpowiedz(page)).not.toHaveText(przed!);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(odpowiedz(page)).toHaveText(przed!);
  });
});

test('trzy obwiednie na Wykresach też mówią, z której są kombinacji', async ({ page, isMobile }) => {
  await otworz(page);
  await otworzWidok(page, 'Wykresy');
  for (const nazwa of ['moment zginający', 'siła poprzeczna', 'siła podłużna']) await expect(page.getByText(new RegExp(`^Obwiednia: ${nazwa}`))).toBeVisible();
  const N = page.getByRole('img', { name: /^Siła podłużna/ });
  // Dolny pasek telefonu zasłania to, co przeglądarka uważa za widoczne.
  await N.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const r = (await N.boundingBox())!;
  // Słup środkowy ściska najmocniej, więc coś leży pod kursorem w środku rysunku na pewno dopiero po przejechaniu po nim.
  for (let i = 0; i < 12 && (await dymek(page).count()) === 0; i++) {
    const gdzie = [r.x + r.width * (0.3 + 0.035 * i), r.y + r.height * 0.6] as const;
    if (isMobile) await page.touchscreen.tap(...gdzie);
    else await page.mouse.move(...gdzie);
  }
  await expect(dymek(page)).toContainText('·STA1');
});

test('duża rama liczy obwiednię w osobnym wątku, a ekran w tym czasie odpowiada', async ({ page, serwer }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rama piętrowa' }).click();
  await wpisz(page.getByRole('textbox', { name: /^Przęsła/ }), '6');
  await wpisz(page.getByRole('textbox', { name: /^Piętra/ }), '8');
  const watek = page.waitForEvent('worker');
  await page.getByRole('button', { name: 'Obwiednia kombinacji' }).click();
  await watek;
  await expect(wiersz(page, /^WIATR1 .*mnożnik/)).toBeVisible();
  await expect(odpowiedz(page)).toContainText(kN(najM(await zapisana(page, serwer))));
});

test('dostępność: obwiednia, schemat, zestawienia i norma', async ({ page }) => {
  const bezUwag = async () => {
    await page.waitForTimeout(350);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect.soft(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} | ${n.any[0]?.message ?? v.help}`))).toEqual([]);
  };
  await otworz(page);
  await bezUwag();
  await wiersz(page, /Wiatr z lewej/).click();
  await bezUwag();
  await otworzWidok(page, 'Obliczenia');
  await expect(tabela(page, 'Stopy')).toBeVisible();
  await bezUwag();
  await otworzWidok(page, '3D');
  await otworzSzczegoly(page, 'Norma');
  await bezUwag();
});
