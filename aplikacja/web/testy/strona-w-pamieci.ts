import { act, createElement, type FunctionComponent } from 'react';
import { createRoot } from 'react-dom/client';
import { vi } from 'vitest';

const nic = (): void => undefined;

interface Dokument {
  readonly nodeType: 9;
}

class Wezel {
  parentNode: Element | null = null;

  readonly nodeType: number;

  readonly nodeName: string;

  readonly ownerDocument: Dokument;

  nodeValue: string | null;

  constructor(nodeType: number, nodeName: string, nodeValue: string | null, ownerDocument: Dokument) {
    this.nodeType = nodeType;
    this.nodeName = nodeName;
    this.nodeValue = nodeValue;
    this.ownerDocument = ownerDocument;
  }

  get textContent(): string {
    return this.nodeValue ?? '';
  }

  set textContent(tekst: string) {
    this.nodeValue = tekst;
  }
}

class Element extends Wezel {
  readonly dzieci: Wezel[] = [];

  readonly atrybuty = new Map<string, string>();

  readonly style = { setProperty: nic };

  readonly addEventListener = nic;

  readonly removeEventListener = nic;

  readonly namespaceURI = 'http://www.w3.org/1999/xhtml';

  constructor(nazwa: string, dokument: Dokument) {
    super(1, nazwa.toUpperCase(), null, dokument);
  }

  get tagName(): string {
    return this.nodeName;
  }

  get firstChild(): Wezel | null {
    return this.dzieci[0] ?? null;
  }

  get lastChild(): Wezel | null {
    return this.dzieci.at(-1) ?? null;
  }

  override get textContent(): string {
    return this.dzieci.map((d) => d.textContent).join('');
  }

  override set textContent(tekst: string) {
    this.dzieci.length = 0;

    if (tekst !== '') this.appendChild(new Wezel(3, '#text', tekst, this.ownerDocument));
  }

  setAttribute(nazwa: string, wartosc: string): void {
    this.atrybuty.set(nazwa, wartosc);
  }

  removeAttribute(nazwa: string): void {
    this.atrybuty.delete(nazwa);
  }

  appendChild(dziecko: Wezel): Wezel {
    return this.insertBefore(dziecko, null);
  }

  insertBefore(dziecko: Wezel, przed: Wezel | null): Wezel {
    dziecko.parentNode?.removeChild(dziecko);
    dziecko.parentNode = this;
    this.dzieci.splice(przed === null ? this.dzieci.length : this.dzieci.indexOf(przed), 0, dziecko);

    return dziecko;
  }

  removeChild(dziecko: Wezel): Wezel {
    this.dzieci.splice(this.dzieci.indexOf(dziecko), 1);
    dziecko.parentNode = null;

    return dziecko;
  }
}

function podstawStrone(): void {
  const dokument = {
    nodeType: 9 as const, addEventListener: nic, removeEventListener: nic, activeElement: null, body: null, defaultView: {},
    createElement: (nazwa: string) => new Element(nazwa, dokument),
    createElementNS: (_: string, nazwa: string) => new Element(nazwa, dokument),
    createTextNode: (tekst: string) => new Wezel(3, '#text', tekst, dokument),
  };

  const okno = {
    document: dokument, addEventListener: nic, removeEventListener: nic, HTMLElement: Element, HTMLIFrameElement: Element,
    setTimeout: (zrob: () => void, ms?: number) => setTimeout(zrob, ms),
    clearTimeout: (zegar: number) => clearTimeout(zegar),
    matchMedia: () => ({ matches: false, addEventListener: nic, removeEventListener: nic }),
  };

  dokument.defaultView = okno;
  vi.stubGlobal('window', okno);
  vi.stubGlobal('document', dokument);
  vi.stubGlobal('HTMLElement', Element);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
}

export const naEkranie = (zdarzenie: () => void): void => {
  act(() => {
    zdarzenie();
  });
};

const poObietnicach = (): Promise<void> => new Promise((dalej) => { setImmediate(dalej); });

export const naEkraniePoObietnicach = (zdarzenie: () => void): Promise<void> => act(async () => {
  zdarzenie();
  await poObietnicach();
});

export interface Strona<Wlasciwosci> {
  readonly pokaz: (wlasciwosci: Wlasciwosci) => void;
  readonly pokazPoObietnicach: (wlasciwosci: Wlasciwosci) => Promise<void>;
  readonly tekst: () => string;
  readonly zamknij: () => void;
}

export function strona<Wlasciwosci extends object>(komponent: FunctionComponent<Wlasciwosci>): Strona<Wlasciwosci> {
  podstawStrone();
  const miejsce = document.createElement('div');
  const korzen = createRoot(miejsce);
  const narysuj = (wlasciwosci: Wlasciwosci) => (): void => korzen.render(createElement(komponent, wlasciwosci));

  return {
    pokaz: (wlasciwosci) => naEkranie(narysuj(wlasciwosci)),
    pokazPoObietnicach: (wlasciwosci) => naEkraniePoObietnicach(narysuj(wlasciwosci)),
    tekst: () => miejsce.textContent,
    zamknij: () => naEkranie(() => korzen.unmount()),
  };
}
