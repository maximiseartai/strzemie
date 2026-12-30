import { zProjekt, type Projekt } from '@strzemie/silnik';
import type { Element } from '../element.ts';
import { policz, policzZBledem, wielkosci } from './wyniki.ts';

export const belka: Element<Projekt> = { zDane: zProjekt, wielkosci, policz, policzZBledem };
