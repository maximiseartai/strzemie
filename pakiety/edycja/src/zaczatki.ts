import { GOTOWE, wartosciStartowe, zbudujGotowy, type IdGotowego, type ParametrUkladu, type Uklad, type WartosciParametrow } from '@strzemie/uklady';
import { z } from 'zod';
import { teSame } from './slad.ts';
import { dodajPret, dodajRozlozone, pustyUklad, uporzadkuj, type Punkt } from './uklad.ts';
import { ustawPodpore } from './podpory.ts';
import { PARAMETRY_RAMY, ramaProjektu } from './rama-projektu.ts';

export const ID_ZACZATKOW = ['projekt', 'rama', 'pietra', 'kratownica', 'luk', 'rama3d', 'ruszt'] as const;

export type IdZaczatku = (typeof ID_ZACZATKOW)[number];

interface Zaczatek {
  nazwa: string;
  zUkosa?: true;
  parametry: readonly ParametrUkladu[];
  start: WartosciParametrow;
  zbuduj: (w: WartosciParametrow) => Uklad;
}

const zSilnika = (id: IdGotowego, klucze: readonly string[], stale: WartosciParametrow): Pick<Zaczatek, 'parametry' | 'start' | 'zbuduj'> => ({
  parametry: (GOTOWE[id].parametry as readonly ParametrUkladu[]).filter((p) => klucze.includes(p.klucz)),
  start: { ...wartosciStartowe(id), ...stale },
  zbuduj: (w) => zbudujGotowy(id, w),
});

const liczba = (klucz: string, nazwa: string, jednostka: string, min: number, max: number, krok: number, start: number): ParametrUkladu => ({ klucz, nazwa, jednostka, min, max, krok, start });

function luk({ rozpietosc, strzalka, prety, obciazenie }: Record<string, number>): Uklad {
  const [l, f, n] = [rozpietosc!, strzalka!, prety!];
  const r = (l * l) / (8 * f) + f / 2;

  const punkty = Array.from({ length: n + 1 }, (_, i): Punkt => {
    const x = (i * l) / n;

    return { x, y: Math.sqrt(Math.max(r * r - (x - l / 2) ** 2, 0)) - (r - f), z: 0 };
  });

  let u = punkty.slice(1).reduce((k, b, i) => dodajPret(k, punkty[i]!, b).u, pustyUklad());
  const [a, b] = [u.wezly[0]!.id, u.wezly.at(-1)!.id];
  u = ustawPodpore(u, new Set([a, b]), { rodzaj: 'przegubowaNieprzesuwna', kat: 0, wBok: false });

  return u.prety.reduce((k, p) => dodajRozlozone(k, p.id, obciazenie!, 'dol').u, u);
}

export const ZACZATKI: Record<IdZaczatku, Zaczatek> = {
  projekt: { nazwa: 'Rama z projektu', parametry: PARAMETRY_RAMY, start: Object.fromEntries(PARAMETRY_RAMY.map((p) => [p.klucz, p.start])), zbuduj: (w) => ramaProjektu(w as Record<string, number>) },
  rama: { nazwa: 'Rama', ...zSilnika('ramaPortalowa', ['rozpietosc', 'wysokosc', 'kalenica', 'podstawa', 'snieg', 'wiatr'], { rozpietosc: 6, wysokosc: 4, kalenica: 0, snieg: 20, wiatr: 3 }) },
  pietra: { nazwa: 'Rama piętrowa', ...zSilnika('ramaWielopietrowa', ['przesla', 'rozpietosc', 'pietra', 'wysokosc', 'uzytkowe', 'wiatr'], { ramy: 1 }) },
  kratownica: { nazwa: 'Kratownica', ...zSilnika('kratownica', ['rodzaj', 'rozpietosc', 'wysokosc', 'pola', 'sila'], { rozpietosc: 12, wysokosc: 1.5 }) },
  luk: {
    nazwa: 'Łuk', start: { rozpietosc: 12, strzalka: 3, prety: 8, obciazenie: 10 },
    parametry: [liczba('rozpietosc', 'Rozpiętość', 'm', 2, 60, 0.5, 12), liczba('strzalka', 'Strzałka', 'm', 0.5, 20, 0.25, 3), liczba('prety', 'Pręty', '', 2, 24, 1, 8), liczba('obciazenie', 'Obciążenie', 'kN/m', 0, 100, 1, 10)],
    zbuduj: (w) => luk(w as Record<string, number>),
  },
  rama3d: { nazwa: 'Rama w 3D', zUkosa: true, ...zSilnika('ramaWielopietrowa', ['przesla', 'rozpietosc', 'pietra', 'wysokosc', 'ramy', 'rozstaw', 'uzytkowe', 'wiatr'], { przesla: 1, pietra: 1, ramy: 2, rozstaw: 4 }) },
  ruszt: { nazwa: 'Ruszt', zUkosa: true, ...zSilnika('ruszt', ['wPrawo', 'wGlab', 'dlugosc', 'glebokosc', 'skrzyzowania', 'obciazenie'], {}) },
};

export function nazwijLiterami(u: Uklad): Uklad {
  const kolejno = u.wezly.toSorted((a, b) => b.z - a.z || a.y - b.y || a.x - b.x);
  const nazwy = new Map(kolejno.map((w, i) => [w.id, `${String.fromCharCode(65 + (i % 26))}${i < 26 ? '' : Math.floor(i / 26)}`]));
  const po = (id: string) => nazwy.get(id)!;

  return {
    ...u, wezly: u.wezly.map((w) => ({ ...w, id: po(w.id) })), prety: u.prety.map((p) => ({ ...p, od: po(p.od), do: po(p.do) })),
    obciazenia: u.obciazenia.map((o) => ('wezel' in o ? { ...o, wezel: po(o.wezel) } : o)), ...(u.laczniki && { laczniki: u.laczniki.map((l) => ({ ...l, a: po(l.a), b: po(l.b) })) }),
  };
}

export interface WymiaryZaczatku {
  readonly id: IdZaczatku;
  readonly wartosci: WartosciParametrow;
}

const zId = z.enum(ID_ZACZATKOW);

const zPola = (p: ParametrUkladu) => ('min' in p ? z.number().min(p.min).max(p.max) : z.enum(p.opcje.map((o) => o.wartosc)));

function wymiary(id: IdZaczatku, wartosci: WartosciParametrow): WymiaryZaczatku | null {
  const pola = ZACZATKI[id].parametry.map((p) => ({ klucz: p.klucz, odczytana: zPola(p).safeParse(wartosci[p.klucz]) }));

  return pola.every((p) => p.odczytana.success) ? { id, wartosci: Object.fromEntries(pola.flatMap(({ klucz, odczytana }) => (odczytana.success ? [[klucz, odczytana.data]] : []))) } : null;
}

export function zbudujZaczatek(id: IdZaczatku, wartosci: WartosciParametrow = ZACZATKI[id].start): Uklad {
  const zaczatek = wymiary(id, wartosci);

  return { ...uporzadkuj(nazwijLiterami(ZACZATKI[id].zbuduj(wartosci))), nazwa: ZACZATKI[id].nazwa, ...(zaczatek && { zaczatek }) };
}

const zWymiarow = ({ id, wartosci }: WymiaryZaczatku): Uklad => zbudujZaczatek(id, { ...ZACZATKI[id].start, ...wartosci });

type Zapisany = NonNullable<Uklad['zaczatek']>;

const zbudowane = new WeakMap<Zapisany, { readonly wymiary: WymiaryZaczatku; readonly uklad: Uklad } | null>();

function odczytaj(zapisany: Zapisany) {
  const znany = zbudowane.get(zapisany);

  if (znany !== undefined) return znany;
  const id = zId.safeParse(zapisany.id);
  const w = id.success ? wymiary(id.data, zapisany.wartosci) : null;
  const wynik = w && { wymiary: w, uklad: zWymiarow(w) };
  zbudowane.set(zapisany, wynik);

  return wynik;
}

const NIE_ZMIENIA_RYSUNKU = new Set(['nazwa', 'agent', 'zaczatek']);

const naRysunku = (u: Uklad) => new Map(Object.entries(u).filter(([pole]) => !NIE_ZMIENIA_RYSUNKU.has(pole)));

function tenSamRysunek(a: Uklad, b: Uklad): boolean {
  const [pierwszy, drugi] = [naRysunku(a), naRysunku(b)];

  return [...new Set([...pierwszy.keys(), ...drugi.keys()])].every((pole) => teSame(pierwszy.get(pole), drugi.get(pole)));
}

export function nietknietyZaczatek(u: Uklad): WymiaryZaczatku | null {
  const wzor = u.zaczatek && odczytaj(u.zaczatek);

  return wzor && tenSamRysunek(u, wzor.uklad) ? wzor.wymiary : null;
}

export function zmienZaczatek(u: Uklad, klucz: string, wartosc: number | string): Uklad {
  const wzor = nietknietyZaczatek(u);

  return wzor ? { ...zWymiarow({ id: wzor.id, wartosci: { ...wzor.wartosci, [klucz]: wartosc } }), nazwa: u.nazwa, ...(u.agent && { agent: u.agent }) } : u;
}
