import {
  doborPretow, kombinacjeSgn, krokiZbrojenia, mnoznikiTeraz, najmniejszaGrubosc, nitki, podpowiedzKratownice, policz, policzKratowniceWKombinacjach, przebiciePlyty, rysyPlyty, scinaniePlyty, stanPlyty, stanTarczy, trajektorie, WARSTWY, zasadyZbrojeniaTarczy, zbrojeniePlyty,
  type Kratownica, type NiePoliczona, type Nitka, type Plyta, type PoliczonaTarcza, type PretyNaMetr, type ReakcjaPlyty, type ReakcjaTarczy, type SilaWNarozu, type Siatka, type Tarcza, type Trajektorie, type Powierzchnia, type PrzebicieWMiejscu, type RysaWarstwy, type ScinaniePrzyPodporze, type Warstwa, type ZbrojeniePlyty,
  type ZbrojenieTarczy,
} from '@strzemie/powierzchnie';
import type { Krok, Uwaga } from '@strzemie/silnik';
import { zapis } from '@strzemie/silnik/zapis';
import { razNaDokument } from './policzony-raz.ts';

export interface Zlecenie {
  powierzchnia: Powierzchnia;
  wReku: boolean;
  gestosc: number;
  kratownica: boolean;
  kombinacje: number[][] | null;
}

export interface WynikTarczy {
  praca: 'tarcza';
  dokument: Tarcza;
  siatka: Siatka;
  naprezenia: Float64Array;
  reakcje: ReakcjaTarczy[];
  nitki: Nitka[];
  naNitke: readonly [number, number];
  trajektorie: Trajektorie | null;
  kombinacje: number[][];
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
  zbrojenie: (Pick<ZbrojeniePlyty, 'As' | 'najwieksze' | 'minimalne' | 'rozstaw' | 'uwagi'> & { prety: Record<Warstwa, PretyNaMetr | 'zaGesto' | null>; kroki: Record<Warstwa, Krok[]>; przebicie: PrzebicieWMiejscu[]; scinanie: ScinaniePrzyPodporze[]; rysy: RysaWarstwy[] }) | null;
}

export type Policzone = WynikTarczy | WynikPlyty;

export type Wynik = Policzone | NiePoliczona;

export const jestPoliczone = (w: Wynik | null): w is Policzone => w !== null && 'praca' in w;

const PRZYPADKOW_LICZONYCH_OD_RAZU = 4;

export const maDuzoPrzypadkow = (p: Powierzchnia): boolean => p.przypadki.length > PRZYPADKOW_LICZONYCH_OD_RAZU;

export const ILE_NITEK = 20;

export function odNajwiekszej(p: Tarcza): number[][] {
  const razem = (m: readonly number[]) => p.przypadki.reduce((s, v, i) => s + m[i]! * p.obciazenia.reduce((q, o) => (o.przypadek !== v.id ? q : q + Math.abs(o.rodzaj === 'sila' ? o.P : o.q)), v.ciezarWlasny ? 1 : 0), 0);
  const [pierwsza, ...reszta] = kombinacjeSgn(p).map((k) => k.mnozniki);

  if (!pierwsza) return [mnoznikiTeraz(p)];
  const najwieksza = reszta.reduce((naj, m) => (razem(m) > razem(naj) + 1e-9 ? m : naj), pierwsza);

  return [najwieksza, ...[pierwsza, ...reszta].filter((m) => m !== najwieksza)];
}

const naOsobno = (w: PoliczonaTarcza): Float64Array[] => w.dokument.przypadki.map((_, i, lista) => stanTarczy(w, lista.map((__, j) => (i === j ? 1 : 0))).naprezenia);

const NA_ZWYKLEJ_SIATCE = 1;

const tarczaNaZwyklejSiatce = razNaDokument((p: Tarcza) => policz(p, { gestosc: NA_ZWYKLEJ_SIATCE }));

export type Podpowiedz = { kratownica: Kratownica; masa: number } | null;

export function podpowiedz(p: Tarcza): Podpowiedz {
  const w = tarczaNaZwyklejSiatce(p);

  if (!w.ok) return null;
  const kombinacje = odNajwiekszej(p);
  const k = podpowiedzKratownice(w, stanTarczy(w, kombinacje[0]!), kombinacje[0]!);

  return k && { kratownica: k, masa: policzKratowniceWKombinacjach(p, kombinacje, k).masaSciagow };
}

export const jestPozioma = (p: Tarcza, idObciazenia: string): boolean => {
  const kat = ((p.obciazenia.find((o) => o.id === idObciazenia)?.pochylenie ?? 0) * Math.PI) / 180;

  return Math.abs(Math.sin(kat)) > Math.abs(Math.cos(kat));
};

export interface WPodporze { kierunek: 'pion' | 'poziom'; sila: number; ile: number }

export function wPodporze({ dokument: p, nitki: lista, reakcje }: Pick<WynikTarczy, 'dokument' | 'nitki' | 'reakcje'>, id: string): WPodporze[] {
  const r = reakcje.find((q) => q.idPodpory === id);

  if (!r) return [];
  const swoje = lista.filter((q) => q.idPodpory === id);
  const poziomych = swoje.filter((q) => jestPozioma(p, q.idObciazenia)).length;

  return ([{ kierunek: 'pion', sila: Math.abs(r.y), ile: swoje.length - poziomych }, { kierunek: 'poziom', sila: Math.abs(r.x), ile: poziomych }] as const).filter((q, i) => q.ile > 0 || (i === 0 && poziomych === 0));
}

export function licz({ powierzchnia: p, wReku, gestosc, kratownica, kombinacje }: Zlecenie): Wynik {
  if (p.praca === 'tarcza') {
    const w = gestosc === NA_ZWYKLEJ_SIATCE ? tarczaNaZwyklejSiatce(p) : policz(p, { gestosc });

    if (!w.ok) return w;
    const teraz = mnoznikiTeraz(p);
    const stan = stanTarczy(w, teraz);
    const linie = nitki(w, stan, teraz, ILE_NITEK);

    return {
      praca: 'tarcza', dokument: p, siatka: w.siatka, naprezenia: stan.naprezenia, reakcje: stan.reakcje, nitki: linie, naNitke: [Math.min(...linie.map((q) => q.sila)), Math.max(...linie.map((q) => q.sila))],
      trajektorie: kratownica && !wReku ? trajektorie(w, stan) : null,
      kombinacje: kombinacje ?? (wReku ? [teraz] : odNajwiekszej(p)), odPrzypadkow: wReku ? null : naOsobno(w),
      zbrojenie: wReku ? null : zasadyZbrojeniaTarczy(p),
    };
  }

  if (p.grubosc < najmniejszaGrubosc(p.zbrojenie)) return { ok: false, ruch: null, uwagi: [{ poziom: 'blad', pole: 'grubosc', tresc: `Pręty w dwóch kierunkach i otulina z obu stron potrzebują płyty o grubości co najmniej ${zapis(najmniejszaGrubosc(p.zbrojenie), 0)} mm.` }] };
  const w = policz(p, { gestosc });

  if (!w.ok) return w;
  const s = stanPlyty(w, mnoznikiTeraz(p));
  let zbrojenie: WynikPlyty['zbrojenie'] = null;

  if (!wReku) {
    const z = zbrojeniePlyty(w);
    const prety = doborPretow(z, p.zbrojenie.srednica);

    zbrojenie = {
      As: z.As, najwieksze: z.najwieksze, minimalne: z.minimalne, rozstaw: z.rozstaw, uwagi: z.uwagi, prety, przebicie: przebiciePlyty(w, prety), scinanie: scinaniePlyty(w, prety), rysy: rysyPlyty(w, prety),
      kroki: Object.fromEntries(WARSTWY.map((k) => [k, krokiZbrojenia(p, z, k)])) as Record<Warstwa, Krok[]>,
    };
  }

  return { praca: 'plyta', dokument: p, siatka: w.siatka, ruch: s.ruch, momenty: s.momenty, reakcje: s.reakcje, naroza: s.naroza, uniesione: s.uniesione, uwagi: w.uwagi, zbrojenie };
}
