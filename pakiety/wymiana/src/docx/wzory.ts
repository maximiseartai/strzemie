import { doXml } from '../zip.ts';

export interface Wezel {
  readonly nodeName: string;
  readonly textContent: string | null;
  readonly childNodes: ArrayLike<Wezel>;
  readonly getAttribute?: (nazwa: string) => string | null;
}

export interface KawalekWzoru {
  readonly xml: string;
  readonly znakow: number;
  readonly lamliwy: boolean;
}

type Styl = 'prosty' | 'pochyly' | 'slowo';

const CECHA_STYLU = { prosty: '<m:rPr><m:sty m:val="p"/></m:rPr>', slowo: '<m:rPr><m:nor/></m:rPr>', pochyly: '' } as const;

const NIEWIDOCZNE = /[\u2061-\u2064\u200b]/g;

const DUZE_ZNAKI = new Set(['∑', '∫', '∬', '∭', '∏']);

const DZIALANIA = new Set(['+', '−', '-', '=', '≤', '≥', '<', '>']);

const KROJ = '<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr>';

const nazwa = (w: Wezel): string => w.nodeName.toLowerCase();

const napis = (w: Wezel): string => (w.textContent ?? '').replaceAll(NIEWIDOCZNE, '');

const znaki = (tekst: string, styl: Styl): string => (tekst === '' ? '' : `<m:r>${CECHA_STYLU[styl]}${KROJ}<m:t xml:space="preserve">${doXml(tekst)}</m:t></m:r>`);

const elementy = (w: Wezel): Wezel[] => Array.from(w.childNodes).filter((d) => !d.nodeName.startsWith('#'));

const pusty = (xml: string): string => xml || znaki('\u200b', 'prosty');

const INDEKS = new Set(['sub', 'sup']);

const czesc = (znacznik: string, w: Wezel | undefined): string => `<m:${znacznik}>${pusty(w ? wXml(w, INDEKS.has(znacznik)) : '')}</m:${znacznik}>`;

const wXml = (w: Wezel, wIndeksie: boolean): string => kawalki([w], wIndeksie).map((k) => k.xml).join('');

const dlugosc = (w: Wezel): number => kawalki([w]).reduce((s, k) => s + k.znakow, 0);

const jestNawiasem = (w: Wezel | undefined): boolean => w !== undefined && nazwa(w) === 'mo' && w.getAttribute?.('fence') === 'true';

function zeZnakiemDuzym(znak: string, dol: Wezel | undefined, gora: Wezel | undefined, dalej: Wezel): KawalekWzoru {
  const ukryj = `${dol ? '' : '<m:subHide m:val="1"/>'}${gora ? '' : '<m:supHide m:val="1"/>'}`;

  return { xml: `<m:nary><m:naryPr><m:chr m:val="${doXml(znak)}"/><m:limLoc m:val="subSup"/>${ukryj}</m:naryPr>${dol ? czesc('sub', dol) : '<m:sub/>'}${gora ? czesc('sup', gora) : '<m:sup/>'}${czesc('e', dalej)}</m:nary>`, znakow: 2 + dlugosc(dalej), lamliwy: false };
}

const INDEKSY = { msub: ['sSub', 'sub'], msup: ['sSup', 'sup'] } as const;

const jeden = (xml: string, znakow: number): KawalekWzoru => ({ xml, znakow, lamliwy: false });

function zeSkladowych(w: Wezel): KawalekWzoru {
  const [a, b, c] = elementy(w);

  switch (nazwa(w)) {
    case 'mfrac': return jeden(`<m:f>${czesc('num', a)}${czesc('den', b)}</m:f>`, 1 + Math.max(dlugosc(a!), dlugosc(b!)));
    case 'msqrt': return jeden(`<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${pusty(kawalki(elementy(w)).map((k) => k.xml).join(''))}</m:e></m:rad>`, 2 + elementy(w).reduce((s, d) => s + dlugosc(d), 0));
    case 'mroot': return jeden(`<m:rad>${czesc('deg', b)}${czesc('e', a)}</m:rad>`, 2 + dlugosc(a!));
    case 'msub':
    case 'msup': { const [element, indeks] = INDEKSY[nazwa(w) as keyof typeof INDEKSY];

      return jeden(`<m:${element}>${czesc('e', a)}${czesc(indeks, b)}</m:${element}>`, dlugosc(a!) + 0.6 * dlugosc(b!)); }

    case 'msubsup': return jeden(`<m:sSubSup>${czesc('e', a)}${czesc('sub', b)}${czesc('sup', c)}</m:sSubSup>`, dlugosc(a!) + 0.6 * Math.max(dlugosc(b!), dlugosc(c!)));
    case 'mover': return jeden(`<m:acc><m:accPr><m:chr m:val="${doXml(AKCENT.get(napis(b!)) ?? napis(b!))}"/></m:accPr>${czesc('e', a)}</m:acc>`, dlugosc(a!));
    case 'munder': return jeden(`<m:limLow>${czesc('e', a)}${czesc('lim', b)}</m:limLow>`, dlugosc(a!));
    default: return jeden(znaki(napis(w), 'prosty'), napis(w).length);
  }
}

const AKCENT = new Map([['⃗', '\u20d7'], ['→', '\u20d7'], ['ˉ', '\u0305'], ['‾', '\u0305'], ['^', '\u0302'], ['~', '\u0303']]);

const INDEKSOWANE = new Set(['msub', 'msup', 'msubsup', 'munder', 'mover', 'munderover']);

interface DuzyZnak {
  readonly znak: string;
  readonly dol: Wezel | undefined;
  readonly gora: Wezel | undefined;
}

function duzyZnak(w: Wezel): DuzyZnak | null {
  if (nazwa(w) === 'mo' && DUZE_ZNAKI.has(napis(w))) return { znak: napis(w), dol: undefined, gora: undefined };
  const [podstawa, a, b] = INDEKSOWANE.has(nazwa(w)) ? elementy(w) : [];

  if (!podstawa || !DUZE_ZNAKI.has(napis(podstawa))) return null;
  const samaGora = nazwa(w) === 'msup' || nazwa(w) === 'mover';

  return { znak: napis(podstawa), dol: samaGora ? undefined : a, gora: samaGora ? a : b };
}

const jestPochyla = (w: Wezel): boolean => nazwa(w) === 'mi' && napis(w).length === 1 && w.getAttribute?.('mathvariant') !== 'normal';

function jakoZnaki(w: Wezel): KawalekWzoru | null {
  const tekst = napis(w);

  switch (nazwa(w)) {
    case 'mi': return { xml: znaki(tekst, tekst.length > 1 ? 'slowo' : jestPochyla(w) ? 'pochyly' : 'prosty'), znakow: tekst.length, lamliwy: false };
    case 'mtext': return { xml: znaki(tekst, 'slowo'), znakow: tekst.length, lamliwy: false };
    case 'mn': return { xml: znaki(tekst, 'prosty'), znakow: tekst.length, lamliwy: false };
    case 'mo': return { xml: znaki(tekst, 'prosty'), znakow: tekst.length, lamliwy: DZIALANIA.has(tekst) };
    case 'mspace': return { xml: znaki('\u2003', 'prosty'), znakow: 2, lamliwy: false };
    default: return null;
  }
}

const POJEMNIKI = new Set(['math', 'semantics', 'mrow', 'mstyle', 'mpadded', 'mphantom']);

function zPojemnika(w: Wezel, wIndeksie: boolean): KawalekWzoru[] {
  const dzieci = nazwa(w) === 'semantics' ? elementy(w).slice(0, 1) : elementy(w);
  const [pierwsze, ostatnie] = [dzieci[0], dzieci.at(-1)];

  if (dzieci.length < 2 || !jestNawiasem(pierwsze) || !jestNawiasem(ostatnie)) return kawalki(dzieci, wIndeksie);
  const srodek = kawalki(dzieci.slice(1, -1));

  return [{ xml: `<m:d><m:dPr><m:begChr m:val="${doXml(napis(pierwsze!))}"/><m:endChr m:val="${doXml(napis(ostatnie!))}"/></m:dPr><m:e>${pusty(srodek.map((k) => k.xml).join(''))}</m:e></m:d>`, znakow: 2 + srodek.reduce((s, k) => s + k.znakow, 0), lamliwy: false }];
}

export function kawalki(wezly: readonly Wezel[], wIndeksie = false): KawalekWzoru[] {
  const wynik: KawalekWzoru[] = [];

  for (let i = 0; i < wezly.length; i++) {
    const w = wezly[i]!;
    const duzy = duzyZnak(w);
    const dalej = wezly[i + 1];

    if (duzy && dalej) {
      wynik.push(zeZnakiemDuzym(duzy.znak, duzy.dol, duzy.gora, dalej));
      i++;
      continue;
    }

    const zaSlowem = wezly.findIndex((q, j) => j >= i && !jestPochyla(q));
    const slowo = wIndeksie ? wezly.slice(i, zaSlowem < 0 ? undefined : zaSlowem).map(napis).join('') : '';

    if (slowo.length > 1) {
      wynik.push({ xml: znaki(slowo, 'pochyly'), znakow: slowo.length, lamliwy: false });
      i += slowo.length - 1;
      continue;
    }

    if (POJEMNIKI.has(nazwa(w))) wynik.push(...zPojemnika(w, wIndeksie));
    else wynik.push(jakoZnaki(w) ?? zeSkladowych(w));
  }

  return wynik;
}

export const samZnak = (tekst: string): KawalekWzoru => ({ xml: znaki(tekst, 'prosty'), znakow: tekst.length, lamliwy: DZIALANIA.has(tekst.trim()) });

const Z_JEDNOSTKA = /^([−+-]?\d[\d\s.,]*?)(\s?(?:1\/\S+|[^\d\s.,].*)|)$/u;

export function zWartosci(wartosc: string): KawalekWzoru[] {
  const [, liczba = '', jednostka = ''] = Z_JEDNOSTKA.exec(wartosc) ?? ['', '', wartosc];

  return [...(liczba ? [{ xml: znaki(liczba, 'prosty'), znakow: liczba.length, lamliwy: false }] : []), ...(jednostka ? [{ xml: znaki(jednostka, 'slowo'), znakow: jednostka.length, lamliwy: false }] : [])];
}

const NAWIAS = { '(': 1, '[': 1, ')': -1, ']': -1 } as const;

const zmianaGlebokosci = ({ xml }: KawalekWzoru): number => {
  const znak = />([()[\]])<\/m:t>/.exec(xml)?.[1];

  return znak ? NAWIAS[znak as keyof typeof NAWIAS] : 0;
};

function miejscaPodzialu(wzor: readonly KawalekWzoru[]): Set<KawalekWzoru> {
  const miejsca = new Set<KawalekWzoru>();
  let glebokosc = 0;

  for (const [i, k] of wzor.entries()) {
    if (k.lamliwy && glebokosc === 0 && i > 0 && !wzor[i - 1]!.lamliwy) miejsca.add(k);
    glebokosc += zmianaGlebokosci(k);
  }

  return miejsca;
}

export function podzielNaWiersze(wzor: readonly KawalekWzoru[], najwiecejZnakow: number): (readonly KawalekWzoru[])[] {
  const miejsca = miejscaPodzialu(wzor);
  const wiersze: KawalekWzoru[][] = [[]];
  let zajete = 0;

  for (const [i, k] of wzor.entries()) {
    const doNastepnego = wzor.slice(i + 1, wzor.findIndex((q, j) => j > i && miejsca.has(q)) >>> 0).reduce((s, q) => s + q.znakow, k.znakow);

    if (miejsca.has(k) && zajete > 0 && zajete + doNastepnego > najwiecejZnakow) {
      wiersze.push([]);
      zajete = 0;
    }

    wiersze.at(-1)!.push(k);
    zajete += k.znakow;
  }

  return wiersze;
}
