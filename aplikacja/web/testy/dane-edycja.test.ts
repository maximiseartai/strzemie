import { beforeEach, describe, expect, it } from 'vitest';
import { GRANICE, nowyProjekt, oparcieWProjekcie, rozpietosciPrzesel, zProjekt, type Obciazenie, type Projekt, type RodzajObciazenia } from '@strzemie/silnik';
import {
  dodajObciazenie, dodajPodpore, dodajPrety, dodajStrzemiona, edytuj, najszerszaPodpora, poszerzPodpore, ustawPodpore, usun, zakresPodpory, zmienDlugosc, zmienSwiatlo,
} from '../src/dane/edycja.ts';
import { losowe } from '../../../pakiety/silnik/testy/pomoc.ts';
import { grupaPola, miejsceUwagi, zaznaczeniePola } from '../src/dane/uwagi.ts';
import { cofnij, otworzProjekt, useProjekt, zakonczGest } from '../src/stan/projekt.ts';

const sila = (id: string, x: number): Obciazenie => ({ id, nazwa: id, dzialanie: 'A', rodzaj: 'sila', x, P: 10, mimosrod: 0 });
const zObciazeniami = (...obciazenia: Obciazenie[]): Projekt => ({ ...nowyProjekt(), obciazenia });
const polozenia = (p: Projekt) => p.obciazenia.map((o) => ('x' in o ? o.x : 'x1' in o ? [o.x1, o.x2] : null));

describe('zmiana długości belki', () => {
  it('zostawia podporę i obciążenia na końcu, a resztę w miejscu', () => {
    const p = zmienDlugosc(zObciazeniami(sila('srodek', 2), sila('koniec', 6), nowyProjekt().obciazenia[0]!), 8);
    expect(p.belka.podpory.map((s) => s.x)).toEqual([0, 8]);
    expect(polozenia(p)).toEqual([2, 8, [0, 8]]);
    expect(p.zbrojenie.prety.map((g) => g.doX)).toEqual([8, 8]);
    // Strefy 1/4, 1/2, 1/4 długości: 8 m daje granice 2 m i 6 m.
    expect(p.zbrojenie.strzemiona.map((s) => [s.odX, s.doX])).toEqual([[0, 2], [2, 6], [6, 8]]);
  });

  it('zatrzymuje na końcu to, co wypadłoby poza skróconą belkę, i nie zostawia dwóch podpór w jednym miejscu', () => {
    const start = zObciazeniami(sila('daleko', 5), { ...nowyProjekt().obciazenia[0]!, x1: 4, x2: 5 } as Obciazenie);
    const trzy = dodajPodpore(start).projekt;
    expect(trzy.belka.podpory.map((s) => [s.id, s.x])).toEqual([['A', 0], ['B', 3], ['C', 6]]);
    const p = zmienDlugosc(trzy, 2.5);
    expect(p.belka.podpory.map((s) => [s.id, s.x])).toEqual([['A', 0], ['B', 2.5]]);
    expect(polozenia(p)).toEqual([2.5, [1.5, 2.5]]);
    expect(zProjekt.safeParse(p).success).toBe(true);
  });

  it('nie gubi pól belki, które doszły później', () => {
    const start = nowyProjekt();
    const pelna: Projekt = { ...start, belka: { ...start.belka, stezonaZBoku: true, strzalkaOdwrotna: 12, przyrostGraniczny: null } };
    expect(zmienDlugosc(pelna, 8).belka).toMatchObject({ dlugosc: 8, stezonaZBoku: true, strzalkaOdwrotna: 12, przyrostGraniczny: null });
  });

  it('przy wpisywaniu cyfra po cyfrze liczy od belki sprzed wpisywania i cofa się jednym krokiem', () => {
    otworzProjekt(zObciazeniami(sila('P', 5)), null);
    for (const L of [1, 12]) edytuj('dlugosc', (p) => zmienDlugosc(p, L));
    zakonczGest();
    expect(polozenia(useProjekt.getState().projekt)).toEqual([5]);
    expect(useProjekt.getState().projekt.belka.podpory.at(-1)!.x).toBe(12);
    cofnij();
    expect(useProjekt.getState().projekt.belka.dlugosc).toBe(6);
  });
});

describe('rozpiętość ze światła', () => {
  const belka = (szerokosci: number[]): Projekt => {
    const p = nowyProjekt();
    const [wzor] = p.belka.podpory;
    p.przekroj = { ksztalt: 'prostokat', b: 300, h: 500 };
    p.belka = { dlugosc: 5 * (szerokosci.length - 1), podpory: szerokosci.map((szerokosc, i) => ({ ...wzor!, id: 'ABC'[i]!, x: 5 * i, szerokosc })) };
    return p;
  };

  // Przykłady z https://debug.pi.gr/Default.aspx?ch=518, belka o wysokości 500 mm.
  it.each([[[250, 300], 3.7, 3.975], [[300, 400], 4, 4.35], [[400, 1000], 4, 4.45]] as const)('oparcia %j mm i światło %f m dają %f m', (oparcia, ln, leff) => {
    const p = zmienSwiatlo(belka([...oparcia]), { przeslo: 0, ln });
    expect(p.belka.dlugosc).toBeCloseTo(leff, 6);
    expect(p.belka.podpory.map((s) => s.x)).toEqual([0, p.belka.dlugosc]);
    const [q] = rozpietosciPrzesel(p);
    expect(q!.ln).toBeCloseTo(ln, 6);
    expect(q!.krok.wynik).toBeCloseTo(leff, 6);
  });

  it('zmiana jednego przęsła albo oparcia zostawia światła pozostałych i wszystko, co leży na nich', () => {
    const start = { ...belka([250, 250, 250]), obciazenia: [sila('w pierwszym', 2), sila('w drugim', 7), sila('koniec', 10)] };
    const swiatla = (p: Projekt) => rozpietosciPrzesel(p).map((q) => Number(q.ln.toFixed(4)));
    expect(swiatla(start)).toEqual([4.75, 4.75]);
    const dluzsze = zmienSwiatlo(start, { przeslo: 0, ln: 5.75 });
    expect([swiatla(dluzsze), dluzsze.belka.podpory.map((s) => s.x), dluzsze.belka.dlugosc]).toEqual([[5.75, 4.75], [0, 6, 11], 11]);
    const krotsze = zmienSwiatlo(start, { przeslo: 1, ln: 2.75 });
    expect([swiatla(krotsze), krotsze.belka.podpory.map((s) => s.x)]).toEqual([[4.75, 2.75], [0, 5, 8]]);
    const szersze = zmienSwiatlo(start, { podpora: 'B', szerokosc: 450 });
    expect([swiatla(szersze), szersze.belka.podpory.map((s) => s.x), szersze.belka.podpory[1]!.szerokosc]).toEqual([[4.75, 4.75], [0, 5.1, 10.2], 450]);
    for (const p of [dluzsze, krotsze, szersze]) {
      expect(zProjekt.safeParse(p).success).toBe(true);
      expect(polozenia(p).at(-1)).toBe(p.belka.dlugosc);
    }
  });

  it('belka z rozpiętością ponad 60 m się nie zmienia', () => {
    const p = belka([250, 250]);
    expect(zmienSwiatlo(p, { przeslo: 0, ln: 60 })).toBe(p);
  });
});

describe('dodawanie i usuwanie', () => {
  beforeEach(() => otworzProjekt(nowyProjekt(), null));

  it('każdy nowy element jest zgodny ze schematem i ma własny identyfikator', () => {
    const rodzaje: RodzajObciazenia[] = ['sila', 'liniowe', 'moment', 'skrecajacy', 'skrecajace_liniowe', 'pojazd', 'temperatura'];
    let p = nowyProjekt();
    for (const r of [...rodzaje, ...rodzaje]) p = dodajObciazenie(p, r, 99).projekt;
    p = dodajPrety(dodajPrety(p).projekt).projekt;
    p = dodajStrzemiona(dodajPodpore(p).projekt).projekt;
    expect(zProjekt.safeParse(p).success).toBe(true);
    for (const lista of [p.obciazenia, p.zbrojenie.prety, p.zbrojenie.strzemiona, p.belka.podpory]) {
      expect(new Set(lista.map((e) => e.id)).size).toBe(lista.length);
    }
  });

  it('nowa strefa strzemion wypełnia lukę, a bez luki dzieli najdłuższą strefę', () => {
    const zLuka = usun(nowyProjekt(), { rodzaj: 'strzemiona', id: 's-2' });
    expect(dodajStrzemiona(zLuka).projekt.zbrojenie.strzemiona.at(-1)).toMatchObject({ odX: 1.5, doX: 4.5 });
    expect(dodajStrzemiona(nowyProjekt()).projekt.zbrojenie.strzemiona.map((s) => [s.odX, s.doX]))
      .toEqual([[0, 1.5], [1.5, 3], [3, 4.5], [4.5, 6]]);
  });

  it('druga podpora wspornika staje na jego wolnym końcu', () => {
    const wspornik = usun(nowyProjekt(), { rodzaj: 'podpora', id: 'B' });
    expect(dodajPodpore(wspornik).projekt.belka.podpory.map((s) => s.x)).toEqual([0, 6]);
  });

  it('litery podpór idą od lewej po dodaniu w środku i po usunięciu, a nowa zostaje zaznaczona pod swoją literą', () => {
    const { projekt, id } = dodajPodpore(nowyProjekt());
    expect([id, projekt.belka.podpory.map((s) => s.id)]).toEqual(['B', ['A', 'B', 'C']]);
    expect(usun(projekt, { rodzaj: 'podpora', id: 'A' }).belka.podpory.map((s) => [s.id, s.x])).toEqual([['A', 3], ['B', 6]]);
  });

  it('żadna droga edycji nie zostawia podpór, które na siebie nachodzą', () => {
    type Ruch = readonly [nazwa: string, zrob: (p: Projekt, r: ReturnType<typeof losowe>) => Projekt];

    const ruchy: readonly Ruch[] = [
      ['przesuń', (p, r) => ustawPodpore(p, r.z(p.belka.podpory).id, r.miedzy(0, p.belka.dlugosc))],
      ['zmień długość', (p, r) => zmienDlugosc(p, Math.round(r.miedzy(1, 12) * 100) / 100)],
      ['zmień światło', (p, r) => zmienSwiatlo(p, { przeslo: 0, ln: r.miedzy(0.1, 4) })],
      ['dodaj', (p) => (p.belka.podpory.length < 5 ? dodajPodpore(p).projekt : p)],
      ['poszerz', (p, r) => poszerzPodpore(p, r.z(p.belka.podpory).id, Math.floor(r.miedzy(0, 1500)))],
    ];

    for (let ziarno = 1; ziarno <= 150; ziarno++) {
      const r = losowe(ziarno);
      let p = nowyProjekt();

      for (let i = 0; i < 12; i++) {
        const [nazwa, zrob] = r.z(ruchy);
        p = zrob(p, r);
        const krawedzie = p.belka.podpory.toSorted((a, b) => a.x - b.x).map((s) => oparcieWProjekcie(p, s).krawedzie_m);

        for (const [nr, [lewa]] of krawedzie.slice(1).entries()) expect(lewa - (krawedzie[nr]?.[1] ?? Number.NaN), `ziarno ${ziarno}, ruch ${i}: ${nazwa}`).toBeGreaterThan(0);
      }
    }
  });

  it('podpory nie da się przestawić za sąsiednią ani na nią najechać: między licami zostaje co najmniej 5 cm', () => {
    const { projekt } = dodajPodpore(nowyProjekt());
    expect(zakresPodpory(projekt, 'B')).toEqual({ min: 0.3, max: 5.7 });
    expect(zakresPodpory(projekt, 'A')).toEqual({ min: 0, max: 2.7 });
    expect(najszerszaPodpora(projekt, 'B')).toBe(GRANICE.oparcie.zakres[1]);
    expect(najszerszaPodpora(ustawPodpore(projekt, 'B', 0.5), 'B')).toBe(650);
  });

  it('nie usuwa ostatniej podpory ani elementu, którego nie ma', () => {
    const jedna = usun(nowyProjekt(), { rodzaj: 'podpora', id: 'B' });
    expect(usun(jedna, { rodzaj: 'podpora', id: 'A' })).toBe(jedna);
    expect(usun(jedna, { rodzaj: 'obciazenie', id: 'nieznane' })).toBe(jedna);
  });
});

describe('miejsce uwagi', () => {
  it('trafia do elementu, pola, grupy albo na górę panelu', () => {
    expect(['zbrojenie.prety.0.srednica', 'przekroj.h', 'przekroj.polka', 'parametry.gammaC', '', 'nieznane'].map(miejsceUwagi))
      .toEqual(['zbrojenie.prety.0', 'przekroj.h', 'grupa:przekroj', 'parametry.gammaC', '', '']);
    // Pręty półek podaje się przy kształcie.
    expect(grupaPola('zbrojenie.polki')).toBe('przekroj');
  });
  it('wskazuje element do zaznaczenia tylko wtedy, gdy istnieje', () => {
    expect(zaznaczeniePola(nowyProjekt(), 'belka.podpory.1.x')).toEqual({ rodzaj: 'podpora', id: 'B' });
    expect(zaznaczeniePola(nowyProjekt(), 'obciazenia.9')).toBeNull();
    expect(zaznaczeniePola(nowyProjekt(), 'przekroj.h')).toBeNull();
  });
});
