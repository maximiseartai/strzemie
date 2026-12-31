/** Znajdź belkę: pytanie z bieżącej belki, wybór najlepszych i belka, którą dostaje użytkownik. Wątki zastępuje tu zwykłe wywołanie. */
import { describe, expect, it } from 'vitest';
import { analizuj, nowyProjekt, projektStartowy, PRZEKROJE_DOMYSLNE, RODZAJE_PODPOR, type Obciazenie, type Projekt } from '@strzemie/silnik';
import { podziel, polacz, przeszukaj, type WariantBelki, type Zadanie } from '@strzemie/uproszczony';
import { naProjekt, ocen, type Ocena, type Zlecenie } from '@strzemie/edycja/znajdz/projekt';
import { ilePrzekrojow, przejrzyj, type Przekroj } from '@strzemie/edycja/znajdz/siatka';
import { BEZ_OGRANICZEN, CENY_PRZYKLADOWE, type Kryterium } from '../src/znajdz/stan.ts';
import { ILE, klucz, miesciSie, najlepsze, punkty, type Punkt } from '@strzemie/edycja/znajdz/wybor';
import { osWartosci } from '../src/znajdz/Wykres.tsx';
import { zBelki, type ZBelki } from '@strzemie/edycja/znajdz/z-belki';
import { betonyDla, szukane, zloz } from '@strzemie/edycja/znajdz/zlecenie';

const START = projektStartowy();
const NOWY = nowyProjekt();
const PUSTE = { L: null, g: null, q: null, kategoria: null, otulina: null };
const pytanie = (p: Projekt): ZBelki => zBelki(p, analizuj(p));
const zlecenie = (p: Projekt, wpisane: Partial<Parameters<typeof szukane>[0]> = {}): Zlecenie => {
  const z = pytanie(p);
  return zloz(szukane({ ...PUSTE, ...wpisane }, z), z, p, CENY_PRZYKLADOWE);
};
const zObciazeniami = (...obciazenia: Obciazenie[]): Projekt => ({ ...NOWY, obciazenia });
const sila = (x: number, P: number, reszta: object = {}): Obciazenie => ({ id: `P-${x}`, nazwa: 'Słup', dzialanie: 'G', rodzaj: 'sila', x, P, mimosrod: 0, ...reszta });
const rowne = (q1: number, q2 = q1, x1 = 0, x2 = 6): Obciazenie => ({ id: 'q', nazwa: 'Strop', dzialanie: 'G', rodzaj: 'liniowe', x1, x2, q1, q2, mimosrod: 0 });
const bezOdstepow = (t: string | null) => t?.replaceAll(/\s/g, ' ');

describe('pytanie z bieżącej belki', () => {
  it('zwykła belka daje swoje liczby i zostawia swoje obciążenia', () => {
    expect(pytanie(NOWY)).toEqual({
      L: 6, g: 12, q: 10, kategoria: 'A', najslabszyBeton: 20, otulina: 25, podpora: 250, zostaje: true, zamienione: { g: [], q: [] }, pomija: null,
    });
    expect(zlecenie(NOWY).zostaje).toEqual({ belka: NOWY.belka, obciazenia: NOWY.obciazenia });
    expect(zlecenie(NOWY, { g: 13 }).zostaje).toBeNull();
  });

  it.each<[string, Projekt]>([
    ['siła na belce', START],
    ['siła tuż przy podporze', zObciazeniami(sila(0.4, 120))],
    ['obciążenie na kawałku belki', zObciazeniami(rowne(40, 40, 3, 6))],
    ['trapez i siła', zObciazeniami(rowne(5, 25), sila(4.5, 40))],
  ])('zamienione na równomierne obciąża belkę co najmniej tak samo: %s', (_, p) => {
    const { g } = pytanie(p);
    const najwieksze = (obciazenia: Obciazenie[]) => {
      const wynik = analizuj({ ...p, ciezarWlasny: false, obciazenia });
      if (!wynik.ok) throw new Error('Tej belki nie da się policzyć.');
      const { M, V } = wynik.analiza.stany.quasiStala.sily;
      return { M: Math.max(...M), V: Math.max(...V.map(Math.abs)) };
    };
    const prawdziwe = najwieksze(p.obciazenia.filter((o) => o.dzialanie === 'G'));
    const zamiast = najwieksze([rowne(g)]);
    expect(zamiast.M).toBeGreaterThanOrEqual(prawdziwe.M * 0.999);
    expect(zamiast.V).toBeGreaterThanOrEqual(prawdziwe.V * 0.999);
    // Najwyżej o jedno zaokrąglenie w górę ponad to, co konieczne.
    expect(Math.min(zamiast.M / prawdziwe.M, zamiast.V / prawdziwe.V)).toBeLessThan(1 + 0.15 / g);
  });

  const zPodporami = (rodzaje: (keyof typeof RODZAJE_PODPOR)[], x: number[]): Projekt => ({
    ...NOWY, belka: { ...NOWY.belka, podpory: x.map((v, i) => ({ ...NOWY.belka.podpory[0]!, id: 'ABC'[i]!, x: v, wiezy: RODZAJE_PODPOR[rodzaje[i]!].wiezy })) },
  });
  it.each<[string, Projekt, string]>([
    ['kształt', { ...NOWY, przekroj: PRZEKROJE_DOMYSLNE.teowy }, 'pomija przekrój teowy.'],
    ['wspornik', zPodporami(['utwierdzenie'], [0]), 'szuka jej na 6,00 m zamiast wspornika.'],
    ['trzy podpory', zPodporami(['przegubowaNieprzesuwna', 'przegubowaPrzesuwna', 'przegubowaPrzesuwna'], [0, 2, 6]), 'szuka jej na 4,00 m.'],
    ['skręcanie', zObciazeniami(sila(3, 30, { mimosrod: 200 })), 'pomija skręcanie.'],
    ['siła z boku i dawna stal', { ...zObciazeniami(rowne(10), sila(3, 30, { kat: 90 })), materialy: { ...NOWY.materialy, stalPodluzna: '34GS' } }, 'pomija stal inną niż B500 i „Słup”.'],
  ])('jednym zdaniem mówi, czego nie obejmuje: %s', (_, p, koniec) => {
    const z = pytanie(p);
    expect(bezOdstepow(z.pomija)).toBe(`Przegląd zna tylko prostokątną belkę na dwóch podporach, więc ${koniec}`);
  });

  it('pionowa część obciążenia mimośrodowego zostaje w rachunku, a belka takich obciążeń nie zachowuje', () => {
    const z = pytanie(zObciazeniami({ ...rowne(15), mimosrod: 300 } as Obciazenie));
    expect([z.g, z.zostaje]).toEqual([15, false]);
  });

  it('w wilgotnym środowisku nie proponuje betonu ani otuliny, które silnik odrzuci', () => {
    const p: Projekt = { ...NOWY, srodowisko: { ...NOWY.srodowisko, ekspozycja: 'XC4' } };
    const z = pytanie(p);
    expect(betonyDla(z)[0]).toBe(30);
    expect(z.otulina).toBeGreaterThan(25);
    const { lista } = wybierz(p, 'koszt');
    expect(lista).toHaveLength(ILE);
  });
});

/** Mniejsza siatka, bo te testy sprawdzają wybór, a nie szybkość. */
const mala = (z: Zadanie): Zadanie => ({ ...z, szerokosci: [250, 300, 400], wysokosci: [400, 450, 500, 600, 700], betony: z.betony.filter((f) => f % 10 === 0) });

function wybierz(p: Projekt, kryterium: Kryterium, wpisane: Parameters<typeof zlecenie>[1] = {}, ograniczenia = BEZ_OGRANICZEN) {
  const pelne = zlecenie(p, wpisane);
  const z = { ...pelne, zadanie: mala(pelne.zadanie) };
  const przekroje = przejrzyj(z.zadanie, { od: 0, do: ilePrzekrojow(z.zadanie) });
  const widoczne = punkty(przekroje, kryterium).filter((q) => miesciSie(q, ograniczenia));
  const oceny = new Map<WariantBelki, Ocena>();
  let w = najlepsze(widoczne, kryterium, (v) => oceny.get(v));
  while (w.nieznane.length > 0) {
    for (const q of w.nieznane) oceny.set(q.wariant, ocen(z, q.wariant));
    w = najlepsze(widoczne, kryterium, (v) => oceny.get(v));
  }
  return { z, przekroje, ...w };
}

describe('wybór najlepszych', () => {
  it('jeden przekrój po drugim daje to samo co cały przegląd naraz', () => {
    const { z: { zadanie }, przekroje } = wybierz(NOWY, 'koszt');
    const calosc = polacz(podziel(zadanie, 7).map((p) => przeszukaj(zadanie, p)));
    const suma = (pole: 'przejrzane' | 'policzone' | 'dobre') => przekroje.reduce((s, p) => s + p[pole], 0);
    expect([suma('przejrzane'), suma('policzone'), suma('dobre')]).toEqual([calosc.przejrzane, calosc.policzone, calosc.dobre]);
    const najmniejszy = (t: (number | undefined)[]) => Math.min(...t.map((v) => v ?? Infinity));
    expect(najmniejszy(przekroje.map((p) => p.najtansza?.koszt))).toBe(calosc.najtansze[0]!.koszt);
    expect(najmniejszy(przekroje.map((p) => p.najmniejStali?.stal))).toBe(calosc.najlzejsze[0]!.stal);
    for (const p of przekroje) if (p.najtansza) expect(p.najtansza.belka).toMatchObject({ fck: p.fck, b: p.b, h: p.h });
  });

  it.each<[Kryterium, (p: Punkt) => number]>([['koszt', (p) => p.wariant.koszt], ['stal', (p) => p.wariant.stal], ['wysokosc', (p) => p.h]])(
    'lista według: %s, każdy przekrój raz, a silnik potwierdza wszystkie', (kryterium, wartosc) => {
      const { z, lista, brzeg } = wybierz(START, kryterium);
      expect(lista.length).toBeGreaterThan(3);
      expect(lista.map(wartosc)).toEqual(lista.map(wartosc).sort((a, b) => a - b));
      expect(new Set(lista.map((p) => `${p.b}x${p.h}`)).size).toBe(lista.length);
      for (const p of [...lista, ...brzeg]) {
        const wynik = analizuj(naProjekt(z, p.wariant));
        expect(wynik.ok && wynik.analiza.sprawdzenia.filter((s) => s.status === 'przekroczone').map((s) => s.id), klucz(p)).toEqual([]);
      }
    });

  it('na brzegu każda następna belka jest wyższa i tańsza', () => {
    const { brzeg } = wybierz(START, 'koszt');
    expect(brzeg.length).toBeGreaterThan(1);
    for (const [i, p] of brzeg.slice(1).entries()) {
      expect(p.h).toBeGreaterThan(brzeg[i]!.h);
      expect(p.y).toBeLessThan(brzeg[i]!.y);
    }
  });

  it('ograniczenia zostawiają tylko belki, które się w nich mieszczą', () => {
    const { lista, brzeg } = wybierz(NOWY, 'koszt', {}, { h: 500, b: 300, beton: 30 });
    expect(lista.length).toBeGreaterThan(0);
    for (const p of [...lista, ...brzeg]) expect([p.h <= 500, p.b <= 300, p.fck]).toEqual([true, true, 30]);
  });

  it('belka odrzucona przez silnik znika z listy i z brzegu, a jej miejsce zajmuje następna', () => {
    const przekroj = (fck: number, b: number, h: number, koszt: number): Przekroj => ({ fck, b, h, przejrzane: 1, policzone: 1, dobre: 1, najtansza: { koszt, stal: koszt / 10, belka: { fck, b, h } } as WariantBelki, najmniejStali: null });
    const p = punkty([przekroj(30, 300, 500, 100), przekroj(35, 300, 500, 110), przekroj(30, 250, 500, 120)], 'koszt');
    const ocena = (zle: number) => (w: WariantBelki): Ocena => ({ przekroczone: w.koszt === zle ? ['Docisk'] : [], najblizej: { nazwa: '', wytezenie: 0 }, stal: 0, koszt: 0 });
    expect(najlepsze(p, 'koszt', ocena(0)).lista.map((q) => q.y)).toEqual([100, 120]);
    const bez = najlepsze(p, 'koszt', ocena(100));
    expect(bez.lista.map((q) => q.y)).toEqual([110, 120]);
    expect(bez.brzeg.map((q) => q.y)).toEqual([110]);
    expect(bez.odrzucone.map((q) => q.y)).toEqual([100]);
    expect(najlepsze(p, 'koszt', () => undefined).nieznane).toHaveLength(2);
  });
});

describe('belka, którą dostaje użytkownik', () => {
  const [wariant] = przeszukaj(mala(zlecenie(START).zadanie), { od: 0, do: 45 }).najtansze;
  it('zachowuje nazwę, środowisko i obciążenia bieżącej, a zmienia przekrój, beton i zbrojenie', () => {
    const p = naProjekt(zlecenie(START), wariant!);
    expect([p.nazwa, p.srodowisko, p.obciazenia, p.belka]).toEqual([START.nazwa, START.srodowisko, START.obciazenia, START.belka]);
    expect(p.przekroj).toEqual({ ksztalt: 'prostokat', b: wariant!.belka.b, h: wariant!.belka.h });
  });
  it('po zmianie rozpiętości albo obciążenia dostaje dokładnie to, co stoi w polach', () => {
    const p = naProjekt(zlecenie(START, { L: 7.5, q: 14 }), wariant!);
    expect(p.belka.dlugosc).toBe(7.5);
    expect(p.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? [o.dzialanie, o.q1, o.x2] : o.rodzaj))).toEqual([['G', 16, 7.5], ['A', 14, 7.5]]);
  });
});

it('podziałka chmury nie skacze, dopóki punkty wypełniają ją co najmniej w połowie', () => {
  const pierwsza = osWartosci(null, [1210, 3420]);
  expect(pierwsza).toEqual({ min: 1000, max: 3500, krok: 500 });
  expect(osWartosci(pierwsza, [1300, 3300])).toBe(pierwsza);
  expect(osWartosci(pierwsza, [1300, 1900])).not.toBe(pierwsza);
  expect(osWartosci(pierwsza, [900, 3400]).min).toBeLessThanOrEqual(900);
  expect(osWartosci(pierwsza, [])).toBe(pierwsza);
});
