/** Przemieszczenie wybranego punktu z równania pracy wirtualnej, dla każdej przyczyny i składowej z tabeli projektu. */
import { policzUklad, RUCHY, zdejmijWiez, type Policzony, type Rachunek, type Uklad, type WiezUkladu, type WynikUkladu } from '@strzemie/uklady';
import type { Ciecie } from './figury.ts';
import { rozpiszPrace, type Praca } from './praca.ts';
import {
  jednostkowe, jestPretemKratownicy, KIERUNKI, kierunkiPunktu, obracanyPret, odPrzyczyn, odPrzypadku, postawPunkt, RUCH_KIERUNKU, wedlugPrzyczyn, type Kierunek, type Przyczyna, type Punkt,
} from './zadanie.ts';

const STAN_JEDNOSTKOWY: Record<Kierunek, string> = { poziomo: 'jedynka-x', pionowo: 'jedynka-y', obrot: 'jedynka-fi' };

export interface ZadaniePrzemieszczenia {
  ok: true;
  punkt: Punkt;
  kierunki: Kierunek[];
  /** Układ z węzłem w wybranym punkcie, trzema przyczynami i trzema stanami jednostkowymi. */
  uklad: Uklad;
  wezel: string;
  wynik: Policzony;
  /** Układ, na którym stoi siła jednostkowa. Ten sam, chyba że korzystamy z twierdzenia redukcyjnego. */
  jednostkowy: Policzony;
}
export type WynikZadania = ZadaniePrzemieszczenia | Extract<WynikUkladu, { ok: false }>;

/**
 * @param zdjete więzi, bez których układ dla siły jednostkowej jest statycznie wyznaczalny. Pusta lista = ten sam układ. W układzie
 * niewyznaczalnym obie drogi dają to samo, bo twierdzenie redukcyjne pozwala wziąć wykres jednostkowy z dowolnego układu podstawowego.
 */
export function przygotujPrzemieszczenie(zadany: Uklad, punkt: Punkt, zdjete: readonly WiezUkladu[] = []): WynikZadania {
  const { uklad: zPunktem, wezel } = postawPunkt(wedlugPrzyczyn(zadany), punkt);
  const kierunki = kierunkiPunktu(zadany, punkt);
  const uklad: Uklad = {
    ...zPunktem,
    przypadki: [...zPunktem.przypadki, ...KIERUNKI.map((k) => ({ id: STAN_JEDNOSTKOWY[k], nazwa: STAN_JEDNOSTKOWY[k], dzialanie: 'G' as const }))],
    obciazenia: [...zPunktem.obciazenia, ...kierunki.flatMap((k) => jednostkowe(zPunktem, punkt, wezel, k, STAN_JEDNOSTKOWY[k]))],
  };
  const wynik = policzUklad(uklad);
  if (!wynik.ok) return wynik;
  const jednostkowy = zdjete.length === 0 ? wynik : policzUklad(zdjete.reduce(zdejmijWiez, uklad));
  return jednostkowy.ok ? { ok: true, punkt, kierunki, uklad, wezel, wynik, jednostkowy } : jednostkowy;
}

export const stanJednostkowy = (z: ZadaniePrzemieszczenia, kierunek: Kierunek): Rachunek => odPrzypadku(z.jednostkowy, STAN_JEDNOSTKOWY[kierunek]);

/** m albo rad, dodatnie w prawo, w dół i zgodnie z zegarem. */
export const przemieszczenie = (z: ZadaniePrzemieszczenia, przyczyny: readonly Przyczyna[], kierunek: Kierunek, ciecia: readonly Ciecie[] = []): Praca =>
  rozpiszPrace(stanJednostkowy(z, kierunek), odPrzyczyn(z.wynik, przyczyny), ciecia);

/** To samo wprost z ruchu węzła, bez mnożenia wykresów. Rysunek bierze stąd odkształcenie, a testy drugą liczbę do porównania. */
export function ruchPunktu(z: ZadaniePrzemieszczenia, przyczyny: readonly Przyczyna[], kierunek: Kierunek): number {
  const { stan } = odPrzyczyn(z.wynik, przyczyny);
  const wezla = (id: string, ruch: 'x' | 'y' | 'wokolZ') => stan.ruch[6 * z.wynik.model.numerWezla.get(id)! + RUCHY.indexOf(ruch)]!;
  if ('pret' in z.punkt && jestPretemKratownicy(z.uklad, z.punkt)) {
    const { od, do: dokad, L, poprzek: [x, y] } = obracanyPret(z.uklad, z.punkt.pret);
    return (x * (wezla(dokad, 'x') - wezla(od, 'x')) + y * (wezla(dokad, 'y') - wezla(od, 'y'))) / L;
  }
  const { ruch, znak } = RUCH_KIERUNKU[kierunek];
  return znak * wezla(z.wezel, ruch);
}
