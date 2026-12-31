import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { rozpakuj, rozpakujBajty } from '@strzemie/wymiana';
import { poUlozeniu } from './papier.ts';
import { doDruku, expect, test, zMenu } from './zaplecze.ts';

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

async function coNaObrazie(page: Page, png: Uint8Array): Promise<{ readonly szerokosc: number; readonly wysokosc: number; readonly kolorow: number; readonly ciemnych: number }> {
  return page.evaluate(async (bajty) => {
    const obraz = await createImageBitmap(new Blob([new Uint8Array(bajty)], { type: 'image/png' }));
    const plotno = new OffscreenCanvas(obraz.width, obraz.height);
    const pedzel = plotno.getContext('2d')!;
    pedzel.drawImage(obraz, 0, 0);
    const { data } = pedzel.getImageData(0, 0, obraz.width, obraz.height);
    const piksele = new Uint32Array(data.buffer);
    let ciemne = 0;

    for (let i = 0; i < data.length; i += 4) if (data[i]! + data[i + 1]! + data[i + 2]! < 300) ciemne++;

    return { szerokosc: obraz.width, wysokosc: obraz.height, kolorow: new Set(piksele).size, ciemnych: ciemne / piksele.length };
  }, [...png]);
}

test('opis stropu w Wordzie: tabele i wzory są prawdziwe, a rysunki ostre i niepuste', async ({ page, isMobile }) => {
  test.slow();
  await page.goto('/');
  await page.getByRole('button', { name: 'Strop', exact: true }).click();

  if (isMobile) await doDruku(page, 'Opis obliczeń');
  else await page.getByRole('button', { name: 'Drukuj' }).click();

  const okno = page.getByRole('dialog', { name: 'Opis' });
  await okno.getByRole('button', { name: 'Pozycje' }).click();

  for (const nazwa of ['Poz. 1. Płyta stropu', 'Poz. 3. Podciąg', 'Poz. 4. Słup', 'Poz. 5. Stopa']) await page.getByRole('checkbox', { name: nazwa }).uncheck();
  await page.getByRole('button', { name: 'Pełne kroki' }).click();
  await page.keyboard.press('Escape');

  const { nazwa, dokument, obraz } = await pobierz(page);
  expect(nazwa).toBe('Strop hali.docx');
  expect(dokument).toContain('Poz. 2. Żebro');
  expect(dokument).not.toContain('Poz. 3. Podciąg spełnia');
  expect(dokument.match(/<w:tbl>/g)!.length).toBeGreaterThan(5);
  expect(dokument.match(/<m:oMathPara>/g)!.length).toBeGreaterThan(50);

  const szerokosci = [...dokument.matchAll(/<wp:extent cx="(\d+)"/g)].map(([, cx]) => Number(cx) / EMU_NA_MM);
  expect(szerokosci.length).toBeGreaterThan(3);

  for (const [i, mm] of szerokosci.entries()) {
    const { szerokosc, kolorow } = await coNaObrazie(page, (await obraz(i + 1))!);
    expect(kolorow, `obraz ${i + 1}`).toBeGreaterThan(ILE_KOLOROW);
    expect(szerokosc, `obraz ${i + 1}`).toBeGreaterThanOrEqual(Math.floor(mm * PIKSELI_NA_MM) - 8);
  }

  await expect(okno.getByRole('button', { name: 'Word, pobierz plik' })).toBeEnabled();
});

const NAJWIECEJ_CIEMNYCH = [{ opis: /^Moment zginający/, udzial: 0.035 }, { opis: /^Obciążenie charakterystyczne, STA/, udzial: 0.06 }] as const;

test('wykresy ramy w Wordzie mają jasne wypełnienie, tak jak na kartce', async ({ page, isMobile }) => {
  test.slow();
  await page.goto('/');
  await page.getByRole('button', { name: 'Rama z projektu', exact: true }).click();

  if (isMobile) await zMenu(page, 'Opis obliczeń');
  else await page.getByRole('banner').getByRole('button', { name: 'Drukuj' }).click();

  const { dokument, obraz } = await pobierz(page);
  const rysunki = [...dokument.matchAll(/<wp:docPr id="(\d+)" name="[^"]*" descr="([^"]*)"/g)].map(([, nr, opis]) => ({ nr: Number(nr), opis: opis! }));

  for (const { opis, udzial } of NAJWIECEJ_CIEMNYCH) {
    const tego = rysunki.filter((r) => opis.test(r.opis));
    expect(tego.length).toBeGreaterThan(1);

    for (const r of tego) expect((await coNaObrazie(page, (await obraz(r.nr))!)).ciemnych, r.opis).toBeLessThan(udzial);
  }
});
