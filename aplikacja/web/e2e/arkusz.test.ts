/** Arkusz z obwiednią i wyciągniętymi prętami, przełącznik obwiedni na Wykresach i tabela wymiarowania. Belką jest żebro stropu hali z galerii. */
import type { Page } from '@playwright/test';
import { analizuj, miejscaWymiarowania, rozrysujPrety, wymiarujZginanie } from '@strzemie/silnik';
import { PRZYKLADY_ZE_STUDIOW } from '../src/przyklady/ze-studiow.ts';
import { ile } from './lista.ts';
import { kartki } from './papier.ts';
import { pl } from './silnik.ts';
import { doDruku, expect, odpowiedz, otworzWidok, test, zMenu } from './zaplecze.ts';

const { projekt: ZEBRO } = PRZYKLADY_ZE_STUDIOW.find((p) => p.id === 'S5')!;
const wynik = analizuj(ZEBRO);
if (!wynik.ok) throw new Error('żebro');
const { analiza, model } = wynik;
const minus = (v: number, miejsca = 1) => pl(v, miejsca).replace('-', '−');

async function otworzZebro(page: Page): Promise<void> {
  await page.goto('/');
  await zMenu(page, 'Przykładowe belki');
  await page.getByRole('button', { name: ZEBRO.nazwa }).click();
  // Na dotyku pierwsze stuknięcie pokazuje opis, a belkę otwiera przycisk w nim.
  const otworz = page.getByRole('button', { name: 'Otwórz belkę' });
  if (await otworz.isVisible().catch(() => false)) await otworz.click();
  await expect(odpowiedz(page)).toHaveText(/^Belka wytrzyma/);
}
const uchwyt = (page: Page, nazwa: string | RegExp, nr = 0) => page.getByRole('slider', { name: nazwa }).nth(nr);

test('przełącznik pokazuje obie liczby naraz, a w obwiedni szczyt jest ścięty i podpisany w osi i w licu', async ({ page }) => {
  await otworzZebro(page);
  await otworzWidok(page, 'Wykresy');
  const wybor = page.getByRole('group', { name: 'Co pokazują wykresy' });
  const najwiekszy = (t: Float64Array) => t.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const [teraz, obwiednia] = [najwiekszy(analiza.stany.teraz.sily.M), Math.max(najwiekszy(analiza.sgn.Mmax.map((v) => Math.max(v, 0))), najwiekszy(analiza.sgn.Mmin.map((v) => Math.min(v, 0))))];
  await expect(wybor.getByRole('button', { name: 'To obciążenie' })).toHaveText(`To obciążenie ${pl(teraz, 1)}`);
  await expect(wybor.getByRole('button', { name: 'Obwiednia' })).toHaveText(`Obwiednia ${pl(obwiednia, 1)}`);
  await wybor.getByRole('button', { name: 'Obwiednia' }).click();
  await expect(wybor.getByRole('button', { name: 'Obwiednia' })).toHaveAttribute('aria-pressed', 'true');
  const moment = page.getByRole('img', { name: /^Moment zginający/ });
  const b = analiza.sgn.nadPodporami!.podpory[0]!;
  await expect(moment.getByText(`w osi ${minus(-b.wOsi)}`).first()).toBeAttached();
  await expect(moment.getByText(`w licu ${minus(-b.przyjety)}`).first()).toBeAttached();
  // Przełącznik sam mówi, co widać, więc pasek obok tego nie powtarza.
  await expect(page.getByText(/^Rysunki pokazują/)).toHaveCount(0);
});

test('pod kursorem w obwiedni widać, które przęsła są wtedy obciążone', async ({ page }) => {
  await otworzZebro(page);
  await otworzWidok(page, 'Wykresy');
  await page.getByRole('button', { name: /^Obwiednia/ }).click();
  const moment = page.getByRole('img', { name: /^Moment zginający/ });
  const kursor = page.getByRole('slider', { name: 'Kursor na belce' }).last();
  await kursor.press('Home');
  for (let i = 0; i < 5; i++) await kursor.press('Shift+ArrowRight');
  // W pierwszym przęśle największy moment daje obciążenie pierwszego i trzeciego.
  await expect(moment.locator('[data-uklad]').first()).toHaveAttribute('data-uklad', '101');
  for (let i = 0; i < 15; i++) await kursor.press('Shift+ArrowRight');
  await expect(moment.locator('[data-uklad]').first()).toHaveAttribute('data-uklad', '010');
});

test('koniec pręta w ręku: linia nośności, masa i liczby zmieniają się w tej samej klatce, a Esc wszystko cofa', async ({ page }) => {
  await otworzZebro(page);
  await doDruku(page, 'Rozrysowanie prętów');
  const koniec = uchwyt(page, 'Koniec prętów 1⌀20 dołem');
  await koniec.scrollIntoViewIfNeeded();
  const r = (await koniec.locator('circle').last().boundingBox())!;
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width / 2 - 12, r.y + r.height / 2, { steps: 3 });
  const stan = () => koniec.evaluate((el) => {
    const svg = el.closest('svg')!;
    const zbierz = () => ({
      uchwyt: el.getAttribute('transform'), x: el.getAttribute('aria-valuenow'), masa: document.querySelector('h1')!.textContent,
      nosnosc: [...svg.querySelectorAll('path')].filter((p) => getComputedStyle(p).strokeDasharray.startsWith('6')).map((p) => p.getAttribute('d')).join(),
    });
    const przedtem = zbierz();
    const q = el.querySelector('circle')!.getBoundingClientRect();
    return new Promise<[ReturnType<typeof zbierz>, ReturnType<typeof zbierz>]>((gotowe) => {
      svg.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientX: q.x + q.width / 2 - 60, clientY: q.y + q.height / 2 }));
      // Gest liczy belkę w najbliższej klatce, a nasze pytanie stoi w kolejce zaraz za nim. Drobna przerwa puszcza Reacta, ale nie następną klatkę.
      requestAnimationFrame(() => queueMicrotask(() => queueMicrotask(() => gotowe([przedtem, zbierz()]))));
    });
  });
  const [przed, po] = await stan();
  for (const co of ['uchwyt', 'x', 'nosnosc', 'masa'] as const) expect(po[co], co).not.toBe(przed[co]);
  // WebKit po zmianie rysunku zgłasza jeszcze raz prawdziwe miejsce myszy, więc dalej idzie już ona.
  await page.mouse.move(r.x + r.width / 2 - 72, r.y + r.height / 2, { steps: 4 });
  // Pręt jest teraz za krótki: widać, gdzie i ile brakuje, i mówi to też warunek w pasku.
  await expect(page.getByText(/^brakuje [\d,]+/)).toBeVisible();
  await expect(koniec.getByText(/mm za krótko$/)).toBeAttached();
  await expect(page.getByRole('button', { name: /^Zginanie, 1\d\d%/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(koniec).toHaveAttribute('aria-valuenow', '5.3');
  await expect(page.getByText(/^brakuje/)).toHaveCount(0);
});

test('punkt, w którym pręt przestaje być potrzebny, jest z silnika, a klawisze przesuwają koniec o 5 cm', async ({ page }) => {
  await otworzZebro(page);
  await doDruku(page, 'Rozrysowanie prętów');
  const k = rozrysujPrety(model, analiza)!.konce.find((q) => ZEBRO.zbrojenie.prety[q.indeksGrupy]!.liczba === 1 && q.strona === 'dol' && q.koniec === 'doX')!;
  const koniec = uchwyt(page, 'Koniec prętów 1⌀20 dołem');
  await expect(koniec).toHaveAttribute('aria-valuetext', new RegExp(`^5,30\\sm, przestaje być potrzebny w ${pl(k.zbedny.x, 2)}\\sm$`));
  await expect(page.locator('title', { hasText: `Tu pręt przestaje być potrzebny, ${pl(k.zbedny.x, 2)}` })).toBeAttached();
  await koniec.focus();
  await koniec.press('ArrowLeft');
  await expect(koniec).toHaveAttribute('aria-valuenow', '5.25');
  await koniec.press('Alt+ArrowRight');
  await expect(koniec).toHaveAttribute('aria-valuenow', '5.26');
  await koniec.press('End');
  await expect(koniec).toHaveAttribute('aria-valuenow', '20.25');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(koniec).toHaveAttribute('aria-valuenow', '5.3');
});

test('tabela wymiarowania ma każde przęsło i podporę, a wiersz pokazuje swoje miejsce na belce i swój rachunek', async ({ page }) => {
  await otworzZebro(page);
  await otworzWidok(page, 'Obliczenia');
  await page.getByRole('button', { name: 'Wymiarowanie na zginanie' }).click();
  const wiersze = page.getByRole('table', { name: /^Wymiarowanie/ }).getByRole('row');
  const oczekiwane = miejscaWymiarowania(model).flatMap((m) => { const w = wymiarujZginanie(model, analiza, m.strona, m); return w ? [{ m, w }] : []; });
  await expect(wiersze).toHaveCount(oczekiwane.length + 1);
  for (const [i, { m, w }] of oczekiwane.entries()) {
    const wiersz = wiersze.nth(i + 1);
    await expect(wiersz.getByRole('rowheader')).toHaveText(m.nazwa);
    await expect(wiersz.getByRole('cell').nth(0)).toHaveText(pl(w.MEd, 1));
    await expect(wiersz.getByRole('cell').nth(3)).toHaveText(pl(Math.max(w.As1, w.AsMin) / 100, 2));
  }
  await page.getByRole('button', { name: 'Przęsło 2', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Przęsło 2, pręty dolne' })).toBeVisible();
  const zaznaczone = page.locator('[data-zaznaczone] circle');
  await expect(zaznaczone).toHaveCount(1);
  const [kropka, rysunek] = [(await zaznaczone.boundingBox())!, (await page.locator('svg:has([data-zaznaczone])').boundingBox())!];
  expect((kropka.x + kropka.width / 2 - rysunek.x) / rysunek.width).toBeCloseTo(0.5, 1);
});

test('wydruk na A2 ma tabelkę rysunkową, wybraną skalę i obwiednię', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Plik PDF potrafi zapisać tylko Chromium.');
  await otworzZebro(page);
  await doDruku(page, 'Rozrysowanie prętów');
  await page.getByRole('button', { name: 'Drukuj rysunek' }).click();
  const okno = page.getByRole('dialog', { name: 'Rozrysowanie prętów' });
  await okno.getByRole('button', { name: 'A2' }).click();
  await expect(okno.getByRole('row', { name: /^Skala Belka 1:50/ }).first()).toBeVisible();
  await okno.getByRole('combobox', { name: 'Skala' }).click();
  await page.getByRole('option', { name: '1:100', exact: true }).click();
  await expect(okno.getByRole('row', { name: /^Skala Belka 1:100/ }).first()).toBeVisible();
  await expect(okno.getByText(/^11 nr\d+ co 295$/).first()).toBeAttached();
  expect(await kartki(page)).toEqual(Array.from({ length: await ile(okno.getByRole('article')) }, () => ({ szerokosc: 594, wysokosc: 420 })));
  await expect(okno.getByText('169,9').first()).toBeAttached();
  await okno.getByRole('checkbox', { name: 'Obwiednia' }).click();
  await expect(okno.getByText('169,9')).toHaveCount(0);
});
