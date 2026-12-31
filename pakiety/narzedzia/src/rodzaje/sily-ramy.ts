import { dlugosc, jestKratownica, pret, rola } from '@strzemie/edycja/uklad';
import {
  miejscePreta, ostrzezenia, policzKonstrukcje, przedzialyPreta, ramaWKombinacjach, skrajnaNaPrecie, skrajnaWMiejscu, skrajne, stanTeraz, wartosc, type Policzony, type SilaPreta, type Uklad,
} from '@strzemie/uklady';
import { BladNarzedzia } from '../typ.ts';
import { liczba, zaokraglij, wTekscie, zdania, type Liczba } from '../wspolne.ts';
import { idy, zdanie, zUwag } from '../zdanie.ts';

export interface PoliczonyUklad {
  readonly w: Policzony;
  readonly ostrzezenia: string[];
}

export function policzonyUklad(u: Uklad): PoliczonyUklad {
  const w = policzKonstrukcje(u);

  if (!w.ok) throw new BladNarzedzia(zUwag(w.uwagi));

  return { w, ostrzezenia: zdania(ostrzezenia(w)) };
}

const SILY_PRETA = [['M', 'M', 'kNm'], ['Mbok', 'M w bok', 'kNm'], ['V', 'V', 'kN'], ['Vbok', 'V w bok', 'kN'], ['N', 'N', 'kN'], ['T', 'M skręcający', 'kNm']] as const satisfies readonly (readonly [SilaPreta, string, string])[];

const ZAWSZE: ReadonlySet<SilaPreta> = new Set<SilaPreta>(['M', 'V', 'N']);

const SZUM = 1e-6;

export const BEZ_WSPOLCZYNNIKOW = 'obciążenia bez współczynników';

const Z_OBWIEDNI = 'obwiednia obliczeniowa (SGN)';

type Strona = 1 | -1;

interface SilyRamy {
  readonly zrodlo: string;
  skrajna(nr: number, sila: SilaPreta, strona: Strona): { x: number; wartosc: number };
  wMiejscu(nr: number, sila: SilaPreta, x: number): readonly { ktora: string; wartosc: number }[];
}

const KTORA = { [-1]: 'najmniejsze', 1: 'największe' } as const;

function silyRamy(u: Uklad, w: Policzony): SilyRamy {
  const r = u.obwiednia ? ramaWKombinacjach(u) : null;

  if (r?.ok) return { zrodlo: Z_OBWIEDNI, skrajna: (nr, sila, strona) => skrajnaNaPrecie(r, 'sgn', sila, nr, strona), wMiejscu: (nr, sila, x) => ([-1, 1] as const).map((strona) => ({ ktora: ` ${KTORA[strona]}`, wartosc: skrajnaWMiejscu(r, 'sgn', sila, miejscePreta(r, nr, x), strona).wartosc })) };
  const teraz = stanTeraz(w);

  return { zrodlo: BEZ_WSPOLCZYNNIKOW, skrajna: (nr, sila, strona) => skrajne(w, teraz, nr, sila)[strona === 1 ? 'max' : 'min'], wMiejscu: (nr, sila, x) => {
    const p = przedzialyPreta(w, teraz, nr, sila).find((q) => x <= q.do + 1e-9)!;

    return [{ ktora: '', wartosc: wartosc(p.a, x - p.od) }];
  } };
}

const dziala = (s: SilyRamy, nr: number, sila: SilaPreta): boolean => ([-1, 1] as const).some((strona) => Math.abs(s.skrajna(nr, sila, strona).wartosc) > SZUM);

function silyPreta(u: Uklad, s: SilyRamy, id: string, x?: number): Liczba[] {
  const nr = u.prety.findIndex((p) => p.id === id);

  return SILY_PRETA.flatMap(([sila, co, j]) => {
    if (!ZAWSZE.has(sila) && !dziala(s, nr, sila)) return [];

    if (x !== undefined) return s.wMiejscu(nr, sila, x).map((q) => liczba(`${co}${q.ktora} w ${id}, x = ${wTekscie(x)} m`, q.wartosc, j, s.zrodlo));

    return ([-1, 1] as const).map((strona) => {
      const q = s.skrajna(nr, sila, strona);

      return liczba(`${co} ${KTORA[strona]} w ${id}, x = ${wTekscie(q.x)} m`, q.wartosc, j, s.zrodlo);
    });
  });
}

const NAJWIECEJ_PRETOW_W_STANIE = 12;

const NAJWIECEJ_PRETOW_NARAZ = 20;

export function silyWPretach(u: Uklad, id: string | null, x?: number): Liczba[] {
  const { w } = policzonyUklad(u);

  if (id === null && x !== undefined) throw new BladNarzedzia(zdanie`Miejsce x podaje się razem z polem element, czyli prętem.`);

  if (id !== null && x !== undefined && x > dlugosc(u, pret(u, id))) throw new BladNarzedzia(zdanie`Pręt ${idy([id])} ma ${zaokraglij(dlugosc(u, pret(u, id)))} m, a x = ${x} m leży poza nim.`);
  const s = silyRamy(u, w);

  return (id === null ? u.prety.slice(0, NAJWIECEJ_PRETOW_NARAZ).map((p) => p.id) : [id]).flatMap((q) => silyPreta(u, s, q, x));
}

const najwieksza = (lista: readonly Liczba[]): Liczba => lista.reduce((a, b) => (Math.abs(b.wartosc) > Math.abs(a.wartosc) ? b : a));

export function najwiekszeWPretach(u: Uklad): Liczba[] {
  const w = policzKonstrukcje(u);

  if (!w.ok) return [];
  const s = silyRamy(u, w);
  const glowna = jestKratownica(u) ? 'N ' : 'M ';

  const naPretach = u.prety.map((p) => {
    const lista = silyPreta(u, s, p.id);

    return { glowna: najwieksza(lista.filter((l) => l.co.startsWith(glowna))), ...(rola(u, p) === 'slup' && glowna === 'M ' && { osiowa: najwieksza(lista.filter((l) => l.co.startsWith('N '))) }) };
  }).toSorted((a, b) => Math.abs(b.glowna.wartosc) - Math.abs(a.glowna.wartosc)).slice(0, NAJWIECEJ_PRETOW_W_STANIE);

  return [...naPretach.map((q) => q.glowna), ...naPretach.flatMap((q) => (q.osiowa ? [q.osiowa] : []))];
}
