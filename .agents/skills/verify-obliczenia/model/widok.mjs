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

const zObecnego = (v) => v.wToku[1]?.z === v.pytanie.ty;

export const step = (akcja, przed) => {
  if (akcja === 'Zmieniasz') return ja(przed).pytanie === 'NIC' ? 'otwierasz stronę' : 'ruszasz suwakiem';

  if (akcja === 'Odchodzisz') return 'zamykasz stronę';

  if (akcja === 'PrzychodziWynik') return zObecnego(przed) ? 'przychodzi liczba' : 'przychodzi liczba z poprzedniego położenia';

  return zObecnego(przed) ? 'liczenie się wywraca' : 'wywraca się liczenie poprzedniego położenia';
};

export const group = (v) => {
  const { pytanie, ekran } = ja(v);

  if (pytanie === 'NIC') return 'poza stroną';

  return ekran.z === pytanie ? 'odpowiedź' : 'liczenie';
};

export const colors = { 'poza stroną': 'tan', liczenie: 'yellow', 'odpowiedź': 'teal' };
