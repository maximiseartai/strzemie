export type JezykRobota = 'pl' | 'en';

export interface SlowaStr {
  plaska: string;
  przestrzenna: string;
  kratownicaPrzestrzenna: string;
  numeracja: string;
  wezly: string;
  prety: string;
  jednostki: string;
  metrIKiloniuton: string;
  charakterystyki: string;
  podpory: string;
  zwolnienia: string;
  poczatek: string;
  koniec: string;
  obciazenia: string;
  przypadek: string;
  doMiejsca: string;
  kombinacja: string;
  nosnosc: string;
  razem: string;
  koniecPliku: string;
  zakres: string;
}

export const SLOWA_STR: Readonly<Record<JezykRobota, SlowaStr>> = {
  pl: {
    plaska: 'RAMa PŁAska', przestrzenna: 'RAMa PRZestrzenna', kratownicaPrzestrzenna: 'KRAtownica PRZestrzenna', numeracja: 'NUMeracja NIEciągła', wezly: 'WĘZły', prety: 'ELEmenty', jednostki: 'JEDnostki', metrIKiloniuton: 'DŁUgość=m   SIŁa=kN',
    charakterystyki: 'CHArakterystyki', podpory: 'PODpory', zwolnienia: 'ZWOlnienia', poczatek: 'POCzątek', koniec: 'KONiec', obciazenia: 'OBCiążenie', przypadek: 'PRZypadek', doMiejsca: 'DO',
    kombinacja: 'KOMbinacja', nosnosc: 'SGN', razem: 'RAZEM', koniecPliku: 'KONiec', zakres: 'do',
  },
  en: {
    plaska: 'FRAme PLAne', przestrzenna: 'FRAme SPAce', kratownicaPrzestrzenna: 'TRUss SPAce', numeracja: 'NUMbering DIScontinuous', wezly: 'NODes', prety: 'ELEments', jednostki: 'UNIts', metrIKiloniuton: 'LENgth=m   FORce=kN',
    charakterystyki: 'PROperties', podpory: 'SUPports', zwolnienia: 'RELeases', poczatek: 'ORIgin', koniec: 'END', obciazenia: 'LOAds', przypadek: 'CASe', doMiejsca: 'TILl',
    kombinacja: 'COMbination', nosnosc: 'ULS', razem: 'ALL', koniecPliku: 'END', zakres: 'to',
  },
};
