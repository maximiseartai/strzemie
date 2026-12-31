import { useRozmiarTresci } from '../ui/rozmiar.ts';

/** Szerokość treści i całej kartki w pikselach CSS: 174 mm i 210 mm przy 96 pikselach na cal. */
export const SZER_TRESCI = 657;
const SZER_KARTKI = 794;

const CALA_KARTKA = { szer: SZER_KARTKI, wys: 0 };

export const formatDaty = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });

/** Kartka mieści się w oknie na szerokość, ale nigdy nie jest większa niż na papierze. */
export function useSkala() {
  const [stol, { szer }] = useRozmiarTresci(CALA_KARTKA);

  return [stol, Math.min(szer / SZER_KARTKI, 1)] as const;
}
