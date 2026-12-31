import { vi } from 'vitest';

type Sluchacz = (zdarzenie: Event) => void;

type Opcje = boolean | { readonly capture?: boolean; readonly signal?: AbortSignal };

interface Zapisany {
  readonly typ: string;
  readonly sluchacz: Sluchacz;
  readonly wDol: boolean;
}

interface Miejsce {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

const HTML = 'http://www.w3.org/1999/xhtml';

let szerokosc = 0;

export const ustawSzerokosc = (px: number): void => { szerokosc = px; };

const zatrzymane = new WeakSet<Event>();

let zmian = 0;

export const ileZmianStrony = (): number => zmian;

class Nadawca {
  sluchacze: readonly Zapisany[] = [];

  addEventListener(typ: string, sluchacz: Sluchacz, opcje: Opcje = false): void {
    const zapisany = { typ, sluchacz, wDol: opcje === true || (opcje !== false && opcje.capture === true) };
    this.sluchacze = [...this.sluchacze, zapisany];

    if (opcje !== true && opcje !== false) opcje.signal?.addEventListener('abort', () => { this.sluchacze = this.sluchacze.filter((s) => s !== zapisany); });
  }

  removeEventListener(typ: string, sluchacz: Sluchacz): void {
    this.sluchacze = this.sluchacze.filter((s) => s.typ !== typ || s.sluchacz !== sluchacz);
  }

  wywolaj(zdarzenie: Event, wDol: boolean): void {
    for (const s of this.sluchacze) if (s.typ === zdarzenie.type && s.wDol === wDol && !zatrzymane.has(zdarzenie)) s.sluchacz(zdarzenie);
  }
}

export class Wezel extends Nadawca {
  readonly nodeType: number = 1;
  readonly nodeName: string = '';
  parentNode: Wezel | null = null;
  childNodes: readonly Wezel[] = [];

  get ownerDocument(): typeof dokument {
    return dokument;
  }

  get firstChild(): Wezel | null {
    return this.childNodes[0] ?? null;
  }

  get lastChild(): Wezel | null {
    return this.childNodes.at(-1) ?? null;
  }

  get nextSibling(): Wezel | null {
    const obok = this.parentNode?.childNodes ?? [];

    return obok[obok.indexOf(this) + 1] ?? null;
  }

  get textContent(): string {
    return this.childNodes.map((w) => w.textContent).join('');
  }

  set textContent(tekst: string) {
    this.childNodes = [];

    if (tekst !== '') this.appendChild(new Napis(tekst));
  }

  appendChild(w: Wezel): Wezel {
    return this.insertBefore(w, null);
  }

  insertBefore(w: Wezel, przed: Wezel | null): Wezel {
    w.parentNode?.removeChild(w);
    zmian += 1;
    const i = przed === null ? this.childNodes.length : this.childNodes.indexOf(przed);
    this.childNodes = this.childNodes.toSpliced(i, 0, w);
    w.parentNode = this;

    return w;
  }

  removeChild(w: Wezel): Wezel {
    zmian += 1;

    if (w.contains(dokument.activeElement)) dokument.activeElement = cialo;
    this.childNodes = this.childNodes.filter((q) => q !== w);
    w.parentNode = null;

    return w;
  }

  contains(w: Wezel | null): boolean {
    return w !== null && (w === this || this.contains(w.parentNode));
  }

  getRootNode(): typeof dokument {
    return dokument;
  }
}

class Napis extends Wezel {
  override readonly nodeType = 3;
  override readonly nodeName = '#text';
  private napis: string;

  constructor(tekst: string) {
    super();
    this.napis = tekst;
  }

  get nodeValue(): string {
    return this.napis;
  }

  set nodeValue(tekst: string) {
    zmian += 1;
    this.napis = tekst;
  }

  override get textContent(): string {
    return this.nodeValue;
  }

  override set textContent(tekst: string) {
    this.nodeValue = tekst;
  }
}

const osobno = (selektory: string): string[] => selektory.split(/,(?![^(]*\))/u).map((selektor) => selektor.trim());

const zMyslnikami = (nazwa: string): string => `data-${nazwa.replaceAll(/[A-Z]/gu, (litera) => `-${litera.toLowerCase()}`)}`;

export class Element extends Wezel {
  override readonly nodeName: string;
  readonly tagName: string;
  readonly localName: string;
  readonly namespaceURI: string;
  readonly style = { setProperty: () => undefined, removeProperty: () => undefined };
  readonly clientHeight = 800;
  readonly dataset: Record<string, string | undefined>;
  private readonly atrybuty = new Map<string, string>();

  constructor(nazwa: string, przestrzen: string) {
    super();
    this.localName = nazwa;
    this.namespaceURI = przestrzen;
    this.tagName = przestrzen === HTML ? nazwa.toUpperCase() : nazwa;
    this.nodeName = this.tagName;
    const { atrybuty } = this;

    this.dataset = new Proxy<Record<string, string | undefined>>({}, {
      get: (_, nazwaDanej) => atrybuty.get(zMyslnikami(String(nazwaDanej))),
      set: (_, nazwaDanej, wartosc) => {
        atrybuty.set(zMyslnikami(String(nazwaDanej)), String(wartosc));

        return true;
      },
      deleteProperty: (_, nazwaDanej) => {
        atrybuty.delete(zMyslnikami(String(nazwaDanej)));

        return true;
      },
    });
  }

  get clientWidth(): number {
    return szerokosc;
  }

  get ariaRoleDescription(): string | null {
    return this.getAttribute('aria-roledescription');
  }

  getAttribute(nazwa: string): string | null {
    return this.atrybuty.get(nazwa) ?? null;
  }

  setAttribute(nazwa: string, wartosc: string | number | boolean): void {
    zmian += 1;
    this.atrybuty.set(nazwa, String(wartosc));
  }

  removeAttribute(nazwa: string): void {
    zmian += 1;
    this.atrybuty.delete(nazwa);
  }

  hasAttribute(nazwa: string): boolean {
    return this.atrybuty.has(nazwa);
  }

  getAttributeNames(): string[] {
    return [...this.atrybuty.keys()];
  }

  matches(selektory: string): boolean {
    return osobno(selektory).some((selektor) => {
      const [, nazwa = '', warunki = '', wykluczone = ''] = /^([a-z]*)((?:\[[^\]]+\])*)(?::not\((.+)\))?$/u.exec(selektor) ?? [];

      return `${nazwa}${warunki}` !== '' && ['', this.localName].includes(nazwa) && this.maAtrybuty(warunki) && (wykluczone === '' || !this.matches(wykluczone));
    });
  }

  private maAtrybuty(warunki: string): boolean {
    return [...warunki.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/gu)].every(([, klucz = '', wartosc]) => this.hasAttribute(klucz) && (wartosc === undefined || this.getAttribute(klucz) === wartosc));
  }

  closest(selektory: string): Element | null {
    if (this.matches(selektory)) return this;

    return this.parentNode instanceof Element ? this.parentNode.closest(selektory) : null;
  }

  querySelectorAll(selektory: string): Element[] {
    return this.childNodes.flatMap((w) => (w instanceof Element ? [...(w.matches(selektory) ? [w] : []), ...w.querySelectorAll(selektory)] : []));
  }

  querySelector(selektory: string): Element | null {
    return this.querySelectorAll(selektory)[0] ?? null;
  }

  getBoundingClientRect(): Miejsce {
    return { left: 0, top: 0, width: 0, height: 0 };
  }

  get isConnected(): boolean {
    return cialo.contains(this);
  }

  setPointerCapture(): void {
    przechwyc(this);
  }

  releasePointerCapture(): void {
    if (przechwycony === this) pusc(this);
  }

  hasPointerCapture(): boolean {
    return przechwycony === this;
  }

  focus(): void {
    const poprzedni = dokument.activeElement;

    if (poprzedni === this) return;
    dokument.activeElement = this;
    nadaj('focusout', poprzedni, { relatedTarget: this });
    nadaj('focusin', this, { relatedTarget: poprzedni });
  }

  blur(): void {
    if (dokument.activeElement !== this) return;
    dokument.activeElement = cialo;
    nadaj('focusout', this, { relatedTarget: null });
  }
}

export class Pole extends Element {
  type = 'text';
  selectionStart = 0;
  selectionEnd = 0;
  private tekst = '';

  get value(): string {
    return this.tekst;
  }

  set value(tekst: string) {
    zmian += 1;
    this.tekst = tekst;
  }

  select(): void {
    this.selectionEnd = this.tekst.length;
  }

  wpisz(tekst: string): void {
    zmian += 1;
    this.tekst = tekst;
    nadaj('input', this, {});
  }
}

class Przycisk extends Element {}

const utworz = (przestrzen: string, nazwa: string): Element => new (nazwa === 'input' ? Pole : nazwa === 'button' ? Przycisk : Element)(nazwa, przestrzen);

const cialo = new Element('body', HTML);

let przechwycony: Element | null = null;

const przechwyc = (element: Element): void => { przechwycony = element; };

function pusc(gdzie: Element | typeof dokument): void {
  przechwycony = null;
  nadaj('lostpointercapture', gdzie, { pointerId: 1, pointerType: 'mouse', buttons: 0 });
}

export const odejdzDoInnegoOkna = (): void => nadaj('blur', okno, {});

export const zgubWskaznik = (): void => przechwycony?.releasePointerCapture();

export function powiedzOZnikniecu(): void {
  if (przechwycony?.isConnected === false) pusc(dokument);
}

export const podWskaznikiem = (element: Element | null): Element => przechwycony ?? element ?? cialo;

const bezRuchu = { matches: true, addEventListener: () => undefined, removeEventListener: () => undefined };

const okno = Object.assign(new Nadawca(), {
  HTMLIFrameElement: class extends Element {},
  HTMLElement: Element,
  matchMedia: () => bezRuchu,
  getComputedStyle: () => ({ getPropertyValue: () => '0ms' }),
  location: { search: '', hash: '', href: 'http://localhost/', pathname: '/' },
});

const dokument = Object.assign(new Nadawca(), {
  nodeType: 9, nodeName: '#document', visibilityState: 'visible', oninput: null, defaultView: okno, body: cialo, documentElement: new Element('html', HTML), activeElement: cialo,
  createElement: (nazwa: string): Element => utworz(HTML, nazwa),
  createElementNS: utworz,
  createTextNode: (tekst: string): Napis => new Napis(tekst),
  querySelector: (selektor: string): Element | null => cialo.querySelector(selektor),
});

type Dane = Record<string, string | number | boolean | Wezel | null | (() => void)>;

export function nadaj(typ: string, cel: Element | typeof dokument | typeof okno, dane: Dane): void {
  const zdarzenie = new Event(typ, { bubbles: true, cancelable: true });
  Object.defineProperties(zdarzenie, Object.fromEntries(Object.entries({ ...dane, target: cel, stopImmediatePropagation: () => { zatrzymane.add(zdarzenie); zdarzenie.stopPropagation(); } }).map(([nazwa, value]) => [nazwa, { value }])));
  const droga: Nadawca[] = cel === okno ? [okno] : [dokument, okno];

  for (let w: Wezel | null = cel instanceof Element && cialo.contains(cel) ? cel : null, i = 0; w !== null; w = w.parentNode, i++) droga.splice(i, 0, w);

  for (const [wDol, kolejno] of [[true, droga.toReversed()], [false, droga]] as const) {
    for (const nadawca of kolejno) if (!zdarzenie.cancelBubble && !zatrzymane.has(zdarzenie)) nadawca.wywolaj(zdarzenie, wDol);
  }
}

let bledy: readonly string[] = [];

export function zabierzBledy(): readonly string[] {
  const zebrane = bledy;
  bledy = [];

  return zebrane;
}

export const aktywny = (): Element => dokument.activeElement;

export function znajdz(selektor: string): Element {
  const element = cialo.querySelector(selektor);

  if (element === null) throw new Error(`Na ekranie nie ma ${selektor}.`);

  return element;
}

const obserwator = class {
  observe(): void {}

  disconnect(): void {}
};

for (const [nazwa, wartosc] of Object.entries({
  window: Object.assign(okno, { document: dokument }), document: dokument, Element, HTMLElement: Element, SVGElement: Element, HTMLInputElement: Pole, HTMLButtonElement: Przycisk, HTMLTextAreaElement: class extends Element {},
  ResizeObserver: obserwator, MutationObserver: obserwator, matchMedia: okno.matchMedia, getComputedStyle: okno.getComputedStyle, CSS: { escape: (tekst: string) => tekst },
  requestAnimationFrame: () => 0,
  cancelAnimationFrame: () => undefined,
  reportError: (blad: Error) => { bledy = [...bledy, blad.message]; },
})) vi.stubGlobal(nazwa, wartosc);

export const znajdzWszystkie = (selektor: string): Element[] => cialo.querySelectorAll(selektor);
