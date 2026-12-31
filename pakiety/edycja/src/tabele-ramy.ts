import type { Tablica } from '@strzemie/silnik';
import {
  ciagiPretow, ramaWKombinacjach, reakcjaWezla, ruchWezla, skrajnaNaPrecie, skrajne, skrajneUgiecie, ugieciePrzesla, wStacjach, zakresReakcji, zakresRuchuWezla,
  type RamaWKombinacjach, type Ruch, type SilaPreta, type Uklad, type ZakresWezla,
} from '@strzemie/uklady';
import { liczba, type Wielkosc } from './format.ts';
import { jestKratownica, jestPlaska, jestZelbetowy, nazwaPreta, nazwaRygla, pret } from './uklad.ts';
import { ugiecieRygla } from './ugiecie-rygla.ts';
import { stanUgiec, strona, Z_KOMBINACJI_UZYTKOWANIA } from './ruchy-ramy.ts';
import type { RamaNaEkranie } from './obwiednia.ts';

export interface KolumnaTabeli {
  naglowek: string;
  jednostka: string;
  format: Wielkosc;
}

export interface WierszTabeli {
  klucz: string;
  rzecz: { co: 'prety' | 'wezly'; id: string };
  nazwa: string;
  miejsce: string;
  wartosci: number[];
}

export const TABELE_KONSTRUKCJI = ['sily', 'reakcje', 'przemieszczenia', 'ugiecia'] as const;

export type IdTabeli = (typeof TABELE_KONSTRUKCJI)[number];

export interface TabelaKonstrukcji {
  id: IdTabeli;
  nazwa: string;
  skad: string;
  pierwsza: string;
  druga: string;
  kolumny: KolumnaTabeli[];
  wiersze: WierszTabeli[];
}

const SILY: Record<SilaPreta, { litera: string; jednostka: string; format: Wielkosc }> = {
  N: { litera: 'N', jednostka: 'kN', format: 'sila' }, V: { litera: 'V', jednostka: 'kN', format: 'sila' }, M: { litera: 'M', jednostka: 'kNm', format: 'moment' },
  T: { litera: 'M skręcający', jednostka: 'kNm', format: 'moment' }, Vbok: { litera: 'V w bok', jednostka: 'kN', format: 'sila' }, Mbok: { litera: 'M w bok', jednostka: 'kNm', format: 'moment' },
};

interface SkladowaWezla {
  co: Ruch;
  znak: 1 | -1;
  naglowek: string;
}

const REAKCJE_PLASKIE: readonly SkladowaWezla[] = [{ co: 'x', znak: 1, naglowek: 'H w prawo' }, { co: 'y', znak: 1, naglowek: 'V w górę' }, { co: 'wokolZ', znak: -1, naglowek: 'M z zegarem' }];

const REAKCJE_3D: readonly SkladowaWezla[] = [
  { co: 'x', znak: 1, naglowek: 'R w prawo' }, { co: 'y', znak: 1, naglowek: 'R w górę' }, { co: 'z', znak: -1, naglowek: 'R w głąb' },
  { co: 'wokolX', znak: 1, naglowek: 'M wokół x' }, { co: 'wokolY', znak: 1, naglowek: 'M wokół y' }, { co: 'wokolZ', znak: 1, naglowek: 'M wokół z' },
];

const RUCHY_PLASKIE: readonly SkladowaWezla[] = [{ co: 'x', znak: 1, naglowek: 'w prawo' }, { co: 'y', znak: -1, naglowek: 'w dół' }, { co: 'wokolZ', znak: -1, naglowek: 'obrót z zegarem' }];

const RUCHY_3D: readonly SkladowaWezla[] = [
  { co: 'x', znak: 1, naglowek: 'w prawo' }, { co: 'y', znak: -1, naglowek: 'w dół' }, { co: 'z', znak: -1, naglowek: 'w głąb' },
  { co: 'wokolX', znak: 1, naglowek: 'obrót wokół x' }, { co: 'wokolY', znak: 1, naglowek: 'obrót wokół y' }, { co: 'wokolZ', znak: 1, naglowek: 'obrót wokół z' },
];

const NAZWA_KOMBINACJI = { sgn: 'z kombinacji obliczeniowych', charakterystyczna: Z_KOMBINACJI_UZYTKOWANIA.charakterystyczna, quasiStala: Z_KOMBINACJI_UZYTKOWANIA.quasiStala } as const;

const zPary = (naglowek: string, jednostka: string, format: Wielkosc, obwiednia: boolean): KolumnaTabeli[] =>
  (obwiednia ? ['min', 'max'] : ['']).map((s) => ({ naglowek: s ? `${naglowek} ${s}` : naglowek, jednostka, format }));

function bezPustychKolumn(t: TabelaKonstrukcji, zawsze: (k: KolumnaTabeli) => boolean): TabelaKonstrukcji {
  const zostaje = t.kolumny.map((k, i) => zawsze(k) || t.wiersze.some((w) => liczba(Math.abs(w.wartosci[i]!), k.format) !== liczba(0, k.format)));

  return { ...t, kolumny: t.kolumny.filter((_, i) => zostaje[i]), wiersze: t.wiersze.map((w) => ({ ...w, wartosci: w.wartosci.filter((_, i) => zostaje[i]) })) };
}

const naMimosrodzie = (u: Uklad): boolean => u.obciazenia.some((o) => (o.rodzaj === 'liniowe' || o.rodzaj === 'sila') && (o.mimosrod ?? 0) !== 0);

const silyKonstrukcji = (u: Uklad): SilaPreta[] => (jestKratownica(u) ? ['N'] : jestPlaska(u) && !naMimosrodzie(u) ? ['N', 'V', 'M'] : ['N', 'V', 'M', 'T', 'Vbok', 'Mbok']);

const PODSTAWOWE: readonly string[] = [SILY.N, SILY.V, SILY.M].map((s) => s.litera);

const jestPodstawowa = ({ naglowek }: KolumnaTabeli): boolean => PODSTAWOWE.includes(naglowek.split(' ')[0]!) && !/bok|skręc/.test(naglowek);

function przedzialW(granice: Float64Array, x: number): number {
  let j = 0;

  while (j < granice.length - 2 && x >= granice[j + 1]! - 1e-9) j++;

  return j;
}

function wierszeStanu(u: Uklad, { policzony, teraz }: RamaNaEkranie, sily: readonly SilaPreta[]): WierszTabeli[] {
  const { granice } = policzony.obciazenia;
  const osiowe = jestKratownica(u);

  return u.prety.flatMap((p, nr): WierszTabeli[] => {
    const g = granice[nr]!;
    const L = g[g.length - 1]!;
    const { min, max } = skrajne(policzony, teraz, nr, 'M');
    const szczyt = Math.abs(min.wartosc) > Math.abs(max.wartosc) ? min.x : max.x;
    const wSrodku = szczyt > 1e-3 * L && szczyt < (1 - 1e-3) * L;
    const miejsca = osiowe ? [{ x: 0, opis: `${p.od} do ${p.do}` }] : [{ x: 0, opis: p.od }, ...(wSrodku ? [{ x: szczyt, opis: 'największy M' }] : []), { x: L, opis: p.do }];
    const wykres = wStacjach(policzony, teraz, nr, Float64Array.from(miejsca, (m) => m.x), Int32Array.from(miejsca, (m) => przedzialW(g, m.x)));
    const { N, V, M, T, bok } = wykres.sily;
    const wartosci: Record<SilaPreta, Tablica> = { N, V, M, T, Vbok: bok.V, Mbok: bok.M };

    return miejsca.map(({ x, opis }, i) => ({ klucz: `${p.id}-${i}`, rzecz: { co: 'prety', id: p.id }, nazwa: nazwaPreta(u, p), miejsce: opis, wartosci: [...(osiowe ? [] : [x]), ...sily.map((s) => wartosci[s][i]! + 0)] }));
  });
}

function wierszeObwiedni(u: Uklad, r: RamaWKombinacjach, { obwiednia }: RamaNaEkranie, sily: readonly SilaPreta[]): WierszTabeli[] {
  const { skrajne: gotowe, stan } = obwiednia!;

  return u.prety.map((p, nr) => ({
    klucz: p.id, rzecz: { co: 'prety', id: p.id }, nazwa: nazwaPreta(u, p), miejsce: `${p.od} do ${p.do}`,
    wartosci: sily.flatMap((s) => {
      const { min, max } = s === 'N' || s === 'V' || s === 'M' ? gotowe[nr]![s] : { min: skrajnaNaPrecie(r, stan, s, nr, -1).wartosc, max: skrajnaNaPrecie(r, stan, s, nr, 1).wartosc };

      return [min, max];
    }),
  }));
}

function tabelaSil(u: Uklad, w: RamaNaEkranie, r: RamaWKombinacjach | null): TabelaKonstrukcji {
  const sily = silyKonstrukcji(u);
  const zObwiedni = r !== null && w.obwiednia !== undefined;
  const osiowe = jestKratownica(u);

  return bezPustychKolumn({
    id: 'sily', nazwa: 'Siły w prętach', skad: w.obwiednia ? NAZWA_KOMBINACJI[w.obwiednia.stan] : '', pierwsza: 'pręt', druga: osiowe || zObwiedni ? 'węzły' : 'miejsce',
    kolumny: [...(osiowe || zObwiedni ? [] : [{ naglowek: 'x', jednostka: 'm', format: 'polozenie' } as const]), ...sily.flatMap((s) => zPary(SILY[s].litera, SILY[s].jednostka, SILY[s].format, zObwiedni))],
    wiersze: zObwiedni ? wierszeObwiedni(u, r, w, sily) : wierszeStanu(u, w, sily),
  }, (k) => k.format === 'polozenie' || jestPodstawowa(k));
}

const zeZnakiem = ({ min, max }: ZakresWezla, znak: 1 | -1): number[] => (znak === 1 ? [min, max] : [-max + 0, -min + 0]);

function tabelaReakcji(u: Uklad, w: RamaNaEkranie, r: RamaWKombinacjach | null): TabelaKonstrukcji {
  const skladowe = jestPlaska(u) ? REAKCJE_PLASKIE : REAKCJE_3D;
  const { obwiednia } = w;

  return bezPustychKolumn({
    id: 'reakcje', nazwa: 'Reakcje podpór', skad: obwiednia ? NAZWA_KOMBINACJI[obwiednia.stan] : '', pierwsza: 'węzeł', druga: '',
    kolumny: skladowe.flatMap(({ co, naglowek }) => (co.startsWith('wokol') ? zPary(naglowek, 'kNm', 'moment', obwiednia !== undefined) : zPary(naglowek, 'kN', 'sila', obwiednia !== undefined))),
    wiersze: u.wezly.flatMap(({ id, podpora }): WierszTabeli[] => {
      if (!podpora) return [];
      const { sila: [x, y, z], moment: [wokolX, wokolY, wokolZ] } = reakcjaWezla(w.teraz, w.policzony.model.numerWezla.get(id)!);
      const teraz: Record<Ruch, number> = { x, y, z, wokolX, wokolY, wokolZ };

      return [{ klucz: id, rzecz: { co: 'wezly', id }, nazwa: id, miejsce: '', wartosci: skladowe.flatMap(({ co, znak }) => (obwiednia && r ? zeZnakiem(zakresReakcji(r, obwiednia.stan, id, co), znak) : [znak * teraz[co] + 0])) }];
    }),
  }, () => false);
}

function tabelaRuchow(u: Uklad, w: RamaNaEkranie, r: RamaWKombinacjach | null): TabelaKonstrukcji {
  const skladowe = jestPlaska(u) ? RUCHY_PLASKIE : RUCHY_3D;
  const stan = stanUgiec(w);

  return bezPustychKolumn({
    id: 'przemieszczenia', nazwa: 'Przemieszczenia węzłów', skad: stan ? Z_KOMBINACJI_UZYTKOWANIA[stan] : '', pierwsza: 'węzeł', druga: '',
    kolumny: skladowe.flatMap(({ co, naglowek }) => (co.startsWith('wokol') ? zPary(naglowek, 'mrad', 'obrot', stan !== null) : zPary(naglowek, 'mm', 'ugiecie', stan !== null))),
    wiersze: u.wezly.map(({ id }) => {
      const { przesuniecie: [x, y, z], obrot: [wokolX, wokolY, wokolZ] } = ruchWezla(w.teraz, w.policzony.model.numerWezla.get(id)!);
      const teraz: Record<Ruch, number> = { x, y, z, wokolX, wokolY, wokolZ };

      return { klucz: id, rzecz: { co: 'wezly', id }, nazwa: id, miejsce: '', wartosci: skladowe.flatMap(({ co, znak }) => (stan && r ? zeZnakiem(zakresRuchuWezla(r, stan, id, co), znak) : [znak * teraz[co] + 0])) };
    }),
  }, () => false);
}

function tabelaUgiec(u: Uklad, w: RamaNaEkranie, r: RamaWKombinacjach | null): TabelaKonstrukcji {
  const stan = stanUgiec(w);
  const przesla = [...new Set(ciagiPretow(u).values())].map(([pierwszy]) => pierwszy!);
  const zRysami = przesla.some((id) => ugiecieRygla(u, id) !== null);
  const bezRys = stan ? Z_KOMBINACJI_UZYTKOWANIA[stan] : '';

  return {
    id: 'ugiecia', nazwa: 'Ugięcia przęseł', skad: zRysami ? `rygle żelbetowe po latach, z rysami i pełzaniem${bezRys ? `, reszta ${bezRys}` : ''}` : bezRys, pierwsza: 'pręt', druga: 'dokąd',
    kolumny: [{ naglowek: 'x', jednostka: 'm', format: 'polozenie' }, { naglowek: 'ugięcie', jednostka: 'mm', format: 'ugiecie' }],
    wiersze: przesla.map((id) => {
      const rygla = ugiecieRygla(u, id);

      if (rygla) return { klucz: id, rzecz: { co: 'prety', id }, nazwa: nazwaRygla(u, pret(u, id)), miejsce: rygla.wGore ? 'w górę, po latach' : 'w dół, po latach', wartosci: [rygla.xM, rygla.mm] };

      const { pret: gdzie, xM, mm, kierunek } = stan && r ? skrajneUgiecie(r, stan, id) : ugieciePrzesla(w.policzony, w.teraz, id);

      return { klucz: id, rzecz: { co: 'prety', id: gdzie }, nazwa: nazwaRygla(u, pret(u, id)), miejsce: `${strona(kierunek)}${jestZelbetowy(u, pret(u, id)) ? ', bez rys' : ''}`, wartosci: [xM, mm] };
    }),
  };
}

export function tabeleKonstrukcji(u: Uklad, w: RamaNaEkranie, zUgieciami = true): TabelaKonstrukcji[] {
  const r = w.obwiednia ? ramaWKombinacjach(u) : null;
  const wKombinacjach = r?.ok ? r : null;

  return [tabelaSil(u, w, wKombinacjach), tabelaReakcji(u, w, wKombinacjach), tabelaRuchow(u, w, wKombinacjach), ...(jestKratownica(u) || !zUgieciami ? [] : [tabelaUgiec(u, w, wKombinacjach)])].filter((t) => t.kolumny.length > 0);
}
