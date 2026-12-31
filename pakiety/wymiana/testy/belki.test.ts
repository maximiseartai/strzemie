/** Belka ze Strzemienia wychodzi do SAF i do Robota i ma tam te same siły. To jest droga, od której zacznie student. */
import { analizuj, obwiedniaSgn, PRZYKLADY, zbudujModel, zProjekt } from '@strzemie/silnik';
import { belkaZUkladu, OGRANICZENIA, policzUklad, przypadkiElementu, ukladZBelki, type Uklad } from '@strzemie/uklady';
import { describe, expect, it } from 'vitest';
import { losowyUklad as losowaBelka } from '../../silnik/testy/losowe-podpory.ts';
import { dodajBelke, silyUkladu, sprawdzSily, wczytajRobot, wczytajSaf, zapiszRobot, zapiszSaf } from '../src/index.ts';
import { ATRAPY, maPythona, python } from './python.ts';

const bezScinania = ({ scinanie: _nieMaGoWPlikach, ...uklad }: Uklad): Uklad => uklad;

const belki: Uklad[] = [...PRZYKLADY.map((p) => p.projekt), ...Array.from({ length: 100 }, (_, i) => losowaBelka(i + 1))].map((p) => bezScinania(ukladZBelki(zProjekt.parse(p)))).filter((u) => policzUklad(u).ok);

describe('belki z galerii i losowe', () => {
  it('SAF tam i z powrotem', async () => {
    expect(belki.length).toBeGreaterThan(60);
    for (const u of belki) {
      const wynik = policzUklad(u);
      if (!wynik.ok) continue;
      const zapis = await zapiszSaf(u, silyUkladu(wynik));
      if (!zapis.ok) throw new Error(`${u.nazwa}: ${JSON.stringify(zapis.uwagi)}`);
      const odczyt = await wczytajSaf(zapis.wartosc.bajty);
      if (!odczyt.ok) throw new Error(`${u.nazwa}: ${JSON.stringify(odczyt.uwagi)}`);
      const { uklad, sily, czesci } = odczyt.wartosc;
      for (const z of sprawdzSily(uklad, sily, czesci)!) expect(z.roznica, `${u.nazwa}, ${z.wielkosc}`).toBeLessThan(1e-6);
    }
  });

  it.skipIf(!maPythona)('Robot, na atrapie', async () => {
    const zapisane = belki.map((u) => ({ u, z: zapiszRobot(u) }));
    // Jedyne powody odmowy: rozłożone skręcanie i nierówne ogrzanie, których most nie przenosi.
    for (const { z } of zapisane) if (!z.ok) expect(z.uwagi.filter((q) => q.poziom === 'blad').every((q) => /^(Rozłożonego momentu|Nierównego ogrzania)/.test(q.tresc)), JSON.stringify(z.uwagi)).toBe(true);
    const dobre = zapisane.flatMap(({ u, z }) => (z.ok ? [{ u, robot: z.wartosc.robot }] : []));
    expect(dobre.length).toBeGreaterThan(40);
    (JSON.parse(await python([`${ATRAPY}/przepisz_robotem.py`], JSON.stringify(dobre.map((d) => d.robot)))) as unknown[]).forEach((json, i) => {
      const odczyt = wczytajRobot(json);
      if (!odczyt.ok) throw new Error(JSON.stringify(odczyt.uwagi));
      for (const z of sprawdzSily(odczyt.wartosc.uklad, odczyt.wartosc.sily)!) {
        expect(z.odwrotnyZnak, `${dobre[i]!.u.nazwa}, ${z.wielkosc}`).toBe(false);
        expect(z.roznica, `${dobre[i]!.u.nazwa}, ${z.wielkosc}`).toBeLessThan(1e-5);
      }
    });
    console.log(`Belki: ${belki.length} do SAF, ${dobre.length} do Robota`);
  });
});

describe('z cudzego pliku do sprawdzonej belki', () => {
  const podpora = (x: boolean) => ({ wiezy: { x: x ? 'zablokowany' : 'wolny', y: 'zablokowany', z: 'zablokowany', wokolX: 'zablokowany', wokolY: 'wolny', wokolZ: 'wolny' } }) as const;
  /** Dwa przęsła po 6 m, 30 kN/m obciążenia stałego. Moment nad środkową podporą to q·L²/8. */
  const zPliku: Uklad = {
    rodzaj: 'uklad', wersja: 2, nazwa: 'Dwa przęsła', ruchy: [...OGRANICZENIA.plaski],
    wezly: [{ id: 'A', x: 0, y: 0, z: 0, podpora: podpora(true) }, { id: 'B', x: 6, y: 0, z: 0, podpora: podpora(false) }, { id: 'C', x: 12, y: 0, z: 0, podpora: podpora(false) }],
    materialy: [{ id: 'C25/30', rodzaj: 'beton', beton: 'C25/30', kruszywo: 16, ciezar: 25 }], przekroje: [{ id: '30x50', rodzaj: 'ksztalt', ksztalt: { ksztalt: 'prostokat', b: 300, h: 500 } }],
    prety: [{ id: '1', od: 'A', do: 'B', przekroj: '30x50', material: 'C25/30' }, { id: '2', od: 'B', do: 'C', przekroj: '30x50', material: 'C25/30' }],
    przypadki: [{ id: 'G', nazwa: 'Stałe', dzialanie: 'G' }], obciazenia: [{ id: 'q', przypadek: 'G', rodzaj: 'liniowe', prety: ['1', '2'], x1: 0, x2: 12, q1: 30, q2: 30 }],
  };

  it('belka z SAF otwiera się jako projekt z tym samym momentem i daje się sprawdzić', async () => {
    const zapis = await zapiszSaf(zPliku);
    if (!zapis.ok) throw new Error(JSON.stringify(zapis.uwagi));
    const odczyt = await wczytajSaf(zapis.wartosc.bajty);
    if (!odczyt.ok) throw new Error(JSON.stringify(odczyt.uwagi));
    const belka = dodajBelke(odczyt.wartosc.uklad, ['1', '2']);
    if (!belka.ok) throw new Error(JSON.stringify(belka.uwagi));
    expect(belka.uwagi[0]!.tresc).toContain('przykładowe');
    const projekt = belkaZUkladu(belka.wartosc, 'belka');
    expect(projekt.belka.podpory.map((p) => p.x)).toEqual([0, 6, 12]);
    const model = zbudujModel(projekt);
    // 6.10a: 1,35 · 30 · 6² / 8
    const sily = przypadkiElementu(belka.wartosc, 'belka', model);
    expect(Math.min(...(sily.ok ? obwiedniaSgn(model, sily.przypadki).Mmin : []))).toBeCloseTo(-1.35 * 135, 2);
    expect(analizuj(projekt).ok).toBe(true);
  });

  it('pręt bez klasy betonu albo bez kształtu mówi, czego brakuje', () => {
    const stal: Uklad = { ...zPliku, materialy: [{ id: 'C25/30', rodzaj: 'wlasny', E: 210000 }] };
    const liczby: Uklad = { ...zPliku, przekroje: [{ id: '30x50', rodzaj: 'wlasny', A: 1500, I: 312500 }] };
    for (const [u, czego] of [[stal, 'klasę betonu'], [liczby, 'kształt']] as const) {
      const z = dodajBelke(u, ['1', '2']);
      expect(z.ok).toBe(false);
      expect(z.uwagi[0]!.tresc).toContain(czego);
    }
    expect(dodajBelke(zPliku, ['2', '1']).ok).toBe(false);
  });
});
