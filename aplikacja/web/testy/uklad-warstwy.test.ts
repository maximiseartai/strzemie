import { describe, expect, it } from 'vitest';
import { ciezarWarstwy, MATERIALY_WARSTW, OPIS_UZYTKOWANIA, ZAWARTOSC_STROPU, type Strop } from '@strzemie/silnik';
import { policzUklad, reakcjaWezla, stanTeraz, wstawWezel, zUklad, type Uklad } from '@strzemie/uklady';
import { losowaRama } from '../../../pakiety/uklady/testy/losowa-rama.ts';
import { p, uklad, UTWIERDZENIE, w } from '../../../pakiety/uklady/testy/pomoc.ts';
import { otworzUklad, useUklad, zmienUklad } from '../src/stan/uklad.ts';
import { dlugosc, pret, rola, uporzadkuj, ustawDlugosc, zmienObciazenie } from '@strzemie/edycja/uklad';
import { PARAMETRY_RAMY, ramaProjektu } from '@strzemie/edycja/rama-projektu';
import { stropyRamy } from '@strzemie/edycja/stropy-ramy';
import { dodajStropRamie, nazwaZeStropu, obciazeniaStropuRamy, pozostaleRygleNaPoziomie, przeliczStropyRamy, razemZeStropem, ryglePodStropem, stropObciazeniaRamy, stropZgodny, ulozStrop } from '@strzemie/edycja/warstwy-rygla';

const ILE = 30;

const DACH_KN_M2 = 0.01 * 11 + 0.25 * 0.45 + 0.04 * 21 + 0.18 * 25 + 0.015 * 19;

const STROP_KN_M2 = 0.01 * 21 + 0.05 * 21 + 0.03 * 0.45 + 0.18 * 25 + 0.015 * 19;

const pietrowa = (skos = 0): Uklad => uklad({
  wezly: [w('A', 0, 0, UTWIERDZENIE), w('B', 6, 0, UTWIERDZENIE), w('C', 0, 3), w('D', 6, 3), w('E', 0, 6), w('F', 6, 6 + skos)],
  prety: [p('AC', 'A', 'C'), p('BD', 'B', 'D'), p('CE', 'C', 'E'), p('DF', 'D', 'F'), p('CD', 'C', 'D'), p('EF', 'E', 'F')],
});

function strop(u: Uklad, id: string): Strop {
  const s = stropObciazeniaRamy(u.obciazenia.find((o) => o.id === id)!);

  if (!s) throw new Error('To obciążenie nie jest ze stropu.');

  return s;
}

const wartosci = (u: Uklad, id: string): number[] => obciazeniaStropuRamy(u, strop(u, id).id).map((o) => o.q1);

function sumaReakcji(u: Uklad): number {
  const wynik = policzUklad(u);

  if (!wynik.ok) throw new Error(wynik.uwagi.map((q) => q.tresc).join(' '));

  return u.wezly.reduce((s, q, nr) => s + (q.podpora ? reakcjaWezla(stanTeraz(wynik), nr).sila[1] : 0), 0);
}

describe('warstwy na ryglu', () => {
  it('strop i dach: suma kN/m² z warstw razy 5 m zbierania, każda część w swoim schemacie', () => {
    const naStropie = dodajStropRamie(pietrowa(), ['CD']);
    const { u, id } = dodajStropRamie(naStropie.u, ['EF']);

    expect(strop(u, naStropie.id).nazwa).toBe('Strop');
    expect(strop(u, id).nazwa).toBe('Dach');
    expect(wartosci(u, naStropie.id)).toEqual([expect.closeTo(5 * STROP_KN_M2, 9), expect.closeTo(5 * (2 + 0.8), 9)]);
    expect(wartosci(u, id)).toEqual([expect.closeTo(5 * DACH_KN_M2, 9), expect.closeTo(5 * 0.4, 9)]);
    expect(obciazeniaStropuRamy(u, strop(u, id).id).map((o) => u.przypadki.find((q) => q.id === o.przypadek)!.dzialanie)).toEqual(['G', 'H']);
    expect(zUklad.safeParse(u).success).toBe(true);
    expect(stropyRamy(u).map((s) => s.strop.nazwa)).toEqual(['Strop', 'Dach']);
  });

  it('losowe ramy: reakcje rosną dokładnie o warstwy razy pasmo razy długość rygli', () => {
    for (let ziarno = 1; ziarno <= ILE; ziarno++) {
      const bez = uporzadkuj(losowaRama(ziarno));
      const rygle = bez.prety.filter((q) => rola(bez, q) === 'rygiel').map((q) => q.id);
      const { u, id } = dodajStropRamie(bez, rygle);
      const { warstwy, q, scianki } = strop(u, id);
      const g = warstwy.reduce((s, v) => s + ciezarWarstwy(v), 0);

      const przybylo = rygle.reduce((s, r) => {
        const { od, do: dokad } = pret(u, r);
        const [a, b] = [od, dokad].map((v) => u.wezly.find((k) => k.id === v)!);

        return s + 5 * (g * dlugosc(u, pret(u, r)) + (q + scianki) * Math.abs(b!.x - a!.x));
      }, 0);

      expect(sumaReakcji(u) - sumaReakcji(bez), u.nazwa).toBeCloseTo(przybylo, 5);
    }
  });

  it('na połaci warstwy ważą na metr pręta, a użytkowe dachu na metr rzutu, 6.3.4.2(1)', () => {
    const { u, id } = dodajStropRamie(pietrowa(2), ['EF']);

    expect(obciazeniaStropuRamy(u, strop(u, id).id).map((o) => o.naRzut ?? false)).toEqual([false, true]);
  });

  it('zmiana warstwy zmienia wszystkie rygle, zostawia miejsce na liście i identyfikatory', () => {
    const { u, id } = dodajStropRamie(pietrowa(), ['CD', 'EF']);
    const s = strop(u, id);
    const po = ulozStrop(u, { ...s, warstwy: s.warstwy.slice(1) });

    expect(po.obciazenia.map((o) => o.id)).toEqual(u.obciazenia.map((o) => o.id));
    expect(wartosci(po, id)[0]! - wartosci(u, id)[0]!).toBeCloseTo(-5 * ciezarWarstwy(s.warstwy[0]!), 9);
    expect(wartosci(po, id)[0]).toBe(wartosci(po, id)[2]);
    expect(razemZeStropem(po, id)).toHaveLength(4);
  });

  it('inne pomieszczenie przenosi użytkowe do schematu swojej kategorii, a zero użytkowych nie zostawia pustego', () => {
    const { u, id } = dodajStropRamie(pietrowa(), ['CD']);
    const garaz = ulozStrop(u, { ...strop(u, id), ...ZAWARTOSC_STROPU.garaz });
    const pusty = ulozStrop(garaz, { ...strop(garaz, id), q: 0, scianki: 0 });

    expect(garaz.przypadki.map((q) => q.dzialanie)).toEqual(['G', OPIS_UZYTKOWANIA.F.dzialanie]);
    expect(pusty.przypadki.map((q) => q.dzialanie)).toEqual(['G']);
  });

  it('strop z jednego przęsła kładzie się na cały poziom, a na inne piętra nie', () => {
    const u = ramaProjektu(Object.fromEntries(PARAMETRY_RAMY.map((v) => [v.klucz, Number(v.start)])));

    expect(pozostaleRygleNaPoziomie(u, ['strop0'])).toEqual(['strop1']);
    expect(ryglePodStropem(u, strop(u, u.obciazenia.find((o) => stropObciazeniaRamy(o)?.nazwa === 'Strop')!.id).id)).toEqual(['strop0', 'strop1']);
  });
});

const zProjektu = (): Uklad => ramaProjektu(Object.fromEntries(PARAMETRY_RAMY.map((v) => [v.klucz, Number(v.start)])));

describe('jedno obciążenie ze stropu', () => {
  it('ma nazwę ze stropu i części, także w ramie z projektu', () => {
    expect([...new Set(zProjektu().obciazenia.flatMap((o) => nazwaZeStropu(o) ?? []))]).toEqual(['Strop, stałe', 'Stropodach, stałe', 'Strop, użytkowe']);
  });

  it('da się wpisać w kN/m na jednym ryglu, a z rachunku wraca', () => {
    const u = zProjektu();
    const uzytkowe = obciazeniaStropuRamy(u, 'strop').filter((o) => o.zeStropu.czesc === 'zmienne');
    const po = zmienObciazenie(u, uzytkowe[0]!.id, (o) => (o.rodzaj === 'liniowe' ? { ...o, q1: 60, q2: 60 } : o));

    expect(obciazeniaStropuRamy(po, 'strop').filter((o) => o.zeStropu.czesc === 'zmienne').map((o) => o.q1)).toEqual([60, uzytkowe[1]!.q1]);
    expect(stropZgodny(po, uzytkowe[0]!.zeStropu.strop)).toBe(false);
    expect(ulozStrop(po, uzytkowe[0]!.zeStropu.strop).obciazenia.map((o) => (o.rodzaj === 'liniowe' ? o.q1 : 0))).toEqual(u.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? expect.closeTo(o.q1, 9) : 0)));
  });
});

const naCzterechBokach = (u: Uklad, id: string): Uklad => ulozStrop(u, { ...strop(u, id), rozklad: { rodzaj: 'krzyzowo', szerokosc: 4, obustronnie: true } });

describe('zmiana rozpiętości', () => {
  it('trapez z płyty na czterech bokach idzie za ryglem w tym samym kroku cofania', () => {
    const { u, id } = dodajStropRamie(pietrowa(), ['CD']);

    otworzUklad(naCzterechBokach(u, id));
    zmienUklad((q) => ustawDlugosc(q, 'CD', 8));
    const po = useUklad.getState().uklad!;

    expect(obciazeniaStropuRamy(po, strop(po, id).id).filter((o) => o.zeStropu.czesc === 'stale').map((o) => [o.x1, o.x2])).toEqual([[0, 2], [2, 6], [6, 8]]);
    expect(stropZgodny(po, strop(po, id))).toBe(true);
    expect(useUklad.getState().przeszlosc).toHaveLength(1);
  });

  it('wartość wpisana ręcznie zostaje', () => {
    const { u, id } = dodajStropRamie(pietrowa(), ['CD']);
    const plyta = naCzterechBokach(u, id);
    const reczna = { ...plyta, obciazenia: plyta.obciazenia.map((o) => (o.id === id ? { ...o, q2: 1 } : o)) } as Uklad;
    const po = ustawDlugosc(reczna, 'CD', 8);

    expect(przeliczStropyRamy(po, reczna)).toBe(po);
    expect(stropZgodny(reczna, strop(reczna, id))).toBe(false);
  });

  it('węzeł wstawiony w rygiel niczego nie zmienia', () => {
    const { u, id } = dodajStropRamie(pietrowa(), ['CD']);
    const plyta = naCzterechBokach(u, id);
    const po = wstawWezel(plyta, 'CD', 2.5, 'S');

    expect(sumaReakcji(po)).toBeCloseTo(sumaReakcji(plyta), 6);
    expect(stropZgodny(po, strop(po, id))).toBe(true);
    expect(przeliczStropyRamy(po, plyta)).toBe(po);
  });
});

describe('jedno źródło ciężarów', () => {
  it('gotowe zestawy i rama z projektu biorą każdą warstwę z grubością z tabeli materiałów', () => {
    const zTabeli = new Map<string, number>(MATERIALY_WARSTW.map((m) => [m.nazwa, m.ciezar]));
    const rama = ramaProjektu(Object.fromEntries(PARAMETRY_RAMY.map((v) => [v.klucz, Number(v.start)])));
    const warstwy = [...Object.values(ZAWARTOSC_STROPU).flatMap((s) => s.warstwy), ...stropyRamy(rama).flatMap((s) => s.strop.warstwy)];

    expect(warstwy.filter((v) => 'grubosc' in v && zTabeli.get(v.nazwa) !== v.ciezar)).toEqual([]);
  });
});
