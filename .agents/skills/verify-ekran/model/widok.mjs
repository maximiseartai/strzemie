const START = 'Co chcesz policzyć?';
const PUSTA = 'Pusta kartka';
const RAMA = 'Rysunek ramy';
const PODJEZDZA = 'Kamera podjeżdża do rygla';
const COFNIETE = 'Kamera podjeżdża, a rysunek już cofnięty';
const RYGIEL = 'Rygiel otwarty jak belka';
const PODMIENIONY = 'Rygiel wrócił na cofnięty rysunek';
const UKLADAJA = 'Kartki się układają';
const CZEKA = 'Kartki się układają, druk czeka';
const GOTOWE = 'Kartki gotowe';
const WYDRUKOWANE = 'Obliczenia wydrukowane';
const MIEJSCE = 'Wybierasz miejsce na PDF';
const INNY = 'Wybierasz miejsce, a dokument już jest inny';
const PDF = 'PDF zapisany';
const ZLY_PDF = 'W PDF jest coś innego niż w podglądzie';
const OBCA = 'Na kartkach belka, której nie ma na ekranie';
const NIEWYBRANA = 'Na kartkach belka, której nikt nie wybrał';

const SKUTKI = { druk: WYDRUKOWANE, pdf: PDF, 'pdf inny niz podglad': ZLY_PDF, 'dokument podmieniony': PODMIENIONY };

export const title = 'Od pustego programu do wydrukowanych obliczeń';

export const state = (v) => {
  if (v.kartki !== 'brak' && v.dok === 'pusta') return OBCA;
  if (v.kartki !== 'brak' && v.dok === 'startowa') return NIEWYBRANA;
  if (SKUTKI[v.skutek]) return SKUTKI[v.skutek];
  if (v.wybieraPdf !== 'nie') return v.wybieraPdf === 'tak' ? MIEJSCE : INNY;
  if (v.kartki !== 'brak') return v.rusza.length > 0 || v.zlecenie !== 'brak' ? CZEKA : v.kartki === 'gotowe' ? GOTOWE : UKLADAJA;
  if (v.strona === 'nowa') return START;
  if (v.podjezdza) return v.dok === 'rama' ? PODJEZDZA : COFNIETE;
  return v.dok === 'pusta' ? PUSTA : v.pret ? RYGIEL : RAMA;
};

const GRUPY = { [START]: 'Start', [PUSTA]: 'Rysunek', [RAMA]: 'Rysunek', [PODJEZDZA]: 'Rysunek', [COFNIETE]: 'Rysunek', [RYGIEL]: 'Rysunek', [PODMIENIONY]: 'Rysunek' };

export const group = (v) => GRUPY[state(v)] ?? 'Druk';

export const colors = { Start: 'tan', Rysunek: 'teal', Druk: 'blue' };

const STRZALKI = {
  [START]: { [PUSTA]: 'zaczynasz pustą kartkę', [NIEWYBRANA]: '„Drukuj” z menu aplikacji' },
  [PUSTA]: { [RAMA]: 'rysujesz ramę' },
  [RAMA]: { [PODJEZDZA]: 'dwuklik w rygiel', [UKLADAJA]: 'klikasz „Drukuj”' },
  [PODJEZDZA]: { [RYGIEL]: 'kamera dojeżdża', [COFNIETE]: 'cofasz' },
  [COFNIETE]: { [PODMIENIONY]: 'kamera dojeżdża' },
  [RYGIEL]: { [RAMA]: 'klikasz „Wróć”', [UKLADAJA]: 'klikasz „Drukuj”' },
  [PODMIENIONY]: { [RAMA]: 'klikasz „Wróć”' },
  [UKLADAJA]: { [GOTOWE]: 'kartki się ułożyły', [CZEKA]: 'klikasz „Drukuj”', [OBCA]: 'cofasz z menu' },
  [CZEKA]: { [WYDRUKOWANE]: 'kartki się ułożyły' },
  [GOTOWE]: { [WYDRUKOWANE]: 'klikasz „Drukuj”', [MIEJSCE]: '„Zapisz jako PDF”' },
  [WYDRUKOWANE]: { [RAMA]: 'zamykasz podgląd' },
  [MIEJSCE]: { [PDF]: 'wybierasz miejsce', [INNY]: 'agent zmienia dokument' },
  [INNY]: { [ZLY_PDF]: 'wybierasz miejsce' },
  [PDF]: { [RAMA]: 'zamykasz podgląd' },
  [ZLY_PDF]: { [RAMA]: 'zamykasz podgląd' },
  [OBCA]: { [PUSTA]: 'zamykasz podgląd' },
  [NIEWYBRANA]: { [START]: 'zamykasz podgląd' },
};

export const step = (_, z, po) => STRZALKI[state(z)]?.[state(po)] ?? null;
