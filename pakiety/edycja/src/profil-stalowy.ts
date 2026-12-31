import { konturyKlocka, PROFILE, profileSerii, przekrojKlockow, skrecanieKlockow, type IdSerii, type Klocek } from '@strzemie/silnik';
import type { PrzekrojUkladu, Uklad } from '@strzemie/uklady';

export const SERIE_PRETOW = ['IPE', 'HEA', 'HEB', 'IPN', 'UPE', 'UPN', 'RK', 'RP', 'RO'] as const satisfies readonly IdSerii[];

export type SeriaPreta = (typeof SERIE_PRETOW)[number];

export const PROFIL_NA_START = 'HEB 200';

type Wlasny = Extract<PrzekrojUkladu, { rodzaj: 'wlasny' }>;

interface ProfilPreta {
  przekroj: Wlasny;
  obrys: [number, number][];
}

const LUK_NA_CZESCI = 3;

const policzone = new Map<string, ProfilPreta>();

function policz(nazwa: string): ProfilPreta {
  const klocek: Klocek = { id: nazwa, ksztalt: { rodzaj: 'profil', nazwa, polowa: false }, x: 0, y: 0, obrot: 0, odbity: false, odjety: false };
  const p = przekrojKlockow([klocek])!;
  const [brzeg] = konturyKlocka(klocek);

  const punkty = brzeg!.flatMap(({ a, luk }) => (luk
    ? Array.from({ length: LUK_NA_CZESCI }, (_, i) => ({ x: luk.s.x + luk.r * Math.cos(luk.od + (luk.kat * i) / LUK_NA_CZESCI), y: luk.s.y + luk.r * Math.sin(luk.od + (luk.kat * i) / LUK_NA_CZESCI) }))
    : [a]));

  const [xs, ys] = [punkty.map((q) => q.x), punkty.map((q) => q.y)];

  return {
    przekroj: {
      id: `profil ${nazwa}`, rodzaj: 'wlasny', nazwa, A: p.A / 100, I: p.Ix / 1e4, Ibok: p.Iy / 1e4, J: skrecanieKlockow(p)!.J / 1e4,
      h: Math.max(...ys) - Math.min(...ys), b: Math.max(...xs) - Math.min(...xs),
    },
    obrys: punkty.map((q): [number, number] => [(q.x - p.x) / 1000, (q.y - p.y) / 1000]),
  };
}

function profil(nazwa: string): ProfilPreta {
  const jest = policzone.get(nazwa) ?? policz(nazwa);

  policzone.set(nazwa, jest);

  return jest;
}

export const przekrojProfilu = (nazwa: string): Wlasny => profil(nazwa).przekroj;

export const jestProfilem = (s: PrzekrojUkladu | undefined): s is Wlasny & { nazwa: string } => s?.rodzaj === 'wlasny' && s.nazwa !== undefined && PROFILE.has(s.nazwa);

export const obrysProfilu = (s: PrzekrojUkladu): [number, number][] | null => (jestProfilem(s) ? profil(s.nazwa).obrys : null);

export function wspolnyProfil(u: Uklad): string | null {
  const [pierwszy, ...reszta] = new Set(u.prety.map((p) => p.przekroj));
  const s = u.przekroje.find((q) => q.id === pierwszy);

  return reszta.length === 0 && jestProfilem(s) ? s.nazwa : null;
}

export const seriaProfilu = (nazwa: string): IdSerii => PROFILE.get(nazwa)!.seria;

export function najblizszyWSerii(nazwa: string, seria: IdSerii): string {
  const wysokosc = PROFILE.get(nazwa)!.wymiary[0]!;

  return profileSerii(seria).reduce((a, b) => (Math.abs(b.wymiary[0]! - wysokosc) < Math.abs(a.wymiary[0]! - wysokosc) ? b : a)).nazwa;
}
