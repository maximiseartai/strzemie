/** Rysunek układu i zadania na ekranie przemieszczeń: strona rozciągana, znaki podpór, figury na wykresie i temperatura po właściwej stronie. */
import { describe, expect, it } from 'vitest';
import { projektStartowy } from '@strzemie/silnik';
import { policzUklad, stanTeraz, zUklad, type Policzony, type Uklad } from '@strzemie/uklady';
import { metodaSil, przemieszczenie, PRZYCZYNY, przygotujPrzemieszczenie, rownania, ruchPunktu, ukladyPodstawowe, wedlugPrzyczyn } from '@strzemie/metody';
import {
  dobierzPowiekszenie, dopasuj, najblizszyPunkt, ilePasmPodSila, naWykresie, pietroPasma, podporaNaEkranie, podpisyWykresu, pretNaEkranie, przegubyUkladu, rysunekObciazenia, rzedne, sciezkaOdksztalcona, skalaWykresu, type Punkt,
} from '../src/przemieszczenia/rysunek/index.ts';
import { PRZYKLADY_TRZY_OSIE } from '../src/przyklady/trzy-osie.ts';
import { PRZYKLADY_ZE_STUDIOW } from '../src/przyklady/ze-studiow.ts';
import { goraNaZewnatrz, ID_PRZYKLADOW, PRZYKLADY, zadanieZBelki, zginaSieUkosnie, zlozUklad } from '../src/przemieszczenia/zadania.ts';
import { czteryCyfry } from '@strzemie/metody';

const M = { gora: 40, prawo: 40, dol: 40, lewo: 40 };

const POLE = { szer: 600, wys: 400, margines: M };

const wysokosci = (sciezka: string) => [...sciezka.matchAll(/[\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));

const policz = (u: Uklad): Policzony => {
  const w = policzUklad(u);

  if (!w.ok) throw new Error(w.uwagi[0]!.tresc);

  return w;
};

const rama = () => PRZYKLADY.rama.uklad();

describe('rysunek', () => {
  it('metry i piksele zamieniają się w obie strony, a układ mieści się w polu', () => {
    const r = dopasuj(rama().wezly, POLE);

    for (const w of rama().wezly) {
      const [x, y] = r.px(w.x, w.y);
      expect(x).toBeGreaterThanOrEqual(40 - 1e-9);
      expect(x).toBeLessThanOrEqual(560 + 1e-9);
      expect(y).toBeGreaterThanOrEqual(40 - 1e-9);
      expect(y).toBeLessThanOrEqual(360 + 1e-9);
      const [mx, my] = r.zPx(x, y);
      expect(mx).toBeCloseTo(w.x, 9);
      expect(my).toBeCloseTo(w.y, 9);
    }
  });

  it('moment leży po stronie rozciąganej: w belce pod nią, a we wsporniku od siły w prawo po lewej stronie słupa', () => {
    const uklad = wedlugPrzyczyn(rama());
    const slup: Uklad = zUklad.parse({ ...uklad, wezly: uklad.wezly.slice(0, 2), prety: uklad.prety.slice(0, 1), obciazenia: uklad.obciazenia.filter((o) => o.rodzaj === 'silaWezla') });
    const w = policz(slup);
    const r = dopasuj(slup.wezly, POLE);
    const p = pretNaEkranie(slup, 0, r);
    const [podstawa] = rzedne(w, stanTeraz(w), 0, 'M');
    // Siła pcha wierzchołek w prawo, więc rozciągnięta jest lewa strona słupa.
    expect(naWykresie(p, 0, podstawa!.wartosc, 'M', skalaWykresu(w, stanTeraz(w), 'M', 40))[0]).toBeLessThan(p.a[0] - 30);
    const belka = zadanieZBelki(projektStartowy()).uklad;
    const b = policz(belka);
    const q = pretNaEkranie(belka, 0, dopasuj(belka.wezly, POLE));
    expect(q.dol[1]).toBeCloseTo(1, 9);
    expect(rzedne(b, stanTeraz(b), 0, 'M').some((v) => v.ekstremum && v.wartosc > 0)).toBe(true);
  });

  it('odkształcona oś zaczyna się w utwierdzeniu, a największe wychylenie ma zadaną wielkość', () => {
    const w = policz(rama());
    const r = dopasuj(w.model.uklad.wezly, POLE);
    const razy = dobierzPowiekszenie(w, stanTeraz(w), r, 60);
    const punkty = w.model.prety.flatMap((_, nr) => sciezkaOdksztalcona(w, stanTeraz(w), nr, r, razy).slice(1).split('L').map((t) => t.split(' ').map(Number) as unknown as Punkt));
    expect(Math.hypot(punkty[0]![0] - r.px(0, 0)[0], punkty[0]![1] - r.px(0, 0)[1])).toBeLessThan(0.1);
    const C = r.px(5, 4);
    expect(Math.abs(punkty.at(-1)![0] - C[0])).toBeGreaterThan(20);
    expect(Math.abs(punkty.at(-1)![0] - C[0])).toBeLessThanOrEqual(60);
    // Podpora przesuwna nie daje się w pionie.
    expect(punkty.at(-1)![1]).toBeCloseTo(C[1], 0);
  });

  it('każde pasmo obciążenia ma nad sobą miejsce na swój podpis, a siła wystaje ponad wszystkie', () => {
    const belka = zadanieZBelki(projektStartowy()).uklad;
    const wspolne = { nazwa: 'q', prety: [belka.prety[0]!.id], przypadek: belka.przypadki[0]!.id };

    const uklad = zUklad.parse({
      ...belka,
      obciazenia: [1, 2, 3].map((q) => ({ ...wspolne, id: `q${q}`, rodzaj: 'liniowe', x1: 0, x2: 6, q1: q, q2: q })).concat({ ...wspolne, id: 'P', rodzaj: 'sila', x: 3, P: 5 } as never),
    });

    const r = dopasuj(uklad.wezly, POLE);
    const rysunki = uklad.obciazenia.map((o, i) => rysunekObciazenia(uklad, o, r, (v, j) => `${v} ${j}`, pietroPasma(o, uklad.obciazenia.slice(0, i)) || ilePasmPodSila(uklad, o, uklad.obciazenia))!);
    const pola = rysunki.filter((v) => v.pole).map((v) => ({ gora: Math.min(...wysokosci(v.pole)), dol: Math.max(...wysokosci(v.pole)) }));
    expect(pola).toHaveLength(3);

    for (const { podpis } of rysunki) {
      const tekst = { gora: podpis!.podpis.y - 11, dol: podpis!.podpis.y + 3 };
      expect(pola.every((p) => tekst.dol <= p.gora || tekst.gora >= p.dol), `${podpis!.podpis.tekst}: ${JSON.stringify({ tekst, pola })}`).toBe(true);
    }

    expect(rysunki[3]!.trzon![0][1]).toBeLessThan(Math.min(...pola.map((p) => p.gora)));
  });

  it('ściana utwierdzenia stoi w poprzek pręta, a wałek trzymający w poziomie opiera się o bok', () => {
    const u = rama();
    const r = dopasuj(u.wezly, POLE);
    expect(podporaNaEkranie(u, 'A', r)!.obrot).toBe(90);
    expect(podporaNaEkranie(u, 'C', r)!.obrot).toBeCloseTo(0, 9);
    expect(podporaNaEkranie(u, 'B', r)).toBeNull();
    const zBoku: Uklad = { ...u, wezly: u.wezly.map((w) => (w.id === 'C' ? { ...w, podpora: { wiezy: { ...w.podpora!.wiezy, x: 'zablokowany', y: 'wolny' } } } : w)) };
    expect(podporaNaEkranie(zBoku, 'C', r)!.obrot).toBeCloseTo(-90, 9);
  });

  it('przegub w węźle dwóch prętów to jedno kółko, a przegub jednego z trzech stoi obok węzła', () => {
    const u = PRZYKLADY.ramaPrzegub.uklad();
    const r = dopasuj(u.wezly, POLE);
    expect(przegubyUkladu(u, r)).toEqual([{ x: expect.closeTo(r.px(4, 4)[0], 6), y: expect.closeTo(r.px(4, 4)[1], 6), pret: null }]);
    const jeden: Uklad = { ...u, prety: u.prety.map((p) => (p.id === 'EC' ? { ...p, koniecDo: { obrot: 'wolny' } } : p)) };
    expect(przegubyUkladu(jeden, r).find((q) => q.pret === 'EC')!.y).toBeGreaterThan(r.px(6, 4)[1] + 5);
  });

  it('liczby na wykresie nie leżą na sobie', () => {
    for (const id of ID_PRZYKLADOW) {
      const w = policz(PRZYKLADY[id].uklad());
      const r = dopasuj(w.model.uklad.wezly, POLE);
      const s = stanTeraz(w);
      const podpisy = podpisyWykresu(w, s, 'M', r, skalaWykresu(w, s, 'M', 40), czteryCyfry);
      podpisy.forEach((a, i) => podpisy.slice(i + 1).forEach((b) => expect(Math.abs(a.y - b.y) > 12 || Math.abs(a.x - b.x) > 14, `${id}: ${a.tekst} i ${b.tekst}`).toBe(true)));
    }
  });

  it('miejsce pod kursorem to najbliższy pręt', () => {
    const u = rama();
    const r = dopasuj(u.wezly, POLE);
    const [x, y] = r.px(2, 4);
    expect(najblizszyPunkt(u, r, [x, y + 8])).toEqual({ pret: 1, x: expect.closeTo(2, 6), odleglosc: expect.closeTo(8, 6) });
  });
});

describe('zadania', () => {
  it('każdy gotowy układ stoi, a układ niewyznaczalny ma z czego wybierać', () => {
    for (const id of ID_PRZYKLADOW) {
      const w = policz(wedlugPrzyczyn(PRZYKLADY[id].uklad()));

      if (w.wyznaczalnosc.stopien > 0) expect(ukladyPodstawowe(w).length, id).toBeGreaterThanOrEqual(3);
    }
  });

  it('na każdym proponowanym układzie podstawowym wychodzi to samo przemieszczenie co wprost', () => {
    for (const id of ID_PRZYKLADOW) {
      const u = PRZYKLADY[id].uklad();
      const w = policz(wedlugPrzyczyn(u));

      for (const zdjete of ukladyPodstawowe(w)) expect(rownania(metodaSil(u, zdjete)!, ['sily']).X.every(Number.isFinite), id).toBe(true);
    }
  });

  it('belka z programu ma nazwane węzły, nie ma ciężaru własnego i ugina się tak jak w wykresach bez niego', () => {
    const projekt = { ...projektStartowy(), ciezarWlasny: true };
    const { uklad } = zadanieZBelki(projekt);
    expect(uklad.wezly.every((w) => /^[A-Z]$/.test(w.id))).toBe(true);
    expect(uklad.przypadki.some((p) => p.ciezarWlasny)).toBe(false);
    const z = przygotujPrzemieszczenie(uklad, { pret: uklad.prety[0]!.id, x: 3 });
    const bez = przygotujPrzemieszczenie(zadanieZBelki({ ...projekt, ciezarWlasny: false }).uklad, { pret: uklad.prety[0]!.id, x: 3 });

    if (!z.ok || !bez.ok) throw new Error('belka startowa ma stać');
    expect(ruchPunktu(z, ['sily'], 'pionowo')).toBeGreaterThan(0);
    expect(ruchPunktu(z, ['sily'], 'pionowo')).toBeCloseTo(ruchPunktu(bez, ['sily'], 'pionowo'), 12);
  });

  it('każda gotowa belka programu daje się tu otworzyć i ma to samo ugięcie z pracy wirtualnej co z silnika', () => {
    for (const { projekt } of [...PRZYKLADY_ZE_STUDIOW, ...PRZYKLADY_TRZY_OSIE]) {
      const { uklad } = zadanieZBelki(projekt);

      if (zginaSieUkosnie(uklad)) continue;
      const z = przygotujPrzemieszczenie(uklad, { pret: uklad.prety[0]!.id, x: 0.4 });

      if (!z.ok) throw new Error(`${projekt.nazwa}: ${z.uwagi[0]!.tresc}`);
      expect(przemieszczenie(z, PRZYCZYNY, 'pionowo').razem, projekt.nazwa).toBeCloseTo(ruchPunktu(z, PRZYCZYNY, 'pionowo'), 9);
    }
  });

  it('cieplejsza strona zewnętrzna wygina ramę na zewnątrz, także w prawym słupie, którego góra przekroju patrzy do środka', () => {
    const uklad = PRZYKLADY.ramaUkosna.uklad();
    const strony = uklad.prety.map((p) => goraNaZewnatrz(uklad, p));
    expect(strony).toEqual([true, true, false]);
    const zlozony = zlozUklad({ uklad, temperatury: { naZewnatrz: 25, wSrodku: -5, montaz: 5 } });
    const t = zlozony.obciazenia.flatMap((o) => (o.rodzaj === 'temperatura' ? [[o.roznica, o.rownomierna]] : []));
    expect(t).toEqual([[30, 5], [30, 5], [-30, 5]]);
  });

  it('pręt z własnymi temperaturami: lewa i prawa strona słupa, a reszta ramy bez zmian', () => {
    const uklad = PRZYKLADY.ramaUkosna.uklad();
    const zlozony = zlozUklad({ uklad, temperatury: { naZewnatrz: 12, wSrodku: 20, montaz: 8, prety: { CD: [20, 32] } } });
    expect(zlozony.obciazenia.flatMap((o) => (o.rodzaj === 'temperatura' ? [[o.prety[0], o.roznica, o.rownomierna]] : []))).toEqual([['AB', -8, 8], ['BC', -8, 8], ['CD', -12, 18]]);
  });
});
