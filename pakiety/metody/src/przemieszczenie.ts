/** Przemieszczenie wybranego punktu z równania pracy wirtualnej, dla każdej przyczyny i składowej z tabeli projektu. */
import { ostrzezenia, pochodna, policzUklad, przedzialyPreta, RUCHY, wartosc, zdejmijWiez, type Policzony, type Rachunek, type Uklad, type WiezUkladu, type WynikUkladu, type ZUwagami } from '@strzemie/uklady';
import type { Ciecie } from './figury.ts';
import { rozpiszPrace, type Praca } from './praca.ts';
import {
  jednostkowe, jestPretemKratownicy, kierunkiPunktu, obracanyPret, odPrzyczyn, odPrzypadku, postawPunkt, rodzajKierunku, RUCH_KIERUNKU, stronaKierunku, stronyPrzegubu, wedlugPrzyczyn, type Kierunek, type Przyczyna, type Punkt,
} from './zadanie.ts';

const stanSily = (k: Kierunek): string => `jedynka-${k}`;

export interface ZadaniePrzemieszczenia extends ZUwagami {
  ok: true;
  punkt: Punkt;
  kierunki: Kierunek[];
  /** Układ z węzłem w wybranym punkcie, trzema przyczynami i stanem jednostkowym na każdą składową. */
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
    przypadki: [...zPunktem.przypadki, ...kierunki.map((k) => ({ id: stanSily(k), nazwa: stanSily(k), dzialanie: 'G' as const }))],
    obciazenia: [...zPunktem.obciazenia, ...kierunki.flatMap((k) => jednostkowe(zPunktem, punkt, wezel, k, stanSily(k)))],
  };
  const wynik = policzUklad(uklad);
  if (!wynik.ok) return wynik;
  const jednostkowy = zdjete.length === 0 ? wynik : policzUklad(zdjete.reduce(zdejmijWiez, uklad));
  return jednostkowy.ok ? { ok: true, punkt, kierunki, uklad, wezel, wynik, jednostkowy, uwagi: ostrzezenia(wynik, jednostkowy) } : jednostkowy;
}

export const stanJednostkowy = (z: ZadaniePrzemieszczenia, kierunek: Kierunek): Rachunek => odPrzypadku(z.jednostkowy, stanSily(kierunek));

/** m albo rad, dodatnie w prawo, w dół i zgodnie z zegarem. */
export const przemieszczenie = (z: ZadaniePrzemieszczenia, przyczyny: readonly Przyczyna[], kierunek: Kierunek, ciecia: readonly Ciecie[] = []): Praca =>
  rozpiszPrace(stanJednostkowy(z, kierunek), odPrzyczyn(z.wynik, przyczyny), ciecia);

/**
 * Obrót przekroju pręta w płaszczyźnie rysunku, rad, dodatni zgodnie z zegarem. Na końcu przy przegubie to obrót tego pręta, a nie węzła.
 * To nachylenie odkształconej osi bez części, którą daje samo ścinanie.
 */
export function obrotPrzekroju(wynik: Policzony, stan: Rachunek['stan'], nr: number, x: number): number {
  const { osie: o, cechy } = wynik.model.prety[nr]!;
  const przedzial = (q: 'w' | 'wbok' | 'V' | 'Vbok') => przedzialyPreta(wynik, stan, nr, q).findLast((r) => r.od <= x + 1e-9)!;
  const nachylenie = (os: 'w' | 'wbok', sila: 'V' | 'Vbok', Av: number) => {
    const [w, V] = [przedzial(os), przedzial(sila)];
    const t = Math.min(x, w.do) - w.od;
    return wartosc(pochodna(w.a), t) - (Number.isFinite(Av) ? wartosc(V.a, t) / (cechy.G * Av) : 0);
  };
  // Przekrój obrócony o 90° zgina się w płaszczyźnie rysunku na szerokość.
  const [dol, bok] = [nachylenie('w', 'V', cechy.Av), nachylenie('wbok', 'Vbok', cechy.AvBok)];
  return dol * (o[0]! * o[4]! - o[1]! * o[3]!) - bok * (o[0]! * o[7]! - o[1]! * o[6]!);
}

/** Obrót wybranej strony przegubu albo wzajemny: druga strona względem pierwszej. */
export function obrotPrzyPrzegubie(wynik: Policzony, stan: Rachunek['stan'], wezel: string, kierunek: Kierunek): number {
  const { model } = wynik;
  const strony = stronyPrzegubu(model.uklad, wezel);
  const obrot = (pret: string) => {
    const { koniec, zwolniony } = strony.find((q) => q.pret === pret)!;
    const nr = model.numerPreta.get(pret)!;
    // Pręty połączone sztywno obracają się razem z węzłem.
    return zwolniony ? obrotPrzekroju(wynik, stan, nr, koniec === 'od' ? 0 : model.prety[nr]!.L) : -stan.ruch[6 * model.numerWezla.get(wezel)! + RUCHY.indexOf('wokolZ')]!;
  };
  const strona = stronaKierunku(kierunek)!;
  return strona === '' ? obrot(strony[1]!.pret) - obrot(strony[0]!.pret) : obrot(strona);
}

/** To samo wprost z ruchu węzła, bez mnożenia wykresów. Rysunek bierze stąd odkształcenie, a testy drugą liczbę do porównania. */
export function ruchPunktu(z: ZadaniePrzemieszczenia, przyczyny: readonly Przyczyna[], kierunek: Kierunek): number {
  const { stan } = odPrzyczyn(z.wynik, przyczyny);
  const wezla = (id: string, ruch: 'x' | 'y' | 'wokolZ') => stan.ruch[6 * z.wynik.model.numerWezla.get(id)! + RUCHY.indexOf(ruch)]!;
  if ('pret' in z.punkt && jestPretemKratownicy(z.uklad, z.punkt)) {
    const { od, do: dokad, L, poprzek: [x, y] } = obracanyPret(z.uklad, z.punkt.pret);
    return (x * (wezla(dokad, 'x') - wezla(od, 'x')) + y * (wezla(dokad, 'y') - wezla(od, 'y'))) / L;
  }
  if (stronaKierunku(kierunek) !== null) return obrotPrzyPrzegubie(z.wynik, stan, z.wezel, kierunek);
  const { ruch, znak } = RUCH_KIERUNKU[rodzajKierunku(kierunek)];
  return znak * wezla(z.wezel, ruch);
}
