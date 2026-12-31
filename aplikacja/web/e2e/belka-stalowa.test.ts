import type { Locator, Page } from '@playwright/test';
import { belkaStalowaNaStart, ID_BELKI_STALOWEJ, przesunStezenie, ustawKtoTrzyma, ustawProfilBelki, zmienElementStalowy } from '@strzemie/edycja/belka-stalowa';
import { koduj } from '@strzemie/edycja/kod';
import { policzBelkeStalowa, type Uklad } from '@strzemie/uklady';
import { rzutKierunku, type Kamera, type Px } from '../src/kamera/rzut.ts';
import { odpowiedzStali } from '../src/stal/slowa.ts';
import { bezUwag } from './axe.ts';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { dane, expect, odpowiedz, otworzSzczegoly, otworzWidok, poRuchu, test, ustoi } from './zaplecze.ts';

const START = belkaStalowaNaStart();

function zdanie(u: Uklad): string {
  const w = policzBelkeStalowa(u, ID_BELKI_STALOWEJ);

  if (!w.ok) throw new Error('Belka stalowa z testu ma się policzyć.');

  return odpowiedzStali(w).zdanie;
}

const rysunek = (page: Page): Locator => page.getByRole('group', { name: 'Rysunek belki stalowej' });

const ktoTrzyma = (page: Page, kto: 'Nic' | 'Belki' | 'Płyta'): Locator => page.getByRole('group', { name: 'Kto trzyma górny pas' }).getByRole('button', { name: kto, exact: true });

const rozdzial = (page: Page, id: string): Locator => page.locator(`[data-rozdzial="${id}"]`).getByRole('button').first();

async function otworz(page: Page): Promise<void> {
  await page.goto(`/#konstrukcja=${await koduj(START)}`);
  await expect(odpowiedz(page)).toHaveText(zdanie(START));
  await expect(rysunek(page).locator('canvas')).toBeVisible();
}

test('ten, kto trzyma górny pas, decyduje, czy belka wytrzyma', async ({ page }) => {
  await otworz(page);
  await expect(page.getByRole('heading', { name: 'Kto trzyma górny pas?' })).toBeVisible();
  await expect(rysunek(page)).toContainText('to już tylko pokaz');

  await ktoTrzyma(page, 'Belki').click();
  await expect(odpowiedz(page)).toHaveText(zdanie(ustawKtoTrzyma(START, 'belki')));
  await expect(rysunek(page)).toContainText('Górny pas wychyla się w bok');

  await ktoTrzyma(page, 'Płyta').click();
  await expect(odpowiedz(page)).toHaveText(zdanie(ustawKtoTrzyma(START, 'plyta')));
  await expect(rysunek(page)).toContainText('Belka ugina się o');
  await bezUwag(page);
});

test('mocniejszy profil bierze się jednym kliknięciem i jednym cofnięciem oddaje', async ({ page }) => {
  await otworz(page);
  await page.getByRole('button', { name: 'Weź IPE 360' }).click();
  await expect(odpowiedz(page)).toHaveText(zdanie(ustawProfilBelki(START, 'IPE 360')));
  await expect(dane(page)).toContainText('Lżejszy profil nie wystarczy.');
  await expect(dane(page).getByRole('button', { name: /^Profil/ })).toContainText('IPE 360');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(odpowiedz(page)).toHaveText(zdanie(START));
});

test('z listy warunków przechodzi się do rachunku, a metoda z zakładki Norma zmienia wynik', async ({ page }) => {
  await otworz(page);
  await odpowiedz(page).getByRole('button').click();
  await page.getByRole('region', { name: 'Odpowiedź' }).getByRole('button', { name: /^Zwichrzenie/ }).click();
  await expect(rozdzial(page, 'stal-zwichrzenie')).toHaveAttribute('aria-expanded', 'true');
  await bezUwag(page);

  await otworzWidok(page, '3D');
  await ktoTrzyma(page, 'Belki').click();
  await otworzSzczegoly(page, 'Norma');
  await page.getByRole('combobox', { name: 'Metoda' }).click();
  await page.getByRole('option', { name: /^Ogólna/ }).click();
  await expect(odpowiedz(page)).toHaveText(zdanie(zmienElementStalowy(ustawKtoTrzyma(START, 'belki'), { metoda: 'ogolna' })));
  await bezUwag(page);
  await page.getByRole('button', { name: /^W uproszczeniu, 6\.3\.2\.4/ }).click();
  await expect(rozdzial(page, 'zwichrzenie-uproszczone')).toHaveAttribute('aria-expanded', 'true');
  await bezUwag(page);
});

const skadLiczba = (page: Page): Locator => page.getByRole('region', { name: 'Skąd ta liczba' });

test('kliknięta nośność na zwichrzenie prowadzi do profilu, a kliknięty profil do pola, w którym się go zmienia', async ({ page }) => {
  await otworz(page);
  await otworzWidok(page, 'Obliczenia');
  await rozdzial(page, 'stal-zwichrzenie').click();
  const kroki = page.locator('[data-rozdzial="stal-zwichrzenie"]').getByRole('listitem');
  await kroki.last().getByRole('button', { name: /skąd ta liczba$/ }).click();
  await expect(kroki.last()).toHaveAttribute('data-droga', 'wybrany');
  await expect(dane(page)).toHaveCount(0);
  await bezUwag(page, 'droga liczby belki stalowej');
  expect(await bledyOdstepow(page)).toEqual([]);

  await skadLiczba(page).getByRole('list').getByRole('button', { name: /147,7/ }).click();
  await skadLiczba(page).getByRole('button', { name: /^Profil/ }).click();
  await expect(skadLiczba(page)).toHaveCount(0);
  await expect(dane(page).getByRole('combobox', { name: 'Profil' })).toBeVisible();
});

test('Escape cofa drogę o jeden poziom, a klawisz grupy wraca do danych', async ({ page }) => {
  await otworz(page);
  await otworzWidok(page, 'Obliczenia');
  await rozdzial(page, 'stal-zginanie').click();
  await page.locator('[data-rozdzial="stal-zginanie"]').getByRole('button', { name: /skąd ta liczba$/ }).first().click();
  await skadLiczba(page).getByRole('list').getByRole('button', { name: /23,35/ }).click();
  await expect(skadLiczba(page).getByRole('list').getByRole('button', { name: /10,55/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(skadLiczba(page).getByRole('button', { name: 'Wróć do danych' })).toBeVisible();
  await page.keyboard.press('d');
  await expect(skadLiczba(page)).toHaveCount(0);
  await expect(dane(page).getByRole('button', { name: /^Rozpiętość/ })).toHaveAttribute('aria-expanded', 'true');
});

const uchwyt = (page: Page): Locator => page.getByRole('slider', { name: 'Belka poprzeczna 1' });

const Z_BELKA = ustawKtoTrzyma(START, 'belki');

async function naMetr(page: Page): Promise<Px> {
  const kamera = await ustoi(page, async () => await rysunek(page).getAttribute('data-kamera'));

  return rzutKierunku(JSON.parse(kamera!) as Kamera, { x: 1, y: 0, z: 0 });
}

test('belka poprzeczna idzie za ręką, odpowiedź zmienia się w trakcie, Esc oddaje stare miejsce, a całe przeciągnięcie to jedno cofnięcie', async ({ page }) => {
  await otworz(page);
  await ktoTrzyma(page, 'Belki').click();
  await expect(uchwyt(page)).toHaveAttribute('aria-valuetext', '3,00\u202fm od lewej podpory');
  await bezUwag(page);

  const [dx, dy] = await naMetr(page);
  const kolko = await poRuchu(page, uchwyt(page).locator('[class*="_pole_"]'));
  const [x, y] = [kolko.x + kolko.width / 2, kolko.y + kolko.height / 2];
  const naDystans = (m: number) => page.mouse.move(x + m * dx, y + m * dy, { steps: 6 });

  await page.mouse.move(x, y);
  await page.mouse.down();
  await naDystans(-2.8);
  await expect(uchwyt(page)).toHaveAttribute('aria-valuetext', '0,20\u202fm od lewej podpory');
  await expect(odpowiedz(page)).toHaveText(zdanie(przesunStezenie(Z_BELKA, 0, 0.2 / 6)));
  await page.keyboard.press('Escape');
  await expect(odpowiedz(page)).toHaveText(zdanie(Z_BELKA));
  await page.mouse.up();

  await page.mouse.move(x, y);
  await page.mouse.down();
  await naDystans(-1.5);
  await page.mouse.up();
  await expect(uchwyt(page)).toHaveAttribute('aria-valuetext', '1,50\u202fm od lewej podpory');
  await expect(odpowiedz(page)).toHaveText(zdanie(przesunStezenie(Z_BELKA, 0, 0.25)));

  await page.keyboard.press('ControlOrMeta+z');
  await expect(uchwyt(page)).toHaveAttribute('aria-valuetext', '3,00\u202fm od lewej podpory');

  await uchwyt(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect(uchwyt(page)).toHaveAttribute('aria-valuetext', '3,05\u202fm od lewej podpory');
  await page.keyboard.press('Delete');
  await expect(ktoTrzyma(page, 'Nic')).toHaveAttribute('aria-pressed', 'true');
});

test('po przybliżeniu w oknie na pół ekranu przycisk „Cała belka” nie wchodzi na podpis', async ({ page }) => {
  await otworz(page);
  await page.setViewportSize({ width: 820, height: 800 });
  await naMetr(page);
  const srodek = (await rysunek(page).boundingBox())!;
  await page.mouse.move(srodek.x + srodek.width * 0.7, srodek.y + srodek.height / 2);
  await page.mouse.wheel(0, -600);
  await expect(page.getByRole('button', { name: 'Cała belka' })).toBeVisible();
  await bezUwag(page);
});

test('kto prosi o mniej ruchu, widzi od razu gotowy kształt i nie ma czego powtarzać', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await otworz(page);
  await expect(rysunek(page)).toContainText('to już tylko pokaz');
  await expect(page.getByRole('button', { name: 'Jeszcze raz' })).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await ktoTrzyma(page, 'Belki').click();
  await ktoTrzyma(page, 'Nic').click();
  await expect(page.getByRole('button', { name: 'Jeszcze raz' })).toBeVisible();
});

for (const [width, height] of [[1366, 690], [1280, 640]] as const) {
  test(`w oknie ${width}×${height} odpowiedź, pytanie i dane widać bez przewijania`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await otworz(page);

    for (const co of [odpowiedz(page), page.getByRole('heading', { name: 'Kto trzyma górny pas?' }), ktoTrzyma(page, 'Płyta'), page.getByRole('button', { name: 'Weź IPE 360' }), dane(page).getByRole('button', { name: /^Stal/ })]) {
      await expect(co).toBeInViewport({ ratio: 1 });
    }

    await expect(rysunek(page).getByText('6,00\u202fm')).toBeInViewport({ ratio: 1 });
  });
}

test.describe('pierwsze uruchomienie', () => {
  test.use({ pierwszyRaz: true });

  test('karta „Belka stalowa” otwiera belkę, którą od razu można zmieniać', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Belka stalowa', exact: true }).click();
    await expect(odpowiedz(page)).toHaveText(zdanie(START));
    await ktoTrzyma(page, 'Płyta').click();
    await expect(odpowiedz(page)).toHaveText(zdanie(ustawKtoTrzyma(START, 'plyta')));
  });
});
