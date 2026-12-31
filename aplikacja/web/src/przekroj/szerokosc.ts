import { useRozmiar } from '../ui/rozmiar.ts';

export function useSzerokosc(poczatkowa: number) {
  const [podlacz, { szer }, element] = useRozmiar({ szer: poczatkowa, wys: 0 });

  return [podlacz, szer, element] as const;
}
