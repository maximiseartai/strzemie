import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { vi } from 'vitest';

const nic = (): void => undefined;

function Ramka(): void {
  throw new Error('Test nie rysuje ramek.');
}

function ekranBezRysowania(): void {
  const dokument = { nodeType: 9, addEventListener: nic, removeEventListener: nic, activeElement: null, body: null, defaultView: {}, createElement: () => ({ nodeType: 1, nodeName: 'DIV', tagName: 'DIV', ownerDocument: dokument, addEventListener: nic, removeEventListener: nic, textContent: '', firstChild: null, lastChild: null }) };
  const okno = { document: dokument, addEventListener: nic, removeEventListener: nic, HTMLIFrameElement: Ramka };
  dokument.defaultView = okno;
  vi.stubGlobal('window', okno);
  vi.stubGlobal('document', dokument);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
}

export interface Zamontowany<Pytanie, Wynik> {
  readonly widac: () => Wynik | undefined;
  readonly zmien: (pytanie: Pytanie) => void;
  readonly zmienPoObietnicach: (pytanie: Pytanie) => Promise<void>;
  readonly odmontuj: () => void;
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

export function zamontuj<Pytanie, Wynik>(hak: (pytanie: Pytanie) => Wynik): Zamontowany<Pytanie, Wynik> {
  ekranBezRysowania();
  const korzen = createRoot(document.createElement('div'));
  let widac: Wynik | undefined;

  function Ekran({ pytanie }: { readonly pytanie: Pytanie }) {
    widac = hak(pytanie);

    return null;
  }

  return {
    widac: () => widac,
    zmien: (pytanie) => naEkranie(() => korzen.render(createElement(Ekran, { pytanie }))),
    zmienPoObietnicach: (pytanie) => naEkraniePoObietnicach(() => korzen.render(createElement(Ekran, { pytanie }))),
    odmontuj: () => {
      naEkranie(() => korzen.unmount());
      widac = undefined;
    },
  };
}
