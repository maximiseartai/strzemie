import { PARAMETRY_PL, zbierzStrop, type ParametryKombinacji, type Uwaga } from '@strzemie/silnik';
import {
  krokiBelki, policzBelke, przekrojDwuteowy, sprawdzeniaBelki,
  type BelkaStalowa, type GrupaKrokow, type KtoTrzymaPas, type ObciazenieBelki, type PasStropu, type SkladnikObciazenia, type WynikBelki,
} from '@strzemie/stal';
import { miejscePreta, silaW } from './obwiednia.ts';
import { najgorszaKombinacja, ramaWKombinacjach, wKombinacji, type RamaWKombinacjach } from './rama.ts';
import type { ElementBelkaStalowa, Uklad } from './schemat.ts';
import type { Stan } from './statyka/rozwiaz.ts';

export interface BelkaStalowaUkladu {
  element: ElementBelkaStalowa;
  belka: BelkaStalowa;
  obciazenie: ObciazenieBelki;
  pas: PasStropu | null;
  parametry: ParametryKombinacji;
  wynik: WynikBelki;
  sprawdzenia: ReturnType<typeof sprawdzeniaBelki>;
  kroki: GrupaKrokow[];
}

export type WynikBelkiStalowej = ({ ok: true } & BelkaStalowaUkladu) | { ok: false; uwagi: Uwaga[] };

export const UGIECIE_BELKI_STROPOWEJ = 250;

type ZalozeniaBelki = Pick<BelkaStalowa, 'obciazenieNa' | 'metoda' | 'ugiecieGraniczne'>;

export const zalozeniaBelki = ({ obciazenieNa = 'gornyPas', metoda = 'walcowane', ugiecieGraniczne = UGIECIE_BELKI_STROPOWEJ }: ElementBelkaStalowa): ZalozeniaBelki => ({ obciazenieNa, metoda, ugiecieGraniczne });

const RESZTA = 1e-6;

const TYLKO_SWOBODNA = 'Program liczy na razie stalową belkę swobodnie podpartą, z obciążeniem równomiernym na całej długości.';

const nieDaSie = (tresc: string): WynikBelkiStalowej => ({ ok: false, uwagi: [{ poziom: 'blad', pole: 'elementy', tresc }] });

function ktoTrzyma(pas: ElementBelkaStalowa['gornyPas'], rozpietoscM: number): KtoTrzymaPas {
  switch (pas.trzyma) {
    case 'nikt': return { rodzaj: 'nikt' };
    case 'plyta': return { rodzaj: 'plyta' };
    case 'belki': return { rodzaj: 'belki', gdzieM: pas.czescDlugosci.map((t) => t * rozpietoscM).toSorted((a, b) => a - b) };
    default: return pas satisfies never;
  }
}

function pasStropu({ obciazenia }: Uklad, prety: readonly string[], rozpietoscM: number): PasStropu | null {
  const zeStropu = obciazenia.flatMap((o) => (o.rodzaj === 'liniowe' && o.zeStropu ? [{ o, ...o.zeStropu }] : []));
  const [pierwsze] = zeStropu;
  const inne = obciazenia.filter((o) => 'prety' in o && o.prety.some((id) => prety.includes(id)) && !(o.rodzaj === 'liniowe' && o.zeStropu)).length;

  if (!pierwsze || inne > 0 || zeStropu.some(({ strop }) => strop.id !== pierwsze.strop.id)) return null;
  const { g, q, szerokosc, stale, zmienne } = zbierzStrop(pierwsze.strop, { dlugosc: rozpietoscM, podpory: [] });
  const zgodne = zeStropu.every(({ o, czesc }) => Math.abs(o.q1 - (czesc === 'stale' ? stale : zmienne)) < RESZTA);

  return zgodne ? { rozstawM: szerokosc, staleKNm2: g, zmienneKNm2: q } : null;
}

type Siatka = Readonly<Record<'srodek' | 'cwiartka' | 'poczatek' | 'koniec', (s: Stan) => number>>;

function rownomierne(siatka: Siatka, L: number, s: Stan): number | null {
  const [srodek, cwiartka, poczatek, koniec] = [siatka.srodek(s), siatka.cwiartka(s), siatka.poczatek(s), siatka.koniec(s)];
  const q = (8 * srodek) / L ** 2;
  const skala = RESZTA * (1 + Math.abs(q));
  const swobodna = Math.abs(poczatek - (q * L) / 2) < skala * L && Math.abs(koniec + (q * L) / 2) < skala * L && Math.abs(cwiartka - 0.75 * srodek) < skala * L ** 2;

  return swobodna ? q : null;
}

function zebraneZRamy(r: RamaWKombinacjach, nr: number, L: number): ObciazenieBelki | null {
  const siatka: Siatka = {
    srodek: silaW(r, 'M', miejscePreta(r, nr, L / 2)), cwiartka: silaW(r, 'M', miejscePreta(r, nr, L / 4)), poczatek: silaW(r, 'V', miejscePreta(r, nr, 0)), koniec: silaW(r, 'V', miejscePreta(r, nr, L, -1)),
  };

  const q = r.rama.stany.map((s) => rownomierne(siatka, L, s));

  if (q.some((v) => v === null)) return null;
  const { mnozniki, ...kombinacja } = najgorszaKombinacja(r, 'sgn', siatka.srodek);
  const wszystkie = r.opis.map(({ zrodlo }, k) => ({ dzialanie: zrodlo.dzialanie, kNm: q[k]!, mnoznik: mnozniki[k]!, wlasny: zrodlo.ciezarWlasny === true }));
  const wlasny = wszystkie.find((s) => s.wlasny);
  const inne = wszystkie.filter((s) => s !== wlasny && s.kNm !== 0);
  const razem = (stale: boolean): number => wszystkie.reduce((suma, s) => ((s.dzialanie === 'G') === stale ? suma + s.kNm : suma), 0);

  return {
    ciezarBelkiKNm: wlasny?.kNm ?? 0, skladniki: [wlasny ?? { dzialanie: 'G' as const, kNm: 0, mnoznik: inne.find((s) => s.dzialanie === 'G')?.mnoznik ?? 0 }, ...inne].map(({ dzialanie, kNm, mnoznik }) => ({ dzialanie, kNm, mnoznik })),
    staleKNm: razem(true), zmienneKNm: razem(false), obliczenioweKNm: (8 * wKombinacji(r, { ...kombinacja, mnozniki }, siatka.srodek)) / L ** 2, charakterystyczneKNm: razem(true) + razem(false),
  };
}

export const bezCiezaruBelki = ({ skladniki }: ObciazenieBelki): SkladnikObciazenia[] => skladniki.slice(1).map(({ dzialanie, kNm }) => ({ dzialanie, kNm }));

export function policzBelkeStalowa(u: Uklad, idElementu: string): WynikBelkiStalowej {
  const element = u.elementy?.find((e) => e.id === idElementu);

  if (element?.rodzaj !== 'belkaStalowa') throw new Error(`Element ${idElementu} nie jest belką stalową.`);
  const r = ramaWKombinacjach(u, PARAMETRY_PL);

  if (!r.ok) return r;
  const [idPreta, ...dalsze] = element.prety;
  const nr = r.rama.model.numerPreta.get(idPreta!)!;
  const { L, dane } = r.rama.model.prety[nr]!;
  const przekroj = przekrojDwuteowy(u.przekroje.flatMap((p) => (p.id === dane.przekroj && p.rodzaj === 'wlasny' ? [p.nazwa ?? ''] : []))[0] ?? '');
  const obciazenie = dalsze.length === 0 ? zebraneZRamy(r, nr, L) : null;

  if (!przekroj || !obciazenie) return nieDaSie(TYLKO_SWOBODNA);

  if (obciazenie.obliczenioweKNm <= 0) return nieDaSie('Na belce nic nie leży.');

  const belka: BelkaStalowa = {
    rozpietoscM: L, przekroj, gatunek: element.gatunek, obliczenioweKNm: obciazenie.obliczenioweKNm, charakterystyczneKNm: obciazenie.charakterystyczneKNm, ktoTrzyma: ktoTrzyma(element.gornyPas, L), ...zalozeniaBelki(element),
  };

  const policzona = policzBelke(belka);

  if (!policzona.ok) return nieDaSie(policzona.powod);
  const { wynik } = policzona;
  const pas = pasStropu(u, element.prety, L);

  return { ok: true, element, belka, obciazenie, pas, parametry: r.parametry, wynik, sprawdzenia: sprawdzeniaBelki(belka, wynik), kroki: krokiBelki(belka, wynik, { o: obciazenie, pas }) };
}
