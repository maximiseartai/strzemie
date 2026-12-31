/**
 * Profile w projekcie z przemieszczeń: grupy prętów, każda ze swoim przekrojem, naprężenia w każdej z nich i dobór. Pole i moment
 * bezwładności liczą się z tego samego brzegu co w dowolnym przekroju, więc profil ma w całym programie jedne liczby.
 * Wymiary: EN 10365 (IPE, HEA, HEB, UPE, IPN i UPN), wcześniej DIN 1025, DIN 1026-1 i DIN 1026-2, a rury PN-EN 10210-2.
 */
import { PROFILE, profileSerii, przekrojKlockow, type IdSerii } from '@strzemie/silnik';
import { miejscaZerowe, pochodna, policzBezOstrzezen, przedzialyPreta, wartosc, type Rachunek, type Uklad } from '@strzemie/uklady';
import { odPrzyczyn, wedlugPrzyczyn, type Przyczyna } from './zadanie.ts';

export const RODZINY_PROFILI = ['IPE', 'HEA', 'HEB', 'IPN', 'UPE', 'UPN', 'RK'] as const satisfies readonly IdSerii[];
export type RodzinaProfili = (typeof RODZINY_PROFILI)[number];

/** Liczby, które wypisuje się z tablic. */
export interface Profil {
  nazwa: string;
  /** null = przepisany z własnych tablic. */
  rodzina: RodzinaProfili | null;
  /** mm. */
  h: number;
  /** cm², cm⁴, cm³, względem osi mocniejszej. */
  A: number;
  I: number;
  W: number;
}

export interface GrupaPretow {
  profil: Profil;
  prety: string[];
}

export interface ProfilePretow {
  /** GPa. */
  E: number;
  /** Naprężenie dopuszczalne, MPa. */
  sigmaDop: number;
  grupy: GrupaPretow[];
}

/** W Poznaniu liczy się z E = 205 GPa, a w normie stali stoi 210. */
export const E_STALI = 205;
export const SIGMA_DOP = 200;

const policzone = new Map<string, Profil>();
/** Profil z tablic. */
export function profilZTablic(nazwa: string, rodzina: RodzinaProfili): Profil {
  let p = policzone.get(nazwa);
  if (!p) {
    const q = przekrojKlockow([{ id: nazwa, ksztalt: { rodzaj: 'profil', nazwa, polowa: false }, x: 0, y: 0, obrot: 0, odbity: false, odjety: false }])!;
    const h = PROFILE.get(nazwa)!.wymiary[0]!;
    p = { nazwa, rodzina, h, A: q.A / 100, I: q.Ix / 1e4, W: q.Ix / 1e4 / (h / 20) };
    policzone.set(nazwa, p);
  }
  return p;
}

/** Od najlżejszego. */
export const profileRodziny = (rodzina: RodzinaProfili): Profil[] => profileSerii(rodzina).map((p) => profilZTablic(p.nazwa, rodzina)).sort((a, b) => a.A - b.A);

const jestKrata = ({ prety }: Uklad): boolean => prety.every((q) => q.praca === 'osiowa');

/** Pręty, których żadna grupa nie wymienia, należą do pierwszej. */
export const grupaPreta = ({ grupy }: Pick<ProfilePretow, 'grupy'>, pret: string): number => Math.max(grupy.findIndex((g) => g.prety.includes(pret)), 0);

/**
 * Ten sam układ z profilami w miejsce podanych sztywności. Rama liczy się z samego zginania, tak jak w tabeli „wpływ M”, więc jej pręty się
 * nie wydłużają. Kratownica pracuje tylko na wydłużenie.
 */
export function zProfilami({ zapis: _zapis, ...uklad }: Uklad, p: ProfilePretow): Uklad {
  const krata = jestKrata(uklad);
  return {
    ...uklad, materialy: [],
    // GPa · cm² i GPa · cm⁴ na kN i kNm².
    przekroje: p.grupy.map(({ profil: { nazwa, h, A, I } }, i) => ({ id: String(i + 1), rodzaj: 'sztywnosc', nazwa, h, ...(krata ? { EA: 100 * p.E * A } : { EI: (p.E * I) / 100 }) })),
    prety: uklad.prety.map(({ material: _material, ...q }) => ({ ...q, przekroj: String(grupaPreta(p, q.id) + 1) })),
  };
}

export interface NaprezenieGrupy {
  grupa: number;
  /** Numer pręta i miejsce na nim, m, w którym naprężenie jest największe. */
  pret: number;
  x: number;
  N: number;
  M: number;
  /** |N|/A + |M|/W, MPa. */
  sigma: number;
}

/** Największe naprężenie w każdej grupie. Szuka się go tam, gdzie suma obu składników jest największa, a nie każdy z osobna. */
export function naprezeniaGrup(r: Rachunek, p: ProfilePretow): NaprezenieGrupy[] {
  const wynik = p.grupy.map((_, grupa): NaprezenieGrupy => ({ grupa, pret: -1, x: 0, N: 0, M: 0, sigma: 0 }));
  r.wynik.model.prety.forEach((q, nr) => {
    const naj = wynik[grupaPreta(p, q.dane.id)]!;
    const { A, W } = p.grupy[naj.grupa]!.profil;
    const M = przedzialyPreta(r.wynik, r.stan, nr, 'M');
    przedzialyPreta(r.wynik, r.stan, nr, 'N').forEach((n, j) => {
      const h = n.do - n.od;
      for (const znak of [1, -1]) {
        // kN/cm² i kNcm/cm³, razy 10 daje MPa.
        const brzeg = n.a.map((v, k) => 10 * (v / A + (znak * 100 * M[j]!.a[k]!) / W));
        for (const t of [0, ...miejscaZerowe(pochodna(brzeg), h), h]) {
          const sigma = Math.abs(wartosc(brzeg, t));
          if (naj.pret < 0 || sigma > naj.sigma * (1 + 1e-9)) Object.assign(naj, { pret: nr, x: n.od + t, N: wartosc(n.a, t), M: wartosc(M[j]!.a, t), sigma });
        }
      }
    });
  });
  return wynik;
}

const NAJWIECEJ_PROB = 40;

/**
 * Najlżejsze profile z rodzin, które mają grupy, przy których żadne naprężenie od tych przyczyn nie przekracza dopuszczalnego. W układzie niewyznaczalnym
 * nowy profil zmienia stosunek sztywności, a z nim siły, więc rachunek się powtarza, aż nic się nie zmieni. Profil z własnych tablic zostaje.
 * null = w którejś rodzinie nie ma dość mocnego.
 */
export function dobierzProfile(uklad: Uklad, p: ProfilePretow, przyczyny: readonly Przyczyna[] = ['sily']): ProfilePretow | null {
  let teraz = p;
  for (let proba = 0; proba < NAJWIECEJ_PROB; proba++) {
    const wynik = policzBezOstrzezen(wedlugPrzyczyn(zProfilami(uklad, teraz)));
    if (!wynik.ok) return null;
    const r = odPrzyczyn(wynik, przyczyny);
    const grupy = teraz.grupy.map((g, i): GrupaPretow | null => {
      if (g.profil.rodzina === null) return g;
      const pasuje = profileRodziny(g.profil.rodzina).find((q) => naprezeniaGrup(r, { ...teraz, grupy: teraz.grupy.map((s, k) => (k === i ? { ...s, profil: q } : s)) })[i]!.sigma <= p.sigmaDop);
      // Po kilku próbach profil może już tylko rosnąć, inaczej dwie grupy oddawałyby sobie siły bez końca.
      return pasuje ? { ...g, profil: proba > 5 && pasuje.A < g.profil.A ? g.profil : pasuje } : null;
    });
    if (grupy.includes(null)) return null;
    const nowe = { ...teraz, grupy: grupy as GrupaPretow[] };
    if (nowe.grupy.every((g, i) => g.profil.nazwa === teraz.grupy[i]!.profil.nazwa)) return nowe;
    teraz = nowe;
  }
  return null;
}
