import { vi } from 'vitest';
import { Element, Wezel } from './atrapa-dom.ts';

export const CISZA_MS = 250;

const KLATKA_MS = 16;

const PRZED = 2;

const PO = 4;

const bezRuchu = { animationName: 'none', animationDuration: '0s', transitionDuration: '0s', getPropertyValue: () => '0ms' };

const sciezka = (w: Wezel): readonly number[] => (w.parentNode ? [...sciezka(w.parentNode), w.parentNode.childNodes.indexOf(w)] : []);

function stoiPrzed(a: Wezel, b: Wezel): boolean {
  const [x, y] = [sciezka(a), sciezka(b)];
  const i = x.findIndex((nr, glebokosc) => nr !== y[glebokosc]);

  return i === -1 || (x[i] ?? 0) < (y[i] ?? 0);
}

const elementy = (w: Wezel): readonly Element[] => w.childNodes.filter((q) => q instanceof Element);

Object.defineProperties(Element.prototype, {
  children: { get(this: Element) { return elementy(this); } },
  parentElement: { get(this: Element) { return this.parentNode; } },
  compareDocumentPosition: { value(this: Element, inny: Element) { return stoiPrzed(this, inny) ? PO : PRZED; } },
  getAnimations: { value: () => [] },
  scrollIntoView: { value: () => undefined },
});

class WatekKtoryMilczy {
  addEventListener(): void {}

  removeEventListener(): void {}

  postMessage(): void {}

  terminate(): void {}
}

function naKlatke(zrob: (t: number) => void): number {
  setTimeout(() => zrob(performance.now()), KLATKA_MS);

  return 1;
}

const NOWE = {
  Node: Object.assign(Wezel, { DOCUMENT_POSITION_PRECEDING: PRZED, DOCUMENT_POSITION_FOLLOWING: PO, DOCUMENT_POSITION_CONTAINS: 8, DOCUMENT_POSITION_CONTAINED_BY: 16 }),
  Worker: WatekKtoryMilczy,
  getComputedStyle: () => bezRuchu,
  requestAnimationFrame: naKlatke,
  addEventListener: window.addEventListener.bind(window),
  removeEventListener: window.removeEventListener.bind(window),
};

for (const [nazwa, wartosc] of Object.entries(NOWE)) vi.stubGlobal(nazwa, wartosc);

Object.assign(window, NOWE, { Element });

const glowa = document.createElement('head');

Object.assign(document, { head: glowa, querySelectorAll: (selektor: string) => [...glowa.querySelectorAll(selektor), ...document.body.querySelectorAll(selektor)], getAnimations: () => [], fonts: { load: () => Promise.resolve([]), ready: Promise.resolve(), check: () => true, addEventListener: () => undefined, removeEventListener: () => undefined } });
