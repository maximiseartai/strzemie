/** Belka z książki albo z laboratorium jako projekt, który da się otworzyć w programie. */
import { nowyProjekt, poleKola, type GrupaPretow, type Projekt } from '@strzemie/silnik';
import type { OpisBelki } from './typy.ts';

const SREDNICE = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32];
const doDziesiatej = (v: number): number => Math.round(v * 10) / 10;

/** Średnica jednego z `liczba` prętów: handlowa, gdy pasuje do pola ze źródła, a gdy nie, wprost z pola. */
function srednicaPreta(As: number, liczba: number): number {
  const pole = As / liczba;
  return SREDNICE.find((fi) => Math.abs(poleKola(fi) / pole - 1) < 0.003) ?? doDziesiatej(Math.sqrt((4 * pole) / Math.PI));
}

/** Źródła podają samo pole, więc bierzemy najmniej prętów handlowych, które je dają, a gdy się nie da, najmniej prętów nie grubszych niż 32 mm. */
function prety(id: 'dol' | 'gora', As: number, L: number): GrupaPretow {
  const najmniej = Math.max(2, Math.ceil(As / poleKola(32) - 0.003));
  const liczba = [0, 1, 2, 3, 4].map((n) => najmniej + n).find((n) => SREDNICE.includes(srednicaPreta(As, n))) ?? najmniej;
  return { id, polozenie: id, warstwa: 1, liczba, srednica: srednicaPreta(As, liczba), odX: 0, doX: L };
}

/** Otulina wynika z położenia dolnych prętów. null, gdy leżą za blisko krawędzi, żeby zmieściły się razem ze strzemieniem. */
export function projektBelki(o: OpisBelki, nazwa: string): Projekt | null {
  const p = nowyProjekt();
  const dol = prety('dol', o.dol.As, o.L);
  const strzemie = o.strzemiona ? srednicaPreta(o.strzemiona.Asw, 2) : 0;
  const otulina = doDziesiatej(o.dol.a - dol.srednica / 2 - strzemie);
  if (!(otulina > 0)) return null;
  return {
    ...p,
    nazwa: nazwa.slice(0, 120),
    belka: { dlugosc: o.L, podpory: p.belka.podpory.map((podpora, i) => ({ ...podpora, x: i * o.L })) },
    przekroj: o.polka ? { ksztalt: 'teowy', bw: o.b, h: o.h, ...o.polka, polka: 'gora' } : { ksztalt: 'prostokat', b: o.b, h: o.h },
    materialy: { ...p.materialy, beton: o.beton, stalPodluzna: o.stal, stalStrzemion: o.stalStrzemion ?? o.stal },
    zbrojenie: {
      ...p.zbrojenie,
      otulina,
      prety: [dol, ...(o.gora ? [prety('gora', o.gora.As, o.L)] : [])],
      strzemiona: o.strzemiona ? [{ id: 's', odX: 0, doX: o.L, srednica: strzemie, ramiona: 2, rozstaw: o.strzemiona.s }] : [],
    },
    ciezarWlasny: false,
    obciazenia: o.sily.map(({ x, P }, i) => ({ id: `P-${i + 1}`, nazwa: 'Siła ze źródła', dzialanie: 'A', rodzaj: 'sila', x, P, mimosrod: 0 })),
    parametry: { ...p.parametry, ...o.parametry },
  };
}
