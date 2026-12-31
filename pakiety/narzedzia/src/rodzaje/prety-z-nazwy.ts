import { jestTekstem, type Json } from '@strzemie/edycja/json';
import { oznaczeniaPretow, pretyPoNazwie, wezelPoNazwie } from '@strzemie/edycja/nazwy';
import { dlugosc, dlugoscCiagu, oznaczenieCiagu } from '@strzemie/edycja/uklad';
import type { Niepusta } from '@strzemie/silnik/krotki';
import type { Pret, Uklad, Wezel } from '@strzemie/uklady';
import { krotko } from '../slowami.ts';
import { BladNarzedzia } from '../typ.ts';
import { zaokraglij } from '../wspolne.ts';
import { cudze, idy, zdanie } from '../zdanie.ts';

const TEN_SAM_PUNKT_M = 1e-9;

export function wezelZ(u: Uklad, nazwa: Json): Wezel {
  const w = jestTekstem(nazwa) ? wezelPoNazwie(u, nazwa) : undefined;

  if (!w) throw new BladNarzedzia(zdanie`Nie ma węzła ${cudze(krotko(nazwa))}. Są: ${idy(u.wezly.map((q) => q.id))}.`);

  return w;
}

export function pretyZNazwy(u: Uklad, nazwa: Json): Niepusta<Pret> {
  const [pierwszy, ...reszta] = jestTekstem(nazwa) ? pretyPoNazwie(u, nazwa) : [];

  if (!pierwszy) throw new BladNarzedzia(zdanie`Nie ma pręta ${cudze(krotko(nazwa))}. Są: ${idy(oznaczeniaPretow(u))}.`);

  return [pierwszy, ...reszta];
}

export interface PunktPreta {
  readonly pret: Pret;
  readonly x: number;
}

export function punktNaPretach(u: Uklad, prety: Niepusta<Pret>, x: number): PunktPreta {
  const L = dlugoscCiagu(u, prety.map((p) => p.id));
  const [pierwszy, ...reszta] = prety;

  if (x < 0 || x > L) throw new BladNarzedzia(zdanie`Pręt ${idy([reszta.length === 0 ? pierwszy.id : oznaczenieCiagu(u, pierwszy)])} ma ${zaokraglij(L)} m, więc x = ${x} m leży poza nim.`);
  let punkt: PunktPreta = { pret: pierwszy, x };

  for (const dalszy of reszta) {
    const koniec = dlugosc(u, punkt.pret);

    if (punkt.x <= koniec + TEN_SAM_PUNKT_M) break;
    punkt = { pret: dalszy, x: punkt.x - koniec };
  }

  return punkt;
}
