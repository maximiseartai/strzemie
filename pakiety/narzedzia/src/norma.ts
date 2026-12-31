import { NORMY, type Zrodlo } from '@strzemie/silnik';

const BEZ_NORMY = { mechanika: 'mechanika', wlasne: 'przyjęcie własne programu', literatura: 'literatura', nieznane: 'źródło nieznane' } as const satisfies Record<Extract<Zrodlo, { norma: null }>['skad'], string>;

export const nazwaZrodla = (z: Zrodlo): string => (z.norma === null ? BEZ_NORMY[z.skad] : NORMY[z.norma].znak);

const STATUSY: ReadonlyMap<string, string> = new Map(Object.values(NORMY).flatMap((norma) => ('status' in norma ? [[norma.znak, norma.status]] : [])));

const ZNAKI: readonly string[] = Object.values(NORMY).map((n) => n.znak);

export const normyWZdaniach = (zdania: readonly string[]): string[] => ZNAKI.filter((znak) => zdania.some((z) => z.includes(znak)));

export const statusyNorm = (znaki: readonly string[]): string[] => [...new Set(znaki)].flatMap((znak) => (STATUSY.has(znak) ? [`${znak}: ${STATUSY.get(znak)}`] : []));
