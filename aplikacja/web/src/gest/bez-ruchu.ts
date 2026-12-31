import type { PointerEvent as ZdarzenieReacta } from 'react';
import { chwyc, type Sposob } from './w-reku.ts';

const NIE_PRZEJMUJE: Sposob = { przejmuje: 'nigdy', prog: 'jak przy kliknieciu' };

const NIC = (): void => undefined;

export const suwak = (chwycony: () => void, puszczony: () => void) => (e: ZdarzenieReacta<HTMLInputElement>): void => chwyc(e.nativeEvent, e.currentTarget, 'suwak', () => {
  chwycony();

  return { rusz: NIC, pusc: puszczony, odwolaj: puszczony };
}, NIE_PRZEJMUJE);

export const stukniecie = (zrob: () => void) => (e: ZdarzenieReacta): void => {
  if (e.pointerType === 'mouse') return;
  chwyc(e.nativeEvent, e.currentTarget, 'stukniecie', () => ({ rusz: NIC, pusc: (_, ruszyl) => { if (!ruszyl) zrob(); }, odwolaj: NIC }), NIE_PRZEJMUJE);
};
