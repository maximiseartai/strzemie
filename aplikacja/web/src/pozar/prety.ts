/** Temperatura prętów w jednym przekroju, ułożona warstwami do podpisania na rysunku i w tabeli. */
import type { AnalizaPozarowa, Model } from '@strzemie/silnik';
import { wChwili } from './stan.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export interface PretWOgniu {
  klucz: string;
  idGrupy: string;
  y: number;
  z: number;
  srednica: number;
  /** W danej minucie, °C. */
  temperatura: (minuta: number) => number;
  /** Część wytrzymałości, która została, od 0 do 1. */
  reszta: (minuta: number) => number;
}

/** Pręty na prawie tej samej wysokości stoją na rysunku w jednym rzędzie i mają jeden podpis, mm. */
const RZAD = 6;

/** Rzędy od góry do dołu. W rzędzie pręty od największego z, czyli od lewej strony rysunku. */
export function rzedyPretow({ projekt, prety }: Model, pozar: AnalizaPozarowa, x: number): PretWOgniu[][] {
  const wPrzekroju = projekt.zbrojenie.prety.flatMap(({ id, odX, doX }, g) => (odX > x + 1e-9 || x - 1e-9 > doX ? [] : wymagane(prety[g], 'pręt').map((p, nr): PretWOgniu => {
    const przebieg = wymagane(pozar.prety[g]?.[nr], 'pręt');
    return {
      klucz: `${id}/${nr}`, idGrupy: id, y: p.y, z: p.z, srednica: p.srednica,
      temperatura: (m) => wChwili(przebieg.T, m), reszta: (m) => wChwili(przebieg.reszta, m),
    };
  })));
  const rzedy: PretWOgniu[][] = [];
  for (const p of wPrzekroju.sort((a, b) => b.y - a.y)) {
    const rzad = rzedy.at(-1);
    if (rzad && wymagane(rzad[0], 'rząd').y - p.y < RZAD) rzad.push(p);
    else rzedy.push([p]);
  }
  return rzedy.map((r) => r.sort((a, b) => b.z - a.z));
}

/** Najgorętszy pręt rzędu, zwykle w narożu. Z dwóch jednakowych ten po prawej stronie rysunku, bliżej podpisu. */
export const najgoretszy = (rzad: readonly PretWOgniu[], minuta: number): PretWOgniu =>
  rzad.reduce((a, p) => (p.temperatura(minuta) >= a.temperatura(minuta) - 1e-6 ? p : a));
