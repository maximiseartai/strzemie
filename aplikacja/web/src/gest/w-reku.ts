import { flushSync } from 'react-dom';
import { naZmianeDokumentu, przerwijNaEkranie, sesjaEkranu, zakoncz } from '../stan/dokument.ts';
import { create } from '../stan/magazyn.ts';
import { wPolu } from '../ui/w-polu.ts';

export type Klawisz = 'puszcza' | 'zostaje' | { readonly co: 'oddaje'; readonly przedtem: () => void } | { readonly co: 'zamiast'; readonly zrob: () => void };

export interface Rzecz {
  readonly rusz: (e: PointerEvent) => void;
  readonly pusc: (e: PointerEvent, ruszyl: boolean) => void;
  readonly odwolaj: () => void;
  readonly klawisz?: (key: string) => Klawisz;
  readonly trzymaJeszcze?: () => boolean;
}

export interface Niesiona {
  readonly odloz: () => void;
  readonly klawisz: (key: string, skrot: boolean) => 'zostaje' | 'odklada' | 'tylko odklada' | { readonly co: 'zamiast'; readonly zrob: () => void };
}

export interface Sposob {
  readonly przejmuje: 'od razu' | 'w ruchu' | 'nigdy';
  readonly prog: 'jak przy kliknieciu' | 'zaden';
}

interface Trwa {
  readonly rzecz: Rzecz;
  readonly przejmuje: Sposob['przejmuje'];
  readonly progPx: number;
  readonly krok: string;
  readonly sesja: string;
  readonly wskaznik: number;
  readonly element: Element;
  readonly od: PointerEvent;
  readonly sluchanie: AbortController;
  ostatni: PointerEvent;
  ruszyl: boolean;
}

const PROG_PX = { mysz: 4, dotyk: 10 } as const;

const JAK_PRZY_KLIKNIECIU: Sposob = { przejmuje: 'od razu', prog: 'jak przy kliknieciu' };

const SAM_NIC_NIE_ROBI = new Set(['Shift', 'Alt', 'Control', 'Meta', 'CapsLock']);

export const useWReku = create<{ readonly co: string | null; readonly pola: number }>(() => ({ co: null, pola: 0 }));

let trwa: Trwa | null = null;

let niesiona: { readonly rzecz: Niesiona; readonly element: Element; readonly sesja: string } | null = null;

let numer = 0;

function zakonczTak(jak: (t: Trwa) => void, przejmuje: Element | null = null): boolean {
  const t = trwa;

  if (t === null) return false;
  trwa = null;
  t.sluchanie.abort();

  if (t.element !== przejmuje && t.element.hasPointerCapture(t.wskaznik)) t.element.releasePointerCapture(t.wskaznik);

  try {
    flushSync(() => jak(t));
  } finally {
    zakoncz();
    useWReku.setState({ co: null });
  }

  return true;
}

export const odwolaj = (przejmuje: Element | null = null): boolean => zakonczTak(({ rzecz, krok }) => {
  przerwijNaEkranie(krok);
  rzecz.odwolaj();
}, przejmuje);

export const pusc = (): boolean => zakonczTak(({ rzecz, ostatni, ruszyl }) => rzecz.pusc(ostatni, ruszyl));

export function odlozNiesiona(): void {
  const byla = niesiona;
  niesiona = null;
  byla?.rzecz.odloz();
}

export const postawNiesiona = (): void => { niesiona = null; };

export function podnies(element: Element, rzecz: Niesiona): void {
  odwolaj();
  odlozNiesiona();
  niesiona = { rzecz, element, sesja: sesjaEkranu() };
}

export const naKoniecGestu = (zrob: () => void): (() => void) => useWReku.subscribe(({ co }, przedtem) => { if (co === null && przedtem.co !== null) zrob(); });

export function trzymaCos(): boolean {
  if (trwa?.element.isConnected === false) odwolaj();

  return trwa !== null;
}

export function otwartePole(): () => void {
  useWReku.setState(({ pola }) => ({ pola: pola + 1 }));

  return () => useWReku.setState(({ pola }) => ({ pola: pola - 1 }));
}

export const zajete = (): boolean => trzymaCos() || useWReku.getState().pola > 0;

const swoj = (t: Trwa, e: PointerEvent): boolean => e.pointerId === t.wskaznik || t.rzecz.trzymaJeszcze !== undefined;

const puszczonoPozaOknem = (t: Trwa, e: PointerEvent): boolean => e.pointerType === 'mouse' && e.buttons === 0 && !t.element.hasPointerCapture(e.pointerId);

function naRuch(e: PointerEvent): void {
  if (trwa === null || !swoj(trwa, e)) return;

  if (e.type === 'pointermove' && puszczonoPozaOknem(trwa, e)) return void pusc();
  trwa.ostatni = e;
  const droga = Math.hypot(e.clientX - trwa.od.clientX, e.clientY - trwa.od.clientY);
  trwa.ruszyl ||= droga > 0 && droga >= trwa.progPx;
  const { rzecz, ruszyl } = trwa;

  if (ruszyl && trwa.przejmuje === 'w ruchu' && !trwa.element.hasPointerCapture(e.pointerId)) trwa.element.setPointerCapture(e.pointerId);

  if (ruszyl || rzecz.trzymaJeszcze) flushSync(() => rzecz.rusz(e));
}

function naPuszczenie(e: PointerEvent): void {
  if (trwa === null || !swoj(trwa, e)) return;
  const { rzecz } = trwa;

  if (rzecz.trzymaJeszcze) {
    flushSync(() => rzecz.pusc(e, trwa?.ruszyl === true));

    if (!rzecz.trzymaJeszcze()) zakonczTak(() => undefined);

    return;
  }

  naRuch(e);
  zakonczTak(({ ruszyl }) => rzecz.pusc(e, ruszyl));
}

function naZgube(e: PointerEvent): void {
  if (trwa === null || !swoj(trwa, e)) return;

  if (trwa.rzecz.trzymaJeszcze) naPuszczenie(e);
  else odwolaj();
}

function naUtrate(e: PointerEvent): void {
  if (trwa === null || trwa.przejmuje === 'nigdy' || trwa.element.hasPointerCapture(e.pointerId)) return;

  if (!trwa.element.isConnected) return void odwolaj();

  if (swoj(trwa, e) && e.buttons === 0 && !trwa.rzecz.trzymaJeszcze) return void pusc();
  naZgube(e);
}

export function chwyc(e: PointerEvent, element: Element, co: string, utworz: (krok: string) => Rzecz | null, { przejmuje, prog }: Sposob = JAK_PRZY_KLIKNIECIU): void {
  odwolaj(element);

  if (niesiona !== null && niesiona.element !== element) odlozNiesiona();
  numer++;
  const krok = `${co}:${numer}`;
  const rzecz = utworz(krok);

  if (rzecz === null) return;
  const sluchanie = new AbortController();
  trwa = { rzecz, przejmuje, progPx: prog === 'zaden' ? 0 : PROG_PX[e.pointerType === 'touch' ? 'dotyk' : 'mysz'], krok, sesja: sesjaEkranu(), wskaznik: e.pointerId, element, od: e, ostatni: e, ruszyl: false, sluchanie };

  if (przejmuje === 'od razu') element.setPointerCapture(e.pointerId);

  const sluchaj = (typ: 'pointermove' | 'pointerup' | 'pointercancel' | 'lostpointercapture', zrob: (ruch: PointerEvent) => void): void => window.addEventListener(typ, zrob, { capture: true, signal: sluchanie.signal });
  sluchaj('pointermove', naRuch);
  sluchaj('pointerup', naPuszczenie);
  sluchaj('pointercancel', naZgube);
  sluchaj('lostpointercapture', naUtrate);
  window.addEventListener('blur', () => odwolaj(), { signal: sluchanie.signal });
  useWReku.setState({ co });
}

function klawiszTrzymanej(e: KeyboardEvent, { rzecz }: Trwa): 'idzie dalej' | 'zalatwiony' {
  const skrot = e.ctrlKey || e.metaKey || e.altKey;
  const decyzja = e.key === 'Escape' ? ({ co: 'zamiast', zrob: odlozNiesiona } as const) : skrot ? 'puszcza' : (rzecz.klawisz?.(e.key) ?? 'puszcza');

  if (decyzja === 'zostaje') return 'zalatwiony';

  if (decyzja === 'puszcza') {
    pusc();

    return 'idzie dalej';
  }

  if (decyzja.co === 'oddaje') {
    zakonczTak(decyzja.przedtem);

    return 'zalatwiony';
  }

  odwolaj();
  decyzja.zrob();
  polknij(e);

  return 'zalatwiony';
}

const naPrzycisku = (e: KeyboardEvent): boolean => e.target instanceof HTMLButtonElement && (e.key === 'Enter' || e.key === ' ');

function polknij(e: KeyboardEvent): void {
  e.preventDefault();
  e.stopImmediatePropagation();
}

function klawiszNiesionej(e: KeyboardEvent, { klawisz }: Niesiona): void {
  const decyzja = e.key === 'Escape' ? 'tylko odklada' : klawisz(e.key, e.ctrlKey || e.metaKey || e.altKey);

  if (decyzja === 'zostaje') return;

  if (decyzja === 'odklada') return odlozNiesiona();

  if (decyzja === 'tylko odklada') odlozNiesiona();
  else decyzja.zrob();
  polknij(e);
}

function naKlawisz(e: KeyboardEvent): void {
  if (SAM_NIC_NIE_ROBI.has(e.key)) return;

  if (trwa !== null && trwa.przejmuje !== 'nigdy' && klawiszTrzymanej(e, trwa) === 'zalatwiony') return;

  if (niesiona !== null && !wPolu(e.target) && !naPrzycisku(e)) klawiszNiesionej(e, niesiona.rzecz);
}

if ('window' in globalThis) {
  window.addEventListener('keydown', naKlawisz, { capture: true });
  window.addEventListener('blur', odlozNiesiona);
}

naZmianeDokumentu(() => {
  if (trwa !== null && sesjaEkranu() !== trwa.sesja) odwolaj();

  if (niesiona !== null && sesjaEkranu() !== niesiona.sesja) odlozNiesiona();
});
