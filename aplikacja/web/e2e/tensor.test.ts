import type { Page } from '@playwright/test';
import { czteryCyfry } from '@strzemie/metody';
import { glowne, hipotezaHubera, hipotezaTreski, naPlaszczyznie, odksztalceniaZNaprezen, type Tensor } from '@strzemie/silnik';
import { bezUwag } from './axe.ts';
import { expect, przeciagnij, test, wpisz, zMenu } from './zaplecze.ts';

const Z_WYKLADU: Tensor = { 11: 120, 22: -69, 33: -96, 12: 32, 13: 16, 23: 24 };

const odpowiedzi = (page: Page) => page.getByRole('region', { name: 'Odpowiedź' });

const pole = (page: Page, nazwa: string) => page.getByRole('textbox', { name: nazwa, exact: true });

async function otworz(page: Page): Promise<void> {
  await page.goto('/');
  await zMenu(page, 'Stan naprężenia');
  await expect(page.getByRole('menu')).toHaveCount(0);
}

async function wybierzZadanie(page: Page, nazwa: string): Promise<void> {
  await page.getByRole('combobox', { name: 'Zadanie', exact: true }).click();
  await page.getByRole('option', { name: nazwa, exact: true }).click();
}

async function otworzKrok(page: Page, id: string) {
  const krok = page.locator(`[data-krok-metody="${id}"]`);
  await krok.locator('h3 button').click();

  return krok;
}

test('tensor z wykładu: naprężenia główne, hipotezy, płaszczyzna i odkształcenia', async ({ page }) => {
  await otworz(page);

  for (const [nazwa, v] of [['σ₁₁, MPa', 120], ['σ₂₂, MPa', -69], ['σ₃₃, MPa', -96], ['σ₁₂, MPa', 32], ['σ₃₁, MPa', 16], ['σ₂₃, MPa', 24]] as const) await wpisz(pole(page, nazwa), String(v));

  await expect(pole(page, 'σ₂₁, MPa')).toHaveValue('32');
  await expect(odpowiedzi(page).getByRole('heading')).toHaveText(`σ1 = ${czteryCyfry(glowne(Z_WYKLADU).wartosci[0])} MPa`);
  await expect(odpowiedzi(page)).toContainText(`Huber daje ${czteryCyfry(hipotezaHubera(Z_WYKLADU))} MPa, a Treska ${czteryCyfry(hipotezaTreski(Z_WYKLADU))} MPa`);
  await expect(page.locator('[data-krok-metody="niezmienniki"] h3')).toContainText('866');
  await expect((await otworzKrok(page, 'glowne')).getByRole('region')).toHaveCount(2);
  await expect((await otworzKrok(page, 'aksjator')).getByRole('region', { name: 'Dewiator w kierunkach głównych jako dwa czyste ścinania' })).toContainText(czteryCyfry(glowne(Z_WYKLADU).wartosci[0] - (120 - 69 - 96) / 3));

  const eps = odksztalceniaZNaprezen(Z_WYKLADU, { EMPa: 210_000, nu: 0.3 });
  await expect(await otworzKrok(page, 'hooke')).toContainText(czteryCyfry(2000 * eps['12']));

  await page.getByRole('button', { name: 'Płaszczyzna', exact: true }).click();
  await wpisz(pole(page, 'n₃'), '0');
  const q = naPlaszczyznie(Z_WYKLADU, [1, 1, 0])!;
  await expect(page.getByText(`Na tej płaszczyźnie σ = ${czteryCyfry(q.sigma)} MPa, a τ = ${czteryCyfry(q.tau)} MPa.`)).toBeVisible();
});

test('kostka: w kierunkach głównych ścinanie znika, a ręka obraca ją dowolnie', async ({ page, isMobile }) => {
  await otworz(page);
  const scinanie = page.locator('[data-rodzaj="scinanie"]');
  await expect(scinanie).toHaveCount(6);
  await page.getByRole('button', { name: 'Usuń ścinanie' }).click();
  await expect(scinanie).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Kostka naprężeń w kierunkach głównych, bez ścinania' })).toBeVisible();

  const obrot = page.getByRole('slider', { name: 'Obrót do kierunków głównych' });
  await obrot.fill('50');
  await expect(scinanie).toHaveCount(6);

  const kostka = page.getByRole('group', { name: /^Obracana kostka/ });

  if (isMobile) await kostka.press('Shift+ArrowRight');
  else await przeciagnij(page, kostka.locator('circle'), 60, 20);

  await expect(obrot).toHaveAttribute('aria-valuetext', 'obrócona ręką');
  await page.getByRole('button', { name: 'Wróć do osi' }).click();
  await expect(page.getByText('σ₁₁ 100')).toBeVisible();
});

test('odkształcenia z przemieszczeń przechodzą w naprężenia, a zły wzór mówi, co poprawić', async ({ page }) => {
  await otworz(page);
  await wybierzZadanie(page, 'Odkształcenia z przemieszczeń');
  await expect(await otworzKrok(page, 'tensorOdksztalcenia')).toContainText('znikają w punkcie (0; 0; −1)');

  const u1 = page.getByRole('textbox', { name: 'u₁ =' });
  await u1.fill('2x1^2 - 3x4');
  await expect(page.getByText('Zmienne to x1, x2 i x3', { exact: false })).toBeVisible();
  await expect(odpowiedzi(page).getByRole('heading')).toHaveText('Popraw wzór');
  await u1.fill('2x1^2 - 5x2');
  await expect(odpowiedzi(page).getByRole('heading')).toHaveText('ε12 = −2');

  await page.getByRole('button', { name: /^Policz naprężenia/ }).click();
  await expect(pole(page, 'ε₁₂, ‰')).toHaveValue('-2');
  await expect(page.locator('[data-krok-metody]').first()).toContainText('Naprężenia z prawa Hooke’a');
});

test('równania równowagi: spełnione, a po zmianie siły wskazany jest kierunek', async ({ page }) => {
  await otworz(page);
  await wybierzZadanie(page, 'Równania równowagi');
  await expect(odpowiedzi(page).getByRole('heading')).toHaveText('Równowaga jest spełniona');
  await page.getByRole('textbox', { name: 'G₂ =' }).fill('x2 - x3');
  await expect(odpowiedzi(page)).toContainText('Suma sił nie jest zerem w kierunku 2.');
});

test('strona nie ma błędów dostępności', async ({ page }) => {
  await otworz(page);
  await otworzKrok(page, 'kierunki');

  await bezUwag(page, 'stan naprężenia', { takzeLekkie: true });
});
