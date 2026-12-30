/** Wartości startowe nowego projektu: belka stropowa 6 m, beton C30/37, stal B500SP. */
import { RODZAJE_PODPOR } from './podpory.ts';
import type { Parametry, Projekt, Przekroj } from './schemat.ts';

/** Kształty, między którymi wybiera użytkownik. Teowy odwrócony to teowy z półką na dole, ale układa się go i liczy inaczej. */
export const KSZTALTY = ['prostokat', 'teowy', 'teowyOdwrocony', 'dwuteowy', 'skrzynkowy', 'katowy', 'trapezowy'] as const;
export type IdKsztaltu = (typeof KSZTALTY)[number];

/** Wymiary startowe z research/dane/przekroje.json, pole `domyslny_przekroj`. */
export const PRZEKROJE_DOMYSLNE = {
  prostokat: { ksztalt: 'prostokat', b: 300, h: 500 },
  teowy: { ksztalt: 'teowy', bw: 250, h: 600, bf: 1000, hf: 120, polka: 'gora' },
  teowyOdwrocony: { ksztalt: 'teowy', bw: 400, h: 700, bf: 800, hf: 200, polka: 'dol' },
  dwuteowy: { ksztalt: 'dwuteowy', h: 900, bw: 180, bg: 500, hg: 150, bd: 500, hd: 180, skosG: 0, skosD: 0 },
  skrzynkowy: { ksztalt: 'skrzynkowy', b: 600, h: 800, tw: 150, tg: 120, td: 120, wspornik: 0 },
  katowy: { ksztalt: 'katowy', bw: 300, h: 800, bf: 600, hf: 200, polka: 'dol', strona: 'prawa', usztywniony: true },
  trapezowy: { ksztalt: 'trapezowy', bg: 360, bd: 240, h: 500 },
} as const satisfies Record<IdKsztaltu, Przekroj>;

export const idKsztaltu = (p: Przekroj): IdKsztaltu => (p.ksztalt === 'teowy' && p.polka === 'dol' ? 'teowyOdwrocony' : p.ksztalt);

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
 * Współczynniki materiałów w kombinacji z obciążeniem wyjątkowym: 2.4.2.4(1), tablica NA.2 w PN-EN 1992-1-1:2008/Ap3:2018-08.
 * Takie same zaleca tablica 2.1N.
 */
export const GAMMA_WYJATKOWE = { gammaC: 1.2, gammaS: 1 } as const;

/**
 * Numery NA.2.x wszędzie w programie są z Ap3:2018-08. W załączniku z 2008 r. te same postanowienia mają inne numery: NA.2.5 to NA.4, NA.2.6 to
 * NA.5, NA.2.10 to NA.9, a NA.2.4 jeszcze nie ma.
 *
 * O ile norma pozwala obniżyć γC, gdy wytrzymałość oceniono w gotowej konstrukcji według PN-EN 13791: razy 0,85, ale nie poniżej 1,3.
 * PN-EN 1992-1-1, A.2.3(1). Załącznik krajowy przyjmuje wartości zalecane (NA.1 i NA.2.10 w Ap3:2018-08). Program tylko o tym mówi.
 */
export const GAMMA_C_Z_BADAN = { mnoznik: 0.85, najmniej: 1.3 } as const;

/**
 * Wartości pól, których projekt może nie mieć, bo powstał przed ich dodaniem. Zakotwienie zależy od podpory, liczy je `dlugoscZaLicem`.
 * To, jak podpora trzyma belkę w bok, zależy od tego, jak trzyma ją w pionie: `podporaWBok` w `przekroj/kierunek.ts`.
 * Silnik i ekran biorą je stąd, więc puste pole znaczy wszędzie to samo.
 */
export const DOMYSLNE = {
  cement: 'N', rodzajKruszywa: 'kwarcyt', okresUzytkowania: 50, odchylkaOtuliny: 10, przyrostGraniczny: 500, strzalkaOdwrotna: 0, stezonaZBoku: false, kotwa: 0, zespolona: false, poziom: 'gora',
  kat: 0, pochylenie: 0, obustronne: false, obrot: 0,
} as const;

export function nowyProjekt(): Projekt {
  return {
    wersja: 1,
    nazwa: 'Belka stropowa',
    belka: {
      dlugosc: 6,
      podpory: [
        { id: 'A', x: 0, wiezy: RODZAJE_PODPOR.przegubowaNieprzesuwna.wiezy, blokujeSkrecanie: true, szerokosc: 250, osiadanie: 0 },
        { id: 'B', x: 6, wiezy: RODZAJE_PODPOR.przegubowaPrzesuwna.wiezy, blokujeSkrecanie: true, szerokosc: 250, osiadanie: 0 },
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
      polki: null,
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
