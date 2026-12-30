import { describe, expect, it } from 'vitest';
import { analizuj, betonZeSredniej, nowyProjekt, proba, zbudujModel, type Obciazenie, type Proba, type Projekt } from '../src/index.ts';
import { HSU_MO, prawoSkrecania, VECCHIO_COLLINS } from '../src/nieliniowa/skrecanie.ts';

const moment = (x: number, T: number): Obciazenie => ({ id: `T${x}`, nazwa: 'T', dzialanie: 'A', rodzaj: 'skrecajacy', x, T });

/** Belka 6 m z podporami blokującymi skręcanie, bez ciężaru własnego. */
function belka(b: number, h: number, obciazenia: Obciazenie[]): Projekt {
  const p = nowyProjekt();
  p.ciezarWlasny = false;
  p.przekroj = { ksztalt: 'prostokat', b, h };
  p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 8, ramiona: 2, rozstaw: 150 }];
  p.obciazenia = obciazenia;
  return p;
}
const teraz = (p: Projekt) => {
  const w = analizuj(p);
  if (!w.ok) throw new Error(w.uwagi[0]!.tresc);
  return { x: w.analiza.x, ...w.analiza.stany.teraz };
};
const zbadaj = (p: Projekt): Proba => {
  const w = proba(p, { materialy: 'srednie' });
  if (!w.ok) throw new Error(w.powod);
  return w.proba;
};
const Ecm = 22_000 * 3.8 ** 0.3;

describe('kąt skręcenia', () => {
  it('przed rysą: φ = T·x/GK, z K = 0,1406·a⁴ dla kwadratu i modułem zmniejszonym do 0,3·Ecm', () => {
    const { x, katSkrecenia } = teraz(belka(400, 400, [moment(3, 10)]));
    // Tablice de Saint-Venanta: K = 0,1406·a⁴. W każdej połowie działa 5 kNm na 3 m.
    const GK = 0.3 * Ecm * 0.1406 * 400 ** 4;
    expect(katSkrecenia[x.indexOf(3)]! / (((5e6 * 3000) / GK) * 1000)).toBeCloseTo(1, 3);
    expect(katSkrecenia[0]).toBe(0);
    expect(katSkrecenia.at(-1)).toBeCloseTo(0, 9);
  });

  it('jest zerem na podporach, które blokują skręcanie, a na wspornikach rośnie dalej', () => {
    const p = belka(300, 500, [moment(5.9, 8), moment(2, -3)]);
    p.belka.podpory[1]!.x = 4;
    const { x, katSkrecenia } = teraz(p);
    expect(katSkrecenia[0]).toBeCloseTo(0, 9);
    expect(katSkrecenia[x.indexOf(4)]).toBeCloseTo(0, 9);
    expect(katSkrecenia.at(-1)).toBeGreaterThan(0.5);
    expect(katSkrecenia[x.indexOf(2)]).toBeLessThan(0);
    p.belka.podpory[1]!.blokujeSkrecanie = false;
    expect(teraz(p).katSkrecenia[x.indexOf(4)]).toBeGreaterThan(0.1);
  });

  it('W18: po rysie sztywność spada do kilku procent i nie przekracza sztywności idealnej kratownicy pod 45°', () => {
    const p = belka(300, 500, []);
    p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 12, ramiona: 2, rozstaw: 100 }];
    p.zbrojenie.prety[1] = { ...p.zbrojenie.prety[1]!, liczba: 4, srednica: 20 };
    const model = zbudujModel(p);
    const prawo = prawoSkrecania(model, model.sekcje[0]!, Ecm);
    // research/08, 5.2: belka 300×500 obraca się przy rysie o 1,3 mrad na metr.
    expect(Math.abs(prawo.skret(prawo.Tcr) - 1.3)).toBeLessThan(0.15);
    const [T1, T2] = [prawo.Tcr * 1.2, prawo.Tcr * 1.6];
    const sztywnosc = ((T2 - T1) / (prawo.skret(T2) - prawo.skret(T1))) * 1e12;
    // research/08, 5.2: K = 4·Es·Ak²/(uk²/Asl + uk/(Asw/s) + 4·(Es/Ec)·uk/tef), wyprowadzone niezależnie z energii kratownicy.
    const [Ak, uk] = [(300 - 93.75) * (500 - 93.75), 2 * (800 - 2 * 93.75)];
    const Asl = 800 * Math.PI;
    const kratownica = (4 * 200_000 * Ak ** 2) / (uk ** 2 / Asl + uk / ((36 * Math.PI) / 100) + (4 * (200_000 / Ecm) * uk) / 93.75);
    // Wzór Hsu ma grubość ścianki dopasowaną do pomiarów, więc jest bardziej podatny niż kratownica bez poślizgu prętów.
    expect(sztywnosc / kratownica).toBeGreaterThan(0.5);
    expect(sztywnosc / kratownica).toBeLessThan(1);
    expect(sztywnosc / (0.3 * Ecm * 0.2137 * 300 ** 3 * 500)).toBeLessThan(0.1);
  });
});

describe('próba skręcania', () => {
  it('W16: samo skręcanie ponad moment rysujący rysuje belkę, a przed nim nie', () => {
    const p = zbadaj(belka(300, 500, [moment(3, 10)]));
    expect(p.postac).toBe('skrecanie');
    const rysa = p.zdarzenia.find((z) => z.rodzaj === 'rysaUkosna')!;
    const przed = p.kroki.findLast((k) => k.mnoznik < rysa.mnoznik * 0.99)!;
    const po = p.kroki.find((k) => k.mnoznik > rysa.mnoznik * 1.01)!;
    expect(przed.pola.zarysowany.some((z) => z > 0)).toBe(false);
    expect(po.pola.zarysowany.every((z) => z === 2)).toBe(true);
    expect(Math.min(...po.pola.rozstawRysSkosnych)).toBeCloseTo(300, 6);
    expect(Math.min(...po.pola.rysaSkosna)).toBeGreaterThan(0);
  });

  it('W17 i W19: spirala odwraca się ze znakiem momentu i mieści się w belce', () => {
    for (const znak of [1, -1] as const) {
      const { zniszczenie: z, rysy } = zbadaj(belka(300, 500, [moment(6, 0), moment(1.5, znak * 10)]));
      if (z.rodzaj !== 'rysaSpiralna') throw new Error(z.rodzaj);
      expect(z.skret).toBe(znak);
      expect(z.odX).toBeGreaterThanOrEqual(0);
      expect(z.doX).toBeGreaterThan(z.x);
      expect(new Set(rysy.map((r) => r.rodzaj))).toEqual(new Set(['spiralna']));
    }
  });

  it('po zarysowaniu bardziej obciążony odcinek oddaje część momentu drugiemu', () => {
    const p = zbadaj(belka(300, 500, [moment(1.5, 10)]));
    const udzial = ({ pola: { sily: { T } } }: Proba['kroki'][number]) => T[0]! / (T[0]! - T.at(-1)!);
    // Sprężyście moment dzieli się odwrotnie do długości: 4,5/6 = 0,75.
    expect(udzial(p.kroki.find((k) => k.mnoznik > 0)!)).toBeCloseTo(0.75, 9);
    expect(udzial(p.kroki.at(-1)!)).toBeLessThan(0.7);
    for (const k of p.kroki) {
      expect(k.pola.katSkrecenia[0]).toBeCloseTo(0, 6);
      expect(k.pola.katSkrecenia.at(-1)).toBeCloseTo(0, 6);
    }
  });

  it('mało zbrojenia: pręty i strzemiona płyną, dużo: miażdżą się pasma betonu', () => {
    const lekka = belka(300, 500, [moment(3, 10)]);
    const ciezka = belka(300, 500, [moment(3, 10)]);
    ciezka.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 16, ramiona: 2, rozstaw: 80 }];
    ciezka.zbrojenie.prety.forEach((g) => { g.liczba = 5; g.srednica = 32; });
    const zmiazdzone = (p: Projekt) => { const z = zbadaj(p).zniszczenie; return z.rodzaj === 'rysaSpiralna' && z.zmiazdzonePasma; };
    expect(zmiazdzone(lekka)).toBe(false);
    expect(zmiazdzone(ciezka)).toBe(true);
  });
});

describe('nośność na skręcanie poza zakresem badań', () => {
  /** Nośność belki 300×500 z betonem o średniej wytrzymałości `fcm`, gdy zbrojenia jest `ile` razy więcej niż φ8 co 150 i 4φ16. */
  const nosnosc = (fcm: number, strzemion: number, pretow: number, zmiekczenie = VECCHIO_COLLINS): number => {
    const p = belka(300, 500, []);
    p.zbrojenie.strzemiona[0]!.rozstaw = 150 / strzemion;
    p.zbrojenie.prety = (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: 2, srednica: 16 * Math.sqrt(pretow), odX: 0, doX: 6 }));
    const model = { ...zbudujModel(p), beton: betonZeSredniej(fcm) };
    return prawoSkrecania(model, model.sekcje[0]!, model.beton.Ecm, zmiekczenie).TR;
  };
  /** Krok co 5%. Nośność, która nie rośnie szybciej niż składnik, nie ma też skoków. */
  const KROK = 1.05;
  const rosnieNajwyzejTakJak = (poczatek: number, koniec: number, f: (v: number) => number) => {
    for (let v = poczatek; v < koniec; v *= KROK) {
      const przyrost = f(v * KROK) / f(v);
      expect(przyrost).toBeGreaterThan(0.999);
      expect(przyrost).toBeLessThan(KROK * 1.001);
    }
  };

  it('rośnie z betonem, strzemionami i prętami, ale nigdy szybciej niż one', () => {
    for (const zbrojenia of [1, 4]) rosnieNajwyzejTakJak(12, 110, (fcm) => nosnosc(fcm, zbrojenia, zbrojenia));
    for (const fcm of [20, 60, 110]) {
      rosnieNajwyzejTakJak(0.5, 6, (ile) => nosnosc(fcm, ile, 2));
      rosnieNajwyzejTakJak(0.5, 6, (ile) => nosnosc(fcm, 2, ile));
    }
  });

  it('mocny beton pomaga mniej, niż wynikałoby z jego wytrzymałości, a słabego nowe prawo prawie nie zmienia', () => {
    expect(nosnosc(110, 5, 5) / nosnosc(38, 5, 5)).toBeLessThan(110 / 38 - 1);
    expect(nosnosc(110, 5, 5) / nosnosc(110, 5, 5, HSU_MO)).toBeLessThan(0.9);
    expect(Math.abs(nosnosc(30, 1, 1) / nosnosc(30, 1, 1, HSU_MO) - 1)).toBeLessThan(0.05);
  });

  it('na filmie belka obraca się według prawa, z którego wyszła siła niszcząca', () => {
    const p = belka(300, 500, [moment(3, 10)]);
    const wynik = zbadaj(p);
    const { pola: { katSkrecenia, sily: { T } } } = wynik.kroki.at(-1)!;
    const model = zbudujModel(p);
    const prawo = prawoSkrecania(model, model.sekcje[0]!, model.beton.Ecm);
    // Moment jest stały na 3 m od podpory do środka.
    expect(katSkrecenia[wynik.x.indexOf(3)]! / (3 * prawo.skret(T[1]!))).toBeCloseTo(1, 6);
    expect(T[1]! / prawo.TR).toBeCloseTo(1, 5);
  });
});
