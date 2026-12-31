import { zapiszDxf, zasieg, type ElementRysunku, type Punkt2 } from './dxf.ts';
import { napis, rysunekPozycji, WARSTWY } from './kreski.ts';
import type { Pozycja, SpisStali } from './spis.ts';
import { pismoWSkali, skalaNaA3 } from './skala.ts';
import { tabelaWykazu } from './tabela.ts';

export type RodzajCzesci = 'widok' | 'przekroj';

export interface CzescRysunku {
  readonly id: string;
  readonly nazwa: string;
  readonly rodzaj: RodzajCzesci;
  readonly elementy: readonly ElementRysunku[];
  readonly podziel?: (kartka: RozmiarKartki) => PodzialCzesci | null;
}

export interface RozmiarKartki {
  readonly najwiecejCzesci: number;
  readonly szerokosc: number;
  readonly wysokosc: number;
}

export interface PodzialCzesci {
  readonly czesci: readonly CzescRysunku[];
  readonly plan: (pismo: number) => CzescRysunku;
}

export interface RysunekZbrojenia {
  readonly nazwa: string;
  readonly materialy: string;
  readonly spis: SpisStali;
  readonly uwagi: readonly string[];
  readonly narysuj: (pismo: Readonly<Record<RodzajCzesci, number>>) => readonly CzescRysunku[];
}

export const wyciagnieta = (p: Pozycja, rodzaj: RodzajCzesci, pismo: number): CzescRysunku => ({ id: `pozycja-${p.nr}`, nazwa: `Kształt pozycji ${p.nr}`, rodzaj, elementy: rysunekPozycji(p, pismo) });

function przesuniety(e: ElementRysunku, [dx, dy]: Punkt2): ElementRysunku {
  const o = ([x, y]: Punkt2): Punkt2 => [x + dx, y + dy];

  switch (e.typ) {
    case 'linia': return { ...e, a: o(e.a), b: o(e.b) };
    case 'lamana': return { ...e, punkty: e.punkty.map(o) };
    case 'okrag': return { ...e, srodek: o(e.srodek) };
    case 'tekst': return { ...e, p: o(e.p) };
    default: return e satisfies never;
  }
}

export const skalaDxf = (r: RysunekZbrojenia): number => skalaNaA3((skala) => r.narysuj({ widok: pismoWSkali(skala), przekroj: pismoWSkali(skala) }).map((c) => c.elementy));

const TYTUL = 1.6;

const PRZERWA = 8;

export function kreskiArkusza(r: RysunekZbrojenia, skala = skalaDxf(r)): ElementRysunku[] {
  const pismo = pismoWSkali(skala);
  let x = 0;
  let dol = 0;

  const czesci = r.narysuj({ widok: pismo, przekroj: pismo }).flatMap(({ elementy }) => {
    const { min, max } = zasieg(elementy);
    const o: Punkt2 = [x - min[0], -max[1]];
    x += max[0] - min[0] + PRZERWA * pismo;
    dol = Math.min(dol, min[1] - max[1]);

    return elementy.map((e) => przesuniety(e, o));
  });

  return [
    napis('OPISY', [0, 5 * pismo], r.nazwa, TYTUL * pismo), napis('OPISY', [0, 3 * pismo], `${r.materialy}. Wymiary w mm, napisy na wydruk 1:${skala}.`, pismo), ...czesci,
    ...tabelaWykazu(r.spis, { nazwa: r.nazwa, y: dol - PRZERWA * pismo, pismo, uwagi: r.uwagi }),
  ];
}

export function arkuszDxf(r: RysunekZbrojenia): string {
  const skala = skalaDxf(r);

  return zapiszDxf(kreskiArkusza(r, skala), WARSTWY, skala);
}
