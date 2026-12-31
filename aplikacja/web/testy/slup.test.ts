/** Słup na ekranie: zmiany dokumentu, znaki momentów, otwieranie słupa z ramy i siły dla stopy. */
import { assert, describe, expect, it } from 'vitest';
import { analizuj, projektStartowy, type Projekt } from '@strzemie/silnik';
import { zUklad, type Uklad } from '@strzemie/uklady';
import {
  boki, daSieOtworzycSlup, dodajZestaw, liczbaPretow, mozliwe, odczytajSily, opisPretow, podparcie, PODPARCIA, przekrojSlupa, slupStartowy, ustawPodparcie, ustawPrzekroj, ustawWysokosc, usunZestaw, zmienBeton, zmienSily, zmienZbrojenie,
  zPretami, zSlupem, type IdPodparcia, podstawa,
} from '@strzemie/edycja/slup';
import { silyNaStope } from '../src/slup/na-stope.ts';
import { krzywa, miedzyTrzema, naWykresie, najgorszyKierunek, wynikSlupa, wytezenieNaWysokosci, type PoliczonySlup } from '../src/slup/wynik.ts';
import { CZESCI, ksztalt, naObrazie, powiekszenie } from '../src/slup/ksztalt.ts';
import { slupPodBelka } from '../src/slup/z-belki.ts';
import { policzona, stopaPodSlup } from '../src/stopa/model.ts';
import { pret } from '@strzemie/edycja/uklad';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';

const policz = (u: Uklad, id = 'slup'): PoliczonySlup => {
  const w = wynikSlupa(u, id);
  if (!w.ok) throw new Error(w.uwagi.map((q) => q.tresc).join(' '));
  return w;
};
const start = slupStartowy();

describe('słup samodzielny', () => {
  it('na start wytrzymuje, ma trzy zestawy i jest poprawnym dokumentem', () => {
    expect(zUklad.parse(start)).toEqual(start);
    const { s, zapas } = policz(start);
    expect(s.dane.zestawy.map((z) => z.nazwa)).toEqual(['N max', 'M max', 'M min']);
    expect(zapas.mnoznik).toBeGreaterThan(1.05);
    expect(zapas.mnoznik).toBeLessThan(1.6);
    expect(s.wynik.sprawdzenia.filter((q) => q.status === 'przekroczone')).toEqual([]);
  });
  it('moment dodatni to siła na prawo od osi, także na dole i w bok', () => {
    const u = zmienSily(start, 0, { N: 1000, gora: 70, dol: -25, goraBok: 12, dolBok: 6 });
    expect(odczytajSily(u, 0)).toEqual({ N: 1000, H: 0, Hbok: 0, gora: 70, dol: -25, goraBok: 12, dolBok: 6 });
    const [z] = policz(u).s.dane.zestawy;
    const liczby = [z!.pion.koniec, z!.pion.poczatek, z!.bok.koniec, z!.bok.poczatek].map((v) => Math.round(v * 1e6) / 1e6);
    expect(liczby).toEqual([-70, 25, -12, -6]);
    // Na wykresie punkt stoi po tej stronie, na którą odsunięto siłę.
    expect(naWykresie(policz(u).s.wynik.zestawy[0]!, 'pion').M0).toBeCloseTo(70, 6);
  });
  it.each(Object.keys(PODPARCIA) as IdPodparcia[])('podparcie %s wraca z dokumentu, a rachunek bierze z niego schemat', (id) => {
    const u = ustawPodparcie(start, id);
    expect(podparcie(u)).toBe(id);
    expect(policz(u).s.dlugosci.pion.tablica.schemat).toBe(id);
    const sily = odczytajSily(u, 0);
    if (!mozliwe(u).gora) expect(sily.gora).toBe(0);
    if (!mozliwe(u).dol) expect(sily.dol).toBe(0);
  });
  it('siła pozioma na wsporniku zgina podstawę', () => {
    const u = zmienSily(ustawPodparcie(ustawWysokosc(start, 3), 'b'), 0, { gora: 0, H: 10 });
    expect(Math.abs(policz(u).s.dane.zestawy[0]!.pion.poczatek)).toBeCloseTo(30, 6);
  });
  it('zestaw dodany jest kopią, a usunięty zabiera swoje siły', () => {
    const u = dodajZestaw(start, 1);
    expect(odczytajSily(u, 3)).toEqual(odczytajSily(start, 1));
    expect(policz(u).s.dane.zestawy).toHaveLength(4);
    expect(usunZestaw(u, 3)).toEqual(start);
  });
  it('zmiana samych prętów daje to samo co rachunek od nowa', () => {
    policz(start);
    const u = zmienZbrojenie(start, 'slup', (z) => zPretami(przekrojSlupa(start, start.prety[0]!)!, z, boki(4, 4, 25)));
    const szybko = policz(u);
    policz(ustawWysokosc(start, 3));
    const odNowa = policz(structuredClone(u));
    expect(szybko.s.wynik.sprawdzenia).toEqual(odNowa.s.wynik.sprawdzenia);
    expect(szybko.zapas).toEqual(odNowa.zapas);
    expect(opisPretow(szybko.e.zbrojenie.prety)).toBe('12⌀25');
  });
  it('strzemiona idą za prętami, dopóki nikt ich nie zmienił', () => {
    const p = przekrojSlupa(start, start.prety[0]!)!;
    const { zbrojenie } = zSlupem(start, 'slup').e;
    expect(zPretami(p, zbrojenie, boki(3, 3, 12)).strzemiona.rozstaw).toBe(240);
    const wlasne = { ...zbrojenie, strzemiona: { ...zbrojenie.strzemiona, rozstaw: 150 } };
    expect(zPretami(p, wlasne, boki(3, 3, 12)).strzemiona).toBe(wlasne.strzemiona);
  });
  it('koło dostaje pręty na okręgu, a prostokąt na bokach', () => {
    const kolo = ustawPrzekroj(start, 'slup', { ksztalt: 'kolo', srednica: 400 });
    expect(zUklad.parse(kolo)).toEqual(kolo);
    expect(zSlupem(kolo, 'slup').e.zbrojenie.prety).toMatchObject({ uklad: 'okrag' });
    expect(liczbaPretow(zSlupem(ustawPrzekroj(kolo, 'slup', { ksztalt: 'prostokat', b: 300, h: 300 }), 'slup').e.zbrojenie.prety)).toBe(4);
  });
});

describe('słup w ramie', () => {
  const rama = zbudujZaczatek('rama');
  const slup = rama.prety.find((p) => daSieOtworzycSlup(rama, p))!;

  it('otwiera się bez zmiany dokumentu, z przykładowym zbrojeniem', () => {
    const w = policz(rama, slup.id);
    expect(rama.elementy).toBeUndefined();
    expect(w.przyklad).toBe(true);
    expect(w.s.dane.kierunki.pion.nazwa).toBe('w płaszczyźnie ramy');
    expect(w.s.dane.kierunki.pion.stezony).toBe(false);
  });
  it('zmiana trafia do ramy, a sąsiedni słup o tym samym przekroju i betonie się nie zmienia', () => {
    const drugi = rama.prety.find((p) => p !== slup && daSieOtworzycSlup(rama, p))!;
    const u = zmienBeton(ustawPrzekroj(rama, slup.id, { ksztalt: 'prostokat', b: 350, h: 450 }), slup.id, { beton: 'C40/50' });
    expect(zUklad.safeParse(u).success).toBe(true);
    expect(przekrojSlupa(u, pret(u, slup.id))).toMatchObject({ b: 350, h: 450 });
    expect(przekrojSlupa(u, pret(u, drugi.id))).toEqual(przekrojSlupa(rama, drugi));
    expect(pret(u, drugi.id).material).toBe(drugi.material);
    expect(policz(u, slup.id).przyklad).toBe(true);
    expect(policz(u, slup.id).s.dane.beton.fck).toBe(40);
  });
  it('rygiel nie jest słupem', () => expect(rama.prety.filter((p) => daSieOtworzycSlup(rama, p))).toHaveLength(2));
});

describe('wykres', () => {
  const w = policz(start);
  const z = w.s.wynik.zestawy[w.s.wynik.miarodajny]!;
  it('punkt po drugim rzędzie leży w krzywej wtedy, gdy słup wytrzymuje', () => {
    const p = naWykresie(z, najgorszyKierunek(z));
    expect(Math.abs(p.MEd)).toBeGreaterThan(Math.abs(p.M0));
    expect(Math.abs(p.MEd)).toBeLessThan(Math.abs(p.MRd));
    expect(p.MEd * p.MRd).toBeGreaterThan(0);
  });
  it('krzywa ukośna przechodzi przez nośność ukośną z silnika', () => {
    const q = policz(zmienSily(start, 1, { goraBok: 40, dolBok: 40 })).s.wynik.zestawy[1]!;
    const u = naWykresie(q, 'ukosnie');
    const k = krzywa(w, q, 'ukosnie').filter((p) => p.M > 0);
    const obok = k.toSorted((a, b) => Math.abs(a.N - u.N) - Math.abs(b.N - u.N)).slice(0, 2);
    expect(Math.min(...obok.map((p) => p.M))).toBeLessThan(u.MRd * 1.02);
    expect(Math.max(...obok.map((p) => p.M))).toBeGreaterThan(u.MRd * 0.98);
  });
  it('na wysokości słupa nigdzie nie jest gorzej niż w odpowiedzi, a gdzieś jest tak samo', () => {
    const trzy = wytezenieNaWysokosci(z, w.s.dlugosci);
    expect(Math.max(...trzy)).toBeCloseTo(z.wytezenie, 6);
    expect([0, 0.5, 1].map((t) => miedzyTrzema(trzy, t))).toEqual(trzy);
  });
  it('we wsporniku najgorzej jest przy podstawie, także przy tym samym momencie na obu końcach', () => {
    const q = policz(ustawPodparcie(start, 'b'));
    const [dol, srodek, gora] = wytezenieNaWysokosci(q.s.wynik.zestawy[0]!, q.s.dlugosci);
    expect(dol).toBeGreaterThan(srodek);
    expect(srodek).toBeGreaterThan(gora);
  });
});

describe('siły na stopę', () => {
  it('wpisane siły idą do stopy jako obliczeniowe, z momentem u podstawy', () => {
    const s = silyNaStope(policz(start), 'Słup')!;
    expect(s.slup).toEqual({ ksztalt: 'prostokat', L: 400, B: 300 });
    expect(s.zestawy).toHaveLength(3);
    expect(s.zestawy[0]!.sily).toMatchObject({ rodzaj: 'obliczeniowe', razem: { V: expect.closeTo(1400, 6) } });
    expect(s.uwaga).toBeNull();
  });
  it('utwierdzony wspornik oddaje stopie moment, który dociska prawą krawędź', () => {
    const u = zmienSily(ustawPodparcie(ustawWysokosc(start, 3), 'b'), 0, { N: 800, gora: 20, H: 10 });
    const s = silyNaStope(policz(u), 'Słup')!;
    const q = s.zestawy[0]!.sily;
    if (q.rodzaj !== 'obliczeniowe') throw new Error('miały być obliczeniowe');
    expect(q.razem.H.L).toBeCloseTo(10, 6);
    expect(q.razem.M.L).toBeCloseTo(20 + 30, 6);
    expect(s.uwaga).toMatch(/pierwszego rzędu/);
  });
  it('z ramy idą osobno stałe i zmienne, bez powtórzonych zestawów', () => {
    const rama = zbudujZaczatek('rama');
    const slup = rama.prety.find((p) => daSieOtworzycSlup(rama, p))!;
    const w = policz(rama, slup.id);
    const s = silyNaStope(w, 'Słup')!;
    expect(podstawa(w.u, w.e.prety)).toBe(slup.od);
    expect(s.zestawy.every((z) => z.sily.rodzaj === 'charakterystyczne')).toBe(true);
    expect(s.zestawy.length).toBeGreaterThan(1);
    expect(s.zestawy.length).toBeLessThanOrEqual(6);
  });
  it.each([[0, 'h'], [90, 'b']] as const)('stopa dostaje te same pręty, stal i beton, co słup obrócony o %i°, a połączenie liczy się z nich', (obrot, wzdluzL) => {
    const w = policz({ ...start, prety: start.prety.map((p) => ({ ...p, obrot })) });

    const zeSlupa = silyNaStope(w, 'Słup');

    assert(zeSlupa);

    const stopa = policzona(stopaPodSlup(zeSlupa));

    assert(stopa.ok);

    const { slupNaStopie } = stopa.dane;

    expect(stopa.wynik.polaczenie.skadPrety).toBe('podane');
    expect(slupNaStopie?.wzdluzL).toBe(wzdluzL);
    expect(slupNaStopie?.dane.zbrojenie).toEqual(w.e.zbrojenie);
    expect(slupNaStopie?.dane.stal).toEqual(w.s.dane.stal);
    expect(slupNaStopie?.dane.beton).toEqual(w.s.dane.beton);
    expect(slupNaStopie?.dane.przekroj).toEqual(w.s.dane.przekroj);
  });
  it('słup, który stoi na innym słupie, nie ma stopy', () => {
    const pietra = zbudujZaczatek('pietra');
    const wyzej = pietra.prety.find((p) => daSieOtworzycSlup(pietra, p) && !pietra.wezly.find((q) => q.id === p.od)!.podpora)!;
    expect(silyNaStope(policz(pietra, wyzej.id), 'Słup')).toBeNull();
  });
});

describe('słup pod belką', () => {
  const zUtwierdzeniem = (): Projekt => {
    const p = projektStartowy();
    const [pierwsza, ...reszta] = p.belka.podpory;
    return { ...p, belka: { ...p.belka, podpory: [{ ...pierwsza!, wiezy: { pion: 'zablokowany', wzdluz: 'zablokowany', obrot: 'zablokowany' } }, ...reszta] } };
  };
  it('dostaje największą i najmniejszą reakcję, beton belki i szerokość oparcia', () => {
    const p = projektStartowy();
    const w = analizuj(p);
    if (!w.ok) throw new Error('belka się nie liczy');
    const [podpora] = p.belka.podpory;
    const r = w.analiza.obwiednieReakcji.sgn.find((q) => q.idPodpory === podpora!.id)!;
    const u = slupPodBelka(p, podpora!, r);
    expect(zUklad.safeParse(u).success).toBe(true);
    const { dane } = policz(u).s;
    expect(dane.zestawy[0]!.N).toBeCloseTo(r.Rmax, 0);
    expect(dane.zestawy[1]!.N).toBeCloseTo(r.Rmin, 0);
    expect(u.materialy[0]).toMatchObject({ beton: p.materialy.beton });
    expect(odczytajSily(u, 0).gora).toBe(0);
  });
  it('utwierdzona w nim belka odchyla głowicę ku przęsłu, więc siła jest po stronie belki', () => {
    const p = zUtwierdzeniem();
    const w = analizuj(p);
    if (!w.ok) throw new Error('belka się nie liczy');
    const [podpora] = p.belka.podpory;
    const u = slupPodBelka(p, podpora!, w.analiza.obwiednieReakcji.sgn.find((q) => q.idPodpory === podpora!.id)!);
    // Belka idzie od tej podpory w prawo i ciągnie słup za sobą.
    expect(odczytajSily(u, 0).gora).toBeGreaterThan(10);
  });
});

it('każdy słup każdej gotowej konstrukcji da się otworzyć i narysować', () => {
  let ile = 0;
  for (const id of Object.keys(ZACZATKI) as IdZaczatku[]) {
    const rama = zbudujZaczatek(id);
    // Słupy jednego piętra są do siebie podobne, więc z dużej ramy wystarczy co trzeci.
    for (const p of rama.prety.filter((q) => daSieOtworzycSlup(rama, q)).filter((_, i, l) => l.length < 6 || i % 3 === 0)) {
      const w = policz(rama, p.id);
      ile++;
      expect(w.zapas.mnoznik, `${id} ${p.id}`).toBeGreaterThan(0);
      const nr = w.s.wynik.miarodajny;
      const z = w.s.wynik.zestawy[nr]!;
      for (const k of ['pion', 'bok', 'ukosnie'] as const) expect(krzywa(w, z, k).every((q) => Number.isFinite(q.M) && Number.isFinite(q.N)), `${id} ${p.id} ${k}`).toBe(true);
      const kszt = ksztalt(w.s, nr);
      const naRysunku = naObrazie(kszt.przy(1), powiekszenie(kszt, w.s.dane.l), w.s.dane.l);
      expect(naRysunku).toHaveLength(3 * (CZESCI + 1));
      // Wygięty słup zostaje na ekranie.
      expect(Math.max(...naRysunku.map(Math.abs))).toBeLessThan(0.2 * w.s.dane.l);
      expect(wytezenieNaWysokosci(z, w.s.dlugosci).every(Number.isFinite)).toBe(true);
    }
  }
  expect(ile).toBeGreaterThan(5);
});
