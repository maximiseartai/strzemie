import { miejscaStrzemion, type Model } from '@strzemie/silnik';
import { osieStrzemienia, type PunktOsi } from './zbrojenie.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export interface PretWZmianie {
  grupa: number;
  numer: number;
  odM: number;
  doM: number;
  promienM: number;
  y: number;
  z: number;
  dokad: { y: number; z: number } | null;
}

export interface StrzemieWZmianie {
  strefa: number;
  x: number;
  dokad: number | null;
}

export interface TypStrzemionWZmianie {
  klucz: string;
  srednica: number;
  osie: PunktOsi[][];
  strzemiona: StrzemieWZmianie[];
}

export interface ZmianaZbrojenia {
  prety: PretWZmianie[];
  typy: TypStrzemionWZmianie[];
}

const TO_SAMO_MIEJSCE = 1e-6;

export function dokadKazdy(stare: readonly number[], nowe: readonly number[]): (number | null)[] {
  const wynik: (number | null)[] = stare.map(() => null);
  let pierwszyWolny = 0;

  for (const [i, miejsce] of nowe.slice(0, stare.length).entries()) {
    const ostatniMozliwy = stare.length - Math.min(nowe.length, stare.length) + i;
    let najblizszy = pierwszyWolny;

    for (let k = pierwszyWolny + 1; k <= ostatniMozliwy; k++) {
      if (Math.abs(wymagane(stare[k], 'stary pręt') - miejsce) < Math.abs(wymagane(stare[najblizszy], 'stary pręt') - miejsce) - TO_SAMO_MIEJSCE) najblizszy = k;
    }

    wynik[najblizszy] = i;
    pierwszyWolny = najblizszy + 1;
  }

  return wynik;
}

export function zmianaZbrojenia(przed: Model, po: Model): ZmianaZbrojenia {
  const nowaGrupa = new Map(po.projekt.zbrojenie.prety.map((g, i) => [g.id, wymagane(po.prety[i], 'pręt')]));
  const nowaStrefa = new Map(miejscaStrzemion(po).map((m) => [wymagane(po.projekt.zbrojenie.strzemiona[m.indeksStrefy], 'strefa strzemion').id, m.x]));
  const typy = new Map<string, TypStrzemionWZmianie>();
  let numer = 0;

  const prety = przed.projekt.zbrojenie.prety.flatMap((g, grupa) => {
    const stare = wymagane(przed.prety[grupa], 'pręt');
    const nowe = nowaGrupa.get(g.id) ?? [];
    const dokad = dokadKazdy(stare.map((q) => q.z), nowe.map((q) => q.z));

    return stare.map((q, i): PretWZmianie => {
      const cel = dokad[i] == null ? null : nowe[dokad[i]];

      return { grupa, numer: numer++, odM: g.odX, doM: g.doX, promienM: q.srednica / 2000, y: q.y / 1000, z: q.z / 1000, dokad: cel ? { y: cel.y / 1000, z: cel.z / 1000 } : null };
    });
  });

  for (const { srednica, ramiona, indeksStrefy, x } of miejscaStrzemion(przed)) {
    const klucz = `${srednica}/${ramiona}`;
    const typ = typy.get(klucz) ?? { klucz, srednica, osie: osieStrzemienia(przed, srednica, ramiona), strzemiona: [] };
    const nowe = nowaStrefa.get(wymagane(przed.projekt.zbrojenie.strzemiona[indeksStrefy], 'strefa strzemion').id) ?? [];
    const dokad = dokadKazdy(x, nowe);

    typy.set(klucz, typ);
    typ.strzemiona.push(...x.map((v, i) => ({ strefa: indeksStrefy, x: v, dokad: dokad[i] == null ? null : wymagane(nowe[dokad[i]], 'nowy pręt') })));
  }

  return { prety, typy: [...typy.values()] };
}

const WIDOCZNE_PRZESUNIECIE_M = 0.005;

export const zmieniaMiejsce = ({ y, dokad }: PretWZmianie): boolean => dokad === null || Math.abs(dokad.y - y) > WIDOCZNE_PRZESUNIECIE_M;

const przytnij = (v: number): number => Math.min(Math.max(v, 0), 1);

const lagodnie = (u: number): number => u * u * (3 - 2 * u);

export const falaOdLewej = (postep: number, udzialDlugosci: number): number => przytnij(2 * postep - udzialDlugosci);

const ZNIKA_OD = 0.6;

export interface Wypadanie {
  wDol: number;
  rozmiar: number;
}

export const wypadanie = (postep: number): Wypadanie => ({ wDol: postep ** 2, rozmiar: 1 - lagodnie(przytnij((postep - ZNIKA_OD) / (1 - ZNIKA_OD))) });

export const przesuniete = (z: number, dokad: number, postep: number): number => z + (dokad - z) * lagodnie(przytnij(postep));
