import { flushSync } from 'react-dom';
import { aktywny, nadaj, podWskaznikiem, Pole, zgubWskaznik, type Element } from './atrapa-dom.ts';
import type { Px } from './ekran.ts';

const ODSTEP_MS = 500;

let teraz = 0;

let gdzie: Px = [0, 0];

function wskaznik(typ: string, element: Element | null, przyciski: 0 | 1): void {
  teraz += ODSTEP_MS;
  const dane = { pointerId: 1, pointerType: 'mouse', button: typ === 'pointermove' ? -1 : 0, buttons: przyciski, clientX: gdzie[0], clientY: gdzie[1], timeStamp: teraz, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false };
  flushSync(() => nadaj(typ, podWskaznikiem(element), dane));
}

let wcisnieta: 0 | 1 = 0;

export const mysz = {
  zapomnij: (): void => { wcisnieta = 0; },
  najedz: (element: Element, px: Px): void => {
    gdzie = px;
    wskaznik('pointermove', element, wcisnieta);
  },
  wcisnij: (element: Element, px: Px): void => {
    gdzie = px;
    wcisnieta = 1;
    wskaznik('pointerdown', element, 1);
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

export const cofnij = (): void => flushSync(() => nadaj('keydown', aktywny(), { key: 'z', code: 'KeyZ', altKey: false, ctrlKey: true, metaKey: false, shiftKey: false }));

export function wpiszWPole(tekst: string): void {
  const pole = aktywny();

  if (!(pole instanceof Pole)) throw new Error('Żadne pole nie czeka na liczbę.');
  flushSync(() => pole.wpisz(tekst));
}
