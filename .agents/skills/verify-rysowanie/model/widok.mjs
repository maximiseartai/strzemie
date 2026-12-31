const SZKODY = {
  samo: 'KŁOPOT: węzeł jedzie za kursorem, choć nikt go nie trzyma',
  mimoEsc: 'KŁOPOT: siła staje mimo Esc',
  inneNarzedzie: 'KŁOPOT: zamiast podpór pojawiają się przeguby',
  drugiPret: 'KŁOPOT: z jednego pręta robią się dwa',
};

export const title = 'Rysuję ramę: węzeł, pręt, podpora, siła, liczba';

export const colors = { Pręty: 'blue', Podpory: 'teal', Siła: 'orange', Gotowe: 'purple', Kłopot: 'pink' };

export function state({ szkoda, reka, mysz, pole, narzedzie, pioro, dok }) {
  if (szkoda !== 'nic') return SZKODY[szkoda];
  if (reka.co === 'rzecz') return mysz ? 'Trzymasz węzeł' : 'Przycisk puszczony w innym oknie';
  if (pole.co === 'wartosc') return 'Wpisujesz wartość siły';
  if (pole.co === 'dlugosc') return mysz ? 'Wpisujesz długość, ciągnąc pręt' : 'Pręt już stoi, a pole długości nadal czeka';
  if (reka.odwolana) return 'Esc, przycisk nadal wciśnięty';
  if (reka.co === 'maluje') return reka.czym === narzedzie ? 'Przeciągasz po węzłach' : 'Inne narzędzie, przycisk nadal wciśnięty';
  if (reka.co === 'stawia') return 'Celujesz siłą';
  if (narzedzie === 'pret') return pioro || reka.co === 'pret' ? 'Pręt idzie za kursorem' : dok.prety ? 'Pręty stoją' : 'Pusta kartka, pióro w ręku';
  if (narzedzie === 'podpora') return dok.stanelo === 'podpora' ? 'Podpory stoją' : 'Pręty stoją';

  return { podpora: 'Podpory stoją', sila: 'Siła stoi i ma 10 kN' }[dok.stanelo] ?? 'Rama gotowa';
}

const GRUPA = {
  'Pusta kartka, pióro w ręku': 'Pręty',
  'Pręt idzie za kursorem': 'Pręty',
  'Wpisujesz długość, ciągnąc pręt': 'Pręty',
  'Pręt już stoi, a pole długości nadal czeka': 'Pręty',
  'Pręty stoją': 'Pręty',
  'Przeciągasz po węzłach': 'Podpory',
  'Inne narzędzie, przycisk nadal wciśnięty': 'Podpory',
  'Podpory stoją': 'Podpory',
  'Celujesz siłą': 'Siła',
  'Esc, przycisk nadal wciśnięty': 'Siła',
  'Siła stoi i ma 10 kN': 'Siła',
  'Wpisujesz wartość siły': 'Siła',
  'Rama gotowa': 'Gotowe',
  'Trzymasz węzeł': 'Gotowe',
  'Przycisk puszczony w innym oknie': 'Gotowe',
};

export const group = (v) => GRUPA[state(v)] ?? 'Kłopot';

const STRZALKI = {
  'Pusta kartka, pióro w ręku': { 'Pręt idzie za kursorem': 'klikasz pierwszy węzeł' },
  'Pręt idzie za kursorem': {
    'Wpisujesz długość, ciągnąc pręt': 'piszesz cyfrę, trzymając przycisk',
    'Pręty stoją': 'puszczasz przycisk w drugim węźle',
  },
  'Wpisujesz długość, ciągnąc pręt': { 'Pręt już stoi, a pole długości nadal czeka': 'puszczasz przycisk' },
  'Pręt już stoi, a pole długości nadal czeka': { [SZKODY.drugiPret]: 'Enter' },
  'Pręty stoją': { 'Pręt idzie za kursorem': 'klikasz następny węzeł', 'Przeciągasz po węzłach': 'wybierasz Podporę i wciskasz na węźle' },
  'Przeciągasz po węzłach': { 'Podpory stoją': 'puszczasz', 'Inne narzędzie, przycisk nadal wciśnięty': 'naciskasz S' },
  'Inne narzędzie, przycisk nadal wciśnięty': { [SZKODY.inneNarzedzie]: 'przeciągasz przez następny węzeł' },
  'Podpory stoją': { 'Celujesz siłą': 'wybierasz Siłę i wciskasz na ryglu' },
  'Celujesz siłą': { 'Siła stoi i ma 10 kN': 'puszczasz', 'Esc, przycisk nadal wciśnięty': 'Esc' },
  'Esc, przycisk nadal wciśnięty': { [SZKODY.mimoEsc]: 'puszczasz' },
  'Siła stoi i ma 10 kN': { 'Wpisujesz wartość siły': 'piszesz cyfrę' },
  'Wpisujesz wartość siły': { 'Rama gotowa': 'Enter' },
  'Rama gotowa': { 'Trzymasz węzeł': 'chwytasz węzeł, żeby go poprawić' },
  'Trzymasz węzeł': { 'Rama gotowa': 'puszczasz', 'Przycisk puszczony w innym oknie': 'przechodzisz do innego okna i tam puszczasz' },
  'Przycisk puszczony w innym oknie': { [SZKODY.samo]: 'wracasz i ruszasz myszą' },
};

const W_MIEJSCU = { Ruszasz: 'ruszasz myszą', Puszczasz: 'puszczasz przycisk', WybieraszNarzedzie: 'wybierasz narzędzie', Wciskasz: 'wciskasz przycisk', WciskaszEsc: 'Esc' };

export function step(zdarzenie, z, na) {
  const [skad, dokad] = [state(z), state(na)];

  return skad === dokad ? (W_MIEJSCU[zdarzenie] ?? null) : (STRZALKI[skad]?.[dokad] ?? null);
}
