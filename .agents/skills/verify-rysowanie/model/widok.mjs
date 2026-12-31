const KLOPOT = 'KŁOPOT: obietnica złamana';

export const title = 'Rysuję ramę: węzeł, pręt, podpora, siła, liczba';

export const colors = { Pręty: 'blue', Podpory: 'teal', Siła: 'orange', Gotowe: 'purple', Kłopot: 'pink' };

const TRZYMANE = { rzecz: 'Trzymasz węzeł', maluje: 'Przeciągasz podporę po węzłach', stawia: 'Celujesz siłą', pret: 'Pręt idzie za kursorem' };

const WPISYWANE = { wartosc: 'Wpisujesz wartość siły', dlugosc: 'Wpisujesz długość pręta' };

export function state({ szkoda, reka, pole, narzedzie, pioro, dok }) {
  if (szkoda !== 'nic') return KLOPOT;
  if (pole.co !== 'brak') return WPISYWANE[pole.co];
  if (reka.co !== 'nic') return TRZYMANE[reka.co];
  if (narzedzie === 'pret') return pioro ? TRZYMANE.pret : dok.prety ? 'Pręty stoją' : 'Pusta kartka, pióro w ręku';
  if (narzedzie === 'podpora') return dok.stanelo === 'podpora' ? 'Podpory stoją' : 'Pręty stoją';

  return { podpora: 'Podpory stoją', sila: 'Siła stoi i ma 10 kN' }[dok.stanelo] ?? 'Rama gotowa';
}

const GRUPA = {
  'Pusta kartka, pióro w ręku': 'Pręty',
  'Pręt idzie za kursorem': 'Pręty',
  'Wpisujesz długość pręta': 'Pręty',
  'Pręty stoją': 'Pręty',
  'Przeciągasz podporę po węzłach': 'Podpory',
  'Podpory stoją': 'Podpory',
  'Celujesz siłą': 'Siła',
  'Siła stoi i ma 10 kN': 'Siła',
  'Wpisujesz wartość siły': 'Siła',
  'Rama gotowa': 'Gotowe',
  'Trzymasz węzeł': 'Gotowe',
};

export const group = (v) => GRUPA[state(v)] ?? 'Kłopot';

const ODWOLUJE = 'Esc albo przejście do innego okna: wraca, jak było';

const STRZALKI = {
  'Pusta kartka, pióro w ręku': { 'Pręt idzie za kursorem': 'klikasz albo ciągniesz' },
  'Pręt idzie za kursorem': { 'Wpisujesz długość pręta': 'piszesz cyfrę', 'Pręty stoją': 'puszczasz w drugim węźle', 'Pusta kartka, pióro w ręku': ODWOLUJE },
  'Wpisujesz długość pręta': { 'Pręt idzie za kursorem': 'Enter albo klik: stoi jeden pręt' },
  'Pręty stoją': { 'Pręt idzie za kursorem': 'klikasz następny węzeł', 'Przeciągasz podporę po węzłach': 'wciskasz Podporę na węźle' },
  'Przeciągasz podporę po węzłach': { 'Podpory stoją': 'puszczasz', 'Pręty stoją': ODWOLUJE },
  'Podpory stoją': { 'Celujesz siłą': 'wciskasz Siłę na ryglu', 'Przeciągasz podporę po węzłach': 'wciskasz na następnym węźle' },
  'Celujesz siłą': { 'Siła stoi i ma 10 kN': 'puszczasz', 'Podpory stoją': ODWOLUJE, 'Rama gotowa': ODWOLUJE, 'Wpisujesz wartość siły': 'piszesz cyfrę: siła staje i czeka na liczbę' },
  'Siła stoi i ma 10 kN': { 'Wpisujesz wartość siły': 'piszesz cyfrę', 'Celujesz siłą': 'wciskasz na następnym ryglu' },
  'Wpisujesz wartość siły': { 'Rama gotowa': 'Enter', 'Siła stoi i ma 10 kN': 'Esc', 'Celujesz siłą': 'klikasz następny rygiel: liczba zostaje' },
  'Rama gotowa': { 'Trzymasz węzeł': 'chwytasz węzeł, żeby go poprawić', 'Celujesz siłą': 'wciskasz następną siłę', 'Wpisujesz wartość siły': 'piszesz cyfrę, żeby poprawić liczbę' },
  'Trzymasz węzeł': { 'Rama gotowa': 'puszczasz, a Esc odkłada na miejsce' },
};

const W_MIEJSCU = { Ruszasz: 'ruszasz myszą' };

export function step(zdarzenie, z, na) {
  const [skad, dokad] = [state(z), state(na)];

  return skad === dokad ? (W_MIEJSCU[zdarzenie] ?? null) : (STRZALKI[skad]?.[dokad] ?? null);
}
