import type { BelkaStalowa, WynikBelki } from './belka.ts';
import type { GrupaKrokow } from './kroki.ts';
import { krokiPreta } from './pret-kroki.ts';
import { sprawdzenieSrodnika } from './pret-sprawdzenia.ts';
import { policzPret, type PretStalowy } from './pret.ts';
import { KN, KNM } from './sily-preta.ts';
import { zeSmuklymSrodnikiem } from './srodnik.ts';

const BEZ_UGIECIA = { mm: 0, graniczneMm: 1, xM: 0, mianownik: 1 } as const;

function jakoPret({ rozpietoscM: L, obliczenioweKNm: q, przekroj, gatunek, ktoTrzyma, obciazenieNa, metoda }: BelkaStalowa): PretStalowy {
  return {
    przekroj, gatunek, dlugoscM: L, ktoTrzyma, obciazenieNa, metoda, wyboczenieWPionie: { dlugoscM: L, przechylowe: false }, konce: ['widelki', 'widelki'],
    zestawy: [{ nazwa: 'Najgorsza kombinacja', przedzialy: [{ odM: 0, dlugoscM: L, sily: { N: [0], Vz: [(q * L) / 2, -q], Vy: [0], My: [0, (q * L) / 2, -q / 2], Mz: [0], T: [0] } }] }],
  };
}

const STACJI = 12;

export function sprawdzenieSrodnikaBelki({ rozpietoscM: L, obliczenioweKNm: q, przekroj }: BelkaStalowa, { fy, srodnik }: Pick<WynikBelki, 'fy' | 'srodnik'>): ReturnType<typeof sprawdzenieSrodnika> {
  const wytezenie = (xM: number): number => zeSmuklymSrodnikiem(przekroj, fy, { V: Math.abs(q * (L / 2 - xM)) * KN, M: Math.abs((q * xM * (L - xM)) / 2) * KNM });
  const xM = Array.from({ length: STACJI + 1 }, (_, i) => (L * i) / STACJI).reduce((a, b) => (wytezenie(b) > wytezenie(a) ? b : a));

  return sprawdzenieSrodnika({ smuklosc: srodnik.jest, granica: srodnik.granica }, { wytezenie: wytezenie(xM), xM, scinany: true });
}

export function krokiSrodnikaBelki(belka: BelkaStalowa): GrupaKrokow['kroki'] {
  const pret = jakoPret(belka);

  return krokiPreta(pret, policzPret(pret), BEZ_UGIECIA, [{ id: 'stal-srodnik' }]).find((g) => g.id === 'stal-srodnik')?.kroki ?? [];
}
