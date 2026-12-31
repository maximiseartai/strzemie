import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { renderToString } from 'katex';
import { describe, expect, it } from 'vitest';
import { krokiSlupa, policzSlup } from '@strzemie/silnik';
import { stropHali } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { kawalki, podzielNaWiersze, rozpakuj, rozpakujBajty, SZEROKOSC_TRESCI_MM, szerokosciKolumn, zapiszDocx, type Bajty, type Blok, type Wezel, type Wtret } from '@strzemie/wymiana';
import { zapisKroku, type ZapisKroku } from '../src/docx/krok.ts';
import { blokiSekcji, podpisRysunku, type BlokZTresci } from '../src/docx/z-tresci.ts';
import type { Sekcja } from '../src/notka/Strony.tsx';
import { sekcjePozycji } from '../src/opis/pozycja.tsx';
import { kartkaRamy } from '../src/opis/rama/pozycje.tsx';
import { sekcjeRamy } from '../src/opis/rama/Rama.tsx';
import { opisRamy } from '../src/opis/rama/tresc.ts';
import { kartkaStropu } from '../src/opis/strop.tsx';
import { opisStropu } from '../src/opis/tresc.ts';
import { zapiszWynik } from '../src/obliczenia/zapis.ts';
import { boki, slup, zbrojenie, zestaw } from '../../../pakiety/silnik/testy/slup-pomoc.ts';
import { zeStopaRamy } from '../src/stopa/model.ts';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { drzewoHtml } from './html-do-drzewa.ts';
import { wartoscWzoru } from './licz-mathml.ts';

const SZEROKOSC = 700;

const wzorKatexa = (tex: string): Wezel => drzewoHtml(renderToString(tex, { output: 'mathml', throwOnError: true }));

const omml = (tex: string): string => kawalki([matematyka(wzorKatexa(tex))[0]!]).map((k) => k.xml).join('');

function znajdz(w: Wezel, nazwa: string): Wezel[] {
  return Array.from(w.childNodes).flatMap((d) => (d.nodeName === nazwa ? [d] : znajdz(d, nazwa)));
}

const matematyka = (w: Wezel): Wezel[] => znajdz(w, 'math');

const bezZbednych = (t: string): string => t.replaceAll(/[\s\u2003\u200b\u2061-\u2064]/g, '');

const tekstOmml = (xml: string): string => bezZbednych([...xml.matchAll(/<m:(?:t|chr|begChr|endChr)(?: m:val="([^"]*)"\/| [^>]*)>(?:([^<]*)<)?/g)].map(([, znak, tekst]) => znak ?? tekst ?? '').join('')).replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');

function ukladElementow(xml: string): string {
  const drzewo = drzewoHtml(xml);

  const opis = (w: Wezel): string => Array.from(w.childNodes).map((d) => {
    if (d.nodeName === 'm:t') return d.textContent ?? '';
    const nazwa = d.nodeName.replace('m:', '');

    return /Pr$|^w:/.test(nazwa) ? '' : nazwa === 'r' ? opis(d) : `${nazwa}(${opis(d)})`;
  }).join('');

  return opis(drzewo);
}

describe('wzór KaTeX-a jako wzór Worda', () => {
  it.each([
    ['ułamek', String.raw`f_{cd} = \frac{f_{ck}}{\gamma_C}`, 'sSub(e(f)sub(cd))=f(num(sSub(e(f)sub(ck)))den(sSub(e(γ)sub(C))))'],
    ['pierwiastek', String.raw`\sqrt{1 - 2x}`, 'rad(deg()e(1−2x))'],
    ['indeks z obu stron', 'b^{2}_{i}', 'sSubSup(e(b)sub(i)sup(2))'],
    ['nawias, który rośnie', String.raw`\left(a + b\right)`, 'd(e(a+b))'],
    ['suma z tym, co sumuje', String.raw`\sum_{i} x_i`, 'nary(sub(i)sup()e(sSub(e(x)sub(i))))'],
    ['całka bez granic', String.raw`\int y`, 'nary(sub()sup()e(y))'],
    ['strzałka nad literą', String.raw`\vec{F}`, 'acc(e(F))'],
  ])('%s', (_, tex, uklad) => { expect(ukladElementow(omml(tex))).toBe(uklad); });

  it('litera jest pochyła, a nazwa funkcji, liczba i działanie proste', () => {
    const proste = [...omml(String.raw`x = \max(2; y)`).matchAll(/<m:r>(<m:rPr>)?.*?<m:t[^>]*>([^<]*)</g)].map(([, prosty, tekst]) => [tekst, Boolean(prosty)]);
    expect(proste).toEqual([['x', false], ['=', true], ['max', true], ['(', true], ['2', true], [';', true], ['y', false], [')', true]]);
  });

  it('długa suma łamie się przed działaniem i żaden wiersz nie jest dłuższy, niż wolno', () => {
    const wzor = kawalki(matematyka(wzorKatexa(Array.from({ length: 12 }, (_, i) => `1{,}35 \\cdot ${10 + i}{,}50`).join(' + '))));
    const wiersze = podzielNaWiersze(wzor, 40);
    expect(wiersze.length).toBeGreaterThan(3);
    expect(wiersze.flat()).toEqual(wzor);

    for (const w of wiersze) expect(w.reduce((s, k) => s + k.znakow, 0)).toBeLessThanOrEqual(40);

    for (const w of wiersze.slice(1)) expect(w[0]!.xml).toContain('>+<');
  });
});

const zTresci = (tresc: readonly Wtret[]): string => tresc.map((w) => ('tekst' in w ? w.tekst : 'wzor' in w ? tekstOmml(w.wzor.map((k) => k.xml).join('')) : '')).join('');

const opisKomorki = ({ tresc, kolumn }: { readonly tresc: readonly Wtret[]; readonly kolumn: number }): string => `${zTresci(tresc)}${kolumn > 1 ? `×${kolumn}` : ''}`;

function opisBloku(b: BlokZTresci<Wezel>): string {
  switch (b.rodzaj) {
    case 'naglowek': return `h${b.poziom}: ${zTresci(b.tresc)}`;
    case 'akapit': return `${b.szary ? 'szary' : 'p'}: ${zTresci(b.tresc)}`;
    case 'lista': return `lista: ${b.punkty.map(zTresci).join(', ')}`;
    case 'tabela': return `tabela ${b.wierszyNaglowka}: ${b.wiersze.map((w) => w.map(opisKomorki).join(', ')).join(' / ')}`;
    case 'rysunek': return `rysunek: ${b.opis}, ${b.podpis}`;
    case 'wzor': return `wzor: ${b.wiersze.length}`;
    default: return b satisfies never;
  }
}

const mathKatexa = (tex: string): Wezel => matematyka(wzorKatexa(tex))[0]!;

const krokZTex = (symbol: string, wzor: string, podstawienie: string, wartosc: string): string[] => zLinii(zapisKroku({ symbol: mathKatexa(`${symbol} =`), wzor: mathKatexa(wzor), podstawienie: mathKatexa(podstawienie), wartosc }));

describe('krok w Wordzie', () => {
  it.each([
    ['wzór na symbol: jedna równość', ['A', String.raw`A = b \cdot h`, String.raw`2 \cdot 3`, '6 m²'], ['A=b⋅h=2⋅3=6m²']],
    ['ten sam symbol z indeksem', [String.raw`\lambda_y`, String.raw`\lambda = \frac{l_0}{i}`, String.raw`\frac{4}{2}`, '2'], ['λy=l0i=42=2']],
    ['warunek: obok granicy policzona strona', [String.raw`\frac{M}{N}`, String.raw`\frac{M}{N} \le 1`, String.raw`\frac{6}{8}`, '0,75'], ['MN≤1', 'MN=68=0,75']],
    ['podstawienie do innej wielkości zostaje osobno', [String.raw`\beta`, String.raw`l_0 = \beta \cdot l`, String.raw`0{,}7 \cdot 4`, '0,7'], ['l0=β⋅l', '0,7⋅4', 'β=0,7']],
    ['dana obok wzoru nie jest jego wartością', ['I', 'I = a + b', 'x = 25', '7 cm⁴'], ['I=a+b', 'x=25', 'I=7cm⁴']],
    ['podstawienie, które samo jest równaniem', ['x', 'F(x) = N', '5 + 1 = 6', '3 mm'], ['F(x)=N', '5+1=6', 'x=3mm']],
    ['podstawiona sama liczba nie powtarza wyniku', ['E', 'E = E_s', '200', '200,0 GPa'], ['E=Es=200,0GPa']],
  ] as const)('%s', (_, [symbol, wzor, podstawienie, wartosc], linie) => { expect(krokZTex(symbol, wzor, podstawienie, wartosc)).toEqual(linie); });

  it('jednostka i nazwa funkcji są proste, a indeks z kilku liter jest jednym słowem', () => {
    const xml = kawalki([matematyka(wzorKatexa(String.raw`x_{eff} = \max(a; b)`))[0]!]).map((k) => k.xml).join('');
    expect(xml).toContain('>eff</m:t>');
    expect(xml).toMatch(/<m:nor\/><\/m:rPr>(?:(?!<m:t).)*<m:t[^>]*>max</);
  });

  it('suma nie łamie się w środku nawiasu', () => {
    const wzor = kawalki([matematyka(wzorKatexa(Array.from({ length: 9 }, (_, i) => `1{,}00 \\cdot (-1${i}{,}25)`).join(' + ')))[0]!]);

    for (const w of zLinii(podzielNaWiersze(wzor, 40))) expect(w.split('(').length).toBe(w.split(')').length);
  });
});

const komorka = (tekst: string) => ({ tresc: [{ tekst }], kolumn: 1, naglowek: false });

describe('szerokości kolumn tabeli', () => {
  it('krótka kolumna jest wąska, a razem zajmują całą szerokość', () => {
    const [nazwa, opis] = szerokosciKolumn([[komorka('Beton'), komorka('C25/30, do obliczeń 17,86 MPa, a na rozciąganie 1,28 MPa')]], 9600);
    expect(nazwa! + opis!).toBeGreaterThan(9590);
    expect(nazwa! + opis!).toBeLessThanOrEqual(9600);
    expect(opis! / nazwa!).toBeGreaterThan(5);
  });

  it('w ciasnej tabeli najdłuższe słowo nadal ma swoje miejsce', () => {
    const [a, b] = szerokosciKolumn([[komorka('Charakterystyczne'), komorka('bardzo długi opis obciążenia '.repeat(8))]], 6000);
    expect(a).toBeGreaterThan(17 * 100);
    expect(a! + b!).toBeLessThanOrEqual(6000);
  });
});

describe('podpis rysunku', () => {
  it.each([
    ['ta sama nazwa nie stoi dwa razy', 'Moment zginający', 'Moment zginający M, kNm, obliczeniowe, obwiednia', 'Moment zginający M, kNm, obliczeniowe, obwiednia'],
    ['samo miejsce dostaje nazwę, także przy innym odstępie', 'Przekrój w x = 3,38\u202Fm', 'x = 3,38 m', 'Przekrój w x = 3,38\u202Fm'],
    ['powtórzone zdanie wypada, nowe zostaje', 'Obciążenie charakterystyczne, STA1. Ciężar własny', 'Obciążenie charakterystyczne. Do tego ciężar prętów.', 'Obciążenie charakterystyczne, STA1. Ciężar własny. Do tego ciężar prętów.'],
  ])('%s', (_, opis, podpis, oczekiwany) => { expect(podpisRysunku(opis, podpis)).toBe(oczekiwany); });
});

describe('kawałek strony jako bloki Worda', () => {
  it.each([
    ['tekst luzem przed blokiem i za nim', '<div>przed <b>nim</b><p>akapit</p>za nim</div>', ['p: przed nim', 'p: akapit', 'p: za nim']],
    ['lista danych to tabela bez nagłówka', '<dl><div><dt>Beton</dt><dd>C25/30</dd></div></dl>', ['tabela 0: Beton, C25/30']],
    ['wiersz sumy ze scaloną komórką', '<table><thead><tr><th>A</th><th>B</th><th>C</th></tr></thead><tbody><tr><th colspan="2">Razem</th><td>5,0</td></tr></tbody></table>', ['tabela 1: A, B, C / Razem×2, 5,0']],
    ['podpis pod rysunkiem', '<figure><h3>Krzywa</h3><svg aria-label="Wykres"></svg><figcaption>Punkt w środku</figcaption></figure>', ['h3: Krzywa', 'rysunek: Wykres, Wykres. Punkt w środku']],
    ['części podpisu rozdziela przecinek', '<figure><figcaption><strong>Moment M, kNm</strong><span>obwiednia</span></figcaption><svg aria-label="Moment"></svg></figure>', ['rysunek: Moment, Moment M, kNm, obwiednia']],
    ['znak bez nazwy i przycisk znikają', '<div><svg width="18"></svg><button>Drukuj</button><ul><li>a</li><li>b</li></ul></div>', ['lista: a, b']],
  ])('%s', (_, html, oczekiwane) => { expect(blokiSekcji(drzewoHtml(html), false).map(opisBloku)).toEqual(oczekiwane); });
});

const RAMA: Uklad = zeStopaRamy(zbudujZaczatek('projekt'), 'B');

function opisy(): Sekcja[] {
  const [strop, rama] = [opisStropu(stropHali()), opisRamy(RAMA)];

  return [
    ...strop.pozycje.flatMap((p) => sekcjePozycji({ p: kartkaStropu(strop, p), pelne: true, zapisLiter: 'mi', szerokosc: SZEROKOSC })), ...sekcjeRamy(rama, { pelne: true, zapisLiter: 'mi' }, SZEROKOSC),
    ...rama.pozycje.flatMap((p) => sekcjePozycji({ p: kartkaRamy(rama, p, true), pelne: true, zapisLiter: 'mi', szerokosc: SZEROKOSC })),
  ];
}

const DRZEWA = opisy().map((s) => ({ odNowejStrony: s.odNowejStrony ?? false, drzewo: drzewoHtml(`${s.tytul === null ? '' : `<h2>${s.tytul}</h2>`}${renderToStaticMarkup(createElement(Fragment, null, s.tresc))}`) }));

const BLOKI = DRZEWA.flatMap(({ drzewo, odNowejStrony }) => blokiSekcji(drzewo, odNowejStrony));

const OBRAZ: Bajty = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

const bezRysunkow = (b: BlokZTresci<Wezel>): Blok => (b.rodzaj === 'rysunek' ? { rodzaj: 'rysunek', png: OBRAZ, szerokoscMm: 180, wysokoscMm: 60, opis: b.opis, podpis: b.podpis } : b);

function slowa(w: Wezel): string {
  if (w.nodeName === '#text') return w.textContent ?? '';

  if (w.nodeName === 'svg' || (w.getAttribute?.('data-krok') ?? null) !== null || w.nodeName === 'figcaption') return '';

  return w.getAttribute?.('class') === 'katex' ? matematyka(w).map((m) => tekstMathml(m)).join('') : Array.from(w.childNodes).map(slowa).join('');
}

const tekstMathml = (m: Wezel): string => bezZbednych(znajdz(m, 'annotation').reduce((t, a) => t.replace(a.textContent ?? '', ''), m.textContent ?? ''));

const kroki = (w: Wezel): Wezel[] => Array.from(w.childNodes).flatMap((d) => ((d.getAttribute?.('data-krok') ?? null) !== null ? [d] : kroki(d)));

const zLinii = (linie: readonly (readonly { readonly xml: string }[])[]): string[] => linie.map((l) => tekstOmml(l.map((k) => k.xml).join('')));

function zKartki(k: Wezel): ZapisKroku {
  const [, wynik, wzory] = Array.from(k.childNodes);
  const [wzor, podstawienie] = matematyka(wzory!);

  return { symbol: matematyka(wynik!)[0]!, wzor: wzor!, podstawienie: podstawienie!, wartosc: znajdz(wynik!, 'b')[0]!.textContent! };
}

const laczyPodstawienieZWynikiem = (k: ZapisKroku): boolean => zLinii(zapisKroku(k)).join('').includes(`${tekstMathml(k.podstawienie)}=${bezZbednych(k.wartosc)}`);

const JEDNA_CYFRA_ZNACZACA = /(?<!\d)0,0+[1-9](?!\d)/;

const dokladnosc = (podstawienie: string): number => (JEDNA_CYFRA_ZNACZACA.test(podstawienie) ? 0.2 : 0.02);

function rowne(wartosc: number, wynik: number, dopuszczalnie: number): boolean {
  if (wartosc === 0 || wynik === 0) return Math.abs(wartosc - wynik) < 1e-3;
  const zamianaJednostki = 10 ** Math.round(Math.log10(Math.abs(wartosc / wynik)));

  return Math.abs(wartosc / zamianaJednostki - wynik) <= dopuszczalnie * Math.abs(wynik);
}

interface Rownosc {
  readonly prawdziwa: boolean;
  readonly zapis: string;
}

const rownosciKrokow = (zapisane: readonly ZapisKroku[]): Rownosc[] => zapisane.flatMap((k) => {
  const wartosc = wartoscWzoru(k.podstawienie);
  const [liczba] = /^[−-]?[\d\s]+(?:,\d+)?/.exec(k.wartosc) ?? [];

  if (wartosc === null || !liczba || !laczyPodstawienieZWynikiem(k)) return [];
  const wynik = Number(bezZbednych(liczba).replace('−', '-').replace(',', '.'));

  return [{ prawdziwa: rowne(wartosc, wynik, dokladnosc(tekstMathml(k.podstawienie))), zapis: `${wartosc}: ${zLinii(zapisKroku(k)).join(' ⏎ ')}` }];
});

const posortowane = (t: string): string => Array.from(bezZbednych(t)).toSorted().join('');

describe('opis stropu i ramy w Wordzie', () => {
  it('ani jedno słowo i ani jedna liczba nie ginie poza krokami i rysunkami', () => {
    const wDokumencie = DRZEWA.map(({ drzewo }) => slowa(drzewo)).join('');

    const wBlokach = BLOKI.map((b): string => {
      switch (b.rodzaj) {
        case 'naglowek':
        case 'akapit': return zTresci(b.tresc);
        case 'lista': return b.punkty.map(zTresci).join('');
        case 'tabela': return b.wiersze.flat().map((k) => zTresci(k.tresc)).join('');
        case 'rysunek': return '';
        case 'wzor': return '';
        default: return b satisfies never;
      }
    }).join('');

    const zOpisowKrokow = DRZEWA.flatMap(({ drzewo }) => kroki(drzewo)).map((k) => slowa(k.childNodes[0]!)).join('');
    expect(posortowane(wBlokach)).toBe(posortowane(wDokumencie + zOpisowKrokow));
  });

  it('każde słowo we wzorze jest zwykłym tekstem, bo gołe „lim” LibreOffice bierze za polecenie', () => {
    const napisy = BLOKI.flatMap((b) => (b.rodzaj === 'wzor' ? b.wiersze.flat() : [])).flatMap((k) => [...k.xml.matchAll(/<m:r>(<m:rPr><m:nor\/><\/m:rPr>)?(?:(?!<m:t).)*<m:t[^>]*>([^<]*)</g)].map(([, zwykly, tekst]) => ({ tekst: tekst!, zwykly: Boolean(zwykly) })));
    expect(napisy.filter(({ tekst, zwykly }) => /^\p{L}{2}/u.test(tekst) && !zwykly).map(({ tekst }) => tekst)).toEqual([]);
    expect(napisy.map(({ tekst }) => tekst)).toContain('lim');
  });

  it('każdy krok ma wzór z literami, liczbami i wynikiem', () => {
    const wzory = BLOKI.flatMap((b) => (b.rodzaj === 'wzor' ? [tekstOmml(b.wiersze.flat().map((k) => k.xml).join(''))] : []));
    const zrodla = DRZEWA.flatMap(({ drzewo }) => kroki(drzewo));
    expect(wzory).toHaveLength(zrodla.length);

    for (const [i, k] of zrodla.entries()) {
      const [, wynik, zapis] = Array.from(k.childNodes);
      const zLiter = tekstMathml(matematyka(zapis!)[0]!);
      const naKoncu = bezZbednych(znajdz(wynik!, 'b')[0]!.textContent!);
      expect(posortowane(wzory[i]!), zLiter).toContain(posortowane(naKoncu)[0]);
      expect(wzory[i]!.endsWith(naKoncu), `${wzory[i]} | ${naKoncu}`).toBe(true);
    }
  });

  it('podpis rysunku ma wszystko, co stoi pod nim na kartce', () => {
    const naKartkach = DRZEWA.flatMap(({ drzewo }) => znajdz(drzewo, 'figcaption')).flatMap((f) => Array.from(f.childNodes)).map((d) => (d.textContent ?? '').trim()).filter((t) => t.length > 1);
    const podpisy = BLOKI.map((b) => (b.rodzaj === 'rysunek' ? b.podpis ?? '' : b.rodzaj === 'akapit' ? zTresci(b.tresc) : '')).join('\n');
    expect(naKartkach.length).toBeGreaterThan(40);

    for (const t of naKartkach) for (const zdanie of t.split(/(?<=\.) /)) expect(podpisy).toContain(zdanie.replace(/\.$/, ''));

    for (const podpis of podpisy.split('\n')) {
      const zdania = podpis.replace(/\.$/, '').split('. ');
      expect(new Set(zdania).size, podpis).toBe(zdania.length);
    }
  });

  it('wykres wzdłuż belki bierze oś ze sobą, a oś nie jest osobnym rysunkiem', () => {
    const rysunki = BLOKI.flatMap((b) => (b.rodzaj === 'rysunek' ? [b] : []));
    const wzdluz = rysunki.filter((r) => /^(Moment zginający|Siła poprzeczna|Siła podłużna|Ugięcie)$/.test(r.opis));
    expect(wzdluz.length).toBeGreaterThanOrEqual(9);
    expect(wzdluz.filter((r) => r.os === null)).toEqual([]);
    expect(rysunki.filter((r) => r.opis.startsWith('Położenie'))).toEqual([]);
    expect(rysunki.filter((r) => r.os !== null)).toHaveLength(wzdluz.length);
  });

  it('każda równość złożona z podstawienia i wyniku jest prawdziwa', () => {
    const rownosci = rownosciKrokow(DRZEWA.flatMap(({ drzewo }) => kroki(drzewo)).map(zKartki));
    expect(rownosci.length).toBeGreaterThan(500);
    expect(rownosci.filter((r) => !r.prawdziwa).map((r) => r.zapis)).toEqual([]);
  });

  it('w słupie też, od samego ściskania po duży moment', () => {
    const sily = [150, 400, 900, 1600, 2400].flatMap((N) => [0, 15, 60, 140].map((M) => zestaw(N, [M, M / 2])));
    const d = slup({ przekroj: { ksztalt: 'prostokat', b: 300, h: 400 }, prety: zbrojenie(boki(3, 20), 30), zestawy: sily, l: 5, l0: 5, stezony: false });
    const wynik = policzSlup(d);
    const zapisane = sily.flatMap((_, nr) => krokiSlupa(d, wynik, nr)).flatMap((r) => r.czesci).flatMap((c) => c.kroki);
    const rownosci = rownosciKrokow(zapisane.map((k) => ({ symbol: mathKatexa(`${k.symbol} =`), wzor: mathKatexa(k.wzor), podstawienie: mathKatexa(k.podstawienie), wartosc: zapiszWynik(k.wynik, k.jednostka) })));
    expect(rownosci.length).toBeGreaterThan(500);
    expect([...new Set(rownosci.filter((r) => !r.prawdziwa).map((r) => r.zapis))]).toEqual([]);
  });

  it('rysunki mają podpis, a znaki i kreski w tabelach rysunkami nie są', () => {
    const rysunki = BLOKI.flatMap((b) => (b.rodzaj === 'rysunek' ? [b] : []));
    expect(rysunki.length).toBeGreaterThan(20);

    for (const r of rysunki) expect((r.podpis ?? r.opis).length).toBeGreaterThan(3);
  });
});

function otwarteIZamkniete(xml: string): boolean {
  const stos: string[] = [];

  for (const [, koniec, nazwa, sam] of xml.replace(/<\?.*?\?>/, '').matchAll(/<(\/)?([\w:]+)[^>]*?(\/)?>/g)) {
    if (sam) continue;

    if (!koniec) stos.push(nazwa!);
    else if (stos.pop() !== nazwa) return false;
  }

  return stos.length === 0;
}

describe('plik docx', () => {
  const zapisany = zapiszDocx({ tytul: 'Strop & rama', naglowek: 'Strop „A”', stopka: 'PN-EN 1992-1-1:2008', bloki: BLOKI.map(bezRysunkow) });

  it('każda część jest poprawnym XML-em i ma swój wpis w spisie typów', async () => {
    const plik = await rozpakuj(await zapisany, 'plik Worda');
    const typy = (await plik('[Content_Types].xml'))!;

    for (const nazwa of ['document', 'styles', 'numbering', 'settings', 'header1', 'footer1']) {
      expect(otwarteIZamkniete((await plik(`word/${nazwa}.xml`))!), nazwa).toBe(true);
      expect(typy).toContain(`/word/${nazwa}.xml`);
    }

    expect(await plik('docProps/core.xml')).toContain('<dc:title>Strop &amp; rama</dc:title>');
  });

  it('obrazów w pliku jest tyle, co rysunków, a każdy mieści się w szerokości tekstu', async () => {
    const plik = await rozpakujBajty(await zapisany, 'plik Worda');
    const xml = new TextDecoder().decode((await plik('word/document.xml'))!);
    const ile = BLOKI.filter((b) => b.rodzaj === 'rysunek').length;
    expect(xml.match(/<w:drawing>/g)).toHaveLength(ile);
    expect(await plik(`word/media/obraz${ile}.png`)).toEqual(OBRAZ);
    expect(await plik(`word/media/obraz${ile + 1}.png`)).toBeNull();

    for (const [, cx] of xml.matchAll(/<wp:extent cx="(\d+)"/g)) expect(Number(cx)).toBeLessThanOrEqual(SZEROKOSC_TRESCI_MM * 36_000);
  });

  it('opis kroku i wszystkie wiersze jego wzoru zostają na jednej stronie', async () => {
    const xml = (await (await rozpakuj(await zapisany, 'plik Worda'))('word/document.xml'))!;
    const akapity = [...xml.matchAll(/<w:p>(?:<w:pPr>(.*?)<\/w:pPr>)?(.*?)<\/w:p>/g)].map(([, cechy = '', tresc]) => ({ wzor: tresc!.includes('<m:oMathPara>'), razem: cechy.includes('<w:keepNext/>') }));
    const wiersze = BLOKI.flatMap((b) => (b.rodzaj === 'wzor' ? [b.wiersze.length] : []));
    expect(akapity.filter((a) => a.wzor && a.razem)).toHaveLength(wiersze.reduce((suma, n) => suma + n - 1, 0));
    expect(akapity.filter((a, i) => !a.wzor && !a.razem && akapity[i + 1]?.wzor)).toEqual([]);
  });

  it('tabela zaczyna każdą stronę nagłówkiem, liczby ma do prawej, a nagłówki dokumentu są stylami Worda', async () => {
    const xml = (await (await rozpakuj(await zapisany, 'plik Worda'))('word/document.xml'))!;
    expect(xml.match(/<w:tblHeader\/>/g)!.length).toBeGreaterThan(20);
    expect(xml).toMatch(/<w:pStyle w:val="Heading1"\/><w:pageBreakBefore\/><\/w:pPr><w:r><w:t xml:space="preserve">Poz\. 2\. Żebro/);
    expect(xml).toMatch(/<w:jc w:val="right"\/><\/w:pPr><w:r><w:t xml:space="preserve">[\d, ]+</);
  });
});
