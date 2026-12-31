import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { rozpakujBajty, type Wezel } from '@strzemie/wymiana';
import { pobierzDoWorda } from '../src/docx/index.ts';
import { wymagany } from './program-z-ekranem.ts';

const STYL = { getPropertyValue: () => '', color: '', fontFamily: '', fontSize: '' };

const wymiar = { baseVal: { value: 100 } };

class Znacznik implements Wezel {
  readonly nodeName: string;

  readonly viewBox = { baseVal: { x: 0, y: 0, width: 100, height: 100 } };

  readonly width = wymiar;

  readonly height = wymiar;

  readonly style = {};

  childNodes: Wezel[] = [];

  constructor(nazwa: string) { this.nodeName = nazwa; }

  get textContent(): string { return this.childNodes.map((d) => d.textContent ?? '').join(''); }

  set textContent(tekst: string) { this.childNodes = [{ nodeName: '#text', textContent: tekst, childNodes: [] }]; }

  append(...dzieci: readonly Wezel[]): void { this.childNodes.push(...dzieci); }

  getAttribute(cecha: string): string | null { return this.nodeName === 'svg' && cecha === 'aria-label' ? 'Schemat' : null; }

  hasAttribute(cecha: string): boolean { return this.getAttribute(cecha) !== null; }

  getAttributeNames(): string[] { return []; }

  setAttribute(): void {}

  querySelectorAll(): Wezel[] { return []; }

  prepend(): void {}

  cloneNode(): Znacznik { return new Znacznik(this.nodeName); }

  click(): void {}

  getContext() { return { drawImage: () => undefined }; }

  toBlob(gotowe: (b: Blob) => void): void { gotowe(new Blob([new Uint8Array([1])])); }
}

const TRESC = 'word/document.xml';

function sekcja(zdanie: string) {
  const [element, akapit] = [document.createElement('section'), document.createElement('p')];
  akapit.textContent = zdanie;
  element.append(akapit, document.createElementNS('http://www.w3.org/2000/svg', 'svg'));

  return { element, akapit };
}

const strona = new EventTarget();

const zapisane: Blob[] = [];

let pierwszyObraz: PromiseWithResolvers<void>;

beforeEach(() => {
  zapisane.length = 0;
  pierwszyObraz = Promise.withResolvers<void>();
  vi.stubGlobal('document', { createElementNS: (_: string, nazwa: string) => new Znacznik(nazwa), createElement: (nazwa: string) => new Znacznik(nazwa), styleSheets: [], fonts: [] });
  vi.stubGlobal('getComputedStyle', () => STYL);
  vi.stubGlobal('XMLSerializer', class { readonly serializeToString = () => '<svg/>'; });
  vi.stubGlobal('Image', class {
    readonly naturalWidth = 1;

    readonly naturalHeight = 1;

    readonly decode = () => {
      strona.dispatchEvent(new Event('obraz'));

      return pierwszyObraz.promise;
    };
  });
  vi.stubGlobal('FileReader', class extends EventTarget { readonly result = 'data:,'; readonly readAsDataURL = () => { this.dispatchEvent(new Event('load')); }; });
  vi.spyOn(URL, 'createObjectURL').mockImplementation((plik) => {
    if (plik instanceof Blob) zapisane.push(plik);

    return 'blob:proba';
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.fails('dokument zmienia się, gdy Word się zapisuje: w pliku jest jedna belka, a nie początek jednej i koniec drugiej', async () => {
  const [pierwsza, druga] = [sekcja('Belka A, moment'), sekcja('Belka A, ścinanie')];
  const naObrazie = new Promise((gotowe) => { strona.addEventListener('obraz', gotowe, { once: true }); });
  const trwa = pobierzDoWorda({ nazwa: 'Belka A', norma: '', sekcje: [pierwsza, druga].map(({ element }) => ({ element, odNowejStrony: false })) });
  await Promise.race([naObrazie, trwa]);
  pierwsza.akapit.textContent = 'Belka B, moment';
  druga.akapit.textContent = 'Belka B, ścinanie';
  pierwszyObraz.resolve();
  await trwa;
  const plik = wymagany(zapisane[0], 'plik Worda');
  const czesc = await rozpakujBajty(new Uint8Array(await plik.arrayBuffer()), 'plik Worda');
  const tresc = new TextDecoder().decode(wymagany(await czesc(TRESC), TRESC));
  expect(['Belka A', 'Belka B'].filter((belka) => tresc.includes(`${belka}, `))).toHaveLength(1);
});
