import { zapis } from '@strzemie/silnik/zapis';

const ROZRZUT_BADAN = 0.3;

const KREPY_PONIZEJ = 10;

const NAJWIEKSZY_STOSUNEK_W_BADANIU = 2;

export interface PolozeniePasma {
  readonly ugiecieMm: number;
  readonly rozpietoscM: number;
  readonly wysokoscM: number;
}

export interface PasmoUgiecia {
  readonly odMm: number;
  readonly doMm: number;
  readonly smuklosc: number;
  readonly krepy: boolean;
}

export function pasmoUgiecia({ ugiecieMm, rozpietoscM, wysokoscM }: PolozeniePasma): PasmoUgiecia {
  const smuklosc = rozpietoscM / wysokoscM;
  const krepy = smuklosc < KREPY_PONIZEJ;

  return { odMm: ugiecieMm * (1 - ROZRZUT_BADAN), doMm: ugiecieMm * (krepy ? NAJWIEKSZY_STOSUNEK_W_BADANIU : 1 + ROZRZUT_BADAN), smuklosc, krepy };
}

export function zdaniePasma(polozenie: PolozeniePasma): string {
  const { odMm, doMm, smuklosc, krepy } = pasmoUgiecia(polozenie);
  const zakres = `Prawdziwe zwykle mieści się od ${zapis(odMm, 1)} do ${zapis(doMm, 1)}\u202Fmm`;

  return krepy ? `${zakres}: rygiel jest krótki i wysoki (L/h = ${zapis(smuklosc, 1)}), a rachunek z 7.4.3 pomija ścinanie.` : `${zakres}: o tyle rachunek mijał się z badaniami belek.`;
}
