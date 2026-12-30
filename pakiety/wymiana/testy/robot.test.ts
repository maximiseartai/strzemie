/**
 * Most do Robota na atrapie RobotOM. Atrapa liczy ramę własnym solverem w Pythonie, więc zgodność sił mówi, że geometria, osie, przeguby,
 * sprężyny, obciążenia, jednostki i znaki przeszły w obie strony. Prawdziwego Robota ten test nie zastępuje.
 */
import { policzUklad, type Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { losowyUklad } from '../../uklady/testy/losowy-uklad.ts';
import { p, PRZEGUB, trzyma, uklad, UTWIERDZENIE, w } from '../../uklady/testy/pomoc.ts';
import { sprawdzSily, wczytajRobot, zapiszRobot } from '../src/index.ts';
import { ATRAPY, maPythona, python } from './python.ts';

const ILE = 100;
const RODZAJE = [{ przestrzen: false }, { przestrzen: true }, { przestrzen: false, kratownica: true }, { przestrzen: true, kratownica: true }];

/** Bez tego, czego do Robota świadomie nie zapisujemy: podpór obróconych, nierównego ogrzania i rozłożonego skręcania. */
const doRobota = (u: Uklad): Uklad => ({
  ...u, scinanie: false, wezly: u.wezly.map(({ podpora, ...q }) => ({ ...q, ...(podpora && { podpora: { wiezy: podpora.wiezy } }) })),
  obciazenia: u.obciazenia.filter((o) => o.rodzaj !== 'skrecajace_liniowe').map((o) => (o.rodzaj === 'temperatura' ? { ...o, roznica: 0, roznicaBok: 0 } : o)),
});
const zapisz = (u: Uklad) => { const z = zapiszRobot(u); if (!z.ok) throw new Error(JSON.stringify(z.uwagi)); return z.wartosc; };
const przezRobota = async (lista: readonly ReturnType<typeof zapisz>[]) => JSON.parse(await python([`${ATRAPY}/przepisz_robotem.py`], JSON.stringify(lista.map((z) => z.robot)))) as unknown[];

describe.skipIf(!maPythona)('Robot tam i z powrotem', () => {
  for (const [nr, rodzaj] of RODZAJE.entries()) {
    it(`${ILE / RODZAJE.length} układów: ${rodzaj.przestrzen ? 'przestrzeń' : 'płaszczyzna'}, ${rodzaj.kratownica ? 'kratownica' : 'rama'}`, async () => {
      const uklady: Uklad[] = [];
      for (let ziarno = 1 + 1000 * nr; uklady.length < ILE / RODZAJE.length; ziarno++) {
        const u = doRobota(losowyUklad(ziarno, rodzaj));
        if (policzUklad(u).ok) uklady.push(u);
      }
      const zapisane = uklady.map(zapisz);
      let najgorsza = 0;
      (await przezRobota(zapisane)).forEach((json, i) => {
        const odczyt = wczytajRobot(json);
        expect(odczyt.ok, JSON.stringify(odczyt.uwagi)).toBe(true);
        if (!odczyt.ok) return;
        const { uklad: v, sily } = odczyt.wartosc;
        const { prety, przypadki } = zapisane[i]!;
        const [pret, przypadek] = [prety, przypadki].map((m) => new Map([...m].map(([id, n]) => [String(n), id]))) as [Map<string, string>, Map<string, string>];
        // Siły z atrapy wobec układu, który wysłaliśmy, i wobec układu, który wrócił.
        for (const [gdzie, zgodnosc] of [['wysłany', sprawdzSily(uklady[i]!, sily.map((s) => ({ ...s, pret: pret.get(s.pret)!, przypadek: przypadek.get(s.przypadek)! })))], ['wczytany', sprawdzSily(v, sily)]] as const) {
          for (const z of zgodnosc!) {
            expect(z.odwrotnyZnak, `${uklady[i]!.nazwa}, ${gdzie}, ${z.wielkosc}`).toBe(false);
            expect(z.roznica, `${uklady[i]!.nazwa}, ${gdzie}, ${z.wielkosc}, ${JSON.stringify(z.gdzie)}`).toBeLessThan(1e-5);
            najgorsza = Math.max(najgorsza, z.roznica);
          }
        }
      });
      console.log(`Robot, ${JSON.stringify(rodzaj)}: ${uklady.length} układów, największa różnica ${najgorsza.toExponential(1)}`);
    });
  }

  it('rama żelbetowa wraca z klasą betonu i kształtem, więc da się ją zbroić', async () => {
    const beton = { id: 'b', rodzaj: 'beton' as const, beton: 'C25/30' as const, kruszywo: 16, ciezar: 25 };
    const u: Uklad = {
      ...uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 4), w('C', 6, 4), w('D', 6, 0, PRZEGUB)], prety: [p('S1', 'A', 'B'), p('R', 'B', 'C'), p('S2', 'D', 'C')].map((q) => ({ ...q, material: 'b', przekroj: q.id === 'R' ? 'R' : 'S' })),
        obciazenia: [{ rodzaj: 'liniowe', prety: ['R'], x1: 0, x2: 6, q1: 30, q2: 30 }, { rodzaj: 'silaWezla', wezel: 'B', P: 12, pochylenie: 90 }],
        reszta: { materialy: [beton], przekroje: [{ id: 'S', rodzaj: 'ksztalt', ksztalt: { ksztalt: 'prostokat', b: 300, h: 300 } }, { id: 'R', rodzaj: 'ksztalt', ksztalt: { ksztalt: 'teowy', bw: 300, h: 600, bf: 900, hf: 150, polka: 'gora' } }] } }),
      przypadki: [{ id: 'P', nazwa: 'Stałe', dzialanie: 'G', ciezarWlasny: true }],
    };
    const [json] = await przezRobota([zapisz(u)]);
    const odczyt = wczytajRobot(json);
    if (!odczyt.ok) throw new Error(JSON.stringify(odczyt.uwagi));
    const { uklad: v, sily } = odczyt.wartosc;
    expect(v.materialy[0]).toMatchObject({ rodzaj: 'beton', beton: 'C25/30' });
    expect(v.przekroje.map((q) => q.rodzaj === 'ksztalt' && q.ksztalt)).toEqual(expect.arrayContaining([{ ksztalt: 'prostokat', b: 300, h: 300 }, { ksztalt: 'teowy', bw: 300, h: 600, bf: 900, hf: 150, polka: 'gora' }]));
    expect(v.przypadki[0]).toMatchObject({ dzialanie: 'G', ciezarWlasny: true });
    expect(sprawdzSily(v, sily)!.every((z) => z.roznica < 1e-5 && !z.odwrotnyZnak)).toBe(true);
  });
});

describe('czego do Robota nie zapiszemy', () => {
  it('podpora obrócona jest odmową', () => {
    const z = zapiszRobot(uklad({ wezly: [w('A', 0, 0, PRZEGUB), w('B', 4, 0, trzyma({ y: true }, { z: 30 }))], prety: [p('AB', 'A', 'B')], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 1 }] }));
    expect(z.ok).toBe(false);
  });
  it('cudzy plik to wynik z powodem', () => {
    expect(wczytajRobot({ rodzaj: 'uklad' }).ok).toBe(false);
  });
  it('słup rysowany od góry ma w Robocie przekrój obrócony o 180°, żeby góra patrzyła w tę samą stronę', () => {
    const slup = (od: string, dokad: string) => zapisz(uklad({ wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 0, 3)], prety: [p('S', od, dokad)], obciazenia: [{ rodzaj: 'silaWezla', wezel: 'B', P: 1 }] })).robot.prety[0]!.gamma;
    expect(slup('A', 'B')).toBe(0);
    expect(Math.abs(slup('B', 'A'))).toBeCloseTo(180, 9);
  });
});
