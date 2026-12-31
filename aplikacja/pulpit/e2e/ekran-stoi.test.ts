import { gdzieSieRusza } from '../../web/e2e/ruch-na-ekranie.ts';
import { expect, test, zacznijOdBelki } from './aplikacja.ts';

for (const widok of ['Wykresy', 'Obliczenia', '3D']) {
  test(`w zbudowanym programie widok „${widok}” stoi w każdym oknie, także gdy pasek przewijania zajmuje miejsce`, async ({ odSrodka }) => {
    const { okno } = await odSrodka();
    await zacznijOdBelki(okno);
    await okno.getByRole('navigation', { name: 'Widok' }).getByRole('button', { name: widok, exact: true }).click();
    const wiekszeNizEkranMaszyny = await okno.context().newCDPSession(okno);

    expect(await gdzieSieRusza(okno, async ({ width, height }) => {
      await wiekszeNizEkranMaszyny.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
    })).toEqual([]);
  });
}
