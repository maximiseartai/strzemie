/**
 * Płyta, żebro i podciąg otwarte jak belka, tą samą drogą co rygiel ramy. Obciążenia z elementów wyżej są w belce tylko do oglądania,
 * a wszystko, co ktoś w niej zmieni, od razu wraca do teczki i zmienia siły niżej.
 */
import { analizujPlyte, poleKola, projektPlyty, type GrupaPretow, type Plyta, type Projekt, type RodzajObciazenia } from '@strzemie/silnik';
import {
  ileSztuk, maPierwszeZbrojenie, nazwaElementu, policzSily, projektZSilami, rzutTeczki, silySztuki, ustawGrubosc, zeStropu, type Element, type Sily, type SkrotWyniku, type Teczka,
} from '@strzemie/strop';
import { liczba, zJednostka } from '../format.ts';
import { zakonczPraceWElemencie, zmienTeczke } from '../stan/teczka.ts';
import { PRACA_W_BELCE, type InnaGrupa, type OtwartyPret } from '../stan/uklad.ts';
import type { GrupaDanych } from '../stan/widok.ts';
import { nazwaSztuki } from './opisy.ts';
import { GruboscPlyty, PretyPlyty, ZRzutu } from './Pola.tsx';

// ---------------------------------------------------------------- płyta jako pasmo

type PretyWPasmie = GrupaPretow & { rozstaw: number };
/** Pasmo płyty na ekranie belki. Rozstaw jedzie razem z grupą prętów, więc cofanie w belce obejmuje także jego. */
export type PasmoPlyty = Omit<Projekt, 'zbrojenie'> & { zbrojenie: Omit<Projekt['zbrojenie'], 'prety'> & { prety: PretyWPasmie[]; rozdzielcze: Plyta['zbrojenie']['rozdzielcze'] } };

export function pasmoPlyty(plyta: Plyta): PasmoPlyty {
  const p = projektPlyty(plyta);
  return { ...p, zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.map((g, i) => ({ ...g, rozstaw: plyta.zbrojenie.prety[i]!.rozstaw })), rozdzielcze: plyta.zbrojenie.rozdzielcze } };
}

const ROZSTAW = 190;
/** Pasmo metra szerokości nie wie, co pojazd i skręcanie robią z płytą obok. */
const NIE_NA_PLYCIE: readonly RodzajObciazenia[] = ['pojazd', 'skrecajacy', 'skrecajace_liniowe'];
export function plytaZPasma(pasmo: Projekt): Plyta {
  const { przekroj, belka: { stezonaZBoku: _, obrot: __, ...belka }, zbrojenie, pozar: ___, ...wspolne } = pasmo as PasmoPlyty;
  const { otulina, odchylkaOtuliny, prety, rozdzielcze } = zbrojenie;
  return {
    ...wspolne, rodzaj: 'plyta', grubosc: przekroj.h, belka, obciazenia: wspolne.obciazenia.filter((o) => !NIE_NA_PLYCIE.includes(o.rodzaj)) as Plyta['obciazenia'],
    zbrojenie: {
      otulina, ...(odchylkaOtuliny !== undefined && { odchylkaOtuliny }), rozdzielcze,
      prety: prety.map(({ id, polozenie, srednica, odX, doX, rozstaw = ROZSTAW }) => ({ id, polozenie: polozenie === 'gora' ? 'gora' : 'dol', srednica, rozstaw, odX, doX })),
    },
  };
}

const plyty = new WeakMap<Projekt, ReturnType<typeof analizujPlyte>>();
function analizaPasma(p: Projekt): ReturnType<typeof analizujPlyte> {
  let w = plyty.get(p);
  if (!w) plyty.set(p, (w = analizujPlyte(plytaZPasma(p))));
  return w;
}

/** W metrze mieści się na przykład 5,26 pręta, a próba zna tylko całe. Dostają więc taką średnicę, żeby pole stali się zgadzało. */
const doProbyPlyty = (p: Projekt): Projekt => ({
  ...p, zbrojenie: { ...p.zbrojenie, prety: (p as PasmoPlyty).zbrojenie.prety.map((g) => ({ ...g, srednica: Math.sqrt((4 * ((poleKola(g.srednica) * 1000) / g.rozstaw / g.liczba)) / Math.PI) })) },
});

export const opisPretowPlyty = (p: Projekt): string => {
  const grupy = (p as PasmoPlyty).zbrojenie.prety.map((g) => `⌀${liczba(g.srednica, 'wymiar')} co ${liczba(g.rozstaw, 'wymiar')}`);
  return [...new Set(grupy)].join(', ') || 'brak';
};

// ---------------------------------------------------------------- z belki do teczki

/** Te pola belki należą do rzutu. Zmienia je przesunięcie linii, a nie widok belki. */
type ZRzutuPola = Pick<Projekt['belka'], 'dlugosc' | 'podpory' | 'przeguby'>;

const rowne = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Element po zmianach zrobionych na ekranie belki. Bierze tylko to, co ktoś zmienił, więc nic, co teczka dołożyła do belki, w nim nie zostaje. */
export function poZmianach(e: Element, przed: Projekt, po: Projekt, zRzutu: boolean): Element {
  if (po === przed || (e.rodzaj !== 'belka' && e.rodzaj !== 'plyta')) return e;
  const stary: Projekt = e.rodzaj === 'plyta' ? pasmoPlyty(e.plyta) : e.projekt;
  const { obciazenia, belka, nazwa: _, ...reszta } = po;
  const inne = Object.fromEntries(Object.entries(reszta).filter(([k, v]) => !rowne(v, przed[k as keyof Projekt])));
  const wlasne = obciazenia.filter((o) => !zeStropu(o));
  const geometria: ZRzutuPola = { dlugosc: stary.belka.dlugosc, podpory: stary.belka.podpory, ...(stary.belka.przeguby && { przeguby: stary.belka.przeguby }) };
  const { przeguby: __, ...bezPrzegubow } = belka;
  const nowy: Projekt = {
    ...stary, ...inne, belka: rowne(belka, przed.belka) ? stary.belka : zRzutu ? { ...bezPrzegubow, ...geometria } : belka,
    obciazenia: rowne(wlasne, przed.obciazenia.filter((o) => !zeStropu(o))) ? stary.obciazenia : wlasne,
  };
  // Usunięte pole, na przykład wyłączony pożar, znika także z elementu.
  for (const k of Object.keys(przed) as (keyof Projekt)[]) if (!(k in po)) delete nowy[k];
  return e.rodzaj === 'plyta' ? { ...e, plyta: plytaZPasma(nowy) } : { ...e, projekt: nowy };
}

export function belkaElementu(t: Teczka, sily: Sily, id: string, nr: number): Projekt | null {
  const e = t.elementy.find((q) => q.id === id);
  if (e?.rodzaj === 'plyta') return pasmoPlyty(e.plyta);
  const s = silySztuki(sily, id, nr);
  return s && e?.rodzaj === 'belka' ? projektZSilami(t, s) : null;
}

function podmien(t: Teczka, id: string, e: Element): Teczka {
  if (t.elementy.some((q) => q === e)) return t;
  const zPolkami = e.rodzaj === 'plyta' ? ustawGrubosc(t, id, e.plyta.grubosc) : t;
  return { ...zPolkami, elementy: zPolkami.elementy.map((q) => (q.id === id ? e : q)) };
}

/** @param ktora która sztuka z kilku: ta, która dostaje najwięcej, albo ta, którą ktoś wskazał */
export function otwartyElement(t0: Teczka, id: string, nr: number, ktora: 'najgorsza' | 'wskazana'): OtwartyPret | null {
  const e0 = t0.elementy.find((e) => e.id === id);
  const poczatek = belkaElementu(t0, policzSily(t0), id, nr);
  if (!e0 || !poczatek) return null;
  const plyta = e0.rodzaj === 'plyta';
  const zRzutu = rzutTeczki(t0) !== null;
  const nadNim = [...new Set(t0.polaczenia.filter((p) => p.do.element === id).map((p) => p.z.element))].map((q) => nazwaElementu(t0.elementy.find((e) => e.id === q)!));
  const skad = nadNim.length === 0 ? '' : `Obciąża ją „${nadNim.join('” i „')}”.`;
  const slupy = new Map(t0.polaczenia.filter((p) => p.z.element === id && (p.z.nr ?? 0) === nr && t0.elementy.find((e) => e.id === p.do.element)?.rodzaj === 'slup').map((p) => [p.z.podpora, { dol: true, gora: false }]));
  const grupy: Partial<Record<GrupaDanych, InnaGrupa>> = {
    ...(zRzutu && { belka: { streszczenie: (p: Projekt) => `${zJednostka(p.belka.dlugosc, 'polozenie')}, z rzutu`, Tresc: ZRzutu } }),
    ...(!plyta && nadNim.length > 0 && { obciazenia: { streszczenie: ({ obciazenia }: Projekt) => { const n = obciazenia.filter((o) => !zeStropu(o)).length; return n > 0 ? `${n} i siły ze stropu` : 'siły ze stropu'; } } }),
    ...(plyta && { przekroj: { streszczenie: (p: Projekt) => zJednostka(p.przekroj.h, 'wymiar'), Tresc: GruboscPlyty }, zbrojenie: { streszczenie: opisPretowPlyty, Tresc: PretyPlyty } }),
  };
  return {
    nazwa: nazwaSztuki(t0, id, nr), poczatek, zamknij: zakonczPraceWElemencie,
    przyjmij: (belka) => {
      const nowa = podmien(t0, id, poZmianach(e0, poczatek, belka, zRzutu));
      zmienTeczke(() => nowa, PRACA_W_BELCE);
      const zSilami = nowa === t0 ? poczatek : belkaElementu(nowa, policzSily(nowa), id, nr);
      return !zSilami || rowne([zSilami.obciazenia, zSilami.belka, zSilami.ciezarWlasny], [belka.obciazenia, belka.belka, belka.ciezarWlasny]) ? belka : zSilami;
    },
    sily: () => null, popraw: (w) => w, slupy, grupy, doProby: plyta ? doProbyPlyty : (p) => p, ...(plyta && { analizuj: analizaPasma, bezObciazen: NIE_NA_PLYCIE }),
    przyklad: (p) => !plyta && maPierwszeZbrojenie(p),
    uwaga: [ileSztuk(e0) > 1 ? `${ktora === 'najgorsza' ? 'Najbardziej obciążona' : 'Jedna'} z ${ileSztuk(e0)} takich samych sztuk.` : '', skad].filter(Boolean).join(' '),
  };
}

/** Sztuka, która decyduje o elemencie. Zanim policzą się sprawdzenia, pierwsza. */
export const najgorszaSztuka = (w: SkrotWyniku | undefined): number => w?.wersje[w.miarodajny]?.nry[0] ?? 0;
