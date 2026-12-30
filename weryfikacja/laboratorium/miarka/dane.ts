/** Belki do miarki: badania.json z poprawkami, laboratorium każdej belki i podział laboratoriów na części. */
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { wczytajBadania, type Badanie } from '../belki.ts';

export const GRUPY = {
  zginanie: 'Zginanie',
  scinanieBezStrzemion: 'Ścinanie bez strzemion',
  scinanieZeStrzemionami: 'Ścinanie ze strzemionami',
  skrecanie: 'Skręcanie, przekroje pełne',
  skrecanieSkrzynki: 'Skręcanie, skrzynki',
  skrecanieZlozone: 'Skręcanie ze ścinaniem i zginaniem',
} as const;
export type IdGrupy = keyof typeof GRUPY;
export const ID_GRUP = Object.keys(GRUPY) as IdGrupy[];
export const LICZBA_CZESCI = 5;

export interface Belka {
  badanie: Badanie;
  grupa: IdGrupy;
  laboratorium: string;
  /** Od 1 do 5. Całe laboratorium leży w jednej części. */
  czesc: number;
  /** Źródło nie opisuje strzemion przy podporze, więc porównujemy samo zginanie. */
  samoZginanie: boolean;
}

const zPoprawki = z.object({
  poprawki: z.array(z.object({
    rodzaj: z.enum(['strefaScinaniaNieznana', 'doPorownania']), belki: z.array(z.string()), powod: z.string(), dowod: z.string(), zrodlo: z.string(),
  })),
});

export const plikDanych = (nazwa: string): URL => new URL(`../../../research/dane/${nazwa}`, import.meta.url);

function grupaBelki(b: Badanie): IdGrupy {
  switch (b.grupa) {
    case 'zginanie': return 'zginanie';
    case 'scinanie_bez_strzemion': return 'scinanieBezStrzemion';
    case 'scinanie_ze_strzemionami': return 'scinanieZeStrzemionami';
    case 'skrecanie': return b.sciana_t === null ? 'skrecanie' : 'skrecanieSkrzynki';
    case 'skrecanie_ze_scinaniem_i_zginaniem': return 'skrecanieZlozone';
    default: return b.grupa satisfies never;
  }
}

const nazwisko = (autor: string): string => autor.split(/[\s,;&(]/)[0]!.toLowerCase();

/** Pierwsze nazwisko łączy to samo laboratorium z różnych zbiorów. Gdy choć jedna belka źródła ma autora, mają go wszystkie. */
function laboratoria(badania: readonly Badanie[]): Map<Badanie, string> {
  const autorSerii = new Map<string, string>();
  for (const b of badania) if (b.autor_badania) autorSerii.set(b.zbior + b.seria, nazwisko(b.autor_badania));
  return new Map(badania.map((b) => [b, autorSerii.get(b.zbior + b.seria) ?? b.seria.toLowerCase()]));
}

/** Największe laboratoria rozdzielamy pierwsze, zawsze do najmniejszej części. */
function podziel(liczby: ReadonlyMap<string, number>): Map<string, number> {
  const ile = Array.from({ length: LICZBA_CZESCI }, () => 0);
  const kolejno = [...liczby].sort(([a, n], [b, m]) => m - n || (a < b ? -1 : 1));
  return new Map(kolejno.map(([laboratorium, n]) => {
    const czesc = ile.indexOf(Math.min(...ile));
    ile[czesc]! += n;
    return [laboratorium, czesc + 1];
  }));
}

export function przygotujBelki(badania: readonly Badanie[], samoZginanie: ReadonlySet<string>): Belka[] {
  const lab = laboratoria(badania);
  const wGrupach = Map.groupBy(badania, grupaBelki);
  return ID_GRUP.flatMap((grupa) => {
    const swoje = wGrupach.get(grupa) ?? [];
    const liczby = new Map([...Map.groupBy(swoje, (b) => lab.get(b)!)].map(([k, v]) => [k, v.length]));
    const czesci = podziel(liczby);
    return swoje.map((badanie): Belka => {
      const laboratorium = lab.get(badanie)!;
      return { badanie, grupa, laboratorium, czesc: czesci.get(laboratorium)!, samoZginanie: samoZginanie.has(badanie.id) };
    });
  });
}

export function wczytajBelki(): { belki: Belka[]; pominiete: Map<IdGrupy, number>; poprawek: number } {
  const { poprawki } = zPoprawki.parse(JSON.parse(readFileSync(plikDanych('poprawki-badan.json'), 'utf8')));
  const zbior = (rodzaj: (typeof poprawki)[number]['rodzaj']) => new Set(poprawki.filter((p) => p.rodzaj === rodzaj).flatMap((p) => p.belki));
  const doPorownania = zbior('doPorownania');
  const wszystkie = wczytajBadania().belki;
  const nadaje = (b: Badanie) => b.w_statystyce || doPorownania.has(b.id);
  const pominiete = new Map(ID_GRUP.map((g) => [g, wszystkie.filter((b) => grupaBelki(b) === g && !nadaje(b)).length]));
  return { belki: przygotujBelki(wszystkie.filter(nadaje), zbior('strefaScinaniaNieznana')), pominiete, poprawek: poprawki.length };
}
