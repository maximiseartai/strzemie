import { kawalki, type Blok, type KomorkaWorda, type Wezel, type Wtret } from '@strzemie/wymiana';
import { zapisKroku } from './krok.ts';

export interface RysunekZTresci<E> {
  readonly rodzaj: 'rysunek';
  readonly svg: E;
  readonly os: E | null;
  readonly opis: string;
  readonly nazwa: string;
  readonly podpis: string | null;
}

export type BlokZTresci<E> = Exclude<Blok, { rodzaj: 'rysunek' }> | RysunekZTresci<E>;

const OZDOBNE = new Set(['script', 'style', 'button', 'input']);

const BLOKOWE = new Set(['div', 'section', 'article', 'h1', 'h2', 'h3', 'p', 'ul', 'ol', 'dl', 'table', 'figure', 'svg']);

const POZIOM = new Map([['h1', 1], ['h2', 2], ['h3', 3]] as const);

type Cechy = Pick<Extract<Wtret, { tekst: string }>, 'gruby' | 'pochyly' | 'szary' | 'poziom'>;

const CECHY = new Map<string, Cechy>([['b', { gruby: true }], ['strong', { gruby: true }], ['i', { szary: true }], ['em', { pochyly: true }], ['small', { szary: true }], ['sub', { poziom: 'dol' }], ['sup', { poziom: 'gora' }]]);

const nazwa = (w: Wezel): string => w.nodeName.toLowerCase();

const dzieci = (w: Wezel): Wezel[] => Array.from(w.childNodes);

const cecha = (w: Wezel, co: string): string | null => w.getAttribute?.(co) ?? null;

const jestTekstem = (w: Wezel): boolean => nazwa(w) === '#text';

function znajdz<E extends Wezel>(w: E, czy: (q: Wezel) => boolean): E[] {
  return dzieci(w).flatMap((d) => (czy(d) ? [d as E] : znajdz(d as E, czy)));
}

const matematyka = (w: Wezel): Wezel[] => znajdz(w, (q) => nazwa(q) === 'math');

const maBloki = (w: Wezel): boolean => dzieci(w).some((d) => BLOKOWE.has(nazwa(d)) || maBloki(d));

const jestWzorem = (w: Wezel): boolean => cecha(w, 'class')?.split(' ').includes('katex') ?? false;

function wtrety(w: Wezel, cechy: Cechy = {}): Wtret[] {
  if (jestTekstem(w)) return w.textContent ? [{ tekst: w.textContent.replaceAll(/[\n\t ]+/g, ' '), ...cechy }] : [];

  if (OZDOBNE.has(nazwa(w)) || nazwa(w) === 'svg') return [];

  if (nazwa(w) === 'br') return [{ nowyWiersz: true }];

  if (jestWzorem(w)) return matematyka(w).map((m) => ({ wzor: kawalki([m]) }));
  const wSrodku = dzieci(w).flatMap((d) => wtrety(d, { ...cechy, ...CECHY.get(nazwa(w)) }));

  return nazwa(w) === 'small' || nazwa(w) === 'div' ? [{ nowyWiersz: true }, ...wSrodku] : wSrodku;
}

const jestPusty = (w: Wtret): boolean => 'nowyWiersz' in w || ('tekst' in w && w.tekst.trim() === '');

function przyciete(tresc: readonly Wtret[]): Wtret[] {
  const od = tresc.findIndex((w) => !jestPusty(w));

  return od < 0 ? [] : tresc.slice(od, tresc.findLastIndex((w) => !jestPusty(w)) + 1);
}

const zElementu = (w: Wezel): Wtret[] => przyciete(dzieci(w).flatMap((d) => wtrety(d)));

const akapit = (tresc: readonly Wtret[], szary = false): BlokZTresci<never>[] => (tresc.length > 0 ? [{ rodzaj: 'akapit', tresc, szary }] : []);

function krok(w: Wezel): BlokZTresci<never>[] {
  const [opis, wynik, wzory] = dzieci(w).filter((d) => !jestTekstem(d));

  if (!opis || !wynik || !wzory) return [];
  const [wzor, podstawienie] = matematyka(wzory);
  const [symbol] = matematyka(wynik);
  const wartosc = znajdz(wynik, (q) => nazwa(q) === 'b')[0]?.textContent ?? '';

  return [...akapit(zElementu(opis)), ...(wzor && podstawienie && symbol ? [{ rodzaj: 'wzor', wiersze: zapisKroku({ symbol, wzor, podstawienie, wartosc }) } as const] : [])];
}

function komorka(w: Wezel): KomorkaWorda {
  return { tresc: zElementu(w), kolumn: Number(cecha(w, 'colspan') ?? 1), naglowek: nazwa(w) === 'th' };
}

function tabela(w: Wezel): BlokZTresci<never>[] {
  const wiersze = (czesc: string): (readonly KomorkaWorda[])[] => znajdz(w, (q) => nazwa(q) === czesc).flatMap((q) => znajdz(q, (r) => nazwa(r) === 'tr')).map((r) => dzieci(r).filter((k) => !jestTekstem(k)).map(komorka));
  const [naglowek, tresc] = [wiersze('thead'), wiersze('tbody')];

  return naglowek.length + tresc.length > 0 ? [{ rodzaj: 'tabela', wiersze: [...naglowek, ...tresc], wierszyNaglowka: naglowek.length }] : [];
}

function listaDanych(w: Wezel): BlokZTresci<never>[] {
  const pary = znajdz(w, (q) => nazwa(q) === 'dt' || nazwa(q) === 'dd');

  const wiersze = pary.flatMap((q, i) => (nazwa(q) === 'dt' ? [[{ ...komorka(q), naglowek: true }, { tresc: pary[i + 1] ? zElementu(pary[i + 1]!) : [], kolumn: 1, naglowek: true }]] : []));

  return wiersze.length > 0 ? [{ rodzaj: 'tabela', wiersze, wierszyNaglowka: 0 }] : [];
}

const jestOsia = (w: Wezel): boolean => nazwa(w) === 'svg' && cecha(w, 'data-os') !== null;

function rysunek<E extends Wezel>(svg: E, os: E | null): BlokZTresci<E>[] {
  const opis = cecha(svg, 'aria-label');

  return opis === null || jestOsia(svg) ? [] : [{ rodzaj: 'rysunek', svg, os, opis, nazwa: cecha(svg, 'data-tytul') ?? opis, podpis: null }];
}

const bezBialych = (t: string): string => t.replaceAll(/[ \n\t]+/g, ' ').trim();

const doPorownania = (t: string): string => t.replaceAll(/\s+/g, ' ').replace(/\.$/, '');

function zdaniaPodpisu(w: Wezel): string {
  const czesci = dzieci(w).flatMap((d) => (nazwa(d) === 'span' || nazwa(d) === 'strong' ? [bezBialych(d.textContent ?? '')] : []));

  return czesci.length > 1 ? czesci.filter((t) => t !== '').join(', ') : bezBialych(w.textContent ?? '');
}

export function podpisRysunku(opis: string, podpis: string): string {
  if (podpis.startsWith(opis)) return podpis;
  const nowe = podpis.split(/(?<=\.) /).filter((zdanie) => !doPorownania(opis).includes(doPorownania(zdanie)));

  return nowe.length === 0 ? opis : `${opis}. ${nowe.join(' ')}`;
}

function figura<E extends Wezel>(w: E, os: E | null): BlokZTresci<E>[] {
  const [podpis] = znajdz(w, (q) => nazwa(q) === 'figcaption');
  const reszta = dzieci(w).filter((d) => d !== podpis).flatMap((d) => bloki(d as E, os));
  const ostatni = reszta.findLastIndex((b) => b.rodzaj === 'rysunek');

  if (!podpis) return reszta;

  if (ostatni < 0) return [...reszta, ...akapit(zElementu(podpis), true)];

  return reszta.map((b, i) => (i === ostatni && b.rodzaj === 'rysunek' ? { ...b, podpis: podpisRysunku(b.nazwa, zdaniaPodpisu(podpis)) } : b));
}

function mieszane<E extends Wezel>(w: E, osNadrzedna: E | null): BlokZTresci<E>[] {
  const os = (dzieci(w).find(jestOsia) as E | undefined) ?? osNadrzedna;
  const wynik: BlokZTresci<E>[] = [];
  let zdanie: Wtret[] = [];

  const zakoncz = (): void => {
    wynik.push(...akapit(przyciete(zdanie)));
    zdanie = [];
  };

  for (const d of dzieci(w)) {
    if (BLOKOWE.has(nazwa(d)) || maBloki(d)) {
      zakoncz();
      wynik.push(...bloki(d as E, os));
    } else zdanie.push(...wtrety(d));
  }

  zakoncz();

  return wynik;
}

export function bloki<E extends Wezel>(w: E, os: E | null = null): BlokZTresci<E>[] {
  const poziom = POZIOM.get(nazwa(w) as 'h1');

  if (poziom) return [{ rodzaj: 'naglowek', poziom, tresc: zElementu(w), odNowejStrony: false }];

  if (cecha(w, 'data-krok') !== null) return krok(w);

  switch (nazwa(w)) {
    case 'p': return akapit(zElementu(w));
    case 'ul':
    case 'ol': return [{ rodzaj: 'lista', punkty: znajdz(w, (q) => nazwa(q) === 'li').map(zElementu) }];
    case 'dl': return listaDanych(w);
    case 'table': return tabela(w);
    case 'figure': return figura(w, os);
    case 'svg': return rysunek(w, os);
    case '#text': return akapit(przyciete(wtrety(w)));
    default: return OZDOBNE.has(nazwa(w)) ? [] : mieszane(w, os);
  }
}

export function blokiSekcji<E extends Wezel>(sekcja: E, odNowejStrony: boolean): BlokZTresci<E>[] {
  const [pierwszy, ...reszta] = bloki(sekcja);

  return pierwszy ? [pierwszy.rodzaj === 'naglowek' ? { ...pierwszy, odNowejStrony } : pierwszy, ...reszta] : [];
}
