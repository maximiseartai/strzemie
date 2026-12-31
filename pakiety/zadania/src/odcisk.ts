import { ziarnoZ } from '@strzemie/silnik';
import type { DaneElementu } from './elementy.ts';

export const odciskBelki = (dane: DaneElementu): string => ziarnoZ({ ...dane, nazwa: '' }).toString(36);
