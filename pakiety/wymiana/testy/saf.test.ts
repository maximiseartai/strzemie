import { policzUklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { p, PRZEGUB, trzyma, uklad, w } from '../../uklady/testy/pomoc.ts';
import { silyUkladu, sprawdzSily, wczytajSaf, zapiszSaf, type WierszSil } from '../src/index.ts';
import { czytajXlsx, zapiszXlsx, type Komorka } from '../src/xlsx.ts';

const wiersz = (arkusze: Awaited<ReturnType<typeof czytajXlsx>>, nazwa: string, nr = 1): Record<string, Komorka | undefined> => {
  const { wiersze } = arkusze.find((a) => a.nazwa === nazwa)!;
  return Object.fromEntries(wiersze[0]!.map((n, i) => [String(n), wiersze[nr]![i]]));
};
const zapisz = async (...a: Parameters<typeof zapiszSaf>) => { const z = await zapiszSaf(...a); if (!z.ok) throw new Error(JSON.stringify(z.uwagi)); return z; };
const wczytaj = async (...a: Parameters<typeof wczytajSaf>) => { const z = await wczytajSaf(...a); if (!z.ok) throw new Error(JSON.stringify(z.uwagi)); return z; };

/** Rysunek przy ResultInternalForce1D: belka 6 m, przeguby na obu końcach, po 1 kN/m wzdłuż X, wzdłuż Y i w dół. */
const zRysunku = () => uklad({
  wezly: [w('A', 0, 0, trzyma({ x: true, y: true, z: true, wokolX: true })), w('B', 6, 0, PRZEGUB)], prety: [p('AB', 'A', 'B')], typy: [{ EA: 1e6 }],
  obciazenia: [
    { rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 6, q1: 1, q2: 1, pochylenie: 90 },
    // Ich +Y ucieka od czytelnika, czyli jest naszym −z.
    { rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 6, q1: 1, q2: 1, kat: -90 },
    { rodzaj: 'liniowe', prety: ['AB'], x1: 0, x2: 6, q1: 1, q2: 1 },
  ],
  reszta: { ruchy: undefined },
});

describe('znaki sił w SAF', () => {
  it('daje liczby z rysunku w opisie formatu', async () => {
    const u = zRysunku();
    const wynik = policzUklad(u);
    if (!wynik.ok) throw new Error('nie stoi');
    const arkusze = await czytajXlsx((await zapisz(u, silyUkladu(wynik, 2))).wartosc.bajty);
    const [poczatek, srodek] = [wiersz(arkusze, 'ResultInternalForce1D', 1), wiersz(arkusze, 'ResultInternalForce1D', 2)];
    expect(poczatek['N [kN]']).toBeCloseTo(3, 4);
    expect(poczatek['Vy [kN]']).toBeCloseTo(-3, 9);
    expect(poczatek['Vz [kN]']).toBeCloseTo(3, 9);
    expect(srodek['Section at [m]']).toBeCloseTo(3, 9);
    expect(srodek['My [kNm]']).toBeCloseTo(4.5, 9);
    expect(srodek['Mz [kNm]']).toBeCloseTo(-4.5, 9);
    // Obciążenia stoją w osiach układu, tak jak je narysowano.
    expect([1, 2, 3].map((i) => { const o = wiersz(arkusze, 'StructuralCurveAction', i); return [o.Direction, o['Value 1 [kN/m]'], o['Coordinate system']]; })).toEqual([['X', 1, 'Global'], ['Y', 1, 'Global'], ['Z', -1, 'Global']]);
  });

  it('mówi, która wielkość z obcego pliku ma odwrotny znak', () => {
    const u = zRysunku();
    const wynik = policzUklad(u);
    if (!wynik.ok) throw new Error('nie stoi');
    const obce = silyUkladu(wynik).map((s): WierszSil => ({ ...s, M: -s.M! }));
    const z = sprawdzSily(u, obce)!;
    expect(z.filter((q) => q.odwrotnyZnak).map((q) => q.wielkosc)).toEqual(['M']);
    expect(z.every((q) => q.roznica < 1e-9)).toBe(true);
  });
});

describe('czego SAF nie uniesie', () => {
  it('odmawia, gdy podpora stoi skosem, zamiast zapisać inną konstrukcję', async () => {
    const skos = uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 4, 0, trzyma({ y: true }, { z: 30 }))], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 1 }] });
    const z = await zapiszSaf(skos);
    expect(z.ok).toBe(false);
    expect(z.uwagi[0]!.tresc).toContain('Dotyczy: B.');
  });

  it('obrócony przegub trzyma w każdą stronę tak samo, więc go zapisuje', async () => {
    const u = uklad({ wezly: [w('A', 0, 0, { ...PRZEGUB, obrot: { z: 30 } }), w('B', 4, 0, trzyma({ y: true }))], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 1 }] });
    expect((await zapiszSaf(u)).ok).toBe(true);
  });

  it('ciężar własny z innym obciążeniem to w pliku dwa przypadki i kombinacja', async () => {
    const u = uklad({
      wezly: [w('A', 0, 0, PRZEGUB), w('B', 4, 0, trzyma({ y: true }))], prety: [p('AB', 'A', 'B')], typy: [{ ciezar: 3 }], obciazenia: [{ rodzaj: 'sila', prety: ['AB'], x: 2, P: 10 }],
      reszta: { przypadki: [{ id: 'P', nazwa: 'Stałe', dzialanie: 'G', ciezarWlasny: true }] },
    });
    const wynik = policzUklad(u);
    if (!wynik.ok) throw new Error('nie stoi');
    const z = await zapisz(u, silyUkladu(wynik));
    expect(z.wartosc.przypadki.get('P')).toEqual(['P ciężar', 'P']);
    const { uklad: v, sily, czesci } = (await wczytaj(z.wartosc.bajty)).wartosc;
    // q·L²/8 + P·L/4
    expect(Math.max(...sily.map((s) => s.M!))).toBeCloseTo((3 * 16) / 8 + 10, 6);
    expect(sprawdzSily(v, sily, czesci)!.every((q) => q.roznica < 1e-6)).toBe(true);
  });
});

describe('plik z innego programu', () => {
  const MODEL = { nazwa: 'Model', wiersze: [['SAF Version', '2.0.0'], ['Global coordinate system', 'Z vertical'], ['LCS of cross-section', 'ZYX'], ['System of units', 'Metric']] };
  const plik = (zmiany: Record<string, Komorka[][]> = {}) => zapiszXlsx([MODEL, ...Object.entries({
    StructuralMaterial: [['Name', 'Type', 'Quality', 'E modulus [MPa]'], ['MAT1', 'Concrete', 'C25/30', 31000]],
    StructuralCrossSection: [['Name', 'Material', 'Cross-section type', 'Shape', 'Parameters [mm]'], ['CS1', 'MAT1', 'Parametric', 'Rectangle', '500; 300']],
    StructuralPointConnection: [['Name', 'Coordinate X [m]', 'Coordinate Y [m]', 'Coordinate Z [m]'], ['N1', 0, 0, 0], ['N2', 6, 0, 0], ['N3', 3, 0, 0], ['N4', 3, 0, 2]],
    StructuralCurveMember: [['Name', 'Cross section', 'Nodes', 'Segments', 'Internal nodes', 'LCS', 'LCS rotation [deg]', 'Coordinate X [m]', 'Coordinate Y [m]', 'Coordinate Z [m]', 'Behaviour in analysis'],
      ['B1', 'CS1', 'N1; N2', 'Line', 'N3', 'y by vector', 0, 0, 1, 0, 'Standard'], ['S1', 'CS1', 'N3; N4', 'Line', '', 'z by vector', 0, -1, 0, 0, 'Standard']],
    StructuralPointSupport: [['Name', 'Node', 'ux', 'uy', 'uz', 'fix', 'fiy', 'fiz', 'Stiffness Z [MN/m]'], ['Sn1', 'N1', 'Rigid', 'Rigid', 'Rigid', 'Rigid', 'Free', 'Rigid', ''], ['Sn2', 'N2', 'Free', 'Rigid', 'Flexible', 'Rigid', 'Free', 'Free', 20]],
    StructuralLoadCase: [['Name', 'Action type', 'Load type'], ['LC1', 'Variable', 'Wind']],
    StructuralPointAction: [['Name', 'Direction', 'Force action', 'Reference node', 'Value [kN]', 'Load case', 'Coordinate system'], ['F1', 'Z', 'In node', 'N4', -12, 'LC1', 'Global']],
    ...zmiany,
  }).map(([nazwa, wiersze]) => ({ nazwa, wiersze }))]);

  it('dzieli belkę w węźle, w którym dochodzi słup, i rozpoznaje beton', async () => {
    const { uklad: u, czesci } = (await wczytaj(await plik())).wartosc;
    expect(czesci.get('B1')).toEqual(['B1.1', 'B1.2']);
    expect(u.materialy[0]).toMatchObject({ rodzaj: 'beton', beton: 'C25/30' });
    expect(u.przekroje[0]).toMatchObject({ rodzaj: 'ksztalt', ksztalt: { ksztalt: 'prostokat', b: 300, h: 500 } });
    expect(u.prety.every((q) => q.obrot === undefined)).toBe(true);
    expect(u.przypadki[0]!.dzialanie).toBe('wiatr');
    expect(u.wezly.find((q) => q.id === 'N2')!.podpora!.wiezy.y).toEqual({ sztywnosc: 20000 });
    const wynik = policzUklad(u);
    if (!wynik.ok) throw new Error('nie stoi');
    // P·L/4 pod słupem, bez względu na sprężynę.
    expect(Math.max(...silyUkladu(wynik).map((s) => s.M!))).toBeCloseTo(18, 6);
  });

  it('nie łączy prętów, których plik nie łączy, tylko o tym mówi', async () => {
    const { wartosc, uwagi } = await wczytaj(await plik({
      StructuralCurveMember: [['Name', 'Cross section', 'Nodes', 'Segments', 'LCS', 'Coordinate Z [m]'], ['B1', 'CS1', 'N1;N2', 'Line', 'z by vector', 1], ['S1', 'CS1', 'N3;N4', 'Line', 'z by vector', 0]],
    }));
    expect(wartosc.czesci.get('B1')).toEqual(['B1']);
    expect(uwagi.some((q) => q.poziom === 'ostrzezenie' && q.tresc.includes('nie łączy'))).toBe(true);
  });

  it('zły plik to wynik z powodem, a nie wyjątek', async () => {
    for (const zly of [new Uint8Array([1, 2, 3]), await zapiszXlsx([{ nazwa: 'Arkusz1', wiersze: [['a', 1]] }])]) {
      const z = await wczytajSaf(zly);
      expect(z.ok).toBe(false);
      expect(z.uwagi[0]!.poziom).toBe('blad');
    }
  });
});
