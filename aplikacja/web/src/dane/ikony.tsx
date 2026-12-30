/** Znak każdej grupy danych, rodzaju podpory i rodzaju obciążenia. Przycisk, który prowadzi do grupy, ma jej znak. */
import { BookOpen, createLucideIcon, Thermometer, Truck } from 'lucide-react';
import type { IdRodzajuPodpory, RodzajObciazenia } from '@strzemie/silnik';
import type { IdGrupy } from '../stan/widok.ts';
import { ZnakBetonu, ZnakKsztaltu, ZnakObciazenia, ZnakPodpor, ZnakStrzemienia, type Znak } from '../ui/znaki.tsx';

export const ZNAK_GRUPY: Record<IdGrupy, Znak> = {
  belka: ZnakPodpor, przekroj: ZnakKsztaltu, materialy: ZnakBetonu, zbrojenie: ZnakStrzemienia, obciazenia: ZnakObciazenia, zalozenia: BookOpen,
};

const kreska = (nazwa: string, d: string): Znak => createLucideIcon(nazwa, [['path', { d, key: 'a' }]]);

/** Belka i to, co ją trzyma. Kreska pod trójkątem dotyka go tylko tam, gdzie belka nie może się przesunąć. */
export const ZNAK_PODPORY: Record<IdRodzajuPodpory, Znak> = {
  przegubowaNieprzesuwna: kreska('nieprzesuwna', 'M3 3.5h18v4H3zM12 7.5l-4.5 7.5h9zM4 15h16M7 15l-2.5 4M12 15l-2.5 4M17 15l-2.5 4'),
  przegubowaPrzesuwna: kreska('przesuwna', 'M3 3.5h18v4H3zM12 7.5l-4.5 7.5h9zM4 19h16'),
  utwierdzenie: kreska('utwierdzenie', 'M7 3v18M7 9.5h14v5H7M7 4.5 3.5 8M7 10.5 3.5 14M7 16.5 3.5 20'),
  utwierdzeniePrzesuwneWzdluz: kreska('teleskop', 'M4 3v18M4 6.5h9M4 17.5h9M8 10h13v4H8z'),
  utwierdzeniePrzesuwneWPoprzek: kreska('lyzwa', 'M3.5 3v18M8.5 5v14M8.5 9.5H21v5H8.5M6 7.5v.01M6 12v.01M6 16.5v.01'),
  sprezysta: kreska('sprezysta', 'M3 3.5h18v4H3zM12 7.5V9l-3.5 1.5 7 2.5-7 2.5L12 17v2M5 19h14'),
  utwierdzenieSprezyste: kreska('hamowane', 'M4 3v18M4 6h2l1.5-2.5 3 5 3-5L15 6h1M16 6v4.5M8 10.5h13v5H8zM4 13h4'),
};

export const ZNAK_OBCIAZENIA: Record<RodzajObciazenia, Znak> = {
  sila: kreska('sila', 'M12 2.5V13M8.5 9.5 12 13l3.5-3.5M3 16.5h18v4H3z'),
  liniowe: ZnakObciazenia,
  moment: kreska('moment', 'M6 13a6.5 6.5 0 1 1 12 0M14.6 11.9 18 13.2l1.3-3.4M3 16.5h18v4H3z'),
  skrecajacy: kreska('skrecajacy', 'M2.4 12h5.4M16.2 12h5.4M12 4.2c-2.4 0-4.2 3.5-4.2 7.8s1.8 7.8 4.2 7.8 4.2-3.5 4.2-7.8M13.6 13.6l2.6-2.2 2.4 2.4'),
  skrecajace_liniowe: kreska('skrecajace-liniowe', 'M2.4 12h19.2M7.2 5.4c-1.6 0-2.4 3-2.4 6.6s.8 6.6 2.4 6.6M13.2 5.4c-1.6 0-2.4 3-2.4 6.6s.8 6.6 2.4 6.6M19.2 5.4c-1.6 0-2.4 3-2.4 6.6s.8 6.6 2.4 6.6'),
  pojazd: Truck,
  temperatura: Thermometer,
};
