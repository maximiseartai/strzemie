import type { PointerEvent as ZdarzenieReacta } from 'react';
import { nieZDymka } from './tutaj.ts';
import { trzymaCos } from './w-reku.ts';

const NIC = (): void => undefined;

const najezdza = (e: { readonly pointerType: string }): boolean => e.pointerType !== 'touch' && !trzymaCos();

export const najechanie = <E extends Element>(nad: (e: ZdarzenieReacta<E>) => void, poza: () => void = NIC) => ({
  onPointerMove: (e: ZdarzenieReacta<E>): void => { if (nieZDymka(e) && najezdza(e)) nad(e); },
  onPointerLeave: (): void => { if (!trzymaCos()) poza(); },
});

export function sluchajNajechania(el: HTMLElement, nad: (e: PointerEvent) => void, poza: (e: PointerEvent) => void): () => void {
  const sluchanie = new AbortController();
  el.addEventListener('pointermove', (e) => { if (najezdza(e)) nad(e); }, { signal: sluchanie.signal });
  el.addEventListener('pointerleave', (e) => { if (najezdza(e)) poza(e); }, { signal: sluchanie.signal });

  return () => sluchanie.abort();
}
