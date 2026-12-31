/** Gotowe konstrukcje na start. To zwykłe układy z silnika, tylko z wymiarami w polach, dopóki nikt nie zmieni ich na rysunku. */
import { GOTOWE, wartosciStartowe, zbudujGotowy, type IdGotowego, type ParametrUkladu, type Uklad, type WartosciParametrow } from '@strzemie/uklady';
import { dodajPret, dodajRozlozone, pustyUklad, uporzadkuj, type Punkt } from './model.ts';
import { ustawPodpore } from './podpory.ts';
import { PARAMETRY_RAMY, ramaProjektu } from './rama-projektu.ts';

export type IdZaczatku = 'projekt' | 'rama' | 'pietra' | 'kratownica' | 'luk' | 'rama3d' | 'ruszt';

interface Zaczatek {
  nazwa: string;
  /** Czy lepiej widać ją z ukosa. */
  zUkosa?: true;
  parametry: readonly ParametrUkladu[];
  start: WartosciParametrow;
  zbuduj: (w: WartosciParametrow) => Uklad;
}

/** Układ z silnika z częścią jego pól. Pozostałe mają stałe wartości. */
const zSilnika = (id: IdGotowego, klucze: readonly string[], stale: WartosciParametrow): Pick<Zaczatek, 'parametry' | 'start' | 'zbuduj'> => ({
  parametry: (GOTOWE[id].parametry as readonly ParametrUkladu[]).filter((p) => klucze.includes(p.klucz)),
  start: { ...wartosciStartowe(id), ...stale },
  zbuduj: (w) => zbudujGotowy(id, w),
});

const liczba = (klucz: string, nazwa: string, jednostka: string, min: number, max: number, krok: number, start: number): ParametrUkladu => ({ klucz, nazwa, jednostka, min, max, krok, start });

/** Łuk z prostych prętów, których węzły leżą na okręgu. */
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

/** Litery po kolei: najpierw przednia rama, od dołu i od lewej. */
export function nazwijLiterami(u: Uklad): Uklad {
  const kolejno = u.wezly.toSorted((a, b) => b.z - a.z || a.y - b.y || a.x - b.x);
  const nazwy = new Map(kolejno.map((w, i) => [w.id, `${String.fromCharCode(65 + (i % 26))}${i < 26 ? '' : Math.floor(i / 26)}`]));
  const po = (id: string) => nazwy.get(id)!;
  return {
    ...u, wezly: u.wezly.map((w) => ({ ...w, id: po(w.id) })), prety: u.prety.map((p) => ({ ...p, od: po(p.od), do: po(p.do) })),
    obciazenia: u.obciazenia.map((o) => ('wezel' in o ? { ...o, wezel: po(o.wezel) } : o)), ...(u.laczniki && { laczniki: u.laczniki.map((l) => ({ ...l, a: po(l.a), b: po(l.b) })) }),
  };
}

export const zbudujZaczatek = (id: IdZaczatku, wartosci: WartosciParametrow = ZACZATKI[id].start): Uklad => ({ ...uporzadkuj(nazwijLiterami(ZACZATKI[id].zbuduj(wartosci))), nazwa: ZACZATKI[id].nazwa });
