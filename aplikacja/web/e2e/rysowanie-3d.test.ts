import type { Page } from '@playwright/test';
import { wczytajDokument, type Uklad } from '@strzemie/uklady';
import { narzedzie, naEkranie, rysunek } from './rysownik.ts';
import { expect, odpowiedz, test, type Serwer } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

type Miejsce = readonly [prawo: number, gora: number, glab: number];

const zapisany = async (page: Page, serwer: Serwer): Promise<Uklad> => {
  await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();

  const dokument = wczytajDokument(await serwer.projekt());

  if (dokument.rodzaj !== 'uklad') throw new Error('Zapisana jest belka, a nie konstrukcja.');

  return dokument.uklad;
};

const miejsca = (u: Uklad) => u.wezly.map((w) => [w.x, w.y, -w.z + 0].map((v) => Math.round(v * 1000) / 1000).join(' ')).toSorted();

async function wskaz(page: Page, dotyk: boolean, [prawo, gora, glab]: Miejsce): Promise<void> {
  await expect.poll(async () => {
    const przed = await rysunek(page).getAttribute('data-kamera');
    await page.waitForTimeout(60);

    return przed === await rysunek(page).getAttribute('data-kamera');
  }).toBe(true);

  const [x, y] = await naEkranie(page, { x: prawo, y: gora, z: -glab });

  await (dotyk ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
}

async function rzadszeOpcje(page: Page, isMobile: boolean): Promise<void> {
  if (isMobile) await page.getByRole('button', { name: 'Więcej o pręcie' }).click();
}

async function wPrzestrzeni(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Narysuj sam' }).click();
  await page.getByText('W przestrzeni', { exact: true }).click();
  await expect(page.getByText('Zacznij od rzutu na podłodze albo od słupa w górę.')).toBeVisible();
}

test('rama w przestrzeni z pustej kartki: rzut na podłodze, słupy jednym przyciskiem i jeden krok cofania', async ({ page, isMobile, serwer }) => {
  await wPrzestrzeni(page);

  for (const q of [[0, 0, 0], [5, 0, 0], [5, 0, 4], [0, 0, 4], [0, 0, 0]] as const) await wskaz(page, isMobile, q);

  await page.getByRole('button', { name: /^Postaw na słupach 3/ }).click();
  await expect(odpowiedz(page)).toHaveText('Stoi. Dodaj obciążenie');

  const u = await zapisany(page, serwer);

  expect(miejsca(u)).toEqual(['0 0 0', '0 0 4', '0 3 0', '0 3 4', '5 0 0', '5 0 4', '5 3 0', '5 3 4']);
  expect([u.prety.length, u.wezly.filter((w) => w.podpora).length]).toEqual([8, 4]);
  await page.getByRole('button', { name: 'Cofnij' }).click();
  await expect(odpowiedz(page)).toHaveText('Dodaj podpory');
  expect((await zapisany(page, serwer)).prety).toHaveLength(4);
});

test('słup w górę, rygiel w głąb i koniec ze współrzędnych, a przy kursorze widać X, Y, Z', async ({ page, isMobile, serwer }) => {
  await wPrzestrzeni(page);

  for (const q of [[0, 0, 0], [0, 3, 0], [0, 3, 4]] as const) await wskaz(page, isMobile, q);

  const wspolrzedne = page.locator('[data-wspolrzedne]');

  await expect(wspolrzedne).toHaveText(/^X\s0\s+Y\s4\s+Z\s3\sm$/);

  if (!isMobile) {
    await page.mouse.move(...(await naEkranie(page, { x: 4, y: 3, z: -4 })), { steps: 3 });
    await expect(wspolrzedne).toHaveText(/^X\s4\s+Y\s4\s+Z\s3\sm$/);
    await expect(rysunek(page).locator('[data-nad-podloga]')).toBeAttached();
  }

  if (isMobile) await expect(rysunek(page).getByRole('button'), 'dotknięcie obok przycisku trafia w przycisk, więc na rysunku stoi tylko znacznik osi').toHaveCount(1);

  await rzadszeOpcje(page, isMobile);
  await page.getByRole('button', { name: 'Wpisz współrzędne' }).click();
  await page.getByRole('textbox', { name: 'Koniec pręta, m' }).fill('5 4 2,5');
  await expect(page.getByText(/^X\s5, Y\s4, Z\s2,5$/)).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(wspolrzedne).toHaveText(/^X\s5\s+Y\s4\s+Z\s2,5\sm$/);
  expect(miejsca(await zapisany(page, serwer))).toEqual(['0 0 0', '0 3 0', '0 3 4', '5 2.5 4']);
});

test('osie konstrukcyjne i profil stalowy: słupy stoją na skrzyżowaniach osi, których nie ma na siatce', async ({ page, isMobile, serwer }) => {
  await wPrzestrzeni(page);
  await rzadszeOpcje(page, isMobile);
  await page.getByRole('button', { name: 'Osie konstrukcyjne' }).click();
  await page.getByRole('textbox', { name: /^Osie 1, 2/ }).fill('5,4');
  await page.getByRole('textbox', { name: /^Osie A, B/ }).fill('4,2');
  await page.keyboard.press('Enter');
  await page.getByText('Stal', { exact: true }).click();
  await expect(rysunek(page).locator('[data-os]')).toHaveCount(4);

  for (const q of [[0, 0, 0], [5.4, 0, 0], [5.4, 0, 4.2], [0, 0, 4.2], [0, 0, 0]] as const) await wskaz(page, isMobile, q);

  await page.getByRole('button', { name: /^Postaw na słupach 3/ }).click();
  await expect(odpowiedz(page)).toHaveText('Stoi. Dodaj obciążenie');

  const u = await zapisany(page, serwer);

  expect(miejsca(u)).toEqual(['0 0 0', '0 0 4.2', '0 3 0', '0 3 4.2', '5.4 0 0', '5.4 0 4.2', '5.4 3 0', '5.4 3 4.2']);
  expect(u.przekroje.map((s) => 'nazwa' in s && s.nazwa)).toEqual(['HEB 200']);
});

test('podpora staje w węźle, na którym leży liczba wymiaru', async ({ page, isMobile, serwer }) => {
  test.skip(isMobile, 'Palec trafia w ten sam węzeł tą samą funkcją.');
  await wPrzestrzeni(page);

  for (const q of [[0, 0, 0], [0, 3, 0], [0, 3, 4]] as const) await wskaz(page, isMobile, q);

  await page.keyboard.press('Escape');
  await narzedzie(page, 'Podpora').click();
  await wskaz(page, isMobile, [0, 0, 0]);
  await expect(page.locator('[data-wpis]')).toHaveCount(0);
  expect((await zapisany(page, serwer)).wezly.filter((w) => w.podpora)).toHaveLength(1);
});

test('po wpisaniu liczby myszą rysunek ma klawiaturę bez ramki, a po Tab ramkę widać', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Na telefonie nie ma ramki fokusu.');
  await wPrzestrzeni(page);

  for (const q of [[0, 0, 0], [0, 3, 0]] as const) await wskaz(page, isMobile, q);

  const ramka = () => rysunek(page).evaluate((el) => [document.activeElement === el, getComputedStyle(el).outlineStyle !== 'none' || getComputedStyle(el).boxShadow !== 'none']);

  await page.keyboard.press('4');
  await page.keyboard.press('Enter');
  expect(await ramka()).toEqual([true, false]);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  expect(await ramka()).toEqual([true, true]);
});

test('pręt z własnym materiałem ma w przełączniku „Własny”, a „Stal” oddaje mu profil z tablic', async ({ page, serwer }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rama', exact: true }).click();
  await page.getByRole('button', { name: /^Pręty/ }).click();
  await page.getByRole('button', { name: /^Rygiel CD/ }).click();

  const zCzego = page.getByRole('group', { name: 'Z czego jest pręt' });

  await expect(zCzego.getByRole('button')).toHaveText(['Żelbet', 'Stal']);
  await page.getByRole('button', { name: /^Materiał/ }).click();
  await page.getByRole('textbox', { name: /^Moduł E/ }).fill('11');
  await page.keyboard.press('Enter');
  await expect(zCzego.getByRole('button', { name: 'Własny' })).toHaveAttribute('aria-pressed', 'true');
  await zCzego.getByRole('button', { name: 'Stal' }).click();
  await expect(zCzego.getByRole('button')).toHaveText(['Żelbet', 'Stal']);

  const u = await zapisany(page, serwer);
  const rygiel = u.prety.find((p) => p.id === 'CD')!;

  expect([rygiel.material, u.przekroje.find((s) => s.id === rygiel.przekroj)]).toEqual(['stal', expect.objectContaining({ nazwa: 'HEB 200' })]);
});
