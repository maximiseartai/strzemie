/** Znak każdej grupy danych i rodzaju obciążenia. Podpory i przeguby rysuje `schemat/symbole.ts`, bo te same znaki są na schemacie. Przycisk, który prowadzi do grupy, ma jej znak. */
import { BookOpen, createLucideIcon, Thermometer, Truck } from 'lucide-react';
import type { RodzajObciazenia } from '@strzemie/silnik';
import type { IdGrupy } from '../stan/widok.ts';
import { ZnakBetonu, ZnakKsztaltu, ZnakObciazenia, ZnakPodpor, ZnakStrzemienia, type Znak } from '../ui/znaki.tsx';

export const ZNAK_GRUPY: Record<IdGrupy, Znak> = {
  belka: ZnakPodpor, przekroj: ZnakKsztaltu, materialy: ZnakBetonu, zbrojenie: ZnakStrzemienia, obciazenia: ZnakObciazenia, zalozenia: BookOpen,
};

const kreska = (nazwa: string, d: string): Znak => createLucideIcon(nazwa, [['path', { d, key: 'a' }]]);

export const ZNAK_OBCIAZENIA: Record<RodzajObciazenia, Znak> = {
  sila: kreska('sila', 'M12 2.5V13M8.5 9.5 12 13l3.5-3.5M3 16.5h18v4H3z'),
  liniowe: ZnakObciazenia,
  moment: kreska('moment', 'M6 13a6.5 6.5 0 1 1 12 0M14.6 11.9 18 13.2l1.3-3.4M3 16.5h18v4H3z'),
  skrecajacy: kreska('skrecajacy', 'M2.4 12h5.4M16.2 12h5.4M12 4.2c-2.4 0-4.2 3.5-4.2 7.8s1.8 7.8 4.2 7.8 4.2-3.5 4.2-7.8M13.6 13.6l2.6-2.2 2.4 2.4'),
  skrecajace_liniowe: kreska('skrecajace-liniowe', 'M2.4 12h19.2M7.2 5.4c-1.6 0-2.4 3-2.4 6.6s.8 6.6 2.4 6.6M13.2 5.4c-1.6 0-2.4 3-2.4 6.6s.8 6.6 2.4 6.6M19.2 5.4c-1.6 0-2.4 3-2.4 6.6s.8 6.6 2.4 6.6'),
  pojazd: Truck,
  temperatura: Thermometer,
};
