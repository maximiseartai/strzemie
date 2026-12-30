/**
 * Kąt obrotu przekrojów wokół osi belki i rozkład momentu skręcającego między podporami, które ten obrót blokują.
 * Między dwiema takimi podporami równowaga nie wystarcza: moment rozkłada się tak, żeby obrót na obu był zerowy,
 * więc odcinek, który popękał i zmiękł, oddaje część momentu drugiemu.
 */
import type { Model } from '../model.ts';
import type { Tablica } from '../wyniki.ts';
import { podzialSkrecania, type Odcinek } from './uklad.ts';

/** Obrót na metr belki w stacji, mrad/m, przy momencie `T` (kNm, ze znakiem). Musi rosnąć z momentem. */
export type PrawoSkretu = (stacja: number, T: number) => number;

const POLOWIENIA = 50;

/**
 * Kąt obrotu, mrad. Bez podpory, która blokuje skręcanie, belka się nie skręca, bo nic jej wtedy nie skręca.
 * @param T moment skręcający. Gdy nie spełnia zgodności obrotów, kąt jest policzony dla rozkładu, który ją spełnia.
 */
export function katSkrecenia(model: Model, T: Tablica, prawo: PrawoSkretu): Tablica {
  const kat = new Float64Array(T.length);
  const podzial = T.some((t) => t !== 0) ? podzialSkrecania(model) : null;
  for (const o of podzial?.odcinki ?? []) {
    const dodatek = o.rodzaj === 'przeslo' ? momentZgodny(model, o, T, prawo) : 0;
    for (let i = o.od; i < o.do; i++) kat[i + 1] = kat[i]! + przyrost(model, i, T, prawo, dodatek);
    const koniec = kat[o.do]!;
    const L = o.dlugosc;
    // Wspornik lewy ma zero na prawym końcu, a w przęśle znika reszta po szukaniu zera.
    if (o.rodzaj === 'wspornikLewy') for (let i = o.od; i <= o.do; i++) kat[i]! -= koniec;
    if (o.rodzaj === 'przeslo') for (let i = o.od; i <= o.do; i++) kat[i]! -= (koniec * (model.x[i]! - model.x[o.od]!)) / L;
  }
  return kat;
}

/** Moment skręcający zgodny z obrotami podpór. Zwraca `T`, gdy nie ma czego poprawiać. */
export function rozlozSkrecanie(model: Model, T: Tablica, prawo: PrawoSkretu): Tablica {
  const podzial = T.some((t) => t !== 0) ? podzialSkrecania(model) : null;
  let wynik = T;
  for (const o of podzial?.odcinki ?? []) {
    const dodatek = o.rodzaj === 'przeslo' ? momentZgodny(model, o, T, prawo) : 0;
    if (dodatek === 0) continue;
    if (wynik === T) wynik = T.slice();
    for (let i = o.od; i <= o.do; i++) wynik[i]! += dodatek;
  }
  return wynik;
}

const przyrost = ({ x }: Model, i: number, T: Tablica, prawo: PrawoSkretu, dodatek: number): number => {
  const dx = x[i + 1]! - x[i]!;
  return dx === 0 ? 0 : (dx * (prawo(i, T[i]! + dodatek) + prawo(i + 1, T[i + 1]! + dodatek))) / 2;
};

/** Stały moment, który dodany do `T` w przęśle zeruje obrót jednego końca względem drugiego. */
function momentZgodny(model: Model, o: Odcinek, T: Tablica, prawo: PrawoSkretu): number {
  const { x } = model;
  const obrot = (dodatek: number): number => {
    let suma = 0;
    let lewy = prawo(o.od, T[o.od]! + dodatek);
    for (let i = o.od; i < o.do; i++) {
      const prawy = prawo(i + 1, T[i + 1]! + dodatek);
      const dx = x[i + 1]! - x[i]!;
      if (dx !== 0) suma += (dx * (lewy + prawy)) / 2;
      lewy = prawy;
    }
    return suma;
  };
  let najwiekszy = 0;
  for (let i = o.od; i <= o.do; i++) najwiekszy = Math.max(najwiekszy, Math.abs(T[i]!));
  const start = obrot(0);
  if (Math.abs(start) <= 1e-9 * Math.abs(prawo(o.od, najwiekszy)) * o.dlugosc) return 0;
  // Po dodaniu największego momentu wszystkie mają jeden znak, więc zero leży wewnątrz.
  let [a, b] = start > 0 ? [-najwiekszy, 0] : [0, najwiekszy];
  for (let i = 0; i < POLOWIENIA; i++) {
    const srodek = (a + b) / 2;
    if (obrot(srodek) > 0) b = srodek;
    else a = srodek;
  }
  return (a + b) / 2;
}
