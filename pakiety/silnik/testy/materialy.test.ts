import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  betonKlasy, betonZeSredniej, GATUNKI_STALI, KLASY_BETONU, krzywaMK, nowyProjekt, RODZAJE_KRUSZYWA, STALE, zbudujModel, zProjekt, type KlasaBetonu, type Projekt, type RodzajKruszywa,
} from '../src/index.ts';
import { liniowe, policz, swobodna } from './pomoc.ts';

const dane = (plik: string) => JSON.parse(readFileSync(new URL(`../../../research/dane/${plik}`, import.meta.url), 'utf8'));

describe('beton wg tablicy 3.1', () => {
  const klasy: { klasa: KlasaBetonu; tablica_3_1: Record<string, number> }[] = dane('beton.json').klasy;

  it('obejmuje wszystkie klasy z normy', () => {
    expect(klasy.map((k) => k.klasa)).toEqual([...KLASY_BETONU]);
  });

  it.each(klasy)('$klasa zgadza się z zaokrągleniem w tablicy', ({ klasa, tablica_3_1: t }) => {
    const b = betonKlasy(klasa);
    expect(Math.abs(b.fctm - t['fctm']!)).toBeLessThanOrEqual(0.051);
    // Norma liczy fctk z zaokrąglonego fctm i zaokrągla drugi raz: 0,7 · 0,05 + 0,05.
    expect(Math.abs(b.fctk005 - t['fctk_005']!)).toBeLessThanOrEqual(0.085);
    expect(Math.abs(b.Ecm - t['Ecm']!)).toBeLessThanOrEqual(600);
    for (const [nasze, klucz] of [
      [b.epsC1, 'eps_c1'], [b.epsCu1, 'eps_cu1'], [b.epsC2, 'eps_c2'], [b.epsCu2, 'eps_cu2'], [b.epsC3, 'eps_c3'], [b.epsCu3, 'eps_cu3'],
    ] as const) {
      expect(Math.abs(nasze * 1000 - t[klucz]!)).toBeLessThanOrEqual(0.051);
    }
    expect(Math.abs(b.n - t['n']!)).toBeLessThanOrEqual(0.051);
    expect(b.epsC2).toBeLessThanOrEqual(b.epsCu2);
  });
});

describe('beton o zmierzonej wytrzymałości', () => {
  it('przy fcm klasy daje własności tej klasy', () => {
    for (const klasa of KLASY_BETONU) {
      const { klasa: _, fckCube: __, ...oczekiwane } = betonKlasy(klasa);
      const beton = betonZeSredniej(oczekiwane.fcm);
      expect(beton.klasa).toBeNull();
      for (const [nazwa, wartosc] of Object.entries(oczekiwane)) expect(beton[nazwa as keyof typeof oczekiwane], `${klasa} ${nazwa}`).toBeCloseTo(wartosc, 9);
    }
  });

  it('działa dla każdego betonu z laboratorium, od 6 do 130 MPa, a mocniejszy jest mocniejszy pod każdym względem', () => {
    const betony = Array.from({ length: 125 }, (_, i) => betonZeSredniej(6 + i));
    betony.slice(1).forEach((b, i) => {
      for (const pole of ['fck', 'fctm', 'Ecm'] as const) expect(b[pole], `fcm = ${b.fcm}, ${pole}`).toBeGreaterThan(betony[i]![pole]);
    });
    expect(betony[0]!.fck).toBeGreaterThan(0);
  });
});

describe('współczynnik betonu z odwiertów, A.2.3', () => {
  const zBadan = (gammaC: number, zmierzony = true) => policz(swobodna(6, [liniowe('g', 'G', 20, 0, 6)], (p) => {
    if (zmierzony) p.materialy.betonZBadan = { srednia: 38 };
    p.parametry.gammaC = gammaC;
  }));
  const uwaga = (w: ReturnType<typeof policz>) => w.analiza.uwagi.find((u) => u.pole === 'materialy.betonZBadan')?.tresc;

  it('zostaje jak dla projektu, a program mówi, do ilu wolno go obniżyć', () => {
    // f_cm = 38 MPa to C30/37, więc nośność ma być taka sama jak dla klasy z tym samym γC.
    expect(zBadan(1.4).jedno('zginanie').granica).toBeCloseTo(zBadan(1.4, false).jedno('zginanie').granica, 9);
    // 0,85·1,4 = 1,19, ale nie mniej niż 1,3. Przy zalecanym 1,5 wychodzi 1,275, więc też 1,3.
    for (const gammaC of [1.4, 1.5]) expect(uwaga(zBadan(gammaC))).toContain('norma pozwala go obniżyć do 1,30 (A.2.3, NA.2.10 w Ap3:2018)');
  });

  it('nie odzywa się, gdy beton ma klasę albo współczynnik jest już obniżony', () => {
    expect(uwaga(zBadan(1.4, false))).toBeUndefined();
    expect(uwaga(zBadan(1.3))).toBeUndefined();
  });
});

describe('kruszywo, 3.1.3(2)', () => {
  const zKruszywem = (rodzajKruszywa: RodzajKruszywa | undefined, zmien: (p: Projekt) => void = () => {}) => swobodna(6, [liniowe('g', 'G', 4, 0, 6)], (p) => {
    if (rodzajKruszywa) p.materialy.rodzajKruszywa = rodzajKruszywa;
    zmien(p);
  });

  it('wapień zmniejsza sztywność o 10%, piaskowiec o 30%, a bazalt zwiększa o 20%', () => {
    const { Ecm } = betonKlasy('C30/37');
    for (const [rodzaj, ile] of [['kwarcyt', 1], ['wapien', 0.9], ['piaskowiec', 0.7], ['bazalt', 1.2]] as const) {
      const { beton, beton28 } = zbudujModel(zKruszywem(rodzaj));
      expect(beton.Ecm, rodzaj).toBeCloseTo(ile * Ecm, 6);
      expect([beton.fck, beton.fctm, beton28.fcm]).toEqual([30, betonKlasy('C30/37').fctm, 38]);
    }
  });

  it('brak pola to kwarcyt, z wynikami identycznymi co do bitu', () => {
    expect(policz(zKruszywem(undefined)).analiza.sprawdzenia).toEqual(policz(zKruszywem('kwarcyt')).analiza.sprawdzenia);
    expect(zProjekt.parse(nowyProjekt())).toEqual(nowyProjekt());
  });

  it('poprawka obejmuje też młody beton i beton o zmierzonej wytrzymałości', () => {
    for (const zmien of [(p: Projekt) => { p.srodowisko.wiekObciazenia = 7; }, (p: Projekt) => { p.materialy.betonZBadan = { srednia: 27 }; }]) {
      const [zwykly, wapien] = [zbudujModel(zKruszywem(undefined, zmien)), zbudujModel(zKruszywem('wapien', zmien))];
      expect(wapien.beton.Ecm / zwykly.beton.Ecm).toBeCloseTo(0.9, 9);
      expect(wapien.beton.fcm).toBe(zwykly.beton.fcm);
    }
  });

  it('niezarysowana belka ugina się o 5·M·L²/(48·E·I), z momentem bezwładności dla właściwego α_e', () => {
    for (const rodzaj of RODZAJE_KRUSZYWA) {
      const { model, analiza } = policz(zKruszywem(rodzaj));
      const E = model.beton.Ecm;
      const alfa = 200_000 / E;
      // Po 4 pręty fi 20 na dole i na górze, 457 mm od przeciwnej krawędzi, więc oś jest w połowie wysokości.
      const I = (300 * 500 ** 3) / 12 + 2 * (alfa - 1) * 400 * Math.PI * (457 - 250) ** 2;
      const w = (5 * 18e6 * 6000 ** 2) / (48 * E * I);
      expect(Math.max(...analiza.stany.charakterystyczna.ugiecie) / w, rodzaj).toBeCloseTo(1, 3);
    }
  });

  it('zarysowana belka z piaskowcem ugina się o 13% bardziej, a na zginanie przenosi tyle samo', () => {
    const belka = (r: RodzajKruszywa) => policz(swobodna(6, [liniowe('g', 'G', 20, 0, 6)], (p) => { p.materialy.rodzajKruszywa = r; p.zbrojenie.prety = [p.zbrojenie.prety[0]!]; }));
    // Policzone osobno: krzywizny faz I i II z α_e = Es·(1 + φ)/Ecm, ζ z β = 0,5, skurcz z (7.21), całkowane na 4000 odcinkach.
    for (const [rodzaj, w] of [['kwarcyt', 17.858], ['piaskowiec', 20.105]] as const) expect(belka(rodzaj).jedno('sgu-ugiecie-1').wartosc / w, rodzaj).toBeCloseTo(1, 3);
    expect(belka('bazalt').jedno('sgu-ugiecie-1').wartosc).toBeLessThan(17.858);
    expect(belka('piaskowiec').jedno('zginanie').granica).toBe(belka('kwarcyt').jedno('zginanie').granica);
  });

  it('wykres betonu ma sens dla każdej klasy z każdym kruszywem', () => {
    for (const beton of KLASY_BETONU) {
      for (const rodzajKruszywa of RODZAJE_KRUSZYWA) {
        const model = zbudujModel({ ...nowyProjekt(), materialy: { ...nowyProjekt().materialy, beton, rodzajKruszywa } });
        const k = krzywaMK(model, model.sekcje[0]!, 'dol', 'srednie');
        // Zbrojenie jest umiarkowane, więc o nośności decydują pręty, a nie kruszywo: As·fu·z.
        expect(k.Mu, `${beton}, ${rodzajKruszywa}`).toBeGreaterThan((400 * Math.PI * 500 * 0.85 * 457) / 1e6);
        expect(k.Mu, `${beton}, ${rodzajKruszywa}`).toBeLessThan((400 * Math.PI * 1.15 * 500 * 457) / 1e6);
        for (const p of k.punkty) expect(Number.isFinite(p.M) && Number.isFinite(p.krzywizna)).toBe(true);
      }
    }
  });
});

describe('stal', () => {
  it('ma te same gatunki i wartości co tablica z badań', () => {
    const gatunki: { gatunek: keyof typeof STALE; fyk: number; k: number; eps_uk_proc: number; powierzchnia: string; okres: string }[] = dane('stal.json').gatunki;
    expect(gatunki.map((g) => g.gatunek).sort()).toEqual([...GATUNKI_STALI].sort());
    for (const g of gatunki) {
      const s = STALE[g.gatunek];
      expect(s.fyk).toBe(g.fyk);
      expect(s.k).toBeCloseTo(g.k, 2);
      expect(s.epsUk * 100).toBeCloseTo(g.eps_uk_proc, 6);
      expect([s.zebrowana, s.dawna]).toEqual([g.powierzchnia === 'żebrowana', g.okres === 'historyczny']);
    }
  });
});
