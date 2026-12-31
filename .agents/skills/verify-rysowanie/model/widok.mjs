const KLOPOT = 'KŁOPOT: obietnica złamana';

export const title = 'Rysuję ramę: węzeł, pręt, podpora, siła, liczba';

export const colors = { Pręty: 'blue', Podpory: 'teal', Siła: 'orange', Gotowe: 'purple', Kopia: 'yellow', Kłopot: 'pink' };

const TRZYMANE = { rzecz: 'Trzymasz węzeł', maluje: 'Przeciągasz podporę po węzłach', stawia: 'Celujesz siłą', pret: 'Pręt idzie za kursorem', kopia: 'Kopia idzie za kursorem', obraz: 'Kopia idzie za kursorem' };

const WPISYWANE = { wartosc: 'Wpisujesz wartość siły', dlugosc: 'Wpisujesz długość pręta', rozstaw: 'Wpisujesz rozstaw kopii' };

export function state({ szkoda, reka, pole, narzedzie, pioro, dok, kopia }) {
  if (szkoda !== 'nic') return KLOPOT;
  if (pole.co !== 'brak') return WPISYWANE[pole.co];
  if (reka.co !== 'nic') return TRZYMANE[reka.co];
  if (kopia) return TRZYMANE.kopia;
  if (dok.powielone) return 'Kopia stoi obok ramy';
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
  'Kopia idzie za kursorem': 'Kopia',
  'Wpisujesz rozstaw kopii': 'Kopia',
  'Kopia stoi obok ramy': 'Kopia',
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
  'Rama gotowa': { 'Kopia idzie za kursorem': 'Ctrl D', 'Trzymasz węzeł': 'chwytasz węzeł, żeby go poprawić', 'Celujesz siłą': 'wciskasz następną siłę', 'Wpisujesz wartość siły': 'piszesz cyfrę, żeby poprawić liczbę' },
  'Kopia idzie za kursorem': { 'Kopia stoi obok ramy': 'klikasz albo Enter', 'Wpisujesz rozstaw kopii': 'piszesz cyfrę', 'Rama gotowa': 'Esc, Cofnij albo inne okno: kopii nie ma' },
  'Wpisujesz rozstaw kopii': { 'Kopia stoi obok ramy': 'Enter albo klik', 'Kopia idzie za kursorem': 'Esc' },
  'Trzymasz węzeł': { 'Rama gotowa': 'puszczasz, a Esc odkłada na miejsce' },
};

const W_MIEJSCU = { Ruszasz: 'ruszasz myszą' };

export function step(zdarzenie, z, na) {
  const [skad, dokad] = [state(z), state(na)];

  return skad === dokad ? (W_MIEJSCU[zdarzenie] ?? null) : (STRZALKI[skad]?.[dokad] ?? null);
}
