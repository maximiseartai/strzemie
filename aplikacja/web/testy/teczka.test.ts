/** Strop na ekranie: dokument, zapis, elementy otwarte jak belka, linie rzutu, połączenia i strumień siły. */
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nowyProjekt } from '@strzemie/silnik';
import { dobierzStrop, nazwaElementu, policzSily, przelicz, rzutTeczki, silySztuki, skrajneStyku, stropHali, zeStropu, zTeczka, type Element, type Teczka } from '@strzemie/strop';
import { ID_SLUPA, policzSlupUkladu } from '@strzemie/uklady';
import { sprawdzTresc } from '../src/api/klient.ts';
import { nowaBelka, nowaKonstrukcja, nowyStrop, otworzZapisany, zapisz } from '../src/api/zapis.ts';
import { cofnijNaEkranie, dokument, migawka, naEkranieStrop, naEkranieUklad, ponowNaEkranie, zmienNazwe } from '../src/stan/dokument.ts';
import { analizaProjektu } from '../src/stan/analiza.ts';
import { otworzProjekt, useProjekt, zakonczGest, zmienProjekt } from '../src/stan/projekt.ts';
import { otworzTeczke, useTeczka, zakonczGestTeczki, zmienTeczke } from '../src/stan/teczka.ts';
import { ustawPrzekroj, zmienElement as zmienElementSlupa, zmienZbrojenie, zSlupem } from '@strzemie/edycja/slup';
import { wynikSlupa } from '../src/slup/wynik.ts';
import { useUklad, zakonczGestUkladu, zamknijElement, zmienUklad } from '../src/stan/uklad.ts';
import { policzona, ustawBok, ustawKsztalt } from '../src/stopa/model.ts';
import { pasmoPlyty, plytaZPasma, type PasmoPlyty } from '../src/teczka/elementy.ts';
import { bryly, strumien } from '../src/teczka/geometria.ts';
import { miejsceLinii, przesunLinie, ustawHale, ustawLiczbe, ustawPrzeslo } from '@strzemie/edycja/linie';
import { otworzElement } from '../src/teczka/otworz.ts';
import { dodajElement, polacz, rozlaczPetle, usunElement, wezDobrane } from '@strzemie/edycja/polaczenia';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';

let baza: Map<string, { id: string; rewizja: number; nazwa: string; zmieniono: string; projekt: { nazwa: string } }>;
const json = (tresc: unknown) => new Response(JSON.stringify(tresc));

beforeEach(() => {
  baza = new Map();
  vi.stubGlobal('fetch', async (adres: string, { method = 'GET', body }: RequestInit = {}) => {
    const id = adres.split('/')[3];
    if (method === 'GET') return json(id ? baza.get(id) : [...baza.values()]);
    const { projekt } = JSON.parse(body as string);
    const nowy = { id: id ?? `p${baza.size + 1}`, rewizja: (baza.get(id ?? '')?.rewizja ?? 0) + 1, nazwa: projekt.nazwa, zmieniono: '2026-12-30T00:00:00Z', projekt };
    baza.set(nowy.id, nowy);
    return json(nowy);
  });
  otworzProjekt(nowyProjekt(), null);
});

/** Zapisany, zanim słup i stopa miały pręty. */
const staryStrop = (): Teczka => zTeczka.parse(JSON.parse(readFileSync(new URL('../../../pakiety/strop/testy/strop-sprzed-pretow-slupa.json', import.meta.url), 'utf8')));
const teczka = () => useTeczka.getState().teczka!;
const element = <R extends Element['rodzaj']>(t: Teczka, id: string, _rodzaj: R) => t.elementy.find((e): e is Extract<Element, { rodzaj: R }> => e.id === id)!;
const otworz = (id: string, nr = 0) => {
  otworzTeczke(stropHali());
  otworzElement(id, nr);
};
const naStyku = (t: Teczka, id: string, podpora: string) => skrajneStyku(silySztuki(policzSily(t), id, 0)!.oddaje.find((o) => o.podpora === podpora)!.sila.zajecia);

describe('strop jako trzeci dokument', () => {
  it('leży na jednej liście z belką i ramą, a każde wraca takie, jakie było', async () => {
    zmienNazwe('Moja belka');
    zakonczGest();
    await nowaKonstrukcja(zbudujZaczatek('rama'));
    zmienNazwe('Moja rama');
    await nowyStrop(stropHali());
    zmienNazwe('Mój strop');
    expect([naEkranieStrop(), naEkranieUklad()]).toEqual([true, false]);
    const strop = teczka();
    await nowaBelka();
    expect(naEkranieStrop()).toBe(false);
    expect([...baza.values()].map((w) => w.nazwa)).toEqual(['Moja belka', 'Moja rama', 'Mój strop']);
    await otworzZapisany('p3');
    expect(dokument().tresc).toEqual(strop);
    await otworzZapisany('p2');
    expect([teczka(), naEkranieUklad()]).toEqual([null, true]);
  });

  it('strop z pliku albo linku przechodzi przez schemat, a zepsuty mówi zdaniem, co jest nie tak', () => {
    const t = stropHali();
    expect(sprawdzTresc(JSON.parse(JSON.stringify(t)))).toEqual({ ok: true, tresc: t, zmiany: [] });
    expect(sprawdzTresc({ ...t, elementy: [{ id: 'x' }] })).toEqual({ ok: false, powod: 'To nie jest strop ze Strzemienia.' });
    expect(sprawdzTresc({ ...t, wersja: 2 })).toMatchObject({ ok: false, powod: expect.stringMatching(/nowszej wersji programu/) });
  });

  it('migawka przywraca strop razem z historią, także gdy w międzyczasie otwarto coś innego', () => {
    otworzTeczke(stropHali());
    zmienTeczke((t) => ({ ...t, nazwa: 'Mój strop' }));
    const wroc = migawka();
    otworzProjekt(nowyProjekt(), null);
    expect(teczka()).toBeNull();
    wroc();
    expect(teczka().nazwa).toBe('Mój strop');
    cofnijNaEkranie();
    expect(teczka().nazwa).toBe('Strop hali');
    ponowNaEkranie();
    expect(teczka().nazwa).toBe('Mój strop');
  });
});

describe('słup i stopa na własnych ekranach', () => {
  const wejdz = (t: Teczka, id: 'slup' | 'stopa', nr?: number) => {
    otworzTeczke(t);
    otworzElement(id, nr);
    return () => useUklad.getState().uklad!;
  };
  const slup = () => element(teczka(), 'slup', 'slup').slup;
  const stopa = () => element(teczka(), 'stopa', 'stopa').stopa;
  const wykorzystanie = (t: Teczka, id: string) => { const w = przelicz(t).sprawdzone.get(id)!; return w.wersje[w.miarodajny]!.wytezenie; };

  it('otwarty słup ma siły ze stropu, a dokumentem zostaje strop, więc na liście nie przybywa projektów', async () => {
    const u = wejdz(stropHali(), 'slup', 1);
    expect([naEkranieStrop(), naEkranieUklad(), useUklad.getState().zeStropu!.nazwa]).toEqual([false, true, 'Słup 2']);
    expect(dokument().tresc).toBe(teczka());
    const w = policzSlupUkladu(u(), ID_SLUPA);
    // Ta sama siła w podstawie, którą strop oddaje stopie, z ciężarem słupa.
    expect(w.ok && w.dane.zestawy.map((z) => z.N)).toEqual([expect.closeTo(1165.8, 0)]);
    zmienUklad((q) => ustawPrzekroj(q, ID_SLUPA, { ksztalt: 'prostokat', b: 400, h: 400 }));
    await zapisz();
    expect([...baza.values()].map((q) => [q.nazwa, (q.projekt as { rodzaj?: string }).rodzaj])).toEqual([['Strop hali', 'teczka']]);
    expect(baza.get('p1')!.projekt).toEqual(JSON.parse(JSON.stringify(teczka())));
    expect(slup().przekroj).toEqual({ ksztalt: 'prostokat', b: 400, h: 400 });
    zamknijElement();
    expect([naEkranieStrop(), dokument().zrodlo?.id]).toEqual([true, 'p1']);
  });

  it('samo obejrzenie niczego nie zmienia, a po powrocie cofa się zmiana po zmianie', () => {
    wejdz(stropHali(), 'slup');
    zamknijElement();
    expect([teczka(), useTeczka.getState().przeszlosc.length]).toEqual([stropHali(), 0]);
    const przed = teczka();
    otworzElement('slup');
    for (const b of [400, 450]) {
      zmienUklad((q) => ustawPrzekroj(q, ID_SLUPA, { ksztalt: 'prostokat', b, h: 400 }));
      zakonczGestUkladu();
    }
    // W słupie cofa się po jednej zmianie, a strop idzie za nią.
    cofnijNaEkranie();
    expect(slup().przekroj).toMatchObject({ b: 400 });
    ponowNaEkranie();
    zamknijElement();
    expect(slup().przekroj).toMatchObject({ b: 450 });
    cofnijNaEkranie();
    expect(slup().przekroj).toMatchObject({ b: 400 });
    cofnijNaEkranie();
    expect(teczka()).toBe(przed);
    otworzElement('slup');
    zmienUklad((q) => ustawPrzekroj(q, ID_SLUPA, { ksztalt: 'kolo', srednica: 400 }));
    zakonczGestUkladu();
    cofnijNaEkranie();
    zamknijElement();
    expect(teczka()).toBe(przed);
    expect(useTeczka.getState().przeszlosc).toHaveLength(0);
  });

  it('cięższy słup od razu dostaje większą siłę, a stopa pod nim też', () => {
    const u = wejdz(stropHali(), 'slup');
    const N = () => { const w = policzSlupUkladu(u(), ID_SLUPA); return w.ok ? w.dane.zestawy[0]!.N : 0; };
    const [przed, naStopie] = [N(), silySztuki(policzSily(teczka()), 'stopa')!.przekroje!.gora.zajecia.stale.R];
    zmienUklad((q) => ustawPrzekroj(q, ID_SLUPA, { ksztalt: 'prostokat', b: 600, h: 600 }));
    const ciezar = (0.36 - 0.1225) * 4 * 25;
    expect(N() - przed).toBeCloseTo(1.35 * ciezar, 6);
    expect(silySztuki(policzSily(teczka()), 'stopa')!.przekroje!.gora.zajecia.stale.R - naStopie).toBeCloseTo(ciezar, 9);
  });

  it('strop sprzed zmiany: pręty są przykładowe, dopóki ktoś ich nie wybierze, i do tego czasu strop na nie czeka', () => {
    const u = wejdz(staryStrop(), 'slup');
    expect(zSlupem(u(), ID_SLUPA).przyklad).toBe(true);
    zmienUklad((q) => ustawPrzekroj(q, ID_SLUPA, { ksztalt: 'prostokat', b: 400, h: 400 }));
    expect([slup().przekroj, slup().zbrojenie]).toEqual([{ ksztalt: 'prostokat', b: 400, h: 400 }, undefined]);
    zmienUklad((q) => zmienZbrojenie(q, ID_SLUPA, (z) => ({ ...z })));
    expect(slup().zbrojenie).toMatchObject({ prety: { uklad: 'boki' }, odchylkaOtuliny: 10 });
    zamknijElement();
    otworzElement('stopa');
    const przyklad = () => useUklad.getState().zeStropu?.przyklad(u());
    expect(przyklad()).toBe(true);
    expect(stopa().zbrojenie).toBeUndefined();
    zmienUklad((q) => ustawBok(q, 'B', 3));
    expect(przyklad()).toBe(false);
    expect(stopa()).toMatchObject({ B: 3, L: 2, zbrojenie: { dolem: 'B' } });
  });

  it('lista w stropie i ekran elementu podają to samo wykorzystanie, także po zmianach', () => {
    wejdz(stropHali(), 'slup');
    zmienUklad((q) => zmienElementSlupa(ustawPrzekroj(q, ID_SLUPA, { ksztalt: 'kolo', srednica: 400 }), ID_SLUPA, (e) => ({ ...e, metoda: 'sztywnosc' })));
    const w = wynikSlupa(useUklad.getState().uklad!, ID_SLUPA);
    expect(w.ok && Math.max(...w.s.wynik.sprawdzenia.filter((s) => s.grupa !== 'konstrukcja').map((s) => s.wytezenie))).toBeCloseTo(wykorzystanie(teczka(), 'slup'), 9);
    // Ze słupa prosto na stopę, która pod nim stoi. Ona też należy do stropu.
    useUklad.getState().zeStropu!.naStope!();
    expect(useUklad.getState().zeStropu!.nazwa).toBe('Stopa 1');
    zmienUklad((q) => ustawKsztalt(ustawBok(q, 'L', 3), 'schodkowa'));
    const r = policzona(useUklad.getState().uklad!);
    expect(stopa()).toMatchObject({ L: 3, ustawienia: { wyzszeStopnie: [expect.anything()] } });
    expect(r.ok && Math.max(...r.wynik.sprawdzenia.filter((s) => s.grupa === 'nosnosc' && s.status !== 'nieDotyczy').map((s) => s.wytezenie))).toBeCloseTo(wykorzystanie(teczka(), 'stopa'), 9);
    zamknijElement();
    expect(zTeczka.parse(JSON.parse(JSON.stringify(teczka())))).toEqual(teczka());
  });

  it('nazwa stropu zmieniona na ekranie słupa zostaje, a inny dokument zamyka i słup, i strop', async () => {
    wejdz(stropHali(), 'slup');
    zmienNazwe('Mój strop');
    zakonczGestTeczki();
    zmienUklad((q) => ustawPrzekroj(q, ID_SLUPA, { ksztalt: 'prostokat', b: 400, h: 400 }));
    expect(teczka()).toMatchObject({ nazwa: 'Mój strop' });
    const wroc = migawka();
    await nowaBelka();
    expect([teczka(), useUklad.getState().zeStropu]).toEqual([null, null]);
    wroc();
    expect([teczka().nazwa, naEkranieUklad()]).toEqual(['Mój strop', true]);
    await otworzZapisany('p1');
    expect([naEkranieStrop(), slup().przekroj]).toEqual([true, { ksztalt: 'prostokat', b: 400, h: 400 }]);
  });

  it('nowy słup i nowa stopa, na których nic nie stoi, też się otwierają i dają policzyć', () => {
    for (const co of ['slup', 'stopa'] as const) {
      const { t, id } = dodajElement(stropHali(), co);
      otworzTeczke(t);
      otworzElement(id);
      const u = useUklad.getState().uklad!;
      expect([useUklad.getState().zeStropu!.uwaga, useUklad.getState().zeStropu!.naStope]).toEqual(['', null]);
      expect(co === 'slup' ? policzSlupUkladu(u, ID_SLUPA).ok : policzona(u).ok).toBe(true);
      zamknijElement();
      expect(teczka()).toBe(t);
    }
  });

  it('dobór omija element, którego ktoś dotknął w czasie, gdy program liczył', () => {
    const przed = staryStrop();
    const po = dobierzStrop(przed, 'wymiaryIPrety');
    const wTrakcie: Teczka = { ...przed, elementy: przed.elementy.map((e) => (e.rodzaj === 'stopa' ? { ...e, stopa: { ...e.stopa, B: 5 } } : e)) };
    const t = wezDobrane(wTrakcie, przed, po);
    expect(element(t, 'slup', 'slup').slup.zbrojenie).toEqual(element(po, 'slup', 'slup').slup.zbrojenie);
    expect(element(t, 'stopa', 'stopa').stopa).toMatchObject({ B: 5 });
    expect(wezDobrane(przed, przed, po)).toEqual(po);
  });
});

describe('żebro i płyta otwarte jak belka', () => {
  it('samo obejrzenie niczego nie zmienia, a siły ze stropu nigdy nie trafiają do dokumentu', () => {
    otworz('zebro');
    expect(useProjekt.getState().projekt.obciazenia.filter(zeStropu)).toHaveLength(3);
    zamknijElement();
    expect(teczka()).toEqual(stropHali());
    expect(useTeczka.getState().przeszlosc).toHaveLength(0);
    otworz('zebro');
    zmienProjekt((p) => ({ ...p, przekroj: { ...p.przekroj, h: 600 } }));
    const { projekt } = element(teczka(), 'zebro', 'belka');
    expect(projekt.przekroj.h).toBe(600);
    expect([projekt.obciazenia, projekt.ciezarWlasny]).toEqual([[], true]);
    expect(zTeczka.safeParse(teczka()).success).toBe(true);
  });

  it('wyższe żebro waży więcej już na ekranie belki, a podciąg dostaje większą siłę. Po powrocie cofa się zmiana po zmianie', async () => {
    otworz('zebro');
    const ciezar = () => useProjekt.getState().projekt.obciazenia.find((o) => o.nazwa === 'Ciężar własny bez płyty') as { q1: number };
    const [przed, silaPrzed] = [teczka(), naStyku(teczka(), 'zebro', 'B').stale];
    expect(ciezar().q1).toBeCloseTo(2.5, 9);
    for (const h of [550, 600]) {
      zmienProjekt((p) => ({ ...p, przekroj: { ...p.przekroj, h } }));
      zakonczGest();
    }
    expect(ciezar().q1).toBeCloseTo(0.25 * 0.5 * 25, 9);
    expect(naStyku(teczka(), 'zebro', 'B').stale).toBeGreaterThan(silaPrzed + 4);
    zamknijElement();
    await zapisz();
    expect(baza.get('p1')!.projekt).toEqual(JSON.parse(JSON.stringify(teczka())));
    cofnijNaEkranie();
    expect(element(teczka(), 'zebro', 'belka').projekt.przekroj.h).toBe(550);
    cofnijNaEkranie();
    expect(teczka()).toBe(przed);
  });

  it('pręty płyty nad żebrem są na jego ekranie, a do zapisu nie trafiają, także gdy ktoś zmieni pręty w półce', () => {
    otworz('zebro');
    const polki = () => useProjekt.getState().projekt.zbrojenie.polki!;
    expect(useUklad.getState().pret!.zPretamiPlyty).toBe(true);
    const zPlyty = polki().zginaniePlyty!;
    expect(zPlyty).toBeGreaterThan(1);
    zmienProjekt((p) => ({ ...p, zbrojenie: { ...p.zbrojenie, polki: { srednica: 10, rozstaw: 150, zamkniete: false } } }));
    expect(polki()).toEqual({ srednica: 10, rozstaw: 150, zamkniete: false, zginaniePlyty: zPlyty });
    expect(element(teczka(), 'zebro', 'belka').projekt.zbrojenie.polki).toEqual({ srednica: 10, rozstaw: 150, zamkniete: false });
    zakonczGest();
    cofnijNaEkranie();
    zamknijElement();
    expect(teczka()).toEqual(stropHali());
    expect(useTeczka.getState().przeszlosc).toHaveLength(0);
    otworz('podciag');
    expect(useUklad.getState().pret!.zPretamiPlyty).toBe(false);
  });

  it('zmiana cofnięta jeszcze w belce nie zmienia stropu', () => {
    otworz('podciag');
    const przed = teczka();
    zmienProjekt((p) => ({ ...p, przekroj: { ...p.przekroj, h: 700 } }));
    zakonczGest();
    cofnijNaEkranie();
    zamknijElement();
    expect(teczka()).toBe(przed);
    expect(useTeczka.getState().przeszlosc).toHaveLength(0);
  });

  it('długość i podpory należą do rzutu, więc belka ich nie zmieni', () => {
    otworz('zebro');
    zmienProjekt((p) => ({ ...p, belka: { ...p.belka, podpory: p.belka.podpory.map((q, i) => (i === 1 ? { ...q, x: 5 } : q)) } }));
    expect(element(teczka(), 'zebro', 'belka').projekt.belka.podpory[1]!.x).toBe(6.625);
    expect(useProjekt.getState().projekt.belka.podpory[1]!.x).toBe(6.625);
  });

  it('pasmo płyty i płyta są swoimi odwrotnościami, a rozstaw cofa się razem z resztą', () => {
    const { plyta } = element(stropHali(), 'plyta', 'plyta');
    expect(plytaZPasma(pasmoPlyty(plyta))).toEqual(plyta);
    otworz('plyta');
    zmienProjekt((p) => ({ ...p, zbrojenie: { ...p.zbrojenie, prety: (p as unknown as PasmoPlyty).zbrojenie.prety.map((g) => ({ ...g, rozstaw: 120 })) } }));
    zakonczGest();
    expect(element(teczka(), 'plyta', 'plyta').plyta.zbrojenie.prety.map((g) => g.rozstaw)).toEqual([120, 120]);
    const w = analizaProjektu(useProjekt.getState().projekt);
    expect(w.ok && w.analiza.sprawdzenia.some((s) => s.id === 'plyta-rozstawPretow')).toBe(true);
    cofnijNaEkranie();
    expect(element(teczka(), 'plyta', 'plyta').plyta.zbrojenie.prety.map((g) => g.rozstaw)).toEqual([190, 190]);
  });

  it('grubsza płyta pogrubia też półki żeber i podciągów, a siły rosną aż do gruntu', () => {
    otworz('plyta');
    const przed = naStyku(teczka(), 'stopa', 'podstawa').stale;
    zmienProjekt((p) => ({ ...p, przekroj: { ksztalt: 'prostokat', b: 1000, h: 160 } }));
    zamknijElement();
    zakonczGestTeczki();
    expect(['zebro', 'podciag'].map((id) => element(teczka(), id, 'belka').projekt.przekroj)).toMatchObject([{ hf: 160 }, { hf: 160 }]);
    expect(naStyku(teczka(), 'stopa', 'podstawa').stale).toBeGreaterThan(przed + 50);
  });

  it('otwarcie zwykłej belki z otwartego żebra zamyka cały strop', () => {
    otworz('zebro');
    otworzProjekt(nowyProjekt(), null);
    expect(teczka()).toBeNull();
    expect(useUklad.getState().pret).toBeNull();
  });
});

describe('linie rzutu', () => {
  const r = rzutTeczki(stropHali())!.rzut;
  it('żebra jadą razem ze słupem, a równy podział zostaje równy', () => {
    const po = przesunLinie(r, { co: 'slupy', nr: 0 }, 6.31);
    expect(po.osieSlupow).toEqual([6.3]);
    expect(po.osieZeber).toEqual([2.1, 4.2, 6.3, 8.7, 11.1]);
  });
  it('żebro trafia samo w środek między sąsiadami, a obok sąsiada się zatrzymuje', () => {
    expect(przesunLinie(r, { co: 'zebra', nr: 1 }, 4.62).osieZeber[1]).toBe(4.5);
    expect(przesunLinie(r, { co: 'zebra', nr: 1 }, 4.62, true).osieZeber[1]).toBe(4.62);
    expect(przesunLinie(r, { co: 'zebra', nr: 1 }, 99).osieZeber[1]).toBeCloseTo(6.15, 9);
  });
  it('dłuższa hala rozsuwa wszystko w środku, a krótszy bok nie wyprzedzi dłuższego', () => {
    const po = ustawHale(r, 'z', 22);
    expect([po.dlugosc, ...po.osiePodciagow]).toEqual([22, 7.198, 14.802]);
    expect(ustawHale(r, 'x', 30).szerokosc).toBe(20.25);
  });
  it('liczba linii rozstawia je równo, a wpisane przęsło przesuwa jedną', () => {
    expect(ustawLiczbe(r, 'slupy', 2)).toMatchObject({ osieSlupow: [4.5, 9], osieZeber: [1.5, 3, 4.5, 6, 7.5, 9, 10.5, 12] });
    expect(ustawLiczbe(r, 'zebra', 1).osieZeber).toEqual([3.375, 6.75, 10.125]);
    expect(ustawPrzeslo(r, 'podciagi', 1, 6.8).osiePodciagow).toEqual([6.625, 13.425]);
    expect(miejsceLinii(ustawPrzeslo(r, 'podciagi', 2, 6.75), { co: 'podciagi', nr: 1 })).toBe(13.5);
  });
});

describe('połączenia na rysunku', () => {
  it('nowy słup stoi obok, aż strzałka reakcji oprze na nim podporę, i wtedy niesie jej siłę', () => {
    const { t, id } = dodajElement(stropHali(), 'slup');
    expect(nazwaElementu(t.elementy.at(-1)!)).toBe('Słup B');
    const N = (u: Teczka) => silySztuki(policzSily(u), id, 0)!.przekroje!.gora.zajecia.stale.R;
    expect(N(t)).toBe(0);
    const po = polacz(t, { element: 'podciag', nr: 0, podpora: 'A' }, { element: id, nr: 0 })!;
    expect(N(po)).toBeCloseTo(naStyku(t, 'podciag', 'A').stale, 9);
    expect(polacz(po, { element: 'podciag', nr: 0, podpora: 'A' }, { element: id, nr: 0 })!.polaczenia).toHaveLength(po.polaczenia.length);
  });
  it('elementy, które niosłyby się nawzajem, nie dają się połączyć', () => {
    expect(polacz(stropHali(), { element: 'podciag', nr: 0, podpora: 'A' }, { element: 'zebro', nr: 0, x: 1 })).toBeNull();
  });
  it('pętla z pliku daje się rozciąć jednym przyciskiem', () => {
    const t = stropHali();
    const petla: Teczka = { ...t, polaczenia: [...t.polaczenia, { id: 'x', z: { element: 'slup', podpora: 'podstawa' }, do: { element: 'podciag', x: 2 } }] };
    const sily = policzSily(petla);
    if (sily.ok) throw new Error('to miała być pętla');
    expect(policzSily(rozlaczPetle(petla, sily.petla)).ok).toBe(true);
  });
  it('usunięty element zabiera ze sobą swoje połączenia', () => {
    const t = usunElement(stropHali(), 'slup');
    expect(t.polaczenia.some((p) => p.z.element === 'slup' || p.do.element === 'slup')).toBe(false);
    expect(policzSily(t).ok).toBe(true);
  });
});

describe('droga siły na bryle', () => {
  const t = stropHali();
  const sily = policzSily(t);
  if (!sily.ok) throw new Error('strop się nie liczy');

  it('wszystko, co stanęło na podłodze, dochodzi do gruntu i ścian, gdziekolwiek stanie siła', () => {
    const b = bryly(t, sily, 1);
    for (const sila of [{ x: 5.8, z: 9 }, { x: 0.4, z: 0.3 }, { x: 13.1, z: 20 }, { x: 6.75, z: 6.625 }]) {
      const s = strumien(t, sily, b, sila)!;
      const naKoncu = s.droga.styki.filter((q) => q.do === null).reduce((a, q) => a + q.udzial, 0);
      expect(naKoncu).toBeCloseTo(1, 9);
    }
  });

  it('strumień schodzi coraz niżej i zaczyna się tam, gdzie stoi siła', () => {
    const s = strumien(t, sily, bryly(t, sily, 1), { x: 5.8, z: 9 })!;
    expect(s.kawalki.some((q) => q.pietro === 0 && Math.abs(q.od.x - 5.8) < 1e-9 && Math.abs(q.od.z - 9) < 1e-9)).toBe(true);
    for (const q of s.kawalki) expect(q.do.y).toBeLessThanOrEqual(q.od.y + 1e-9);
  });

  it('rozsunięty strop ma szczelinę na każdym styku, a złożony żadnej', () => {
    for (const [rozsun, najmniej] of [[1, 0.3], [0, 0]] as const) {
      const b = bryly(t, sily, rozsun);
      const pary = [['plyta#0', 'zebro#0'], ['zebro#0', 'podciag#0'], ['podciag#0', 'slup#0'], ['slup#0', 'stopa#0']] as const;
      const szczeliny = pary.map(([g, d]) => b.wgKlucza.get(g)!.od.y - b.wgKlucza.get(d)!.do.y);
      if (rozsun === 1) for (const q of szczeliny) expect(q).toBeGreaterThan(najmniej);
      else expect(Math.max(...szczeliny)).toBeLessThan(1e-9);
    }
  });
});
