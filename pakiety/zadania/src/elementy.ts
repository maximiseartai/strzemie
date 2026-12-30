/** Spis elementów. Rama, słup albo stopa to nowy wpis, a format, warianty i sprawdzanie zostają bez zmian. */
import type { Projekt } from '@strzemie/silnik';
import { belka } from './belka/index.ts';
import type { Element } from './element.ts';

export const IDY_ELEMENTOW = ['belka'] as const;
export type IdElementu = (typeof IDY_ELEMENTOW)[number];
/** Projekt, na którym stoi zadanie. Drugi element zrobi z tego sumę typów. */
export type DaneElementu = Projekt;

export const ELEMENTY: Record<IdElementu, Element<DaneElementu>> = { belka };
