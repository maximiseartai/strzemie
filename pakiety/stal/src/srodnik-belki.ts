import type { BelkaStalowa, WynikBelki } from './belka.ts';
import { dociskiZestawu, OPARCIE_BEZ_DANYCH } from './docisk.ts';
import type { DrganiaStropu } from './drgania.ts';
import { E_MPA } from './gatunki.ts';
import type { GrupaKrokow } from './kroki.ts';
import { krokiPreta } from './pret-kroki.ts';
import { sprawdzenieDocisku, sprawdzenieDrgan, sprawdzenieSrodnika } from './pret-sprawdzenia.ts';
import { policzPret, type PretStalowy } from './pret.ts';
import { KN, KNM } from './sily-preta.ts';
import { zeSmuklymSrodnikiem } from './srodnik.ts';

const BEZ_UGIECIA = { mm: 0, graniczneMm: 1, xM: 0, mianownik: 1 } as const;

const zReakcjami = (L: number, reakcjaKN: number) => [{ xM: 0, reakcjaKN, naKoncu: true }, { xM: L, reakcjaKN, naKoncu: true }] as const;

function jakoPret({ rozpietoscM: L, obliczenioweKNm: q, przekroj, gatunek, ktoTrzyma, obciazenieNa, metoda, oparcie }: BelkaStalowa): PretStalowy {
  return {
    przekroj, gatunek, dlugoscM: L, ktoTrzyma, obciazenieNa, metoda, wyboczenieWPionie: { dlugoscM: L, przechylowe: false }, konce: ['widelki', 'widelki'], ...(oparcie && { oparcie }),
    zestawy: [{ nazwa: 'Najgorsza kombinacja', podpory: zReakcjami(L, (q * L) / 2), przedzialy: [{ odM: 0, dlugoscM: L, sily: { N: [0], Vz: [(q * L) / 2, -q], Vy: [0], My: [0, (q * L) / 2, -q / 2], Mz: [0], T: [0] } }] }],
  };
}

const STACJI = 12;

export function sprawdzenieSrodnikaBelki({ rozpietoscM: L, obliczenioweKNm: q, przekroj }: BelkaStalowa, { fy, srodnik }: Pick<WynikBelki, 'fy' | 'srodnik'>): ReturnType<typeof sprawdzenieSrodnika> {
  const wytezenie = (xM: number): number => zeSmuklymSrodnikiem(przekroj, fy, { V: Math.abs(q * (L / 2 - xM)) * KN, M: Math.abs((q * xM * (L - xM)) / 2) * KNM });
  const xM = Array.from({ length: STACJI + 1 }, (_, i) => (L * i) / STACJI).reduce((a, b) => (wytezenie(b) > wytezenie(a) ? b : a));

  return sprawdzenieSrodnika({ smuklosc: srodnik.jest, granica: srodnik.granica }, { wytezenie: wytezenie(xM), xM, scinany: true });
}

export function sprawdzenieDociskuBelki(belka: BelkaStalowa, { fy }: Pick<WynikBelki, 'fy'>): ReturnType<typeof sprawdzenieDocisku> {
  const [zestaw] = jakoPret(belka).zestawy;
  const [docisk] = zestaw ? dociskiZestawu(belka.przekroj, fy, { zestaw, nr: 0, oparcie: belka.oparcie ?? OPARCIE_BEZ_DANYCH }) : [];

  return sprawdzenieDocisku(docisk ?? null);
}

function drganiaBelki({ rozpietoscM: L, przekroj, strop }: BelkaStalowa): DrganiaStropu | undefined {
  return strop && { publiczny: strop.publiczny, prawieStaleMm: (5 * strop.prawieStaleKNm * (L * 1000) ** 4) / (384 * E_MPA * przekroj.Iy) };
}

export const sprawdzenieDrganBelki = (belka: BelkaStalowa): ReturnType<typeof sprawdzenieDrgan> => sprawdzenieDrgan(drganiaBelki(belka), belka.rozpietoscM);

export function krokiWspolneZPretem(belka: BelkaStalowa, id: 'stal-srodnik' | 'stal-docisk' | 'stal-drgania'): GrupaKrokow['kroki'] {
  const pret = jakoPret(belka);

  return krokiPreta(pret, policzPret(pret), { ...BEZ_UGIECIA, drgania: drganiaBelki(belka) }, [{ id }]).find((g) => g.id === id)?.kroki ?? [];
}
