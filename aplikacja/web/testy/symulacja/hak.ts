import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { vi } from 'vitest';

const bezZdarzen = { addEventListener: () => undefined, removeEventListener: () => undefined };

function pustaStrona(): void {
  const strona = { ...bezZdarzen, nodeType: 9, activeElement: null, createElement: (nazwa: string) => ({ ...bezZdarzen, nodeType: 1, tagName: nazwa.toUpperCase(), namespaceURI: 'http://www.w3.org/1999/xhtml', ownerDocument: strona, textContent: '', firstChild: null }) };

  vi.stubGlobal('document', strona);
  vi.stubGlobal('window', { ...bezZdarzen, document: strona, setTimeout, clearTimeout, HTMLIFrameElement: EventTarget });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
}

export interface Hak<P, W> {
  readonly wynik: () => W;
  readonly podaj: (dane: P) => Promise<void>;
  readonly zrob: (zdarzenie: () => void) => Promise<void>;
  readonly zniknij: () => Promise<void>;
}

export async function uruchomHak<P, W>(hak: (dane: P) => W, poczatek: P): Promise<Hak<P, W>> {
  pustaStrona();
  const wyniki: W[] = [];

  const Czesc = ({ dane }: { readonly dane: P }): null => {
    wyniki.push(hak(dane));

    return null;
  };

  const korzen = createRoot(document.createElement('div'));
  const podaj = (dane: P): Promise<void> => act(async () => { korzen.render(createElement(Czesc, { dane })); });

  await podaj(poczatek);

  return {
    podaj,
    zrob: (zdarzenie) => act(async () => { zdarzenie(); }),
    zniknij: () => act(async () => { korzen.unmount(); }),
    wynik: () => {
      const [ostatni] = wyniki.slice(-1);

      if (ostatni === undefined) throw new Error('Hak jeszcze nic nie oddał.');

      return ostatni;
    },
  };
}
