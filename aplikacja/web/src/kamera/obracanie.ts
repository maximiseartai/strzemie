import type { MouseEvent, PointerEvent } from 'react';
import { reka } from './ekran.ts';

export const OBRACANIE = {
  onContextMenu: (e: MouseEvent) => e.preventDefault(),
  onPointerDown: (e: PointerEvent) => {
    if ((e.target instanceof Element && e.target.closest('button')) || !reka.przyjmie(e)) return;
    reka.poloz(e, e.pointerType === 'touch' || e.button === 0 ? 'obrot' : 'przesuniecie');
  },
  onPointerMove: (e: PointerEvent) => { reka.rusz(e); },
  onPointerUp: (e: PointerEvent) => reka.pusc(e),
  onPointerCancel: (e: PointerEvent) => reka.pusc(e),
};
