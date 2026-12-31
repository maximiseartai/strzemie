import { wymagane } from '@strzemie/silnik/krotki';

export const zszyj = <T, U>(lewe: readonly T[], prawe: readonly U[], czego: string): [T, U][] => lewe.map((t, i) => [t, wymagane(prawe[i], `${czego} ${i + 1}`)]);
