/** Dwieście losowych belek i pytań: wynik `ileUniesie` wstawiony z powrotem do `analizuj`. */
import { describe, expect, it } from 'vitest';
import { ileUniesie, type Pytanie } from '../src/dopuszczalne.ts';
import { POZAR_PO_WLACZENIU, type Projekt } from '../src/index.ts';
import { wytezenie, zObciazeniem } from './dopuszczalne-pomoc.ts';
import { belkaNaPodporach, liniowe, losowe, sila, wspornik } from './pomoc.ts';

describe('200 losowych belek: wynik wstawiony z powrotem', () => {
  const { los, miedzy, z } = losowe(20261230);
  const calkowita = (a: number, b: number) => Math.floor(miedzy(a, b + 1));

  function losowaBelka(): Projekt {
    const przesla = calkowita(1, 3);
    const L = miedzy(3, 7);
    const wysieg = los() < 0.3 ? miedzy(1.6, 2.2) : 0;
    const osie = Array.from({ length: przesla + 1 }, (_, i) => i * L);
    const dlugosc = przesla * L + wysieg;
    const jakWspornik = los() < 0.1;
    const Lw = miedzy(1.6, 3);
    const obciazenia = [liniowe('g', 'G', miedzy(2, 12), 0, jakWspornik ? Lw : dlugosc)];
    if (los() < 0.6) obciazenia.push(liniowe('q', z(['A', 'C', 'E', 'snieg'] as const), miedzy(1, 8), 0, jakWspornik ? Lw : dlugosc));
    if (los() < 0.4) obciazenia.push(sila('P', z(['G', 'A'] as const), miedzy(0.1, 0.9) * (jakWspornik ? Lw : L), miedzy(5, 30)));
    const zmien = (p: Projekt) => {
      const h = 50 * calkowita(8, 13);
      const b = z([250, 300, 350]);
      p.przekroj = z<Projekt['przekroj']>([
        { ksztalt: 'prostokat', b, h }, { ksztalt: 'prostokat', b, h }, { ksztalt: 'teowy', bw: b, h, bf: b + 600, hf: 120, polka: 'gora' },
        { ksztalt: 'dwuteowy', bw: 200, h: h + 200, bg: 500, hg: 150, bd: 450, hd: 180, skosG: 0, skosD: 50 },
        { ksztalt: 'skrzynkowy', b: 600, h: h + 200, tw: 150, tg: 120, td: 120, wspornik: 0 },
      ]);
      if (los() < 0.15) p.pozar = { ...POZAR_PO_WLACZENIU, wymagana: z([60, 90] as const) };
      p.belka.stezonaZBoku = true;
      p.materialy.beton = z(['C16/20', 'C25/30', 'C30/37', 'C40/50'] as const);
      p.materialy.stalPodluzna = z(['B500SP', '34GS', 'St3SX-b'] as const);
      p.zbrojenie.prety = p.zbrojenie.prety.map((g) => ({ ...g, liczba: calkowita(2, 4), srednica: z([14, 16, 20, 25]) }));
      p.zbrojenie.strzemiona = los() < 0.15 ? [] : [{ ...p.zbrojenie.strzemiona[0]!, srednica: z([6, 8, 10]), rozstaw: 50 * calkowita(2, 6) }];
      p.belka.podpory.forEach((q) => { q.szerokosc = z([200, 300, 400]); q.zakotwienie = los() < 0.5 ? 600 : undefined; });
      p.ciezarWlasny = true;
      p.parametry.szachownica = los() < 0.7;
    };
    return jakWspornik ? wspornik(Lw, obciazenia, zmien) : belkaNaPodporach(osie, dlugosc, obciazenia, zmien);
  }

  const losowePytanie = (p: Projekt): Pytanie => ({
    obciazenie: z([{ rodzaj: 'liniowe' }, { rodzaj: 'powierzchniowe', szerokosc: miedzy(1, 6) }, { rodzaj: 'sila', x: miedzy(0.05, 0.95) * p.belka.dlugosc }] as const),
    pochodzenie: { rodzaj: z(['stale', 'uzytkowe', 'sprzet'] as const) },
    warunki: z(['nosnosc', 'nosnoscIUzytkowalnosc'] as const),
  });

  const PORCJA = 25;
  const belki = Array.from({ length: 200 }, () => { const p = losowaBelka(); return { p, pytanie: losowePytanie(p) }; });
  const ile = { uniesie: 0, nieUniesieObecnego: 0, bezGranicy: 0, nieDaSiePoliczyc: 0 };
  let skoki = 0;

  it.each(Array.from({ length: belki.length / PORCJA }, (_, i) => i * PORCJA))('daje 100% z dokładnością 0,1%, o 1% więcej przekracza, a każda mniejsza wartość przechodzi, od belki %i', (od) => {
    for (const [nr, { p, pytanie }] of belki.slice(od, od + PORCJA).entries()) {
      const i = od + nr;
      const o = ileUniesie(p, pytanie);
      ile[o.rodzaj]++;
      const opis = `belka ${i}, ${JSON.stringify(pytanie)}, ${o.zdanie}`;
      const w = (razy: number) => (o.rodzaj === 'uniesie' ? wytezenie(zObciazeniem(p, o.obciazenie, razy), pytanie.warunki) : NaN);
      if (o.rodzaj === 'nieUniesieObecnego') expect(wytezenie(p, pytanie.warunki), opis).toBeGreaterThan(1);
      if (o.rodzaj !== 'uniesie') continue;
      expect(w(1), opis).toBeLessThanOrEqual(1);
      expect(w(1.01), opis).toBeGreaterThan(1);
      if (o.skok) skoki++;
      else expect(w(1), opis).toBeGreaterThan(0.999);
      for (const razy of [0.05, 0.3, 0.6, 0.85, 0.97]) expect(w(razy), `${opis}, razy ${razy}`).toBeLessThanOrEqual(1);
    }
  });

  it('większość belek coś jeszcze uniesie, a skok zdarza się rzadko', () => {
    expect(ile.uniesie).toBeGreaterThan(100);
    expect(ile.nieUniesieObecnego).toBeGreaterThan(10);
    // Skok ma być wyjątkiem, a nie sposobem na ominięcie dokładności.
    expect(skoki).toBeLessThan(0.1 * ile.uniesie);
  });
});
