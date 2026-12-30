/** Znaki elementów belki w skali 20 px, rysowane tą samą kreską co schemat. */
import { Thermometer, Truck, Weight } from 'lucide-react';
import type { ReactNode } from 'react';
import type { GrupaPretow, Podpora, RodzajObciazenia } from '@strzemie/silnik';

function Znak({ children }: { children: ReactNode }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}

const OBCIAZENIA: Record<RodzajObciazenia, ReactNode> = {
  sila: <Znak><path d="M10 3v11M6.5 10.5 10 14l3.5-3.5M3 17h14" /></Znak>,
  liniowe: <Znak><path d="M3 4h14M4.5 4v9.5M10 4v9.5M15.5 4v9.5M3 11.8l1.5 1.7L6 11.8M8.5 11.8l1.5 1.7 1.5-1.7M14 11.8l1.5 1.7 1.5-1.7M3 17h14" /></Znak>,
  moment: <Znak><path d="M4.5 12.5a6 6 0 1 1 11 0M12.3 11.5l3.2 1.2 1.2-3.2M3 17h14" /></Znak>,
  skrecajacy: <Znak><path d="M2 10h4.5M13.5 10H18M10 3.5c-2 0-3.5 2.9-3.5 6.5s1.5 6.5 3.5 6.5 3.5-2.9 3.5-6.5M11.3 11.3l2.2-1.8 2 2" /></Znak>,
  skrecajace_liniowe: <Znak><path d="M2 10h16M6 4.5C4.7 4.5 4 7 4 10s.7 5.5 2 5.5M11 4.5C9.7 4.5 9 7 9 10s.7 5.5 2 5.5M16 4.5c-1.3 0-2 2.5-2 5.5s.7 5.5 2 5.5" /></Znak>,
  pojazd: <Truck size={20} strokeWidth={1.5} aria-hidden />,
  temperatura: <Thermometer size={20} strokeWidth={1.5} aria-hidden />,
};
export const IkonaObciazenia = ({ rodzaj }: { rodzaj: RodzajObciazenia }) => OBCIAZENIA[rodzaj];

export const IkonaCiezaru = () => <Weight size={20} strokeWidth={1.5} aria-hidden />;

export const IkonaPodpory = ({ rodzaj }: { rodzaj: Podpora['rodzaj'] }) => (rodzaj === 'przegubowa'
  ? <Znak><path d="M3 5h14M10 5l-4.5 8.5h9zM3.5 16.5h13" /></Znak>
  : <Znak><path d="M7 3v14M7 10h10M7 4.5 3.5 7M7 9l-3.5 2.5M7 13.5 3.5 16" /></Znak>);

const PRETY: Record<GrupaPretow['polozenie'], readonly (readonly [number, number])[]> = {
  dol: [[6.8, 14], [10, 14], [13.2, 14]],
  gora: [[6.8, 6], [10, 6], [13.2, 6]],
  bok: [[6.5, 8], [6.5, 12], [13.5, 8], [13.5, 12]],
};
/** Przekrój z prętami tam, gdzie leży grupa. */
export const IkonaPretow = ({ polozenie }: { polozenie: GrupaPretow['polozenie'] }) => (
  <Znak>
    <rect x="4" y="3" width="12" height="14" rx="1" opacity="0.55" />
    {PRETY[polozenie].map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r="1.3" fill="currentColor" stroke="none" />)}
  </Znak>
);

export const IkonaStrzemion = () => <Znak><path d="M8 7.5 5.8 5.3M5.8 5.3A1.8 1.8 0 0 1 7 3.5h6A1.8 1.8 0 0 1 14.8 5.3v9.4A1.8 1.8 0 0 1 13 16.5H7a1.8 1.8 0 0 1-1.8-1.8V6.5" /></Znak>;
