/** Wszystko, co ekran pokazuje, policzone z dokumentu w jednym miejscu. Działa w wątku, a w testach wprost. */
import {
  doborPretow, kombinacjeSgn, krokiZbrojenia, mnoznikiTeraz, momentyWKombinacjach, nitki, podpowiedzKratownice, policz, policzKratowniceWKombinacjach, stanPlyty, stanTarczy, trajektorie, WARSTWY, zbrojeniePlyty, zbrojenieTarczy,
  type Kratownica, type NiePoliczona, type Nitka, type Plyta, type PoliczonaTarcza, type PretyNaMetr, type ReakcjaPlyty, type ReakcjaTarczy, type SilaWNarozu, type Siatka, type Tarcza, type Trajektorie, type Powierzchnia, type Warstwa, type ZbrojeniePlyty,
  type ZbrojenieTarczy,
} from '@strzemie/powierzchnie';
import type { Krok, Uwaga } from '@strzemie/silnik';

export interface Zlecenie {
  powierzchnia: Powierzchnia;
  /** Coś jest w ręku: liczy się tylko to, co widać, i na rzadszej siatce, gdy komputer nie nadąża. */
  wReku: boolean;
  gestosc: number;
  /** Czy pod kratownicą mają leżeć kierunki naprężeń. */
  kratownica: boolean;
  /** Kombinacje z poprzedniego wyniku. Dopóki coś jest w ręku, nie szuka się ich od nowa. */
  kombinacje: number[][] | null;
}

export interface WynikTarczy {
  praca: 'tarcza';
  dokument: Tarcza;
  siatka: Siatka;
  naprezenia: Float64Array;
  reakcje: ReakcjaTarczy[];
  nitki: Nitka[];
  /** kN w jednej nitce, najmniej i najwięcej. Różnią się, gdy obciążenia nie dzielą się na całe nitki. */
  naNitke: readonly [number, number];
  trajektorie: Trajektorie | null;
  /** Mnożniki przypadków w kombinacjach obliczeniowych. Pierwsza jest ta, w której na ścianę działa najwięcej: dla niej powstaje kratownica, a pręty liczą się ze wszystkich. */
  kombinacje: number[][];
  /** Naprężenia od każdego przypadku osobno, przy mnożniku 1. `null` = coś jest w ręku. */
  odPrzypadkow: Float64Array[] | null;
  zbrojenie: Pick<ZbrojenieTarczy, 'minimalne' | 'rozstaw' | 'uwagi'> | null;
}

export interface WynikPlyty {
  praca: 'plyta';
  dokument: Plyta;
  siatka: Siatka;
  ruch: Float64Array;
  momenty: Float64Array;
  reakcje: ReakcjaPlyty[];
  naroza: SilaWNarozu[];
  uniesione: number[];
  uwagi: Uwaga[];
  zbrojenie: (Pick<ZbrojeniePlyty, 'As' | 'najwieksze' | 'minimalne' | 'rozstaw' | 'uwagi'> & { prety: Record<Warstwa, PretyNaMetr | 'zaGesto' | null>; kroki: Record<Warstwa, Krok[]> }) | null;
}

export type Policzone = WynikTarczy | WynikPlyty;

export type Wynik = Policzone | NiePoliczona;

export const jestPoliczone = (w: Wynik | null): w is Policzone => w !== null && 'praca' in w;

/** Każdy przypadek zmienny podwaja liczbę kombinacji. Powyżej tylu przypadków obraz nie czeka na pręty, a nowa zmiana przerywa ich liczenie. */
const DUZO = 4;

export const maDuzoPrzypadkow = (p: Powierzchnia): boolean => p.przypadki.length > DUZO;

/** Tyle nitek ma cała siła, więc każda niesie jej dwudziestą część, a obie połowy symetrycznej ściany dostają po tyle samo. */
export const ILE_NITEK = 20;

/** Kombinacje, zaczynając od tej, w której na ścianę działa najwięcej. Kratownica powstaje dla jednego układu sił, a nie dla wszystkich naraz. */
export function odNajwiekszej(p: Tarcza): number[][] {
  const razem = (m: readonly number[]) => p.przypadki.reduce((s, v, i) => s + m[i]! * p.obciazenia.reduce((q, o) => (o.przypadek !== v.id ? q : q + Math.abs(o.rodzaj === 'sila' ? o.P : o.q)), v.ciezarWlasny ? 1 : 0), 0);
  const [pierwsza, ...reszta] = kombinacjeSgn(p).map((k) => k.mnozniki);

  if (!pierwsza) return [mnoznikiTeraz(p)];
  const najwieksza = reszta.reduce((naj, m) => (razem(m) > razem(naj) + 1e-9 ? m : naj), pierwsza);

  return [najwieksza, ...[pierwsza, ...reszta].filter((m) => m !== najwieksza)];
}

const naOsobno = (w: PoliczonaTarcza): Float64Array[] => w.dokument.przypadki.map((_, i, lista) => stanTarczy(w, lista.map((_, j) => (i === j ? 1 : 0))).naprezenia);

/** Kratownica na początek i jej stal, kg. Trwa kilkaset milisekund, więc ma własny wątek. `null` = nie da się jej ułożyć. */
export type Podpowiedz = { kratownica: Kratownica; masa: number } | null;

export function podpowiedz(p: Tarcza): Podpowiedz {
  const w = policz(p);

  if (!w.ok) return null;
  const kombinacje = odNajwiekszej(p);
  const k = podpowiedzKratownice(w, stanTarczy(w, kombinacje[0]!), kombinacje[0]!);

  return k && { kratownica: k, masa: policzKratowniceWKombinacjach(p, kombinacje, k).masaSciagow };
}

/** Nitka płynie w poziomie, gdy jej obciążenie jest bardziej poziome niż pionowe. */
export const jestPozioma = (p: Tarcza, idObciazenia: string): boolean => {
  const kat = ((p.obciazenia.find((o) => o.id === idObciazenia)?.pochylenie ?? 0) * Math.PI) / 180;

  return Math.abs(Math.sin(kat)) > Math.abs(Math.cos(kat));
};

export interface WPodporze { kierunek: 'pion' | 'poziom'; /** kN, bez znaku. */ sila: number; ile: number }

/** Reakcja podpory osobno w pionie i w poziomie, a przy każdej tyle nitek, ile ją daje. Kierunek, w którym nic nie płynie, nie ma wiersza. */
export function wPodporze({ dokument: p, nitki: lista, reakcje }: Pick<WynikTarczy, 'dokument' | 'nitki' | 'reakcje'>, id: string): WPodporze[] {
  const r = reakcje.find((q) => q.idPodpory === id);

  if (!r) return [];
  const swoje = lista.filter((q) => q.idPodpory === id);
  const poziomych = swoje.filter((q) => jestPozioma(p, q.idObciazenia)).length;

  return ([{ kierunek: 'pion', sila: Math.abs(r.y), ile: swoje.length - poziomych }, { kierunek: 'poziom', sila: Math.abs(r.x), ile: poziomych }] as const).filter((q, i) => q.ile > 0 || (i === 0 && poziomych === 0));
}

export function licz({ powierzchnia: p, wReku, gestosc, kratownica, kombinacje }: Zlecenie): Wynik {
  if (p.praca === 'tarcza') {
    const w = policz(p, { gestosc });

    if (!w.ok) return w;
    const teraz = mnoznikiTeraz(p);
    const stan = stanTarczy(w, teraz);
    const linie = nitki(w, stan, teraz, ILE_NITEK);
    // Z siatki przy powierzchniach ekran pokazuje tylko minimum, a ono nie zależy od obciążeń. Resztę niosą ściągi.
    const zbrojenie = wReku ? null : zbrojenieTarczy(w, []);

    return {
      praca: 'tarcza', dokument: p, siatka: w.siatka, naprezenia: stan.naprezenia, reakcje: stan.reakcje, nitki: linie, naNitke: [Math.min(...linie.map((q) => q.sila)), Math.max(...linie.map((q) => q.sila))],
      trajektorie: kratownica && !wReku ? trajektorie(w, stan) : null,
      kombinacje: kombinacje ?? (wReku ? [teraz] : odNajwiekszej(p)), odPrzypadkow: wReku ? null : naOsobno(w),
      zbrojenie: zbrojenie && { minimalne: zbrojenie.minimalne, rozstaw: zbrojenie.rozstaw, uwagi: zbrojenie.uwagi },
    };
  }

  const w = policz(p, { gestosc });

  if (!w.ok) return w;
  const s = stanPlyty(w, mnoznikiTeraz(p));
  let zbrojenie: WynikPlyty['zbrojenie'] = null;

  if (!wReku) {
    const z = zbrojeniePlyty(w, momentyWKombinacjach(w, kombinacjeSgn(p).map((k) => k.mnozniki)));
    zbrojenie = {
      As: z.As, najwieksze: z.najwieksze, minimalne: z.minimalne, rozstaw: z.rozstaw, uwagi: z.uwagi, prety: doborPretow(z, p.zbrojenie.srednica),
      kroki: Object.fromEntries(WARSTWY.map((k) => [k, krokiZbrojenia(p, z, k)])) as Record<Warstwa, Krok[]>,
    };
  }

  return { praca: 'plyta', dokument: p, siatka: w.siatka, ruch: s.ruch, momenty: s.momenty, reakcje: s.reakcje, naroza: s.naroza, uniesione: s.uniesione, uwagi: w.uwagi, zbrojenie };
}
