/** Dane stopy do testów. Pola, których zadanie nie podaje, mają tu jedną wartość. */
import { betonKlasy, PARAMETRY_PL, stalGatunku } from '../src/index.ts';
import { OPCJE_STOPY, SILY_ZEROWE, WSPOLCZYNNIKI_GRUNTU_PL, zGrunt, zStopa, type DaneStopy, type OpcjeStopy, type SilyStopy, type Stopa, type ZestawSilStopy } from '../src/stopa/index.ts';

type Czesciowe<T> = { [K in keyof T]?: T[K] };
export const sily = (V: number, { HL = 0, HB = 0, ML = 0, MB = 0 }: { HL?: number; HB?: number; ML?: number; MB?: number } = {}): SilyStopy => ({ V, H: { L: HL, B: HB }, M: { L: ML, B: MB } });
export const zestaw = (stale: SilyStopy, zmienne: SilyStopy = SILY_ZEROWE, id = 'z1'): ZestawSilStopy => ({ id, nazwa: id, sytuacja: 'trwala', sily: { rodzaj: 'charakterystyczne', stale, zmienne } });
export const obliczeniowe = (razem: SilyStopy, srednia = 1.4, id = 'z1'): ZestawSilStopy => ({ id, nazwa: id, sytuacja: 'trwala', sily: { rodzaj: 'obliczeniowe', razem, srednia } });

export interface Zadanie {
  L: number;
  B: number;
  h: number;
  slup: Stopa['slup'];
  glebokosc?: number;
  zasypka?: number;
  naziom?: number;
  naziomZObuStron?: boolean;
  naziomZmienny?: number;
  przemarzanie?: Stopa['przemarzanie'];
  poziomSil?: number;
  przesuniecie?: Stopa['przesuniecie'];
  rodzaj?: Stopa['rodzaj'];
  wyzej?: Stopa['stopnie'];
  zbrojenie?: Czesciowe<Stopa['zbrojenie']>;
  grunt?: DaneStopy['grunt'];
  zestawy: ZestawSilStopy[];
  opcje?: Partial<OpcjeStopy>;
  /** Reszta danych wprost. */
  inne?: Partial<DaneStopy>;
}

export function stopa({ L, B, h, slup, glebokosc = h, zasypka = 0, naziom, naziomZObuStron, naziomZmienny, przemarzanie, poziomSil, przesuniecie = { L: 0, B: 0 }, rodzaj = 'stopa', wyzej = [], zbrojenie, grunt = { rodzaj: 'opor', q: 1e4, wartosc: 'obliczeniowy' }, zestawy, opcje, inne }: Zadanie): DaneStopy {
  return {
    stopa: zStopa.parse({
      rodzaj, stopnie: [{ L, B, h }, ...wyzej], slup, przesuniecie, glebokosc, zasypka, naziom, naziomZObuStron, naziomZmienny, przemarzanie, poziomSil,
      zbrojenie: { otulina: 50, dolem: 'L', L: { liczba: 10, srednica: 16 }, B: { liczba: 10, srednica: 16 }, ...zbrojenie },
    }),
    grunt: zGrunt.parse(grunt), beton: betonKlasy('C25/30'), stal: stalGatunku('B500SP'), ciezar: 25, kruszywo: 16, parametry: PARAMETRY_PL, wspolczynniki: WSPOLCZYNNIKI_GRUNTU_PL,
    zestawy, opcje: { ...OPCJE_STOPY, ...opcje }, ...inne,
  };
}
