import type { SVGProps } from 'react';
import { useCiagniecie, type Ruch, type Ruchy } from './useCiagniecie.ts';

interface Props extends Omit<SVGProps<SVGGElement>, 'onPointerDown'> {
  readonly ruchy: Ruchy<SVGGElement>;
  readonly klik?: (e: Ruch<SVGGElement>) => void;
}

export function Chwytany({ ruchy, klik, ...reszta }: Props) {
  const { trzymany, onPointerDown } = useCiagniecie(ruchy, klik);

  return <g {...reszta} data-trzymany={trzymany || undefined} onPointerDown={onPointerDown} />;
}
