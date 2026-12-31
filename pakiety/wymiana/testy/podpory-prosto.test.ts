import { policzUklad, type Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { p, trzyma, uklad, UTWIERDZENIE, w } from '../../uklady/testy/pomoc.ts';
import { silyUkladu, sprawdzSily, wczytajSaf, wczytajStr, zapiszSaf, zapiszStr } from '../src/index.ts';

const zWalkiem = (kat: number): Uklad => uklad({
  wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 6, 5, trzyma({ y: true }, { z: kat }))], prety: [p('AB', 'A', 'B'), p('BC', 'B', 'C')],
  obciazenia: [{ rodzaj: 'liniowe', prety: ['BC'], x1: 0, x2: 5, q1: 12, q2: 4 }, { rodzaj: 'silaWezla', wezel: 'B', P: 9, pochylenie: 90 }, { rodzaj: 'osiadanie', wezel: 'C', ruch: { y: -15 }, przypadek: 'OS' }],
});

function silyTu(u: Uklad) {
  const wynik = policzUklad(u);

  if (!wynik.ok) throw new Error('Układ nie stoi.');

  return silyUkladu(wynik);
}

const roznica = (u: Uklad, sily: ReturnType<typeof silyTu>): number => Math.max(...sprawdzSily(u, sily)!.map((z) => (z.odwrotnyZnak ? Infinity : z.roznica)));

describe('podpora obrócona o wielokrotność 90°', () => {
  it.each([90, 180, -90, 270])('%d°: SAF i plik .str dają te same siły, SAF także od osiadania', async (kat) => {
    const u = zWalkiem(kat);
    const saf = await zapiszSaf(u);
    const str = zapiszStr(u);

    if (!saf.ok || !str.ok) throw new Error([...saf.uwagi, ...str.uwagi].map((q) => q.tresc).join(' '));
    const [zSaf, zeStr] = [await wczytajSaf(saf.wartosc.bajty), wczytajStr(str.wartosc.bajty)];

    if (!zSaf.ok || !zeStr.ok) throw new Error('Plik się nie otworzył.');
    const { prety, przypadki, wPliku, recznie } = str.wartosc;

    expect(roznica(zSaf.wartosc.uklad, silyTu(u))).toBeLessThan(1e-7);
    expect(roznica(zeStr.wartosc.uklad, silyTu(wPliku).map((s) => ({ ...s, pret: String(prety.get(s.pret)), przypadek: String(przypadki.get(s.przypadek)) })))).toBeLessThan(1e-7);
    expect(recznie).toMatchObject([{ co: 'osiadanie', lista: '3', wartosci: { 90: 'UX=15', 180: 'UZ=15', [-90]: 'UX=-15', 270: 'UX=-15' }[kat] }]);
  });

  it('pod kątem 30° oba zapisy odmawiają zdaniem', async () => {
    for (const z of [await zapiszSaf(zWalkiem(30)), zapiszStr(zWalkiem(30))]) {
      expect(z.ok).toBe(false);
      expect(z.uwagi[0]!.tresc).toContain('wielokrotność 90°');
    }
  });
});
