/** Rdzeń przekroju: siłę się chwyta i przesuwa, a oś obojętna, strefa rozciągana i liczby idą za nią. */
import type { Page } from '@playwright/test';
import { dane, expect, otworzGrupe, przeciagnij, test, wpisz, zamknijGrupe } from './zaplecze.ts';

async function otworzRdzen(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('slider', { name: 'Miejsce przekroju' }).press('Enter');
  await page.getByRole('button', { name: 'Rdzeń', exact: true }).click();
}
const rysunek = (page: Page) => page.getByRole('group', { name: /^Rdzeń przekroju\. Siła/ });
const sila = (page: Page) => rysunek(page).locator('[data-sila]');
const mimosrod = (page: Page) => page.getByRole('textbox', { name: 'Mimośród w górę, mm' });
const zdanie = (page: Page) => page.getByRole('status').filter({ hasText: /przekrój|Przekrój|beton|przekroju/ });

test('póki siła jest w rdzeniu, cały przekrój jest ściskany, a po wyjściu z niego już nie', async ({ page }) => {
  await otworzRdzen(page);
  await expect(zdanie(page)).toHaveText('Cały przekrój jest ściskany.');
  // Prostokąt 300 × 500: rdzeń sięga 83 mm w górę. Przy 500 kN naprężenie na dole to -3,33·(1 - e/83,3) MPa.
  await mimosrod(page).fill('83');
  await expect(zdanie(page)).toHaveText('Cały przekrój jest ściskany.');
  await mimosrod(page).fill('100');
  await expect(zdanie(page)).toHaveText('Część przekroju jest rozciągana.');
  await expect(rysunek(page).getByText('+0,7')).toHaveCount(2);
  await expect(rysunek(page).getByText('−7,3')).toHaveCount(2);
  await mimosrod(page).fill('200');
  await expect(zdanie(page)).toHaveText('Rozciągany beton pęknie.');
});

test('przeciąganie zmienia mimośród, oś obojętną i liczby w tej samej klatce', async ({ page }) => {
  await otworzRdzen(page);
  await przeciagnij(page, sila(page), 0, -30);
  await expect(zdanie(page)).not.toHaveText('Cały przekrój jest ściskany.');
  const poPuszczeniu = await mimosrod(page).inputValue();
  expect(Number(poPuszczeniu)).toBeGreaterThan(90);
  // Mysz trzyma siłę, więc wskaźnik jest przechwycony i zdarzenie niżej trafia do niej tak samo jak ruch ręki.
  const r = (await sila(page).boundingBox())!;
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  // Zdarzenie i odczyt w jednym zadaniu przeglądarki, bez czekania na cokolwiek: wszystko trafia do tej klatki, w której ruszyła się ręka.
  const [przed, po] = await sila(page).evaluate((el) => {
    const svg = el.closest('svg')!;
    const stan = () => ({ sila: el.getAttribute('transform'), liczby: [...svg.querySelectorAll('text')].map((t) => t.textContent), pole: (document.querySelector('[aria-label="Mimośród w górę, mm"]') as HTMLInputElement).value });
    const a = stan();
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 1, clientX: r.x + r.width / 2 + 14, clientY: r.y + r.height / 2 - 14 }));
    return [a, stan()];
  });
  expect(po!.sila).not.toBe(przed!.sila);
  expect(po!.liczby).not.toEqual(przed!.liczby);
  expect(po!.pole).not.toBe(przed!.pole);
  await page.mouse.up();
});

test('charakterystyki, przekrój z prętami i powrót do naprężeń', async ({ page }) => {
  await otworzRdzen(page);
  await page.getByRole('button', { name: 'Charakterystyki' }).click();
  const tabela = page.getByRole('table', { name: 'Charakterystyki przy zginaniu' });
  await expect(tabela.getByRole('row', { name: /Moment bezwładności/ }).getByRole('cell')).toHaveText([/^312\s500$/, /^112\s500$/]);
  await page.getByRole('button', { name: 'Beton i pręty' }).click();
  await expect(tabela.getByRole('row', { name: /Moment bezwładności/ }).getByRole('cell').first()).not.toHaveText(/^312\s500$/);
  await tabela.getByRole('row', { name: /^Wskaźnik/ }).getByRole('button').click();
  await expect(page.getByRole('dialog')).toContainText('naprężenie na krawędzi');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Naprężenia', exact: true }).click();
  await page.getByRole('button', { name: 'Siły i pręty' }).click();
  // Cztery pręty 20 w środku belki: ξ = 1257·434,8 / (300·457·21,43) = 0,186 i ζ = 1 - 0,186 / 2.
  await expect(page.getByRole('table', { name: 'Strefa ściskana przy pełnym wykorzystaniu' }).getByRole('cell')).toHaveText(['0,186', '0,493', '0,907', '0,92%']);
});

test('pasek od 320 do 560 px: nic nie wystaje i siłę dalej da się chwycić', async ({ page }) => {
  test.skip(page.viewportSize()!.width < 1000, 'Na telefonie panel ma szerokość ekranu.');
  await otworzRdzen(page);
  await page.getByRole('button', { name: 'Charakterystyki' }).click();
  const krawedz = page.getByRole('separator', { name: 'Szerokość szczegółów' });
  await krawedz.press('Home');
  for (const szerokosc of [320, 384, 448, 512, 560]) {
    await expect(krawedz).toHaveAttribute('aria-valuenow', String(szerokosc));
    const wystaje = await rysunek(page).evaluate(async (svg) => {
      await new Promise((gotowe) => { requestAnimationFrame(() => requestAnimationFrame(gotowe)); });
      let panel = svg.parentElement!;
      while (!panel.querySelector('table')) panel = panel.parentElement!;
      const { left, right } = panel.getBoundingClientRect();
      return [...panel.querySelectorAll('svg text, input, button, td, th, p')].flatMap((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 1 && (r.right > right + 0.5 || r.left < left - 0.5) ? [e.textContent || e.tagName] : [];
      });
    });
    expect.soft(wystaje, `${szerokosc} px`).toEqual([]);
    await wpisz(mimosrod(page), '40');
    await sila(page).evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await przeciagnij(page, sila(page), 0, -20);
    expect.soft(Number(await mimosrod(page).inputValue()), `${szerokosc} px`).toBeGreaterThan(60);
    await krawedz.press('Shift+ArrowLeft');
  }
});

test('siła podłużna z belki: rysunek zaczyna od niej, a po próbach można do niej wrócić', async ({ page }) => {
  await page.goto('/');
  await otworzGrupe(page, 'Obciążenia');
  await page.getByRole('button', { name: 'Dodaj: Obciążenie' }).click();
  await page.getByRole('menuitem', { name: 'Siła', exact: true }).click();
  await wpisz(page.getByRole('textbox', { name: 'Siła 1, wartość, kN' }), '400');
  await dane(page).getByRole('combobox', { name: 'Kierunek' }).click();
  await page.getByRole('option', { name: 'Wzdłuż', exact: true }).click();
  await zamknijGrupe(page);
  await page.getByRole('slider', { name: 'Miejsce przekroju' }).press('Enter');
  await wpisz(page.getByRole('textbox', { name: 'Miejsce od lewej, m' }), '2');
  await page.getByRole('button', { name: 'Rdzeń', exact: true }).click();
  // Belkę wzdłuż trzyma lewa podpora, więc odcinek przed siłą jest rozciągany całą jej wartością.
  await expect(page.getByRole('textbox', { name: 'Siła rozciągająca, kN' })).toHaveValue('400');
  const zBelki = await mimosrod(page).inputValue();
  await expect(page.getByRole('button', { name: 'Siła z tej belki' })).toBeHidden();
  await wpisz(mimosrod(page), '0');
  await expect(zdanie(page)).toHaveText('Cały przekrój jest rozciągany.');
  await page.getByRole('button', { name: 'Siła z tej belki' }).click();
  await expect(mimosrod(page)).toHaveValue(zBelki);
});
