/** Najbliższe materiały, które zna program. Zmierzona wytrzymałość prawie nigdy nie trafia w klasę. */
import { betonKlasy, KLASY_BETONU, STALE, type GatunekStali, type KlasaBetonu } from '@strzemie/silnik';

const najblizszy = <T>(lista: readonly T[], wartosc: (e: T) => number, cel: number): T =>
  lista.reduce((a, b) => (Math.abs(Math.log(wartosc(b) / cel)) < Math.abs(Math.log(wartosc(a) / cel)) ? b : a));

/** Dziś produkowany gatunek pierwszy, więc przy tej samej granicy plastyczności wygrywa. */
const GATUNKI: readonly GatunekStali[] = ['B500SP', ...(Object.keys(STALE) as GatunekStali[])];

export const najblizszaStal = (fy: number): GatunekStali => najblizszy(GATUNKI, (g) => STALE[g].fyk, fy);
export const najblizszyBeton = (fcSredni: number): KlasaBetonu => najblizszy(KLASY_BETONU, (k) => betonKlasy(k).fcm, fcSredni);
