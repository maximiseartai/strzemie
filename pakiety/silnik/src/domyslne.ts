/** Wartości startowe nowego projektu: belka stropowa 6 m, beton C30/37, stal B500SP. */
import type { Parametry, Projekt } from './schemat.ts';

/** Załącznik krajowy PL do PN-EN 1992-1-1 i PN-EN 1990. Uzasadnienie w research/01 i research/03. */
export const PARAMETRY_PL: Parametry = {
  gammaC: 1.4,
  gammaS: 1.15,
  alfaCC: 1,
  alfaCT: 1,
  cotThetaMin: 1,
  cotThetaMax: 2,
  cotTheta: null,
  kombinacja: '6.10ab',
  gammaGsup: 1.35,
  gammaGinf: 1,
  gammaQ: 1.5,
  ksi: 0.85,
  szachownica: true,
  wMax: 0.3,
  ugiecieGraniczne: 250,
};

/**
 * Wartości pól, których projekt może nie mieć, bo powstał przed ich dodaniem. Zakotwienie zależy od podpory, liczy je `dlugoscZaLicem`.
 * Silnik i ekran biorą je stąd, więc puste pole znaczy wszędzie to samo.
 */
export const DOMYSLNE = {
  cement: 'N', okresUzytkowania: 50, odchylkaOtuliny: 10, przyrostGraniczny: 500, strzalkaOdwrotna: 0, stezonaZBoku: false, kotwa: 0, poziom: 'gora',
} as const;

export function nowyProjekt(): Projekt {
  return {
    wersja: 1,
    nazwa: 'Belka stropowa',
    belka: {
      dlugosc: 6,
      podpory: [
        { id: 'A', x: 0, rodzaj: 'przegubowa', blokujeSkrecanie: true, szerokosc: 250, osiadanie: 0 },
        { id: 'B', x: 6, rodzaj: 'przegubowa', blokujeSkrecanie: true, szerokosc: 250, osiadanie: 0 },
      ],
    },
    przekroj: { ksztalt: 'prostokat', b: 300, h: 500 },
    materialy: { beton: 'C30/37', stalPodluzna: 'B500SP', stalStrzemion: 'B500SP', kruszywo: 16, ciezar: 25 },
    srodowisko: { ekspozycja: 'XC1', wilgotnosc: 50, wiekObciazenia: 28 },
    zbrojenie: {
      otulina: 25,
      prety: [
        { id: 'dol-1', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: 6 },
        { id: 'gora-1', polozenie: 'gora', warstwa: 1, liczba: 2, srednica: 12, odX: 0, doX: 6 },
      ],
      strzemiona: [
        { id: 's-1', odX: 0, doX: 1.5, srednica: 8, ramiona: 2, rozstaw: 150 },
        { id: 's-2', odX: 1.5, doX: 4.5, srednica: 8, ramiona: 2, rozstaw: 300 },
        { id: 's-3', odX: 4.5, doX: 6, srednica: 8, ramiona: 2, rozstaw: 150 },
      ],
    },
    ciezarWlasny: true,
    obciazenia: [
      { id: 'q-g', nazwa: 'Warstwy stropu', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: 6, q1: 12, q2: 12, mimosrod: 0 },
      { id: 'q-q', nazwa: 'Użytkowe', dzialanie: 'A', rodzaj: 'liniowe', x1: 0, x2: 6, q1: 10, q2: 10, mimosrod: 0 },
    ],
    parametry: { ...PARAMETRY_PL },
  };
}

/** Belka pokazywana po pierwszym otwarciu. Ma siłę skupioną, żeby od razu było co przesuwać, i widoczny zapas w każdym warunku. */
export function projektStartowy(): Projekt {
  return {
    ...nowyProjekt(),
    obciazenia: [
      { id: 'q-g', nazwa: 'Warstwy stropu', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: 6, q1: 8, q2: 8, mimosrod: 0 },
      { id: 'q-q', nazwa: 'Użytkowe', dzialanie: 'A', rodzaj: 'liniowe', x1: 0, x2: 6, q1: 10, q2: 10, mimosrod: 0 },
      { id: 'P-1', nazwa: 'Słup na belce', dzialanie: 'G', rodzaj: 'sila', x: 2, P: 30, mimosrod: 0 },
    ],
  };
}
