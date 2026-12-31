const ja = (v) => ({ pytanie: v.pytanie.ty, ekran: v.ekran.ty });

export const title = 'Ciągnę suwak i patrzę na liczbę';

export const state = (v) => {
  const { pytanie, ekran } = ja(v);

  if (pytanie === 'NIC') return 'Strona zamknięta';

  if (ekran.co === 'liczy') return 'Pusto, program liczy';
  const aktualne = ekran.z === pytanie;

  if (ekran.co === 'nieudane') return aktualne ? 'Napis: nie udało się policzyć' : 'Napis o nieudanym, program liczy nową';

  return aktualne ? 'Liczba dla tego położenia suwaka' : 'Poprzednia liczba, program liczy nową';
};

const zObecnego = (v) => v.liczone.z === v.pytanie.ty;

const DRUGA_PROBA = 2;

export const step = (akcja, przed) => {
  if (akcja === 'Zmieniasz') return ja(przed).pytanie === 'NIC' ? 'otwierasz stronę' : 'ruszasz suwakiem';

  if (akcja === 'Odchodzisz') return 'zamykasz stronę';

  if (akcja === 'PrzychodziCalosc') return zObecnego(przed) ? 'przychodzi liczba' : 'przychodzi liczba z poprzedniego położenia';

  if (akcja === 'WatekMilknie') return 'wątek milknie';
  const drugaProba = przed.liczone !== 'NIC' && przed.liczone.prob === DRUGA_PROBA;

  if (akcja === 'MijaCisza') return drugaProba ? 'druga próba też milczy przez 30 s' : 'mija 30 s ciszy, program próbuje jeszcze raz';

  return drugaProba ? 'druga próba też się wywraca' : 'liczenie się wywraca, program próbuje jeszcze raz';
};

export const group = (v) => {
  const { pytanie, ekran } = ja(v);

  if (pytanie === 'NIC') return 'poza stroną';

  return ekran.z === pytanie ? 'odpowiedź' : 'liczenie';
};

export const colors = { 'poza stroną': 'tan', liczenie: 'yellow', 'odpowiedź': 'teal' };
