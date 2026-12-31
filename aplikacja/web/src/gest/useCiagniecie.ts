import { useId, useLayoutEffect, useRef, type PointerEvent as ZdarzenieReacta } from 'react';
import { nieZDymka } from './tutaj.ts';
import { chwyc, useWReku, type Klawisz } from './w-reku.ts';

export interface Ruch<E extends Element = Element> {
  readonly clientX: number;
  readonly clientY: number;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
  readonly pointerType: string;
  readonly currentTarget: E;
}

type Przywroc = () => void;

export interface Ruchy<E extends Element> {
  readonly zacznij: (e: ZdarzenieReacta<E>, krok: string) => Przywroc | null;
  readonly rusz: (e: Ruch<E>) => void;
  readonly pusc?: (e: Ruch<E>) => void;
  readonly klawisz?: (key: string) => Klawisz;
}

export function useCiagniecie<E extends Element>(ruchy: Ruchy<E>, klik?: (e: Ruch<E>) => void) {
  const id = useId();
  const trzymany = useWReku((s) => s.co === id);
  const biezace = useRef(ruchy);

  useLayoutEffect(() => { biezace.current = ruchy; });

  const onPointerDown = (e: ZdarzenieReacta<E>): void => {
    if (e.button !== 0 || !e.isPrimary || !nieZDymka(e)) return;
    const { currentTarget } = e;
    const ruch = ({ clientX, clientY, altKey, shiftKey, pointerType }: PointerEvent): Ruch<E> => ({ clientX, clientY, altKey, shiftKey, pointerType, currentTarget });

    chwyc(e.nativeEvent, currentTarget, id, (krok) => {
      if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
      const odwolaj = ruchy.zacznij(e, krok);

      return odwolaj && {
        rusz: (r) => biezace.current.rusz(ruch(r)),
        pusc: (r, ruszyl) => {
          biezace.current.pusc?.(ruch(r));

          if (!ruszyl) klik?.(ruch(r));
        },
        odwolaj,
        klawisz: (key) => biezace.current.klawisz?.(key) ?? 'puszcza',
      };
    }, { przejmuje: 'od razu', prog: klik ? 'jak przy kliknieciu' : 'zaden' });
  };

  return { trzymany, onPointerDown };
}
