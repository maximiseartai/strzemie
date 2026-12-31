import { kawalki, podzielNaWiersze, samZnak, type Blok, type KawalekWzoru, type KomorkaWorda, type Wezel, type Wtret } from '@strzemie/wymiana';

export interface RysunekZTresci<E> {
  readonly rodzaj: 'rysunek';
  readonly svg: E;
  readonly opis: string;
  readonly podpis: string | null;
}

export type BlokZTresci<E> = Exclude<Blok, { rodzaj: 'rysunek' }> | RysunekZTresci<E>;

const NAJWIECEJ_ZNAKOW_WZORU = 78;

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

const ROWNA_SIE = samZnak(' = ');

const ODSTEP = samZnak('\u2003');

const suma = (wzor: readonly KawalekWzoru[]): number => wzor.reduce((s, k) => s + k.znakow, 0);

const tekstWzoru = (w: Wezel): string => (w.textContent ?? '').replaceAll(/\s/g, '');

function wierszeWzoru(wzor: readonly KawalekWzoru[], podstawienie: readonly KawalekWzoru[], koniec: readonly KawalekWzoru[]): (readonly KawalekWzoru[])[] {
  const calosc = [...wzor, ...podstawienie, ...koniec];

  if (suma(calosc) <= NAJWIECEJ_ZNAKOW_WZORU) return [calosc];
  const wJednym = suma(podstawienie) + suma(koniec) <= NAJWIECEJ_ZNAKOW_WZORU ? [[...podstawienie, ...koniec]] : podzielNaWiersze([...podstawienie, ...koniec], NAJWIECEJ_ZNAKOW_WZORU);

  return [...podzielNaWiersze(wzor, NAJWIECEJ_ZNAKOW_WZORU), ...wJednym];
}

function krok(w: Wezel): BlokZTresci<never>[] {
  const [opis, wynik, wzory] = dzieci(w).filter((d) => !jestTekstem(d));

  if (!opis || !wynik || !wzory) return [];
  const [ogolny, podstawiony] = matematyka(wzory);
  const [symbol] = matematyka(wynik);
  const wartosc = znajdz(wynik, (q) => nazwa(q) === 'b')[0]?.textContent ?? '';

  if (!ogolny || !podstawiony || !symbol) return akapit(zElementu(opis));
  const [zLiter, zLiczb] = [kawalki([ogolny]), kawalki([podstawiony])];
  const samaLiczba = /^[−-]?[\d,.]+$/.test(tekstWzoru(podstawiony).replace(/^.*?([−-]?[\d,.]+)$/, '$1')) && suma(zLiczb) < 10;

  const wiersze = cecha(w, 'data-krok') === 'rownanie'
    ? wierszeWzoru(zLiter, samaLiczba ? [] : [ROWNA_SIE, ...zLiczb], [samZnak(` = ${wartosc}`)])
    : wierszeWzoru(zLiter, [ODSTEP, ...zLiczb], [ODSTEP, ...kawalki([symbol]), samZnak(` ${wartosc}`)]);

  return [...akapit(zElementu(opis)), { rodzaj: 'wzor', wiersze }];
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

function rysunek<E extends Wezel>(svg: E): BlokZTresci<E>[] {
  const opis = cecha(svg, 'aria-label');

  return opis === null ? [] : [{ rodzaj: 'rysunek', svg, opis, podpis: null }];
}

function figura<E extends Wezel>(w: E): BlokZTresci<E>[] {
  const [podpis] = znajdz(w, (q) => nazwa(q) === 'figcaption');
  const reszta = dzieci(w).filter((d) => d !== podpis).flatMap((d) => bloki(d as E));
  const tekst = podpis?.textContent?.trim() || null;
  const ostatni = reszta.findLastIndex((b) => b.rodzaj === 'rysunek');

  return ostatni < 0 ? [...reszta, ...akapit(podpis ? zElementu(podpis) : [], true)] : reszta.map((b, i) => (i === ostatni && b.rodzaj === 'rysunek' ? { ...b, podpis: tekst } : b));
}

function mieszane<E extends Wezel>(w: E): BlokZTresci<E>[] {
  const wynik: BlokZTresci<E>[] = [];
  let zdanie: Wtret[] = [];

  const zakoncz = (): void => {
    wynik.push(...akapit(przyciete(zdanie)));
    zdanie = [];
  };

  for (const d of dzieci(w)) {
    if (BLOKOWE.has(nazwa(d)) || maBloki(d)) {
      zakoncz();
      wynik.push(...bloki(d as E));
    } else zdanie.push(...wtrety(d));
  }

  zakoncz();

  return wynik;
}

export function bloki<E extends Wezel>(w: E): BlokZTresci<E>[] {
  const poziom = POZIOM.get(nazwa(w) as 'h1');

  if (poziom) return [{ rodzaj: 'naglowek', poziom, tresc: zElementu(w), odNowejStrony: false }];

  if (cecha(w, 'data-krok') !== null) return krok(w);

  switch (nazwa(w)) {
    case 'p': return akapit(zElementu(w));
    case 'ul':
    case 'ol': return [{ rodzaj: 'lista', punkty: znajdz(w, (q) => nazwa(q) === 'li').map(zElementu) }];
    case 'dl': return listaDanych(w);
    case 'table': return tabela(w);
    case 'figure': return figura(w);
    case 'svg': return rysunek(w);
    case '#text': return akapit(przyciete(wtrety(w)));
    default: return OZDOBNE.has(nazwa(w)) ? [] : mieszane(w);
  }
}

export function blokiSekcji<E extends Wezel>(sekcja: E, odNowejStrony: boolean): BlokZTresci<E>[] {
  const [pierwszy, ...reszta] = bloki(sekcja);

  return pierwszy ? [pierwszy.rodzaj === 'naglowek' ? { ...pierwszy, odNowejStrony } : pierwszy, ...reszta] : [];
}
