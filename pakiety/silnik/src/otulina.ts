import { DOMYSLNE } from './domyslne.ts';
import type { Plyta } from './plyta/schemat.ts';
import { najwiekszeStrzemie } from './przekroj/prety.ts';
import type { Projekt } from './schemat.ts';
import { MOCNY_BETON, OTULINA_TRWALOSC } from './sgn/konstrukcja.ts';
import type { DaneSlupa } from './slup/dane.ts';

export interface SkladnikiOtuliny {
  przyczepnosc: number;
  trwalosc: number;
  klasaKonstrukcji: number;
  odchylka: number;
  wymagana: number;
}

interface DaneOtuliny {
  srodowisko: Pick<Projekt['srodowisko'], 'ekspozycja' | 'okresUzytkowania'>;
  fck: number;
  kruszywo: number;
  odchylka: number | undefined;
  srednica: number;
  plyta?: boolean;
}

const NAJMNIEJSZA = 10;
const GRUBE_KRUSZYWO = { od: 32, dodatek: 5 } as const;

function skladniki({ srodowisko: { ekspozycja, okresUzytkowania = DOMYSLNE.okresUzytkowania }, fck, kruszywo, odchylka = DOMYSLNE.odchylkaOtuliny, srednica, plyta = false }: DaneOtuliny): SkladnikiOtuliny {
  const klasaKonstrukcji = Math.max(1, 4 + (okresUzytkowania === 100 ? 2 : 0) - (fck >= MOCNY_BETON[ekspozycja] ? 1 : 0) - (plyta ? 1 : 0));
  const trwalosc = OTULINA_TRWALOSC[ekspozycja][klasaKonstrukcji - 1]!;
  const przyczepnosc = srednica + (kruszywo > GRUBE_KRUSZYWO.od ? GRUBE_KRUSZYWO.dodatek : 0);
  return { przyczepnosc, trwalosc, klasaKonstrukcji, odchylka, wymagana: Math.max(przyczepnosc, trwalosc, NAJMNIEJSZA) + odchylka };
}

const najwieksza = (srednice: readonly number[]): number => Math.max(0, ...srednice);
const podStrzemieniem = (strzemie: number, pret: number): number => Math.max(strzemie, pret - strzemie);

export const otulinaPlyty = ({ srodowisko, materialy: { kruszywo }, zbrojenie: z }: Plyta, fck: number): SkladnikiOtuliny =>
  skladniki({ srodowisko, fck, kruszywo, odchylka: z.odchylkaOtuliny, srednica: najwieksza(z.prety.map((g) => g.srednica)), plyta: true });

export const otulinaBelki = (projekt: Projekt, fck: number): SkladnikiOtuliny =>
  skladniki({ srodowisko: projekt.srodowisko, fck, kruszywo: projekt.materialy.kruszywo, odchylka: projekt.zbrojenie.odchylkaOtuliny, srednica: podStrzemieniem(najwiekszeStrzemie(projekt), najwieksza(projekt.zbrojenie.prety.map((g) => g.srednica))) });

export const otulinaSlupa = ({ srodowisko, beton28, kruszywo, zbrojenie: z }: DaneSlupa, srednicePretow: readonly number[]): SkladnikiOtuliny =>
  skladniki({ srodowisko, fck: beton28.fck, kruszywo, odchylka: z.odchylkaOtuliny, srednica: podStrzemieniem(z.strzemiona.srednica, najwieksza(srednicePretow)) });
