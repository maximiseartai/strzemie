/** Układy z uczelni narysowane prawdziwą myszą, po jednym na każdy rodzaj gestu. Wszystkie dwadzieścia, z reakcjami jak w źródle, sprawdza na modelu testy/uklad-model.test.ts. */
import { appendFileSync } from 'node:fs';
import type { Uklad } from '@strzemie/uklady';
import { reakcjaWezla, stanTeraz } from '@strzemie/uklady';
import { policzony, roznica } from '../testy/uklad-pomoc.ts';
import { narysuj, Reka, rysunek, schematyNaKazdyGest } from './rysownik.ts';
import { punkt, SCHEMATY, ukladZe } from './schematy.ts';
import { expect, test } from './zaplecze.ts';

test.use({ pierwszyRaz: true });
test.beforeEach(({ browserName }, info) => { test.skip(browserName !== 'chromium' || info.project.name === 'telefon', 'Ta sama mysz i ten sam kod w każdej przeglądarce. Palec ma własny test.'); });

for (const s of schematyNaKazdyGest(SCHEMATY)) {
  test(`${s.nr}. ${s.nazwa}`, async ({ page, serwer }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Narysuj sam' }).click();
    await expect(rysunek(page)).toBeVisible();
    const r = new Reka(page);
    await narysuj(r, s);
    await expect(page.getByText('Zapisano', { exact: true })).toBeAttached();
    const narysowany = (await serwer.projekt()) as unknown as Uklad;
    expect(roznica(ukladZe(s), narysowany)).toBeNull();
    const stan = stanTeraz(policzony(narysowany));
    for (const [i, zrodlo] of Object.entries(s.reakcje ?? {})) {
      const w = punkt(s.wezly[Number(i)]!);
      const { sila } = reakcjaWezla(stan, narysowany.wezly.findIndex((q) => Math.hypot(q.x - w.x, q.y - w.y, q.z - w.z) < 2e-3));
      if (zrodlo.x !== undefined) expect(Math.abs(sila[0] - zrodlo.x), `reakcja w prawo w węźle ${i}`).toBeLessThan(s.tolerancja ?? 0.01);
      if (zrodlo.y !== undefined) expect(Math.abs(sila[1] - zrodlo.y), `reakcja w górę w węźle ${i}`).toBeLessThan(s.tolerancja ?? 0.01);
    }
    test.info().annotations.push({ type: 'koszt', description: `${r.klikniecia} kliknięć, ${r.klawisze} klawiszy, ${r.czas.toFixed(0)} s` });
    // Porównanie z prototypem z research/24 robi się z pliku wskazanego z zewnątrz.
    if (process.env.STRZEMIE_POMIAR) appendFileSync(process.env.STRZEMIE_POMIAR, `${JSON.stringify({ nr: s.nr, klikniecia: r.klikniecia, klawisze: r.klawisze, czas: r.czas })}\n`);
  });
}
