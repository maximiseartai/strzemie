/** Strop na ekranie: dokument, zapis, elementy otwarte jak belka, linie rzutu, połączenia i strumień siły. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nowyProjekt, type Projekt } from '@strzemie/silnik';
import { nazwaElementu, policzSily, rzutTeczki, silySztuki, skrajneStyku, stropHali, zeStropu, zTeczka, type Element, type Slup, type Teczka } from '@strzemie/strop';
import { ID_SLUPA, policzSlupUkladu, slupZSilami, type Uklad } from '@strzemie/uklady';
import { sprawdzTresc } from '../src/api/klient.ts';
import { nowaBelka, nowaKonstrukcja, nowyStrop, otworzZapisany, zapisz } from '../src/api/zapis.ts';
import { cofnijNaEkranie, dokument, migawka, naEkranieStrop, naEkranieUklad, ponowNaEkranie, zmienNazwe } from '../src/stan/dokument.ts';
import { analizaProjektu } from '../src/stan/analiza.ts';
import { otworzProjekt, useProjekt, zakonczGest, zmienProjekt } from '../src/stan/projekt.ts';
import { otworzTeczke, useTeczka, zakonczGestTeczki, zmienTeczke } from '../src/stan/teczka.ts';
import { otworzPret, otworzUklad, useUklad, zamknijPret } from '../src/stan/uklad.ts';
import { EKRANY } from '../src/teczka/ekrany.ts';
import { otwartyElement, pasmoPlyty, plytaZPasma, type PasmoPlyty } from '../src/teczka/elementy.ts';
import { bryly, strumien } from '../src/teczka/geometria.ts';
import { miejsceLinii, przesunLinie, ustawHale, ustawLiczbe, ustawPrzeslo } from '../src/teczka/linie.ts';
import { dodajElement, polacz, rozlaczPetle, usunElement } from '../src/teczka/polaczenia.ts';
import { strop } from '../src/teczka/stan.ts';
import { zbudujZaczatek } from '../src/uklad/zaczatki.ts';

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

const teczka = () => useTeczka.getState().teczka!;
const element = <R extends Element['rodzaj']>(t: Teczka, id: string, _rodzaj: R) => t.elementy.find((e): e is Extract<Element, { rodzaj: R }> => e.id === id)!;
const otworz = (id: string, nr = 0) => {
  otworzTeczke(stropHali());
  otworzPret(otwartyElement(teczka(), id, nr, 'najgorsza')!);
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
    expect(sprawdzTresc(JSON.parse(JSON.stringify(t)))).toEqual({ ok: true, tresc: t });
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
  const kliknij = async (id: 'slup' | 'stopa') => {
    // Bez okna nie ma klatek, więc strop rozsuwa się od razu.
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    const { otworzElement } = await import('../src/teczka/otworz.ts');
    otworzElement(id, 1);
  };

  it('dopóki ekranu nie ma, klik zaznacza sztukę i strop zostaje na ekranie', async () => {
    otworzTeczke(stropHali());
    await kliknij('stopa');
    expect(strop().zaznaczona).toEqual({ element: 'stopa', nr: 1 });
    expect(naEkranieStrop()).toBe(true);
  });

  it('podłączony ekran dostaje siły tej sztuki, a po powrocie jego przekrój jest w stropie jednym krokiem cofania', async () => {
    otworzTeczke(stropHali());
    let powrot: ((u: Uklad) => void) | null = null;
    EKRANY.slup = ({ dokument, zestawy, powrot: p }) => {
      const s = dokument as Slup;
      powrot = p.wroc;
      otworzUklad(slupZSilami({ wysokosc: s.wysokosc, l0: 0.7 * s.wysokosc, przekroj: s.przekroj as { ksztalt: 'prostokat'; b: number; h: number }, sily: zestawy.map((z) => ({ nazwa: z.nazwa, N: z.N, M: [z.M, z.Mdol] as const })) }));
    };
    try {
      await kliknij('slup');
      expect([naEkranieStrop(), naEkranieUklad()]).toEqual([false, true]);
      const u = useUklad.getState().uklad!;
      const w = policzSlupUkladu(u, ID_SLUPA);
      // Ta sama siła w podstawie, którą strop podaje na liście: 1165,8 kN z ciężarem słupa, więc bez niego 1149,2 kN.
      expect(w.ok && Math.max(...w.dane.zestawy.map((z) => z.N))).toBeCloseTo(1149.2, 0);
      powrot!({ ...u, przekroje: [{ id: 'slup', rodzaj: 'kolo', srednica: 450 }] });
      expect([naEkranieStrop(), naEkranieUklad()]).toEqual([true, false]);
      expect(element(teczka(), 'slup', 'slup').slup).toMatchObject({ przekroj: { ksztalt: 'kolo', srednica: 450 }, wysokosc: 4 });
      cofnijNaEkranie();
      expect(teczka()).toEqual(stropHali());
    } finally {
      EKRANY.slup = null;
    }
  });
});

describe('żebro i płyta otwarte jak belka', () => {
  it('samo obejrzenie niczego nie zmienia, a siły ze stropu nigdy nie trafiają do dokumentu', () => {
    otworz('zebro');
    expect(useProjekt.getState().projekt.obciazenia.filter(zeStropu)).toHaveLength(3);
    zamknijPret();
    expect(teczka()).toEqual(stropHali());
    expect(useTeczka.getState().przeszlosc).toHaveLength(0);
    otworz('zebro');
    zmienProjekt((p) => ({ ...p, przekroj: { ...p.przekroj, h: 600 } as Projekt['przekroj'] }));
    const { projekt } = element(teczka(), 'zebro', 'belka');
    expect(projekt.przekroj.h).toBe(600);
    expect([projekt.obciazenia, projekt.ciezarWlasny]).toEqual([[], true]);
    expect(zTeczka.safeParse(teczka()).success).toBe(true);
  });

  it('wyższe żebro waży więcej już na ekranie belki, a podciąg dostaje większą siłę. Po powrocie to jeden krok cofania', async () => {
    otworz('zebro');
    const ciezar = () => useProjekt.getState().projekt.obciazenia.find((o) => o.nazwa === 'Ciężar własny bez płyty') as { q1: number };
    const [przed, silaPrzed] = [teczka(), naStyku(teczka(), 'zebro', 'B').stale];
    expect(ciezar().q1).toBeCloseTo(2.5, 9);
    for (const h of [550, 600]) {
      zmienProjekt((p) => ({ ...p, przekroj: { ...p.przekroj, h } as Projekt['przekroj'] }));
      zakonczGest();
    }
    expect(ciezar().q1).toBeCloseTo(0.25 * 0.5 * 25, 9);
    expect(naStyku(teczka(), 'zebro', 'B').stale).toBeGreaterThan(silaPrzed + 4);
    zamknijPret();
    await zapisz();
    expect(baza.get('p1')!.projekt).toEqual(JSON.parse(JSON.stringify(teczka())));
    cofnijNaEkranie();
    expect(teczka()).toBe(przed);
  });

  it('zmiana cofnięta jeszcze w belce nie zmienia stropu', () => {
    otworz('podciag');
    const przed = teczka();
    zmienProjekt((p) => ({ ...p, przekroj: { ...p.przekroj, h: 700 } as Projekt['przekroj'] }));
    zakonczGest();
    cofnijNaEkranie();
    zamknijPret();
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
    zamknijPret();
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
