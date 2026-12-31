import type { Otwor, Punkt } from '@strzemie/powierzchnie';

const BOKI_KOLA = 40;

export const naroza = (o: Otwor): Punkt[] => (o.ksztalt === 'kolo' ? Array.from({ length: BOKI_KOLA }, (_, i) => ({ x: o.x + o.r * Math.cos((2 * Math.PI * i) / BOKI_KOLA), y: o.y + o.r * Math.sin((2 * Math.PI * i) / BOKI_KOLA) })) : o.naroza);
