import type { Wezel } from '@strzemie/wymiana';

const ENCJE = new Map([['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['nbsp', '\u00a0']]);

const bezEncji = (t: string): string => t.replaceAll(/&(#x[\da-f]+|\w+);/gi, (calosc, kod: string) => ENCJE.get(kod) ?? (kod.startsWith('#x') ? String.fromCodePoint(Number.parseInt(kod.slice(2), 16)) : calosc));

const BEZ_KONCA = new Set(['br', 'input', 'img', 'hr']);

class Element implements Wezel {
  readonly childNodes: Wezel[] = [];

  readonly nodeName: string;

  readonly #atrybuty: ReadonlyMap<string, string>;

  constructor(nazwa: string, atrybuty: ReadonlyMap<string, string>) {
    this.nodeName = nazwa;
    this.#atrybuty = atrybuty;
  }

  get textContent(): string { return this.childNodes.map((d) => d.textContent ?? '').join(''); }

  getAttribute(nazwa: string): string | null { return this.#atrybuty.get(nazwa) ?? null; }
}

export function drzewoHtml(html: string): Wezel {
  const korzen = new Element('div', new Map());
  const otwarte = [korzen];

  for (const [calosc, koniec, nazwa, atrybuty, tekst] of html.matchAll(/<(\/)?([a-zA-Z][\w:-]*)([^>]*)>|([^<]+)/g)) {
    const rodzic = otwarte.at(-1)!;

    if (tekst !== undefined) rodzic.childNodes.push({ nodeName: '#text', textContent: bezEncji(tekst), childNodes: [] });
    else if (koniec) otwarte.pop();
    else {
      const e = new Element(nazwa!, new Map([...atrybuty!.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)].map(([, k, v]) => [k!.toLowerCase(), bezEncji(v ?? '')])));
      rodzic.childNodes.push(e);

      if (!calosc.endsWith('/>') && !BEZ_KONCA.has(nazwa!)) otwarte.push(e);
    }
  }

  return korzen;
}
