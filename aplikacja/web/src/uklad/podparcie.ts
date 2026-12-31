import type { Uklad, Wezel } from '@strzemie/uklady';
import type { IdRodzajuPodpory } from '@strzemie/silnik';
import { dodajPret, jestKratownica, konce, uporzadkuj, wWezle } from '@strzemie/edycja/uklad';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { wynikRamy } from './wynik.ts';

const NA_TYM_SAMYM_POZIOMIE_M = 1e-3;

export const WYSOKOSC_SLUPA_M = 3;

const wTymSamym = (a: number, b: number): boolean => Math.abs(a - b) < NA_TYM_SAMYM_POZIOMIE_M;

const stoi = (u: Uklad): boolean => {
  const { stan } = wynikRamy(u);

  return stan === 'bezObciazen' || stan === 'gotowe';
};

function skrajne(wezly: readonly Wezel[]): Wezel[] {
  const poKolei = wezly.toSorted((a, b) => a.x - b.x || b.z - a.z);

  return poKolei.length > 1 ? [poKolei[0]!, poKolei.at(-1)!] : poKolei;
}

const jestPlaskaZGory = (u: Uklad): boolean => u.wezly.every((w) => wTymSamym(w.y, u.wezly[0]!.y));

const naJednejProstej = ({ wezly }: Uklad): boolean => {
  const [a, b] = skrajne(wezly);

  return !a || !b || wezly.every((w) => Math.abs((b.x - a.x) * (w.z - a.z) - (b.z - a.z) * (w.x - a.x)) < NA_TYM_SAMYM_POZIOMIE_M * Math.hypot(b.x - a.x, b.z - a.z));
};

function stopySlupow(u: Uklad): Wezel[] {
  return u.wezly.filter((w) => {
    const drugie = wWezle(u, w.id).map((p) => konce(u, p).find((q) => q.id !== w.id)!.y - w.y);

    return drugie.some((dy) => dy > NA_TYM_SAMYM_POZIOMIE_M) && drugie.every((dy) => dy > -NA_TYM_SAMYM_POZIOMIE_M);
  });
}

type Podparcie = readonly (readonly [Wezel, IdRodzajuPodpory])[];

const wszystkie = (wezly: readonly Wezel[], rodzaj: IdRodzajuPodpory): Podparcie => wezly.map((w) => [w, rodzaj] as const);

const jakBelke = (wezly: readonly Wezel[]): Podparcie => wezly.map((w, i) => [w, i === 0 ? 'przegubowaNieprzesuwna' : 'przegubowaPrzesuwna'] as const);

function mozliwosci(u: Uklad): Podparcie[] {
  if (jestPlaskaZGory(u)) {
    const [wolneKonce, konceCiagu] = [u.wezly.filter((w) => wWezle(u, w.id).length === 1), skrajne(u.wezly)];

    return naJednejProstej(u) ? [jakBelke(konceCiagu)] : [wszystkie(wolneKonce, 'przegubowaNieprzesuwna'), wszystkie(u.wezly, 'przegubowaNieprzesuwna')];
  }

  const stopy = stopySlupow(u);

  if (jestKratownica(u)) {
    const dol = Math.min(...u.wezly.map((w) => w.y));

    return [jakBelke(skrajne(u.wezly.filter((w) => wTymSamym(w.y, dol)))), wszystkie(stopy, 'przegubowaNieprzesuwna')];
  }

  return [wszystkie(stopy, 'przegubowaNieprzesuwna'), wszystkie(stopy, 'utwierdzenie')];
}

export function podeprzyjNaDole(u: Uklad): Uklad | null {
  if (u.prety.length === 0) return null;

  for (const podparcie of mozliwosci(u)) {
    const po = podparcie.reduce((s, [w, rodzaj]) => ustawPodpore(s, new Set([w.id]), { rodzaj, kat: 0, wBok: false }), u);

    if (podparcie.length > 0 && stoi(po)) return po;
  }

  return null;
}

export interface NaSlupach {
  wysokosc: number;
  postaw: () => Uklad | null;
}

export function naSlupach(u: Uklad): NaSlupach | null {
  if (u.prety.length === 0 || jestKratownica(u) || !jestPlaskaZGory(u)) return null;

  const poziom = u.wezly[0]!.y;
  const wPowietrzu = poziom > NA_TYM_SAMYM_POZIOMIE_M;
  const wysokosc = wPowietrzu ? poziom : WYSOKOSC_SLUPA_M;

  const postaw = (): Uklad | null => {
    const strop = wPowietrzu ? u : uporzadkuj({ ...u, wezly: u.wezly.map((w) => ({ ...w, y: w.y + wysokosc })) });

    return podeprzyjNaDole(strop.wezly.reduce((s, w) => dodajPret(s, { ...w, y: w.y - wysokosc }, w).u, strop));
  };

  return { wysokosc, postaw };
}
