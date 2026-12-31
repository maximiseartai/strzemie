import { flushSync } from 'react-dom';
import { aktywny, nadaj, podWskaznikiem, Pole, zgubWskaznik, type Element } from './atrapa-dom.ts';
import type { Px } from './ekran.ts';

const ODSTEP_MS = 500;

type Przyciski = 0 | 1 | 4;

let teraz = 0;

let gdzie: Px = [0, 0];

function wskaznik(typ: string, element: Element | null, przyciski: Przyciski): void {
  teraz += ODSTEP_MS;
  const dane = { pointerId: 1, isPrimary: true, pointerType: 'mouse', button: typ === 'pointermove' ? -1 : przyciski === 4 ? 1 : 0, buttons: przyciski, clientX: gdzie[0], clientY: gdzie[1], timeStamp: teraz, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false };
  flushSync(() => nadaj(typ, podWskaznikiem(element), dane));
}

let wcisnieta: Przyciski = 0;

export const mysz = {
  zapomnij: (): void => { wcisnieta = 0; },
  najedz: (element: Element, px: Px): void => {
    gdzie = px;
    wskaznik('pointermove', element, wcisnieta);
  },
  wcisnij: (element: Element, px: Px, przycisk: 1 | 4 = 1): void => {
    gdzie = px;
    wcisnieta = przycisk;
    wskaznik('pointerdown', element, przycisk);
  },
  pusc: (element: Element | null, px: Px = gdzie): void => {
    gdzie = px;
    wcisnieta = 0;
    wskaznik('pointerup', element, 0);
    zgubWskaznik();
  },
  zgub: (): void => {
    wcisnieta = 0;
    flushSync(zgubWskaznik);
  },
  przerwij: (element: Element): void => {
    wcisnieta = 0;
    wskaznik('pointercancel', element, 0);
    zgubWskaznik();
  },
  gdzie: (): Px => gdzie,
};

export const klawisz = (key: string): void => flushSync(() => nadaj('keydown', aktywny(), { key, code: '', altKey: false, ctrlKey: false, metaKey: false, shiftKey: false }));

export const cyfraZAltem = (key: string): void => flushSync(() => nadaj('keydown', aktywny(), { key, code: `Digit${key}`, altKey: true, ctrlKey: false, metaKey: false, shiftKey: false }));

export const zAltem = (code: string): void => flushSync(() => nadaj('keydown', aktywny(), { key: '', code, altKey: true, ctrlKey: false, metaKey: false, shiftKey: false }));

export const zCtrl = (key: string): void => flushSync(() => nadaj('keydown', aktywny(), { key, code: `Key${key.toUpperCase()}`, altKey: false, ctrlKey: true, metaKey: false, shiftKey: false }));

export const cofnij = (): void => zCtrl('z');

export function wpiszWPole(tekst: string): void {
  const pole = aktywny();

  if (!(pole instanceof Pole)) throw new Error('Żadne pole nie czeka na liczbę.');
  flushSync(() => pole.wpisz(tekst));
}
