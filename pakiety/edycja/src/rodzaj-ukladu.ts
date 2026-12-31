import type { Uklad } from '@strzemie/uklady';

export const jestSamaBelkaStalowa = ({ prety, elementy }: Pick<Uklad, 'prety' | 'elementy'>): boolean => prety.length === 1 && elementy?.length === 1 && elementy[0]!.rodzaj === 'belkaStalowa';
