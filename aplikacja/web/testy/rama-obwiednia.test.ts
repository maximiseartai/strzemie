/** Schematy ramy, jej obwiednia i elementy otwarte z zestawienia: wszędzie ta sama liczba z tej samej kombinacji. */
import { afterEach, describe, expect, it } from 'vitest';
import { analizuj } from '@strzemie/silnik';
import { policzUklad, ramaWKombinacjach, skladKombinacji, zestawienieRygli, zestawienieSlupow, zestawienieStop, zestawZKombinacji, zUklad, type Uklad } from '@strzemie/uklady';
import { otwartyPret } from '../src/uklad/otwarty-pret.ts';
import { dodajRozlozone, uporzadkuj } from '@strzemie/edycja/uklad';
import { dodajSchemat, zObwiednia } from '@strzemie/edycja/schematy';
import { najwieksze, policzObwiednie, wMiejscu } from '../src/uklad/obwiednia.ts';
import { nazwijSchemat, opisKombinacji, powielSchemat, relacje, schematy, usunSchemat, ustawRelacje, zmienPochodzenie } from '@strzemie/edycja/schematy';
import { coWidac } from '../src/uklad/stan.ts';
import { naRysunku, widziany, wynikRamy, type Obliczona } from '../src/uklad/wynik.ts';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { wynikSlupa } from '../src/slup/wynik.ts';
import { policzona, zeStopaRamy } from '../src/stopa/model.ts';
import { stopaNaEkranie, useUklad } from '../src/stan/uklad.ts';

const projekt = zbudujZaczatek('projekt');
const symbole = (u: Uklad) => schematy(u).map((s) => s.symbol);
const rama = (u: Uklad) => { const r = ramaWKombinacjach(u); if (!r.ok) throw new Error(r.uwagi[0]!.tresc); return r; };
afterEach(() => useUklad.setState({ uklad: null, stopa: null }));

describe('schematy', () => {
  it('mają symbole z projektów, od stałych do wiatru, bez zapisywania ich w dokumencie', () => {
    expect(symbole(projekt)).toEqual(['STA1', 'STA2', 'EKSP1', 'SN1', 'SN2', 'SN3', 'WIATR1', 'WIATR2']);
    expect(symbole(usunSchemat(projekt, 'snieg1'))).toEqual(['STA1', 'STA2', 'EKSP1', 'SN1', 'SN2', 'WIATR1', 'WIATR2']);
  });
  it('relacja wynika z pochodzenia, a nowy schemat wchodzi w tę, którą ktoś już wybrał', () => {
    expect(relacje(projekt).map((r) => [r.dzialanie, r.jak])).toEqual([['G', 'zawsze'], ['B', 'dowolnie'], ['snieg', 'jedenNaraz'], ['wiatr', 'jedenNaraz']]);
    const drugieUzytkowe = dodajSchemat(projekt, 'B');
    expect(drugieUzytkowe.u.przypadki.find((p) => p.id === drugieUzytkowe.id)!.grupa).toBeUndefined();
    const jeden = dodajSchemat(ustawRelacje(projekt, 'B', true), 'B');
    expect(relacje(jeden.u)[1]).toMatchObject({ symbole: ['EKSP1', 'EKSP2'], jak: 'jedenNaraz' });
    expect(zUklad.safeParse(jeden.u).success).toBe(true);
    // Zmiana pochodzenia zmienia też grupę, bo jedna grupa ma jedno pochodzenie.
    expect(zUklad.safeParse(zmienPochodzenie(projekt, 'snieg2', 'wiatr')).success).toBe(true);
    expect(zUklad.safeParse(zmienPochodzenie(projekt, 'snieg2', 'G')).success).toBe(true);
  });
  it('pusty schemat zostaje w ramie z obwiednią, a w zwykłej znika razem z ostatnim obciążeniem', () => {
    const { u, id } = dodajSchemat(projekt, 'wiatr');
    expect(uporzadkuj(u).przypadki.some((p) => p.id === id)).toBe(true);
    const zwykla = zbudujZaczatek('rama');
    expect(uporzadkuj({ ...zwykla, obciazenia: zwykla.obciazenia.filter((o) => o.przypadek !== 'snieg') }).przypadki.some((p) => p.id === 'snieg')).toBe(false);
  });
  it('powielony ma te same obciążenia pod nowymi nazwami, a poprawka w nim nie rusza wzoru', () => {
    const { u, id } = powielSchemat(projekt, 'snieg1');
    const [wzor, kopia] = [u.obciazenia.filter((o) => o.przypadek === 'snieg1'), u.obciazenia.filter((o) => o.przypadek === id)];
    expect(kopia).toHaveLength(wzor.length);
    expect(new Set(u.obciazenia.map((o) => o.id)).size).toBe(u.obciazenia.length);
    expect(nazwijSchemat(u, id, 'Zaspa').przypadki.find((p) => p.id === 'snieg1')!.nazwa).toBe('Śnieg równy');
    expect(zUklad.safeParse(uporzadkuj(u)).success).toBe(true);
  });
  it('nowe obciążenie idzie na wskazany schemat', () => {
    const { u, id } = dodajSchemat(projekt, 'snieg');
    const po = dodajRozlozone(u, 'GH', 3, 'dol', id);
    expect(po.u.obciazenia.find((o) => o.id === po.id)!.przypadek).toBe(id);
  });
  it('gotowa rama ze śniegiem i wiatrem po włączeniu obwiedni ma relacje z pochodzenia i przechył z normy', () => {
    const u = zObwiednia(zbudujZaczatek('rama'));
    expect(u.obwiednia).toEqual({ przechyl: 'norma' });
    expect(u.przypadki.map((p) => p.grupa)).toEqual([undefined, 'snieg', 'wiatr']);
    expect(zObwiednia(u)).toBe(u);
  });
});

describe('to, co widać', () => {
  const calosc = wynikRamy(projekt) as Obliczona;
  const o = policzObwiednie(projekt, 'sgn')!;
  it('rama z obwiednią zaczyna od niej, a zwykła od wszystkich obciążeń naraz', () => {
    expect(coWidac(projekt, null)).toBe('obwiednia');
    expect(coWidac(zbudujZaczatek('rama'), null)).toBe('razem');
    // Schemat, którego już nie ma, nie zostawia pustego ekranu.
    expect(coWidac(projekt, { schemat: 'nie ma' })).toBe('obwiednia');
  });
  it('zdanie, podpis i zestawienie mają tę samą największą wartość', () => {
    const w = widziany(projekt, calosc, 'obwiednia', o) as Obliczona;
    const rygle = zestawienieRygli(rama(projekt));
    const zTabeli = Math.max(...rygle.flatMap((r) => [r.ML, r.MP, r.Mmax].map((k) => Math.abs(k.wartosc))));
    expect(w.naj.M.wartosc).toBeCloseTo(zTabeli, 9);
    const gdzie = najwieksze(projekt, o, 'M');
    expect(Math.abs(gdzie.wartosc)).toBeCloseTo(zTabeli, 9);
    expect(gdzie.pret).toBe(w.naj.M.pret);
    expect(wMiejscu(projekt, 'sgn', gdzie)!.sila.wartosc).toBeCloseTo(gdzie.wartosc, 9);
    for (const { nr, wartosc } of o.podpisy.M) expect(Math.abs(wartosc)).toBeLessThanOrEqual(Math.max(-o.skrajne[nr]!.M.min, o.skrajne[nr]!.M.max) + 1e-9);
  });
  it('schemat to sam ten przypadek, bez współczynników, z jego obciążeniami na rysunku', () => {
    const w = widziany(projekt, calosc, { schemat: 'snieg2' }, null) as Obliczona;
    const sam = policzUklad({ ...projekt, przypadki: projekt.przypadki.filter((p) => p.id === 'snieg2'), obciazenia: projekt.obciazenia.filter((q) => q.przypadek === 'snieg2') });
    if (!sam.ok) throw new Error();
    expect(w.teraz.reakcje).toEqual(sam.stany[0]!.reakcje);
    expect(naRysunku(projekt, { schemat: 'snieg2' }).obciazenia).toHaveLength(2);
    expect(naRysunku(projekt, 'obwiednia').obciazenia).toHaveLength(0);
  });
  it('kombinacja słowami ma symbole z listy, mnożniki z normy i najwyżej jeden śnieg i jeden wiatr', () => {
    const { sila, sklad } = wMiejscu(projekt, 'sgn', najwieksze(projekt, o, 'M'))!;
    const opis = opisKombinacji(projekt, sklad, sila.kombinacja.strona);
    expect(opis).toMatch(/^[\d,]+·STA1 \+ [\d,]+·STA2 \+ /);
    expect(opis.match(/·SN\d/g) ?? []).toHaveLength(1);
    expect(opis.match(/·WIATR\d/g) ?? []).toHaveLength(1);
    // Pusty schemat niczego nie wnosi, więc go w niej nie ma.
    const zPustym = dodajSchemat(projekt, 'temperatura').u;
    const r = rama(zPustym);
    expect(opisKombinacji(zPustym, skladKombinacji(r, zestawienieRygli(r)[0]!.ML.kombinacja))).not.toContain('TEMP');
  });
});

describe('elementy otwarte z zestawienia', () => {
  const r = rama(projekt);
  it('rygiel ma w stanie obliczeniowym moment z klikniętej komórki, a w sprawdzeniach całą obwiednię', () => {
    for (const w of zestawienieRygli(r)) {
      const otwarty = otwartyPret(projekt, w.pret);
      const { poczatek } = otwarty;
      const analiza = analizuj(poczatek, undefined, otwarty.sily(poczatek)!);
      if (!analiza.ok) throw new Error(analiza.uwagi[0]!.tresc);
      const { sgn, x } = analiza.analiza;
      expect(sgn.Mmin[0]).toBeCloseTo(w.ML.wartosc, 6);
      expect(sgn.Mmin.at(-1)).toBeCloseTo(w.MP.wartosc, 6);
      expect(Math.max(...sgn.Mmax) / w.Mmax.wartosc).toBeCloseTo(1, 3);
      expect(x.at(-1)).toBeGreaterThan(4);
    }
  });
  it('słup ma zestaw z każdej komórki i nie dostaje imperfekcji drugi raz', () => {
    for (const w of zestawienieSlupow(r)) {
      const s = wynikSlupa(projekt, w.pret);
      if (!s.ok) throw new Error(s.uwagi[0]!.tresc);
      expect(s.s.dane.opcje.imperfekcja).toBe('uklad');
      for (const co of ['Mmax', 'Mmin', 'Nmax', 'Nmin'] as const) expect(zestawZKombinacji(s.s, w[co]!.kombinacja), `${w.pret} ${w.strona} ${co}`).not.toBeNull();
    }
  });
  it('stopa stoi w tym samym dokumencie, nie zapisuje sił i od razu spełnia warunki', () => {
    for (const wezel of ['A', 'B', 'C']) {
      useUklad.setState({ stopa: wezel });
      const u = zeStopaRamy(projekt, wezel);
      const e = u.elementy!.find((q) => q.rodzaj === 'stopa')!;
      expect('sily' in e).toBe(false);
      expect(zUklad.safeParse(u).success).toBe(true);
      const w = policzona(u);
      if (!w.ok) throw new Error(w.uwagi[0]!.tresc);
      expect(w.wynik.sprawdzenia.filter((s) => s.status === 'przekroczone').map((s) => s.id), wezel).toEqual([]);
      const V = Math.max(...zestawienieStop(r).filter((s) => s.wezel === wezel).flatMap((s) => s.zestawy.map((z) => z.sily.V)));
      expect(Math.max(...w.wynik.kombinacje.map((k) => k.obliczeniowe.slup.V))).toBeCloseTo(V, 6);
    }
  });
  it('dwie stopy tej samej ramy: zmienia się ta, która jest otwarta', () => {
    useUklad.setState({ stopa: 'A' });
    const jedna = zeStopaRamy(projekt, 'A');
    useUklad.setState({ stopa: 'B' });
    const dwie = zeStopaRamy(jedna, 'B');
    const [a, b] = dwie.elementy!.filter((e) => e.rodzaj === 'stopa');
    expect([a!.wezel, b!.wezel]).toEqual(['A', 'B']);
    expect(policzona(dwie).element.wezel).toBe('B');
    useUklad.setState({ stopa: 'A' });
    expect(policzona(dwie).element.wezel).toBe('A');
  });
});

it('z jednego słupa z obwiednią da się wyjść ze stopy z powrotem do ramy', () => {
  const { obwiednia, ...bez } = { ...zeStopaRamy(projekt, 'A'), prety: projekt.prety.slice(0, 1) };
  const stan = { pret: null, slup: null, stopa: null };
  expect(stopaNaEkranie({ ...stan, uklad: { ...bez, obwiednia: obwiednia! } })).toBeNull();
  expect(stopaNaEkranie({ ...stan, uklad: bez })).not.toBeNull();
});

it('próba do zniszczenia bada rygiel bez siły podłużnej, a norma z nią', () => {
  const otwarty = otwartyPret(projekt, 'DE');
  const doProby = otwarty.doProby(otwarty.poczatek);
  expect(otwarty.doProby(doProby)).toBe(doProby);
  const [norma, proba] = [otwarty.poczatek, doProby].map((b) => analizuj(b, undefined, otwarty.sily(b)!));
  expect(norma!.ok && norma!.model.przestrzen?.N).toBe(true);
  expect(proba!.ok && proba!.model.przestrzen).toBeNull();
});

describe('zmiana w belce wraca do ramy', () => {
  it('śnieg poprawiony w belce zostaje w swoim układzie, a nie w pierwszym', () => {
    const otwarty = otwartyPret(projekt, 'GH');
    const drugi = projekt.obciazenia.find((o) => o.przypadek === 'snieg2' && 'prety' in o && o.prety[0] === 'GH')!;
    const po = otwarty.doUkladu({ ...otwarty.poczatek, obciazenia: otwarty.poczatek.obciazenia.map((o) => (o.id === drugi.id && o.rodzaj === 'liniowe' ? { ...o, q1: 9, q2: 9 } : o)) });
    expect(po.obciazenia.filter((o) => o.rodzaj === 'liniowe' && o.q1 === 9).map((o) => o.przypadek)).toEqual(['snieg2']);
    expect(po.przypadki).toEqual(projekt.przypadki);
  });
  it('γ_Q zmieniona w belce zmienia obwiednię całej ramy, bo ma ona jednego właściciela', () => {
    const otwarty = otwartyPret(projekt, 'DE');
    const po = otwarty.doUkladu({ ...otwarty.poczatek, parametry: { ...otwarty.poczatek.parametry, gammaQ: 1.2 } });
    expect(po.obwiednia).toEqual({ przechyl: 'norma', gammaQ: 1.2 });
    expect(Math.abs(zestawienieSlupow(rama(po))[0]!.Nmax!.wartosc)).toBeLessThan(Math.abs(zestawienieSlupow(rama(projekt))[0]!.Nmax!.wartosc));
    expect(otwartyPret(po, 'EF').poczatek.parametry.gammaQ).toBe(1.2);
  });
});
