import type { DaneStopy, DoborStopy } from '@strzemie/silnik';
import Szukacz from './dobor.worker.ts?worker&inline';

/** Wątek rusza przy pierwszym szukaniu, a jego kod jest w pliku tego widoku, więc działa też po zatrzymaniu serwera. */
let szukacz: Worker | null = null;
let czeka: ((w: DoborStopy) => void) | null = null;

export function dobierz(dane: DaneStopy): Promise<DoborStopy> {
  if (!szukacz) {
    szukacz = new Szukacz();
    szukacz.onmessage = ({ data }: MessageEvent<DoborStopy>) => czeka?.(data);
    szukacz.onerror = () => czeka?.({ ok: false, powod: 'Nie udało się znaleźć stopy. Zmień wymiary ręcznie.' });
  }
  const w = szukacz;
  return new Promise((gotowe) => {
    czeka = gotowe;
    w.postMessage(dane);
  });
}
