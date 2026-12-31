import { PARAMETRY_PL, zbierzStrop, type ParametryKombinacji, type Uwaga } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import {
  krokiBelki, OPARCIE_BEZ_DANYCH, policzBelke, stropNaBelce, przekrojDwuteowy, sprawdzeniaBelki,
  type BelkaStalowa, type GrupaKrokow, type KtoTrzymaPas, type ObciazenieBelki, type Oparcie, type PasStropu, type SkladnikObciazenia, type WynikBelki,
} from '@strzemie/stal';
import { miejscePreta, silaW } from './obwiednia.ts';
import { najgorszaKombinacja, ramaWKombinacjach, wKombinacji, type RamaWKombinacjach } from './rama.ts';
import type { ElementBelkaStalowa, Uklad } from './schemat.ts';
import { nieLiczyTejSily, Odmowa, uwagiOdmowy, ZuzyteSily, type Odmowy, type PunktSily, type RachunekSil, type WykresSily, type WynikElementu } from './zuzycie-sil.ts';

export interface BelkaStalowaUkladu {
  rodzaj: 'rownomierna';
  element: ElementBelkaStalowa;
  belka: BelkaStalowa;
  obciazenie: ObciazenieBelki;
  pas: PasStropu | null;
  parametry: ParametryKombinacji;
  pominiete: readonly Uwaga[];
  wynik: WynikBelki;
  sprawdzenia: ReturnType<typeof sprawdzeniaBelki>;
  kroki: GrupaKrokow[];
}

export type WynikBelkiStropowej = WynikElementu<BelkaStalowaUkladu>;

export const UGIECIE_BELKI_STROPOWEJ = 250;

type ZalozeniaBelki = Pick<BelkaStalowa, 'obciazenieNa' | 'metoda' | 'ugiecieGraniczne'>;

export const oparcieBelki = ({ oparcie, zebra }: ElementBelkaStalowa, naPodporze?: number): Oparcie => (zebra ? 'zebra' : { szerokoscMm: oparcie ?? naPodporze ?? OPARCIE_BEZ_DANYCH.szerokoscMm });

export const zalozeniaBelki = ({ obciazenieNa = 'gornyPas', metoda = 'walcowane', ugiecieGraniczne = UGIECIE_BELKI_STROPOWEJ }: ElementBelkaStalowa): ZalozeniaBelki => ({ obciazenieNa, metoda, ugiecieGraniczne });

const RESZTA = 1e-6;

const TYLKO_SWOBODNA = 'Ten ekran jest dla belki swobodnie podpartej, z obciążeniem równomiernym na całej długości. Inną otwórz jako konstrukcję.';

const nieDaSie = (tresc: string): Extract<WynikBelkiStropowej, { ok: false }> => ({ ok: false, uwagi: [{ poziom: 'blad', pole: 'elementy', tresc }] });

export function ktoTrzyma(pas: ElementBelkaStalowa['gornyPas'], rozpietoscM: number): KtoTrzymaPas {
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

const NIE_ROWNOMIERNE = new Odmowa('obciążenie inne niż równomierne na całej długości');

const DO_GORY = new Odmowa('obciążenie do góry');

const punkt = (p: PunktSily | undefined): PunktSily => wymagane(p, 'punkt wykresu sił');

const zMomentu = ({ punkty, L }: WykresSily): number => {
  const { x, wartosc } = punkty.reduce((a, b) => (Math.abs(b.x - L / 2) < Math.abs(a.x - L / 2) ? b : a));

  return (2 * wartosc) / (x * (L - x));
};

const zPoprzecznej = ({ punkty, L }: WykresSily): number => (punkt(punkty[0]).wartosc - punkt(punkty.at(-1)).wartosc) / L;

const rownomierne = (odczytaj: (w: WykresSily) => number, wzor: (q: number, L: number, x: number) => number) => (wykresy: readonly WykresSily[]): Odmowa | null => {
  const odczytane = wykresy.map((w) => ({ ...w, q: odczytaj(w) }));

  if (odczytane.some(({ punkty, L, pomijalna, q }) => punkty.some((p) => Math.abs(p.wartosc - wzor(q, L, p.x)) > pomijalna))) return NIE_ROWNOMIERNE;

  return odczytane.some(({ zwrot, pomijalna, q }) => (zwrot ?? 1) * q < -pomijalna) ? DO_GORY : null;
};

const RACHUNEK_SIL: RachunekSil = {
  ogrzanie: 'nieliczone', zBoku: 'liczone',
  N: nieLiczyTejSily('N'), T: nieLiczyTejSily('T'), Vbok: nieLiczyTejSily('Vbok'), Mbok: nieLiczyTejSily('Mbok'),
  V: rownomierne(zPoprzecznej, (q, L, x) => q * (L / 2 - x)), M: rownomierne(zMomentu, (q, L, x) => (q * x * (L - x)) / 2),
};

function zebraneZRamy(r: RamaWKombinacjach, nr: number, L: number, { wykresy }: ZuzyteSily): ObciazenieBelki {
  const wSrodku = silaW(r, 'M', miejscePreta(r, nr, L / 2));
  const { mnozniki, ...kombinacja } = najgorszaKombinacja(r, 'sgn', wSrodku);

  const wszystkie = r.opis.map(({ zrodlo }, k) => ({
    dzialanie: zrodlo.dzialanie, kNm: zMomentu(wymagane(wykresy.M[k], `wykres momentów przypadku ${k}`)), mnoznik: wymagane(mnozniki[k], `mnożnik przypadku ${k}`), wlasny: zrodlo.ciezarWlasny === true,
  }));

  const wlasny = wszystkie.find((s) => s.wlasny);
  const inne = wszystkie.filter((s) => s !== wlasny && s.kNm !== 0);
  const razem = (stale: boolean): number => wszystkie.reduce((suma, s) => ((s.dzialanie === 'G') === stale ? suma + s.kNm : suma), 0);

  return {
    ciezarBelkiKNm: wlasny?.kNm ?? 0, skladniki: [wlasny ?? { dzialanie: 'G' as const, kNm: 0, mnoznik: inne.find((s) => s.dzialanie === 'G')?.mnoznik ?? 0 }, ...inne].map(({ dzialanie, kNm, mnoznik }) => ({ dzialanie, kNm, mnoznik })),
    staleKNm: razem(true), zmienneKNm: razem(false), obliczenioweKNm: (8 * wKombinacji(r, { ...kombinacja, mnozniki }, wSrodku)) / L ** 2, charakterystyczneKNm: razem(true) + razem(false),
  };
}

function odmowa({ odmowy, pominiete }: Odmowy): Extract<WynikBelkiStropowej, { ok: false }> {
  const inne = odmowy.filter((o) => o !== NIE_ROWNOMIERNE.co);

  return { ok: false, uwagi: [...uwagiOdmowy('belka', { odmowy: inne, pominiete }), ...(inne.length < odmowy.length ? nieDaSie(TYLKO_SWOBODNA).uwagi : [])] };
}

export const bezCiezaruBelki = ({ skladniki }: ObciazenieBelki): SkladnikObciazenia[] => skladniki.slice(1).map(({ dzialanie, kNm }) => ({ dzialanie, kNm }));

export type ZebranaBelka = Pick<BelkaStalowaUkladu, 'element' | 'belka' | 'obciazenie' | 'pas' | 'parametry'>;

export function zbierzBelkeStropowa(u: Uklad, idElementu: string): WynikElementu<ZebranaBelka> {
  const element = u.elementy?.find((e) => e.id === idElementu);

  if (element?.rodzaj !== 'belkaStalowa') throw new Error(`Element ${idElementu} nie jest belką stalową.`);
  const r = ramaWKombinacjach(u, PARAMETRY_PL);

  if (!r.ok) return r;
  const [pierwszy, ...dalsze] = element.prety;
  const idPreta = wymagane(pierwszy, `pręt elementu ${idElementu}`);
  const nr = wymagane(r.rama.model.numerPreta.get(idPreta), `pręt ${idPreta}`);
  const { L, dane } = wymagane(r.rama.model.prety[nr], `pręt ${idPreta}`);
  const przekroj = przekrojDwuteowy(u.przekroje.flatMap((p) => (p.id === dane.przekroj && p.rodzaj === 'wlasny' ? [p.nazwa ?? ''] : []))[0] ?? '');

  if (!przekroj || dalsze.length > 0) return nieDaSie(TYLKO_SWOBODNA);
  const sily = ZuzyteSily.zRamy(r, [nr], RACHUNEK_SIL);

  if (!(sily instanceof ZuzyteSily)) return odmowa(sily);
  const obciazenie = zebraneZRamy(r, nr, L, sily);

  if (obciazenie.obliczenioweKNm <= 0) return nieDaSie('Na belce nic nie leży. Dodaj strop albo włącz ciężar własny.');

  const strop = stropNaBelce(obciazenie.skladniki);
  const szerokosci = [dane.od, dane.do].flatMap((id) => u.wezly.find((w) => w.id === id)?.podpora?.szerokosc ?? []);

  const belka: BelkaStalowa = {
    oparcie: oparcieBelki(element, szerokosci.length > 0 ? Math.min(...szerokosci) : undefined), ...(strop && { strop }), rozpietoscM: L, przekroj, gatunek: element.gatunek, obliczenioweKNm: obciazenie.obliczenioweKNm, charakterystyczneKNm: obciazenie.charakterystyczneKNm, ktoTrzyma: ktoTrzyma(element.gornyPas, L), ...zalozeniaBelki(element),
  };

  return { ok: true, sily, element, belka, obciazenie, pas: pasStropu(u, element.prety, L), parametry: r.parametry };
}

export function policzBelkeStropowa(u: Uklad, idElementu: string): WynikBelkiStropowej {
  const zebrana = zbierzBelkeStropowa(u, idElementu);

  if (!zebrana.ok) return zebrana;
  const { belka, obciazenie: o, pas, parametry, sily } = zebrana;
  const policzona = policzBelke(belka);

  if (!policzona.ok) return nieDaSie(policzona.powod);
  const { wynik } = policzona;

  return { ...zebrana, rodzaj: 'rownomierna', pominiete: sily.pominiete, wynik, sprawdzenia: sprawdzeniaBelki(belka, wynik), kroki: krokiBelki(belka, wynik, { o, pas, parametry }) };
}
