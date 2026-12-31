import type { Rachunek } from '@strzemie/uklady';
import { stanSil, type Drgania } from './drgania.ts';
import { wPunkcie } from './praca.ts';
import { grupaPreta, naprezeniaGrup, type NaprezenieGrupy, type ProfilePretow } from './profile.ts';

export const WSPOLCZYNNIKI_DRGAN = {
  statyczny: 1.2,
  dynamiczny: 5,
  zrodlo: 'wykład z dynamiki budowli, strona 14',
  url: 'https://przemyslaw.litewka.pracownik.put.poznan.pl/dynamika2.pdf',
};

export interface PrzekrojDrgan extends NaprezenieGrupy {
  statyczneM: number;
  dynamiczneM: number;
}

const BEZ_PROFILU: ProfilePretow = { E: 1, sigmaDop: Infinity, grupy: [{ profil: { nazwa: '', rodzina: null, h: 1, A: Infinity, I: 1, W: 1 }, prety: [] }] };

function naPodzielonychPretach({ podstawowy, zPreta }: Drgania, profile: ProfilePretow): ProfilePretow {
  const { prety } = podstawowy.model;

  return {
    ...profile,
    grupy: profile.grupy.map((grupa, i) => ({ ...grupa, prety: prety.flatMap((p) => (grupaPreta(profile, zPreta[p.nr]!) === i ? [p.dane.id] : [])) })),
  };
}

function gorszy(a: NaprezenieGrupy, b: NaprezenieGrupy): NaprezenieGrupy {
  return b.sigma > a.sigma * (1 + 1e-9) ? b : a;
}

export function najgorszePrzekroje(d: Drgania, silyDynamiczneKN: readonly number[], profile: ProfilePretow | null): PrzekrojDrgan[] {
  const grupy = profile ? naPodzielonychPretach(d, profile) : BEZ_PROFILU;
  const { statyczny, dynamiczny } = WSPOLCZYNNIKI_DRGAN;
  const wChwili = (zwrot: 1 | -1): Rachunek => stanSil(d, silyDynamiczneKN.map((F) => zwrot * dynamiczny * F), statyczny);
  const [wPrawo, wLewo] = [naprezeniaGrup(wChwili(1), grupy), naprezeniaGrup(wChwili(-1), grupy)];
  const [ciezar, dynamicznie] = [stanSil(d, [], 1), stanSil(d, silyDynamiczneKN)];

  return wPrawo.flatMap((naj, i) => {
    const przekroj = gorszy(naj, wLewo[i]!);

    if (przekroj.pret < 0) return [];

    return [{ ...przekroj, statyczneM: wPunkcie(ciezar, przekroj.pret, 'M', przekroj.x), dynamiczneM: wPunkcie(dynamicznie, przekroj.pret, 'M', przekroj.x) }];
  });
}
