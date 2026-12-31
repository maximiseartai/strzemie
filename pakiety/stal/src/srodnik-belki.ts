import { Liczba, type Dane } from '@strzemie/silnik/wspolne';
import type { BelkaStalowa, WynikBelki } from './belka.ts';
import { dociskiZestawu, OPARCIE_BEZ_DANYCH, type DociskPreta } from './docisk.ts';
import type { DrganiaStropu } from './drgania.ts';
import { E_MPA } from './gatunki.ts';
import type { OpisywanaBelka } from './kroki.ts';
import { wysokoscSrodnika } from './nosnosc.ts';
import { krokiSmuklosciSrodnika, krokiSrodnika } from './pret-kroki.ts';
import { krokiDocisku, krokiDrgan, type DaneDocisku } from './pret-kroki-docisku.ts';
import { zrodlaSrodnika } from './pret-kroki-ksztaltu.ts';
import type { Material } from './pret-kroki-przekroju.ts';
import type { Slad } from './pret-slad.ts';
import { sprawdzenieDocisku, sprawdzenieDrgan, sprawdzenieSrodnika } from './pret-sprawdzenia.ts';
import { policzPret, type PretStalowy } from './pret.ts';
import { KN, KNM } from './sily-preta.ts';
import { zeSmuklymSrodnikiem } from './srodnik.ts';

const NAJGORSZA = 'Najgorsza kombinacja';

const zReakcjami = (L: number, reakcjaKN: number) => [{ xM: 0, reakcjaKN, naKoncu: true }, { xM: L, reakcjaKN, naKoncu: true }] as const;

function jakoPret({ rozpietoscM: L, obliczenioweKNm: q, przekroj, gatunek, ktoTrzyma, obciazenieNa, metoda, oparcie }: BelkaStalowa): PretStalowy {
  return {
    przekroj, gatunek, dlugoscM: L, ktoTrzyma, obciazenieNa, metoda, wyboczenieWPionie: { dlugoscM: L, przechylowe: false }, konce: ['widelki', 'widelki'], ...(oparcie && { oparcie }),
    zestawy: [{ nazwa: NAJGORSZA, podpory: zReakcjami(L, (q * L) / 2), przedzialy: [{ odM: 0, dlugoscM: L, sily: { N: [0], Vz: [(q * L) / 2, -q], Vy: [0], My: [0, (q * L) / 2, -q / 2], Mz: [0], T: [0] } }] }],
  };
}

const STACJI = 12;

export function sprawdzenieSrodnikaBelki({ rozpietoscM: L, obliczenioweKNm: q, przekroj }: BelkaStalowa, { fy, srodnik }: Pick<WynikBelki, 'fy' | 'srodnik'>): ReturnType<typeof sprawdzenieSrodnika> {
  const wytezenie = (xM: number): number => zeSmuklymSrodnikiem(przekroj, fy, { V: Math.abs(q * (L / 2 - xM)) * KN, M: Math.abs((q * xM * (L - xM)) / 2) * KNM });
  const xM = Array.from({ length: STACJI + 1 }, (_, i) => (L * i) / STACJI).reduce((a, b) => (wytezenie(b) > wytezenie(a) ? b : a));

  return sprawdzenieSrodnika({ smuklosc: srodnik.jest, granica: srodnik.granica }, { wytezenie: wytezenie(xM), xM, scinany: true });
}

function dociskBelki(belka: BelkaStalowa, { fy }: Pick<WynikBelki, 'fy'>): DociskPreta | null {
  const [zestaw] = jakoPret(belka).zestawy;
  const [docisk] = zestaw ? dociskiZestawu(belka.przekroj, fy, { zestaw, nr: 0, oparcie: belka.oparcie ?? OPARCIE_BEZ_DANYCH }) : [];

  return docisk ?? null;
}

export function sprawdzenieDociskuBelki(belka: BelkaStalowa, w: Pick<WynikBelki, 'fy'>): ReturnType<typeof sprawdzenieDocisku> {
  return sprawdzenieDocisku(dociskBelki(belka, w));
}

function drganiaBelki({ rozpietoscM: L, przekroj, strop }: BelkaStalowa): DrganiaStropu | undefined {
  return strop && { publiczny: strop.publiczny, prawieStaleMm: (5 * strop.prawieStaleKNm * (L * 1000) ** 4) / (384 * E_MPA * przekroj.Iy) };
}

export const sprawdzenieDrganBelki = (belka: BelkaStalowa): ReturnType<typeof sprawdzenieDrgan> => sprawdzenieDrgan(drganiaBelki(belka), belka.rozpietoscM);

interface SilyWKrokach {
  V: Liczba;
  M: Liczba;
}

function daneSil({ rozpietoscM, przekroj, oparcie }: Dane<BelkaStalowa>, { V, M }: SilyWKrokach): DaneDocisku['dane'] {
  const przedzial = { odM: Liczba.przyjeta('Początek belki', 0, 'm'), dlugoscM: rozpietoscM, sily: { N: [], Vz: [V], Vy: [], My: [M], Mz: [], T: [] } };

  return { przekroj, dlugoscM: rozpietoscM, zestawy: [{ nazwa: NAJGORSZA, przedzialy: [przedzial] }], ...(oparcie && { oparcie }) };
}

export function krokiSrodnikaBelki({ belka, dane, w: { srodnik } }: OpisywanaBelka, sily: SilyWKrokach, material: Material, slad: Slad): void {
  if (srodnik.jest > srodnik.granica) {
    const pret = jakoPret(belka);
    krokiSrodnika({ pret, wynik: policzPret(pret), dane: daneSil(dane, sily) }, material, slad);

    return;
  }

  const { hw, tw } = zrodlaSrodnika(dane.przekroj);
  krokiSmuklosciSrodnika({ hw: Liczba.zRachunku('Wysokość środnika', wysokoscSrodnika(belka.przekroj), 'mm', hw), tw: Liczba.zRachunku('Grubość środnika', belka.przekroj.tw, 'mm', tw), smuklosc: srodnik.jest, granica: srodnik.granica, epsilon: material.epsilon }, slad);
}

export function krokiDociskuBelki({ belka, dane, w }: OpisywanaBelka, sily: SilyWKrokach, material: Material, slad: Slad): void {
  const docisk = dociskBelki(belka, w);

  if (docisk) krokiDocisku({ dane: daneSil(dane, sily) }, docisk, material, slad);
}

export function krokiDrganBelki({ belka, dane }: OpisywanaBelka, slad: Slad): void {
  const drgania = drganiaBelki(belka);

  if (drgania && dane.strop) krokiDrgan(Liczba.zRachunku('Ugięcie prawie stałe', drgania.prawieStaleMm, 'mm', [dane.strop.prawieStaleKNm, dane.rozpietoscM, dane.przekroj.Iy]), drgania, belka.rozpietoscM, slad);
}
