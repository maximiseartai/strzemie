import type { MouseEvent, PointerEvent } from 'react';
import { obrazWReku } from '../gest/obraz.ts';
import { chwyc } from '../gest/w-reku.ts';
import { reka } from './ekran.ts';

export const OBRACANIE = {
  onContextMenu: (e: MouseEvent) => e.preventDefault(),
  onPointerDown: ({ nativeEvent: e, currentTarget }: PointerEvent) => {
    if ((e.target instanceof Element && e.target.closest('button')) || !reka.przyjmie(e)) return;
    reka.poloz(e, e.pointerType === 'touch' || e.button === 0 ? 'obrot' : 'przesuniecie');
    chwyc(e, currentTarget, 'obraz', () => obrazWReku(reka));
  },
};
