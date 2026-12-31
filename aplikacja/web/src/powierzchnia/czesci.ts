import type { Obciazenie, Podpora } from '@strzemie/edycja/powierzchnia';
import type { Powierzchnia, Punkt } from '@strzemie/powierzchnie';

import { naroza } from './otwory.ts';

export const podporyZ = ({ podpory }: Powierzchnia): readonly Podpora[] => podpory;

export const obciazeniaZ = ({ obciazenia }: Powierzchnia): readonly Obciazenie[] => obciazenia;

export const petleZ = ({ obrys, otwory }: Powierzchnia): (readonly Punkt[])[] => [obrys, ...otwory.map(naroza)];
