import { create } from 'zustand';
import { silyZNaprezen, type BrylaNadPodstawa, type FundamentZBryl, type NaprezeniaNaKrawedziach, type SilaNaFundamencie } from '@strzemie/silnik';

export type Szukane = 'nacisk' | 'szerokosc' | 'sily';

const SRODEK = { L: 0, B: 0 };

export const PRZYKLADY = {
  sciana: {
    nazwa: 'Ściana oporowa',
    fundament: { podstawa: { L: 1.6, B: 1 }, grubosc: 0.4, ciezarKNm3: 25, bryly: [{ id: 'b1', szerokosc: 0.4, wysokosc: 1.8, dlugosc: null, srodek: { L: 0.6, B: 0 } }], sily: [] },
  },
  mur: {
    nazwa: 'Mur pchany u góry',
    fundament: { podstawa: { L: 1.2, B: 1 }, grubosc: 0.4, ciezarKNm3: 24, bryly: [{ id: 'b1', szerokosc: 0.6, wysokosc: 2.4, dlugosc: null, srodek: SRODEK }], sily: [{ id: 's1', pionowaKN: 0, poziomaKN: { L: 3, B: 0 }, gdzie: SRODEK, wysokosc: 2.8 }] },
  },
  slup: {
    nazwa: 'Słup z siłą na ukos',
    fundament: { podstawa: { L: 2, B: 1.6 }, grubosc: 0.5, ciezarKNm3: 25, bryly: [{ id: 'b1', szerokosc: 0.4, wysokosc: 2, dlugosc: 0.4, srodek: SRODEK }], sily: [{ id: 's1', pionowaKN: 60, poziomaKN: { L: 12, B: 8 }, gdzie: SRODEK, wysokosc: 2.5 }] },
  },
} as const satisfies Record<string, { nazwa: string; fundament: FundamentZBryl }>;

export type IdPrzykladu = keyof typeof PRZYKLADY;

export interface StanNacisku {
  szukane: Szukane;
  przyklad: IdPrzykladu;
  fundament: FundamentZBryl;
  naciski: NaprezeniaNaKrawedziach;
}

export const useNacisk = create<StanNacisku>(() => ({ szukane: 'nacisk', przyklad: 'sciana', fundament: PRZYKLADY.sciana.fundament, naciski: { leweKPa: 30, praweKPa: 90 } }));

export const ustawNacisk = useNacisk.setState;

export const wybierzPrzyklad = (przyklad: IdPrzykladu): void => ustawNacisk({ przyklad, fundament: PRZYKLADY[przyklad].fundament });

export const zmienFundament = (zmiana: Partial<FundamentZBryl>): void => ustawNacisk((s) => ({ fundament: { ...s.fundament, ...zmiana } }));

export const zmienBryle = (id: string, zmiana: Partial<BrylaNadPodstawa>): void => ustawNacisk((s) => ({ fundament: { ...s.fundament, bryly: s.fundament.bryly.map((b) => (b.id === id ? { ...b, ...zmiana } : b)) } }));

export const zmienSile = (id: string, zmiana: Partial<SilaNaFundamencie>): void => ustawNacisk((s) => ({ fundament: { ...s.fundament, sily: s.fundament.sily.map((q) => (q.id === id ? { ...q, ...zmiana } : q)) } }));

const wolneId = (litera: string, zajete: readonly { id: string }[]): string => {
  let nr = 1;

  while (zajete.some((q) => q.id === `${litera}${nr}`)) nr++;

  return `${litera}${nr}`;
};

export const dodajBryle = (): void => ustawNacisk(({ fundament: f }) => ({ fundament: { ...f, bryly: [...f.bryly, { id: wolneId('b', f.bryly), szerokosc: 0.4, wysokosc: 1, dlugosc: null, srodek: SRODEK }] } }));

export const dodajSile = (): void => ustawNacisk(({ fundament: f }) => ({ fundament: { ...f, sily: [...f.sily, { id: wolneId('s', f.sily), pionowaKN: 20, poziomaKN: SRODEK, gdzie: SRODEK, wysokosc: f.grubosc + Math.max(0, ...f.bryly.map((b) => b.wysokosc)) }] } }));

export const usunBryle = (id: string): void => ustawNacisk(({ fundament: f }) => ({ fundament: { ...f, bryly: f.bryly.filter((b) => b.id !== id) } }));

export const usunSile = (id: string): void => ustawNacisk(({ fundament: f }) => ({ fundament: { ...f, sily: f.sily.filter((s) => s.id !== id) } }));

export function fundamentZNaciskow(f: FundamentZBryl, naciski: NaprezeniaNaKrawedziach): FundamentZBryl {
  const { N, e } = silyZNaprezen(f.podstawa, naciski);

  return { ...f, ciezarKNm3: 0, bryly: [], sily: [{ id: 'n', pionowaKN: N, poziomaKN: SRODEK, gdzie: { L: e, B: 0 }, wysokosc: f.grubosc }] };
}
