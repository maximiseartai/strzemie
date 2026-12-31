import type { Page } from '@playwright/test';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { ocen, ulozRozmowe, zadajPytania } from '@strzemie/obrona';
import { bezUwag } from './axe.ts';
import { odczytaj } from './lista.ts';
import { bledyOdstepow } from './odstepy-ekranu.ts';
import { rysunek } from './rysownik.ts';
import { expect, test, wpisz, zMenu } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

const LAPTOPY = [{ width: 1366, height: 677 }, { width: 1280, height: 629 }] as const;

const PYTANIA = zadajPytania(zbudujZaczatek('projekt'));

const ROZMOWA = ulozRozmowe(PYTANIA);

const pytanie = (page: Page) => page.getByRole('form', { name: 'Pytanie' });

const przycisk = (page: Page, name: string) => pytanie(page).getByRole('button', { name, exact: true });

async function przedObrona(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Rama z projektu' }).click();
  await expect(rysunek(page)).toBeVisible();
  await zMenu(page, 'Przed obroną');
  await expect(pytanie(page).getByRole('heading')).toHaveText(ROZMOWA[0]!.tresc.tekst);
}

const pozaOknem = (page: Page): Promise<string[]> => page.getByRole('main').evaluate((ekran) => {
  const [tresc] = ekran.querySelectorAll('form');

  if (!tresc) return ['nie ma pytania'];
  const rzeczy = [...tresc.querySelectorAll('h1, button, input[inputmode]'), ...ekran.querySelectorAll('svg[role=img]')];

  const poza = rzeczy.filter((e) => {
    const { top, bottom, right } = e.getBoundingClientRect();

    return top < ekran.getBoundingClientRect().top || bottom > innerHeight || right > innerWidth;
  });

  return [...(tresc.scrollTop > 0 ? ['pytanie jest przewinięte'] : []), ...poza.map((e) => e.textContent || e.getAttribute('aria-label') || e.tagName)];
});

const miejscaRysunkow = (page: Page): Promise<number[]> => odczytaj(page.getByRole('main').locator('svg[role=img]'), (rysunki) => rysunki.map((e) => Math.round(e.getBoundingClientRect().top)));

async function miesciSie(page: Page, co: string): Promise<void> {
  for (const okno of LAPTOPY) {
    await page.setViewportSize(okno);
    await expect.poll(() => pozaOknem(page), `${co}, okno ${okno.width} × ${okno.height}`).toEqual([]);
    expect.soft(await bledyOdstepow(page), `${co}, okno ${okno.width} px`).toEqual([]);
  }
}

test('cała rozmowa na laptopie: pytanie, przyciski i rysunki mieszczą się bez przewijania, a „Nie wiem” wyjaśnia bez słowa „źle”', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Rozmowa jest na komputer.');
  await przedObrona(page);

  for (const [nr, p] of ROZMOWA.entries()) {
    await expect(pytanie(page).getByRole('heading')).toHaveText(p.tresc.tekst);
    await expect(pytanie(page)).toContainText(`pytanie ${nr + 1} z ${ROZMOWA.length}`);
    await miesciSie(page, p.id);
    const przed = await miejscaRysunkow(page);

    await przycisk(page, 'Nie wiem').click();
    await expect(pytanie(page).getByRole('button', { name: /^(?:Dalej|Zakończ)$/ })).toBeVisible();
    expect(await miejscaRysunkow(page), `${p.id}: liczby pod nazwami nie przesuwają rysunków`).toEqual(przed);
    await expect(pytanie(page)).toContainText(p.krok.zrodlo);
    await expect(pytanie(page)).not.toContainText('Źle');
    await miesciSie(page, `${p.id} z odpowiedzią`);
    await przycisk(page, nr === ROZMOWA.length - 1 ? 'Zakończ' : 'Dalej').click();
  }

  const koniec = page.getByRole('region', { name: 'Koniec rozmowy' });

  await expect(koniec.getByRole('heading')).toHaveText(`Do powtórki: ${ROZMOWA.length} z ${ROZMOWA.length}`);
  await koniec.getByRole('button', { name: ROZMOWA[0]!.tresc.tekst }).click();
  await przycisk(page, 'Górę rygla').click();
  await expect(pytanie(page)).toContainText('Dobrze');
  await przycisk(page, 'Zakończ').click();
  await expect(koniec.getByRole('listitem')).toHaveCount(ROZMOWA.length - 1);
  await koniec.getByRole('button', { name: 'Jeszcze raz, inne pytania' }).click();
  await expect(pytanie(page).getByRole('heading')).toHaveText(ulozRozmowe(PYTANIA, [ROZMOWA.map((q) => q.id)])[0]!.tresc.tekst);
});

test('odpowiedź z liczbą i droga do obliczeń: powrót prowadzi do tego samego pytania', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Rozmowa jest na komputer.');
  await page.setViewportSize(LAPTOPY[0]);
  await przedObrona(page);
  await bezUwag(page, 'pytanie z wyborem');
  await przycisk(page, 'Dół rygla').click();
  await expect(pytanie(page)).toContainText('Źle');
  await bezUwag(page, 'zła odpowiedź');
  await przycisk(page, 'Dalej').click();

  const otwarte = new Set<string>();
  const zLiczba = ROZMOWA[1]!;

  if (zLiczba.odpowiedz.rodzaj !== 'liczba') throw new Error(zLiczba.id);
  const { wartosc } = zLiczba.odpowiedz.wlasciwa;

  await wpisz(pytanie(page).getByRole('textbox'), wartosc.toFixed(2).replace('.', ','));
  await expect(pytanie(page)).toContainText('Dobrze');
  await bezUwag(page, 'dobra liczba');
  await expect(przycisk(page, 'Pokaż w obliczeniach')).toHaveCount(0);
  await przycisk(page, 'Dalej').click();

  for (const p of ROZMOWA.slice(2)) {
    await expect(pytanie(page).getByRole('heading')).toHaveText(p.tresc.tekst);
    await przycisk(page, 'Nie wiem').click();
    const { element, wObliczeniach } = ocen(p, { rodzaj: 'nieWiem' }).miejsce;

    if (wObliczeniach !== null && !otwarte.has(element)) {
      otwarte.add(element);
      await przycisk(page, 'Pokaż w obliczeniach').click();
      await expect(page.getByRole('main').locator(`[data-sprawdzenie="${wObliczeniach}"], [data-rozdzial]`).getByRole('button', { expanded: true }).first()).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(pytanie(page).getByRole('heading')).toHaveText(p.tresc.tekst);
      await expect(pytanie(page)).toContainText(p.krok.zrodlo);
    }

    await pytanie(page).getByRole('button', { name: /^(?:Dalej|Zakończ)$/ }).click();
  }

  expect([...otwarte].toSorted()).toEqual(['rygiel', 'slup', 'stopa']);
});
