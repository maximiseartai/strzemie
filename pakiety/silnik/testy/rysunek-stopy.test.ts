import { describe, expect, it } from 'vitest';
import { betonKlasy, rysunekStopy, wykazStopy, zakotwieniePretowSlupa, type DaneStopy, type SlupNaStopie } from '../src/index.ts';
import { losowe } from './pomoc.ts';
import { elementyRysunku, masaPodpisow, podpisyPretow } from './rysunek-pomoc.ts';
import { boki, slup, zbrojenie } from './slup-pomoc.ts';
import { sily, stopa, zestaw } from './stopa-pomoc.ts';

const SREDNICE = [12, 16, 20, 25] as const;

interface LosowaStopa {
  readonly dane: DaneStopy;
  readonly slup: SlupNaStopie | null;
}

function losowa(ziarno: number): LosowaStopa {
  const { los } = losowe(ziarno);
  const calkowita = (a: number, b: number): number => a + Math.floor(los() * (b - a + 1));
  const [L, B, h] = [0.1 * calkowita(14, 36), 0.1 * calkowita(14, 36), 0.05 * calkowita(7, 14)];
  const [bok, wysokosc] = [50 * calkowita(5, 9), 50 * calkowita(5, 11)];
  const wzdluzL = los() < 0.5 ? 'h' : 'b';
  const prety = (): DaneStopy['stopa']['zbrojenie']['L'] => ({ liczba: calkowita(6, 18), srednica: SREDNICE[calkowita(0, 2)]! });

  return {
    dane: stopa({
      L, B, h, glebokosc: 2, slup: { ksztalt: 'prostokat', L: wzdluzL === 'h' ? wysokosc : bok, B: wzdluzL === 'h' ? bok : wysokosc }, zestawy: [zestaw(sily(600))],
      ...(ziarno % 3 === 0 && { wyzej: [{ L: 0.8 * L, B: 0.8 * B, h: 0.3 }] }),
      zbrojenie: { otulina: 50, L: prety(), B: prety(), ...(ziarno % 2 === 0 && { zagiecie: 10 * calkowita(15, 25) }) },
    }),
    slup: ziarno % 5 === 0 ? null : { dane: slup({ przekroj: { ksztalt: 'prostokat', b: bok, h: wysokosc }, prety: zbrojenie(boki(calkowita(2, 4), SREDNICE[calkowita(1, 3)]!, calkowita(0, 2)), 30), zestawy: [] }), wzdluzL },
  };
}

const podstawowaDlaPreta16 = (klasa: 'C25/30' | 'C40/50'): number => (4 * 500) / 1.15 / ((2.25 * betonKlasy(klasa).fctk005) / 1.4);

const STOPY = Array.from({ length: 60 }, (_, i) => ({ ziarno: i + 1, ...losowa(i + 1) }));

describe('stopa policzona ręcznie: 2,40 × 2,40 × 0,50 z C25/30, siatka ⌀12 i słup 4⌀16', () => {
  const dane = stopa({ L: 2.4, B: 2.4, h: 0.5, slup: { ksztalt: 'prostokat', L: 350, B: 350 }, zbrojenie: { otulina: 50, L: { liczba: 15, srednica: 12 }, B: { liczba: 15, srednica: 12 } }, zestawy: [zestaw(sily(600))] });
  const nadStopa: SlupNaStopie = { dane: slup({ przekroj: { ksztalt: 'prostokat', b: 350, h: 350 }, prety: zbrojenie(boki(2, 16), 30), beton: 'C25/30', zestawy: [] }), wzdluzL: 'h' };
  const w = wykazStopy(dane, nadStopa);

  it('siatka w obu kierunkach to jedna pozycja, 30 prętów po 2 300 mm', () => { expect(w.spis.pozycje[0]).toMatchObject({ liczba: 30, dlugosc: 2300, srednica: 12 }); });

  it('pręt startowy stoi na siatce i sięga na zakład: 500 − 50 − 24 + 910, a ramię dokłada brakujące zakotwienie', () => {
    expect(w.spis.pozycje[1]).toMatchObject({ rodzaj: 'startowy', liczba: 4, dlugosc: 1510, ksztalt: { odcinki: [1330, 210] } });
  });

  it('rachunek zakotwienia: ⌀16 w C25/30 potrzebuje 16/4 · 434,8/2,886 = 603 mm, na prosto ma 426, więc przy ściskaniu odda 307 MPa', () => {
    const [zakotwienie] = zakotwieniePretowSlupa(dane, nadStopa);
    const { lbd, naProsto, ramie, zaklad, sciskanie } = zakotwienie!;
    const fbd = (2.25 * betonKlasy('C25/30').fctk005) / 1.4;
    expect(lbd).toBeCloseTo((4 * 500) / 1.15 / fbd, 6);
    expect({ naProsto, ramie, zaklad }).toEqual({ naProsto: 426, ramie: 210, zaklad: 910 });
    expect(sciskanie).toBeCloseTo((500 / 1.15) * (426 / lbd), 6);
  });

  it('słup z mocniejszego betonu: zakotwienie liczy beton stopy, C25/30, a zakład beton słupa, C40/50', () => {
    const [zakotwienie] = zakotwieniePretowSlupa(dane, { ...nadStopa, dane: { ...nadStopa.dane, beton: betonKlasy('C40/50') } });
    expect(zakotwienie!.lbd).toBeCloseTo(podstawowaDlaPreta16('C25/30'), 6);
    expect(zakotwienie!.zaklad).toBe(Math.ceil((1.5 * podstawowaDlaPreta16('C40/50')) / 10) * 10);
  });
});

describe('strzemiona przy prętach startowych', () => {
  const [bok, otulina, SREDNICA, LICZBA] = [350, 30, 8, 3];

  const dane = stopa({ L: 2.4, B: 2.4, h: 0.5, slup: { ksztalt: 'prostokat', L: bok, B: bok }, zestawy: [zestaw(sily(600))] });

  const nadStopa: SlupNaStopie = { dane: slup({ przekroj: { ksztalt: 'prostokat', b: bok, h: bok }, prety: zbrojenie(boki(2, 16), otulina), beton: 'C25/30', zestawy: [] }), wzdluzL: 'h' };

  const strzemiona = { liczba: LICZBA, srednica: SREDNICA, rozstaw: 160 };

  it('są w wykazie: 3 sztuki, każda dłuższa od obwodu i krótsza niż obwód z hakami', () => {
    const [bez, z] = [wykazStopy(dane, nadStopa).spis, wykazStopy(dane, nadStopa, strzemiona).spis];

    const pozycja = z.pozycje.find((p) => p.rodzaj === 'strzemie');

    const obwod = 4 * (bok - 2 * otulina - SREDNICA);

    expect(bez.pozycje.some((p) => p.rodzaj === 'strzemie')).toBe(false);
    expect(pozycja).toMatchObject({ liczba: LICZBA, srednica: SREDNICA });
    expect(pozycja?.dlugosc).toBeGreaterThan(obwod);
    expect(pozycja?.dlugosc).toBeLessThan(obwod + 2 * 20 * SREDNICA);
    expect(z.masa - bez.masa).toBeCloseTo(LICZBA * (pozycja?.dlugosc ?? 0) * ((Math.PI * SREDNICA ** 2) / 4) * 7850e-9, 9);
  });

  it('na obu przekrojach jest ich tyle, ile w wykazie, i mają swój podpis', () => {
    const elementy = elementyRysunku(rysunekStopy(dane, nadStopa, 'Stopa', strzemiona));

    expect(elementy.filter((e) => e.warstwa === 'STRZEMIONA' && e.typ === 'linia')).toHaveLength(2 * LICZBA);
    expect(JSON.stringify(elementy)).toContain('3⌀8 co 160');
  });
});

describe('losowa stopa', () => {
  it.each(STOPY)('$ziarno: podpisy na przekrojach i przy prętach startowych ważą tyle, co wykaz', ({ dane, slup: s }) => {
    expect(masaPodpisow(podpisyPretow(elementyRysunku(rysunekStopy(dane, s, 'Stopa'))))).toBeCloseTo(wykazStopy(dane, s).spis.masa, 6);
  });

  it.each(STOPY)('$ziarno: pręty mają otulinę z każdej strony, a startowe stoją w obrysie słupa', ({ dane, slup: s }) => {
    const { dolne, startowe } = wykazStopy(dane, s);
    const { stopnie: [podstawa], zbrojenie: { otulina, L, B }, slup: przekroj } = dane.stopa;

    for (const [k, w, zWpisu] of [['L', 'B', L], ['B', 'L', B]] as const) {
      expect(dolne[k].miejsca).toHaveLength(zWpisu.liczba);
      expect(dolne[k].dlugosc).toBeLessThanOrEqual(podstawa![k] * 1000 - 2 * otulina + 1e-6);
      expect(Math.max(...dolne[k].miejsca.map(Math.abs)) + zWpisu.srednica / 2).toBeCloseTo(podstawa![w] * 500 - otulina, 6);
    }

    if (przekroj.ksztalt === 'prostokat') for (const p of startowe) expect(Math.abs(p.L) < przekroj.L / 2 && Math.abs(p.B) < przekroj.B / 2).toBe(true);
  });

  it('ława: na metr ściany pręty poprzeczne co 1 m podzielony przez liczbę, a podłużne mają metr', () => {
    const lawa = stopa({ rodzaj: 'lawa', L: 1, B: 1.2, h: 0.4, slup: { ksztalt: 'prostokat', L: 1000, B: 250 }, zbrojenie: { otulina: 50, L: { liczba: 6, srednica: 12 }, B: { liczba: 5, srednica: 16 } }, zestawy: [zestaw(sily(200))] });

    expect(wykazStopy(lawa, null).spis.pozycje.map((p) => [p.srednica, p.liczba, p.dlugosc])).toEqual([[16, 5, 1100], [12, 6, 1000]]);
  });
});
