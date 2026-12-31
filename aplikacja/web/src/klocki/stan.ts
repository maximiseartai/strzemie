/**
 * Dowolny przekrój, który użytkownik układa. Nie należy do belki: ma własną historię cofania i zapisuje się sam w tej przeglądarce.
 */
import { create } from 'zustand';
import { zPrzekrojZKlockow, type Klocek, type PrzekrojZKlockow as Przekroj, type SilyKlockow } from '@strzemie/silnik';
import { naKoniecGestu } from '../gest/w-reku.ts';
import { BEZ_HISTORII, historiaZ, krokiW, samaHistoria, type Kierunek, type PolaHistorii, type Zmien } from '../stan/kroki.ts';
import { wyboryPrzy } from '../stan/wybory.ts';
import { doPamieci, jsonZPamieci } from '../stan/pamiec-przegladarki.ts';
import { zapisPoCiszy } from '../stan/zapis-po-ciszy.ts';
import { GOTOWE } from './uklad.ts';

export type Material = Przekroj['material'];
export const MATERIALY: Record<Exclude<Material['rodzaj'], 'wlasny'>, Material> = {
  stal: { rodzaj: 'stal', E: 210, nu: 0.3, f: 235 },
  drewno: { rodzaj: 'drewno', E: 11, nu: 0.3, f: 24 },
};

export type Spojrzenie = 'klocki' | 'rdzen' | 'naprezenia';
export type Hipoteza = 'huber' | 'treska';

export interface PretWPrzekroju {
  nazwa: string;
  od: string;
  dlugoscM: number;
  xM: number;
  sily: SilyKlockow;
  skad: string;
  jestNajgorsze: boolean;
  nieznanaWytrzymalosc: boolean;
  wMiejscu: (xM: number | null) => void;
}

interface StanKlockow extends PolaHistorii<Przekroj> {
  przekroj: Przekroj;
  /** To, na co się patrzy. Nie cofa się. */
  zaznaczony: string | null;
  wybranyPunkt: 'najgorszy' | number;
  spojrzenie: Spojrzenie;
  hipoteza: Hipoteza;
  pret: PretWPrzekroju | null;
  odlozone: Pick<StanKlockow, 'przekroj' | 'spojrzenie' | 'zaznaczony' | keyof PolaHistorii<Przekroj>> | null;
}

const KLUCZ = 'strzemie-przekroj';

const poczatkowy = (): Przekroj => ({
  klocki: GOTOWE[0].klocki(), sily: { N: 0, M: 2, Mbok: 0, V: 5, Vbok: 0 }, material: MATERIALY.stal, punkty: null, proba: null,
});


export const useKlocki = create<StanKlockow>(() => ({
  przekroj: jsonZPamieci(KLUCZ, zPrzekrojZKlockow) ?? poczatkowy(), ...BEZ_HISTORII, zaznaczony: null, wybranyPunkt: 'najgorszy', spojrzenie: 'klocki', hipoteza: 'huber', pret: null, odlozone: null,
}));

const zapis = zapisPoCiszy<Przekroj>((przekroj) => void doPamieci(KLUCZ, JSON.stringify(przekroj)), 300);

useKlocki.subscribe((s, poprzedni) => {
  if (s.przekroj !== poprzedni.przekroj && !s.pret && !poprzedni.pret) zapis.zaplanuj(s.przekroj);
});

const krokiPrzekroju = krokiW(useKlocki, (s) => historiaZ(s.przekroj, s), ({ teraz, ...h }, s) => ({ przekroj: teraz, ...h, zaznaczony: teraz.klocki.some((k) => k.id === s.zaznaczony) ? s.zaznaczony : null }));

const wybory = wyboryPrzy<Przekroj>();

wybory.wraca(useKlocki, ({ zaznaczony, wybranyPunkt }) => ({ zaznaczony, wybranyPunkt }));

const zapamietajWybor = (): void => wybory.zapamietaj(useKlocki.getState().przekroj);

/** Zmiany z tym samym `gest` tworzą jeden krok cofania. */
export const zmien: Zmien<Przekroj> = (zmiana, gest, od) => {
  zapamietajWybor();
  krokiPrzekroju.zmien(zmiana, gest, od);
};

const krok = (kierunek: Kierunek) => (): void => {
  zapamietajWybor();
  krokiPrzekroju[kierunek]();
  wybory.przywroc(useKlocki.getState().przekroj);
};

export const cofnij = krok('cofnij');

export const ponow = krok('ponow');

export const zmienKlocki = (zmiana: (k: Klocek[]) => Klocek[], gest: string | null = null): void =>
  zmien((p) => {
    const klocki = zmiana(p.klocki);
    // Punkty wybrane ręcznie należą do starego kształtu. Zostają, bo i tak rysują się na najbliższym materiale.
    return klocki === p.klocki ? p : { ...p, klocki };
  }, gest);
export const zakonczGest = (): void => krokiPrzekroju.zakoncz();

naKoniecGestu(zakonczGest);

export function zapamietaj(): () => void {
  zakonczGest();

  return () => krokiPrzekroju.przerwij();
}

export const zaznacz = (zaznaczony: string | null): void => useKlocki.setState({ zaznaczony });

export const wybierzPunkt = (wybranyPunkt: number): void => useKlocki.setState({ wybranyPunkt });

export function usun(id: string): void {
  zmienKlocki((k) => k.filter((q) => q.id !== id));
  zaznacz(null);
}

export const pokazPret = (pret: PretWPrzekroju, przekroj: Przekroj): void => useKlocki.setState((s) => ({
  odlozone: s.odlozone ?? { ...samaHistoria(s), przekroj: s.przekroj, spojrzenie: s.spojrzenie, zaznaczony: s.zaznaczony },
  ...BEZ_HISTORII, pret, przekroj, zaznaczony: null, wybranyPunkt: 'najgorszy', spojrzenie: 'naprezenia',
}));

export function przestawPret(pret: PretWPrzekroju): void {
  zmien((p) => ({ ...p, sily: pret.sily, punkty: null }), 'miejsce');
  useKlocki.setState((s) => ({ pret: { ...pret, nieznanaWytrzymalosc: s.pret?.nieznanaWytrzymalosc ?? pret.nieznanaWytrzymalosc } }));
}

export const schowajPret = (): void => useKlocki.setState((s) => (s.odlozone ? { ...s.odlozone, pret: null, odlozone: null } : { pret: null }));

export function zmienMaterial(zmiana: (m: Material) => Material, gest: string | null = null): void {
  const { f } = useKlocki.getState().przekroj.material;
  zmien((p) => ({ ...p, material: zmiana(p.material) }), gest);
  useKlocki.setState((s) => (s.pret?.nieznanaWytrzymalosc && (s.przekroj.material.f !== f || s.przekroj.material.rodzaj !== 'wlasny') ? { pret: { ...s.pret, nieznanaWytrzymalosc: false } } : s));
}
