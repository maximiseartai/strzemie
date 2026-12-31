import type { Wezel } from '@strzemie/wymiana';

const LICZBA = /(?<![\p{L}\d_^{},.])[\u2212-]?\d+(?:\u202f\d{3})*(?:(?:,|\{,\})\d+)?(?![\p{L}\d])/gu;

const MACIERZ = /\\begin\{bmatrix\}(.*?)\\end\{bmatrix\}/gsu;

const PRZEDZIAL_X = /x \\le (?<koniec>\d+(?:\{,\}\d+)?)/u;

const WYRAZ_WIELOMIANU = /(?<liczba>\d+(?:\{,\}\d+)?)\\,x(?:\^(?<potega>\d))?/gu;

const NAGLOWEK = 'th';

const BLISKO_ZERA = '\\approx 0';

export interface Zestawienie {
  readonly gdzie: string;
  readonly liczby: readonly number[];
}

const dzieci = (w: Wezel): Wezel[] => Array.from(w.childNodes);

const potomkowie = (w: Wezel): Wezel[] => [w, ...dzieci(w).flatMap(potomkowie)];

const znacznik = (w: Wezel): string => w.nodeName.toLowerCase();

const NIE_DO_CZYTANIA = new Set(['annotation', 'math']);

function tekst(w: Wezel): string {
  if (NIE_DO_CZYTANIA.has(znacznik(w)) || w.getAttribute?.('aria-hidden') === 'true') return '';

  return znacznik(w) === '#text' ? w.textContent ?? '' : dzieci(w).map(tekst).join(' ');
}

const wartosc = (zapis: string): number => Number(zapis.replaceAll('\u202f', '').replace('{,}', '.').replace(',', '.').replace('\u2212', '-'));

export const liczbyZTekstu = (t: string): number[] => [...t.matchAll(LICZBA)].map(([q]) => wartosc(q));

const jednaLiczba = (pole: Wezel | undefined): number[] => {
  if (!pole || znacznik(pole) === NAGLOWEK) return [];

  const liczby = liczbyZTekstu(tekst(pole));

  return liczby.length === 1 ? liczby : [];
};

function kolumny(tabela: Wezel): Zestawienie[] {
  const [naglowek = [], ...wiersze] = potomkowie(tabela).filter((w) => znacznik(w) === 'tr').map((w) => dzieci(w).filter((k) => ['td', NAGLOWEK].includes(znacznik(k))));

  return naglowek.map((pole, k) => ({ gdzie: `kolumna ${tekst(pole).trim()}`, liczby: wiersze.flatMap((wiersz) => jednaLiczba(wiersz[k])) }));
}

function wielomian(zapis: string): Zestawienie[] {
  const koniec = PRZEDZIAL_X.exec(zapis)?.groups?.['koniec'];

  if (koniec === undefined) return [];

  return [{ gdzie: `wielomian ${zapis}`, liczby: [...zapis.matchAll(WYRAZ_WIELOMIANU)].map(({ groups }) => wartosc(groups?.['liczba'] ?? '') * wartosc(koniec) ** Number(groups?.['potega'] ?? 1)) }];
}

function wzory(w: Wezel): Zestawienie[] {
  const zapis = w.textContent ?? '';

  return zapis.includes(BLISKO_ZERA) ? [] : [
    ...[...zapis.matchAll(MACIERZ)].map(([, wnetrze = '']) => ({ gdzie: `macierz ${wnetrze}`, liczby: liczbyZTekstu(wnetrze) })),
    ...wielomian(zapis),
    { gdzie: `wzór ${zapis}`, liczby: [UDAWANE_ZERO / POMIJALNE, ...liczbyZTekstu(zapis).filter((v) => Math.abs(v) < UDAWANE_ZERO)] },
  ];
}

export const zestawienia = (korzen: Wezel): Zestawienie[] => potomkowie(korzen).flatMap((w): Zestawienie[] => {
  switch (znacznik(w)) {
    case 'table': return kolumny(w);
    case 'svg': return [{ gdzie: `rysunek ${w.getAttribute?.('aria-label') ?? ''}`, liczby: liczbyZTekstu(tekst(w)) }];
    case 'annotation': return wzory(w);
    default: return [];
  }
});

const POMIJALNE = 1e-6;

const UDAWANE_ZERO = 1e-7;

const WIDOCZNE = 1e-3;

export function resztki({ liczby }: Zestawienie): number[] {
  const najwieksza = Math.max(0, ...liczby.map(Math.abs));

  return liczby.filter((v) => v !== 0 && Math.abs(v) < Math.min(WIDOCZNE, POMIJALNE * najwieksza));
}
