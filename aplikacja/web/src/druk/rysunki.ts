import type { Wezel } from '@strzemie/wymiana';

export interface Znaleziony<E> {
  readonly svg: E;
  readonly os: E | null;
  readonly pozycja: string;
  readonly nazwa: string;
  readonly naglowek: string | null;
}

const nazwaElementu = (w: Wezel): string => w.nodeName.toLowerCase();

const cecha = (w: Wezel, co: string): string | null => w.getAttribute?.(co) ?? null;

const dzieci = <E extends Wezel>(w: E): E[] => Array.from(w.childNodes) as E[];

export const jestOsia = (w: Wezel): boolean => nazwaElementu(w) === 'svg' && cecha(w, 'data-os') !== null;

export const osWsrod = <E extends Wezel>(w: E, nadrzedna: E | null): E | null => dzieci(w).find(jestOsia) ?? nadrzedna;

export function nazwaRysunku(svg: Wezel): string | null {
  const opis = cecha(svg, 'aria-label');

  return opis === null || jestOsia(svg) ? null : cecha(svg, 'data-tytul') ?? opis;
}

const JEDNOSTKI = new Set(['m', 'mm', 'kN', 'kNm', 'kN/m', 'kNm/m', 'MPa', 'kPa', 'cm²/m', '‰', '%']);

const malaLitera = (t: string): string => (/^\p{Lu}\p{Ll}/u.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);

function krotko(nazwa: string, pozycja: string): string {
  const [zdanie = ''] = nazwa.split('. ');
  const bezPozycji = zdanie.endsWith(`: ${pozycja}`) ? zdanie.slice(0, -pozycja.length - 2) : zdanie;

  return bezPozycji.replaceAll(': ', ', ').split(', ').filter((czesc) => !JEDNOSTKI.has(czesc)).join(', ');
}

const pozycjaZNaglowka = (h1: Wezel): string => (h1.textContent ?? '').replace(/^Poz\. \d+\. /, '').trim();

export function znajdzRysunki<S extends Wezel>(korzen: Wezel, dokument: string): Znaleziony<S>[] {
  const wynik: Znaleziony<S>[] = [];
  const ile = new Map<string, number>();
  let pozycja = dokument;

  const dodaj = (svg: Wezel, os: Wezel | null): void => {
    const pelna = nazwaRysunku(svg);

    if (pelna === null) return;
    const nazwa = krotko(pelna, pozycja);
    const nr = (ile.get(`${pozycja}/${nazwa}`) ?? 0) + 1;
    ile.set(`${pozycja}/${nazwa}`, nr);
    wynik.push({ svg: svg as S, os: os as S | null, pozycja, nazwa: nr > 1 ? `${nazwa} ${nr}` : nazwa, naglowek: cecha(svg, 'data-naglowek') });
  };

  const szukaj = (w: Wezel, nadrzedna: Wezel | null): void => {
    const os = osWsrod(w, nadrzedna);

    for (const d of dzieci(w)) {
      if (nazwaElementu(d) === 'h1') pozycja = pozycjaZNaglowka(d);

      if (nazwaElementu(d) === 'svg') dodaj(d, os);
      else szukaj(d, os);
    }
  };

  szukaj(korzen, null);

  return wynik;
}

export const pelnaNazwa = ({ pozycja, nazwa }: Pick<Znaleziony<unknown>, 'pozycja' | 'nazwa'>): string => `${pozycja}, ${malaLitera(nazwa)}`;
