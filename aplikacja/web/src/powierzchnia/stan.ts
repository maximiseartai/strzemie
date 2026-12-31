/** Co ktoś teraz rysuje i na co patrzy. Nie należy do dokumentu i nie jest zapisywane. */
import { create } from 'zustand';
import type { Punkt } from '@strzemie/powierzchnie';
import type { IdWidoku } from '../scena/kadr.ts';
import type { RodzajPodparcia } from '@strzemie/edycja/powierzchnia';
import { wyboryDokumentu } from '../stan/wybory.ts';

/** `pret` jest tylko przy kratownicy. */
export type Narzedzie = 'obrys' | 'podpora' | 'sila' | 'rozlozone' | 'pret';
/** Główny obraz: w ścianie droga siły albo kratownica, w płycie ugięcie, momenty albo pręty. */
export type Pokaz = 'nitki' | 'kratownica' | 'ugiecie' | 'momenty' | 'prety';
export type Zaznaczenie = { co: 'otwor' | 'podpora' | 'obciazenie' | 'wezel' | 'pret' | 'naroze'; id: string };

/** Pole z liczbą, które stoi na rysunku. */
export interface Wpis {
  x: number;
  y: number;
  tekst: string;
  jednostka: string;
  nazwa: string;
  /** Pozostawiona bez zmian niczego nie zmienia. */
  bezZmian: boolean;
  zatwierdz: (liczby: number[]) => void;
}

interface Ekran {
  narzedzie: Narzedzie | null;
  zaznaczone: Zaznaczenie | null;
  /** Rzecz pod kursorem. */
  wskazane: Zaznaczenie | null;
  /** Rogi postawione piórem. */
  pioro: readonly Punkt[];
  /** Gdzie wyląduje następny róg i z czym stanie równo. */
  cel: (Punkt & { rowno?: Partial<Punkt>; zamyka?: boolean }) | null;
  /** Początek pręta kratownicy: istniejący węzeł albo nowe miejsce. */
  odWezla: string | Punkt | null;
  /** Kursor na rysunku, px. */
  kursor: readonly [number, number] | null;
  /** Część płyty zaznaczana obciążeniem. */
  prostokat: readonly [Punkt, Punkt] | null;
  /** Co jest w ręku. */
  ciagnie: Zaznaczenie['co'] | 'kreska' | null;
  pokaz: Pokaz;
  kierunek: 'x' | 'y';
  strona: 'dol' | 'gora';
  /** Tło ściany: samo ściskanie albo samo rozciąganie, jedna wielkość naraz. */
  mapa: 'sigma2' | 'sigma1' | null;
  widok: IdWidoku | null;
  podpora: RodzajPodparcia;
  sila: number;
  rozlozone: number;
  otwarte: 'ksztalt' | 'materialy' | 'obciazenia' | 'podpory' | null;
  wpis: Wpis | null;
  /** Przecięcie z widoku Wykresy, w częściach szerokości i wysokości, żeby przetrwało zmianę wymiarów. */
  kreska: readonly [Punkt, Punkt];
  /** Powiększenie ugięcia. W trakcie ciągnięcia stoi. */
  skala: number;
  /** Rośnie, gdy siła ma jeszcze raz przepłynąć po nitkach. */
  przeplyw: number;
  wOpisie: boolean;
}

const NA_START: Ekran = {
  narzedzie: null, zaznaczone: null, wskazane: null, pioro: [], cel: null, odWezla: null, kursor: null, prostokat: null, ciagnie: null, pokaz: 'nitki', kierunek: 'x', strona: 'dol', mapa: null, widok: 'bok', podpora: 'nieprzesuwna',
  sila: 100, rozlozone: 10, otwarte: null, wpis: null, kreska: [{ x: 0.5, y: 0 }, { x: 0.5, y: 1 }], skala: 1, przeplyw: 0, wOpisie: false,
};
export const useEkran = create<Ekran>(() => NA_START);

wyboryDokumentu.wraca(useEkran, ({ zaznaczone, otwarte }) => ({ zaznaczone, otwarte }));

export const ekran = (): Ekran => useEkran.getState();
export const ustaw = (z: Partial<Ekran>): void => useEkran.setState(z);
export const odNowa = (z: Partial<Ekran> = {}): void => useEkran.setState(({ przeplyw, wOpisie }) => ({ ...NA_START, przeplyw: przeplyw + 1, wOpisie, ...z }));
export const zaznacz = (zaznaczone: Zaznaczenie | null): void => ustaw({ zaznaczone });
export const odlozPioro = (): void => ustaw({ pioro: [], cel: null, odWezla: null, prostokat: null });
export const jestZaznaczone = (z: Zaznaczenie | null, co: Zaznaczenie['co'], id: string): boolean => z?.co === co && z.id === id;
/** Siła płynie po nitkach raz: po otwarciu i po każdej zmianie. */
export const poplyn = (): void => useEkran.setState(({ przeplyw }) => ({ przeplyw: przeplyw + 1 }));
