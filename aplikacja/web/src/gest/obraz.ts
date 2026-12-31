import type { Okno } from '../kamera/prawo.ts';
import type { RekaKamery } from '../kamera/reka.ts';
import type { Rzecz } from './w-reku.ts';

interface PrzyObrazie {
  readonly klik: (e: PointerEvent) => void;
  readonly wRuchu: (tak: boolean) => void;
}

const NIC: PrzyObrazie = { klik: () => undefined, wRuchu: () => undefined };

export const obrazWReku = <O extends Okno>(reka: RekaKamery<O>, { klik, wRuchu }: PrzyObrazie = NIC): Rzecz => ({
  rusz: (e) => {
    reka.rusz(e);

    if (reka.ruszyla) wRuchu(true);
  },
  pusc: (e) => {
    const { ruszyla } = reka;
    reka.pusc(e);
    wRuchu(false);

    if (!ruszyla && e.type === 'pointerup') klik(e);
  },
  odwolaj: () => {
    reka.odloz();
    wRuchu(false);
  },
  trzymaJeszcze: () => reka.maPalec,
});

export const obrazPoRuszeniu = <O extends Okno>(reka: RekaKamery<O>): Rzecz => ({
  rusz: (e) => {
    if (reka.maPalec) reka.rusz(e);
    else if (reka.przyjmie(e)) reka.poloz(e, 'obrot');
  },
  pusc: (e) => reka.pusc(e),
  odwolaj: () => reka.odloz(),
});
