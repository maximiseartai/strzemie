import type { FocusEvent, MouseEvent, PointerEvent as ZdarzenieReacta } from 'react';
import { flushSync } from 'react-dom';
import { obrazJedzie, reka } from '../kamera/ekran.ts';
import type { Px } from '../kamera/rzut.ts';
import { obrazWReku } from './obraz.ts';
import { nieZDymka } from './tutaj.ts';
import { chwyc, trzymaCos, type Klawisz, type Rzecz } from './w-reku.ts';

export interface RzeczNaRysunku {
  readonly co: 'rzecz';
  readonly rusz: (gdzie: Px, dokladnie: boolean) => void;
  readonly pusc: (gdzie: Px, ruszyl: boolean) => void;
  readonly odwolaj: () => void;
  readonly klawisz?: (key: string) => Klawisz;
}

export interface Tlo {
  readonly co: 'obrot' | 'przesuniecie';
  readonly klik: (gdzie: Px) => void;
}

export interface Wcisniecie {
  readonly gdzie: Px;
  readonly dotyk: boolean;
  readonly shift: boolean;
  readonly krok: string;
  readonly cel: Element | null;
  readonly obrazStoi: boolean;
}

export interface Rysunek {
  readonly element: () => HTMLElement | null;
  readonly gotowy: () => boolean;
  readonly zatwierdzWpis: (gdzie: Px, dotyk: boolean) => 'zuzylo klik' | 'gest zaczyna sie';
  readonly zacznij: (w: Wcisniecie) => RzeczNaRysunku | Tlo;
  readonly najedz: (gdzie: Px, dotyk: boolean) => void;
  readonly odjedz: () => void;
  readonly obrazWRuchu?: (tak: boolean) => void;
}

const NIC = (): void => undefined;

export const PRZESUWA_OBRAZ: Tlo = { co: 'przesuniecie', klik: NIC };

const NIE_ZACZYNAJA_GESTU = '[data-wpis], button, input';

function miejsce(el: HTMLElement, e: { readonly clientX: number; readonly clientY: number }): Px {
  const { left, top } = el.getBoundingClientRect();

  return [e.clientX - left, e.clientY - top];
}

const rzecza = (el: HTMLElement, rzecz: RzeczNaRysunku): Rzecz => ({
  rusz: (e) => rzecz.rusz(miejsce(el, e), e.altKey),
  pusc: (e, ruszyl) => {
    reka.pusc(e);
    rzecz.pusc(miejsce(el, e), ruszyl);
  },
  odwolaj: () => {
    if (!reka.oburacz) reka.odloz();
    rzecz.odwolaj();
  },
  klawisz: (key) => {
    const decyzja = rzecz.klawisz?.(key) ?? 'puszcza';

    if (decyzja === 'puszcza' || decyzja === 'zostaje' || decyzja.co === 'zamiast') return decyzja;

    return { co: 'oddaje', przedtem: () => { reka.odloz(); decyzja.przedtem(); } };
  },
});

export function gestyRysunku({ element, gotowy, zatwierdzWpis, zacznij, najedz, odjedz, obrazWRuchu = NIC }: Rysunek) {
  const obrazem = (el: HTMLElement, tlo: Tlo): Rzecz => obrazWReku(reka, { klik: (e) => tlo.klik(miejsce(el, e)), wRuchu: obrazWRuchu });

  const nacisnij = (zdarzenie: ZdarzenieReacta): void => {
    const { nativeEvent: e } = zdarzenie;
    const el = element();
    const cel = e.target instanceof Element ? e.target : null;

    if (el === null || !gotowy() || !nieZDymka(zdarzenie) || cel?.closest(NIE_ZACZYNAJA_GESTU) || !reka.przyjmie(e)) return;
    const gdzie = miejsce(el, e);
    const dotyk = e.pointerType === 'touch';
    const poWpisie = zatwierdzWpis(gdzie, dotyk);

    if (document.activeElement instanceof HTMLElement && document.activeElement !== el) document.activeElement.blur();
    el.dataset['mysz'] = '';
    el.focus({ preventScroll: true });

    if (poWpisie === 'zuzylo klik') return;
    const obrazStoi = !obrazJedzie();
    reka.poloz(e, 'rzecz');

    if (reka.oburacz) return chwyc(e, el, 'obraz', () => obrazem(el, PRZESUWA_OBRAZ));

    chwyc(e, el, 'rysunek', (krok) => {
      const przyciskObrazu = e.button === 1 || e.button === 2;
      const co = przyciskObrazu ? PRZESUWA_OBRAZ : zacznij({ gdzie, dotyk, shift: e.shiftKey, krok, cel, obrazStoi });

      if (co.co === 'rzecz') return rzecza(el, co);
      reka.trzymaj(co.co);

      return obrazem(el, co);
    });
  };

  return {
    onPointerDown: (e: ZdarzenieReacta) => flushSync(() => nacisnij(e)),
    onPointerMove: ({ nativeEvent: e }: ZdarzenieReacta) => {
      const el = element();

      if (el !== null && gotowy() && !trzymaCos()) flushSync(() => najedz(miejsce(el, e), e.pointerType === 'touch'));
    },
    onPointerLeave: ({ nativeEvent: e }: ZdarzenieReacta) => { if (e.pointerType !== 'touch' && !trzymaCos()) odjedz(); },
    onBlur: ({ currentTarget }: FocusEvent<HTMLElement>) => { delete currentTarget.dataset['mysz']; },
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
  };
}
