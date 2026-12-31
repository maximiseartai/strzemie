import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { rozpakuj, rozpakujBajty } from '@strzemie/wymiana';
import { poUlozeniu } from './papier.ts';
import { expect, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });

interface PlikWorda {
  readonly nazwa: string;
  readonly dokument: string;
  readonly obraz: (nr: number) => Promise<Uint8Array | null>;
}

async function pobierz(page: Page): Promise<PlikWorda> {
  await poUlozeniu(page);
  const [plik] = await Promise.all([page.waitForEvent('download', { timeout: 60_000 }), page.getByRole('button', { name: 'Word, pobierz plik' }).click()]);
  const bajty = new Uint8Array(await readFile((await plik.path())!));
  const [tekst, surowe] = await Promise.all([rozpakuj(bajty, 'plik Worda'), rozpakujBajty(bajty, 'plik Worda')]);

  return { nazwa: plik.suggestedFilename(), dokument: (await tekst('word/document.xml'))!, obraz: (nr) => surowe(`word/media/obraz${nr}.png`) };
}

const ILE_KOLOROW = 6;

const PIKSELI_NA_MM = (4 * 96) / 25.4;

const EMU_NA_MM = 36_000;

async function coNaObrazie(page: Page, png: Uint8Array): Promise<{ readonly szerokosc: number; readonly kolorow: number }> {
  return page.evaluate(async (bajty) => {
    const obraz = await createImageBitmap(await (await fetch(`data:image/png;base64,${bajty}`)).blob());
    const plotno = new OffscreenCanvas(obraz.width, obraz.height);
    const pedzel = plotno.getContext('2d')!;
    pedzel.drawImage(obraz, 0, 0);
    const piksele = new Uint32Array(pedzel.getImageData(0, 0, obraz.width, obraz.height).data.buffer);

    return { szerokosc: obraz.width, kolorow: new Set(piksele).size };
  }, Buffer.from(png).toString('base64'));
}

async function samoZebro(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Strop', exact: true }).click();

  await page.getByRole('button', { name: 'Drukuj' }).click();

  const okno = page.getByRole('dialog', { name: 'Opis' });
  await okno.getByRole('button', { name: 'Pozycje' }).click();

  for (const nazwa of ['Poz. 1. Płyta stropu', 'Poz. 3. Podciąg', 'Poz. 4. Słup', 'Poz. 5. Stopa']) await page.getByRole('checkbox', { name: nazwa }).uncheck();

  return okno;
}

test('opis stropu w Wordzie: tabele i wzory są prawdziwe', async ({ page }) => {
  await samoZebro(page);
  await page.getByRole('button', { name: 'Pełne kroki' }).click();
  await page.keyboard.press('Escape');

  const { nazwa, dokument } = await pobierz(page);
  expect(nazwa).toBe('Strop hali.docx');
  expect(dokument).toContain('Poz. 2. Żebro');
  expect(dokument).not.toContain('Poz. 3. Podciąg spełnia');
  expect(dokument.match(/<w:tbl>/g)!.length).toBeGreaterThan(5);
  expect(dokument.match(/<m:oMathPara>/g)!.length).toBeGreaterThan(50);
});

test('opis stropu w Wordzie: rysunki są ostre i niepuste', async ({ page }) => {
  const okno = await samoZebro(page);
  await page.keyboard.press('Escape');
  const { dokument, obraz } = await pobierz(page);

  const szerokosci = [...dokument.matchAll(/<wp:extent cx="(\d+)"/g)].map(([, cx]) => Number(cx) / EMU_NA_MM);
  expect(szerokosci.length).toBeGreaterThan(3);

  for (const [i, mm] of szerokosci.entries()) {
    const { szerokosc, kolorow } = await coNaObrazie(page, (await obraz(i + 1))!);
    expect(kolorow, `obraz ${i + 1}`).toBeGreaterThan(ILE_KOLOROW);
    expect(szerokosc, `obraz ${i + 1}`).toBeGreaterThanOrEqual(Math.floor(mm * PIKSELI_NA_MM) - 8);
  }

  await expect(okno.getByRole('button', { name: 'Word, pobierz plik' })).toBeEnabled();
});
