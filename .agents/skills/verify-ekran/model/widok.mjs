const START = 'Co chcesz policzyć?';
const PUSTA = 'Pusta kartka';
const RAMA = 'Rysunek ramy';
const PODJEZDZA = 'Kamera podjeżdża do rygla';
const COFNIETE = 'Kamera podjeżdża, a rysunek już cofnięty';
const RYGIEL = 'Rygiel otwarty jak belka';
const PODMIENIONY = 'Rygiel wrócił na cofnięty rysunek';
const UKLADAJA = 'Kartki się układają';
const CZEKA = 'Kartki się układają, druk albo PDF czeka';
const GOTOWE = 'Kartki gotowe';
const WYDRUKOWANE = 'Obliczenia wydrukowane';
const PDF_POWSTAJE = 'PDF powstaje z kopii kartek';
const MIEJSCE = 'PDF gotowy, wybierasz miejsce';
const PDF = 'PDF zapisany';
const ZDANIE = 'Program mówi, dlaczego nic nie wyszło';
const OBCA = 'Na kartkach belka, której nie ma na ekranie';
const NIEWYBRANA = 'Na kartkach belka, której nikt nie wybrał';

const ile = (ciag) => Object.keys(ciag).length;

export const title = 'Od pustego programu do wydrukowanych obliczeń';

export const state = (v) => {
  if (v.kartki !== 'brak' && v.dok === 'pusta') return OBCA;
  if (v.kartki !== 'brak' && v.dok === 'startowa') return NIEWYBRANA;
  if (v.skutek === 'dokument podmieniony') return PODMIENIONY;
  if (v.wyszlo.includes('zdanie')) return ZDANIE;
  if (v.wyszlo.includes('pdf')) return PDF;
  if (v.wyszlo.includes('druk')) return WYDRUKOWANE;
  if (v.pdf.trwa) return PDF_POWSTAJE;
  if (ile(v.doZapisania) > 0) return MIEJSCE;
  if (v.kartki !== 'brak') return ile(v.czekaja) > 0 ? CZEKA : v.kartki === 'gotowe' ? GOTOWE : UKLADAJA;
  if (v.strona === 'nowa') return START;
  if (v.podjezdza) return v.dok === 'rama' ? PODJEZDZA : COFNIETE;
  return v.dok === 'pusta' ? PUSTA : v.pret ? RYGIEL : RAMA;
};

const GRUPY = { [START]: 'Start', [PUSTA]: 'Rysunek', [RAMA]: 'Rysunek', [PODJEZDZA]: 'Rysunek', [COFNIETE]: 'Rysunek', [RYGIEL]: 'Rysunek', [PODMIENIONY]: 'Rysunek', [ZDANIE]: 'Zdanie' };

export const group = (v) => GRUPY[state(v)] ?? 'Druk';

export const colors = { Start: 'tan', Rysunek: 'teal', Druk: 'blue', Zdanie: 'yellow' };

const STRZALKI = {
  [START]: { [PUSTA]: 'zaczynasz pustą kartkę', [ZDANIE]: '„Drukuj” z menu aplikacji' },
  [PUSTA]: { [RAMA]: 'rysujesz ramę' },
  [RAMA]: { [PODJEZDZA]: 'dwuklik w rygiel', [UKLADAJA]: 'klikasz „Drukuj”' },
  [PODJEZDZA]: { [RYGIEL]: 'kamera dojeżdża', [COFNIETE]: 'cofasz' },
  [COFNIETE]: { [PODMIENIONY]: 'kamera dojeżdża', [PUSTA]: 'kamera dojeżdża' },
  [RYGIEL]: { [RAMA]: 'klikasz „Wróć”', [UKLADAJA]: 'klikasz „Drukuj”' },
  [PODMIENIONY]: { [RAMA]: 'klikasz „Wróć”' },
  [UKLADAJA]: { [GOTOWE]: 'kartki się ułożyły', [CZEKA]: 'klikasz „Drukuj” albo „Zapisz PDF”', [ZDANIE]: 'cofasz z menu do pustej kartki' },
  [CZEKA]: { [WYDRUKOWANE]: 'kartki się ułożyły', [ZDANIE]: 'agent zmienia dokument albo zamykasz podgląd' },
  [GOTOWE]: { [WYDRUKOWANE]: 'klikasz „Drukuj”', [PDF_POWSTAJE]: 'klikasz „Zapisz PDF”' },
  [PDF_POWSTAJE]: { [MIEJSCE]: 'plik jest w pamięci' },
  [MIEJSCE]: { [PDF]: 'wybierasz miejsce' },
  [WYDRUKOWANE]: { [RAMA]: 'zamykasz podgląd' },
  [PDF]: { [RAMA]: 'zamykasz podgląd' },
  [ZDANIE]: { [UKLADAJA]: 'klikasz „Drukuj”', [PUSTA]: 'zaczynasz pustą kartkę' },
  [OBCA]: { [PUSTA]: 'zamykasz podgląd' },
  [NIEWYBRANA]: { [START]: 'zamykasz podgląd' },
};

export const step = (_, z, po) => STRZALKI[state(z)]?.[state(po)] ?? null;
