export const title = 'Prowadzący rozdaje zadanie, student je rozwiązuje i oddaje';

const pierwszy = (wartosci) => Object.values(wartosci)[0];

const doPoprzednich = ({ ekran }) => pierwszy(ekran).liczby.some((l) => l[3] !== pierwszy(ekran).wersja);

const naLiscie = (v) => pierwszy(v.tryb) !== 'zadanie' && v.pamiec.length > 0;

function prowadzacy({ dane, rozdane, uLudzi }) {
  if (uLudzi.length === 0) return 'Układa zadanie';
  if (!rozdane.some((w) => w !== dane)) return uLudzi.some((w) => w !== dane) ? 'Pod jednym numerem są dwie różne belki, ekran milczy' : 'Rozdane, każdy numer to jedna belka';
  return rozdane.includes(dane) ? 'Widzi, że część osób może mieć inne dane' : 'Widzi, że rozdane numery mają inne dane';
}

function student(v) {
  const { numer, liczby } = pierwszy(v.ekran);
  if (v.oddane > 0) return 'Oddał kartkę';
  if (naLiscie(v)) return 'Zadanie czeka na liście w programie';
  if (pierwszy(v.tryb) !== 'zadanie') return 'Nie ma zadania';
  if (numer === 0) return 'Program pyta o numer z listy';
  if (liczby.length === 0) return 'Ma swoją belkę i liczy';
  return doPoprzednich(v) ? 'Widzi, że jego liczby są do poprzednich danych' : 'Liczby się zgadzają';
}

export const state = (v) => ({ Prowadzący: prowadzacy(v), Student: student(v) });

const SLOWA = {
  WracaDoRozdanych: 'wraca do rozdanych danych',
  WszyscyMajaTeDane: 'mówi, że wszyscy mają te dane',
  OtwieraLink: 'klika link',
  WracaDoZaczetego: 'wybiera zadanie z listy',
  WpisujeNumer: 'wpisuje swój numer',
  WpisujeLiczbe: 'wpisuje policzoną liczbę',
  OdswiezaOkno: 'zamyka zadanie albo okno',
  WychodziZZadania: 'zamyka zadanie albo okno',
  Oddaje: 'drukuje i oddaje kartkę',
};

export const step = (akcja, z, po) => {
  switch (akcja) {
    case 'Rozdaje': return z.uLudzi.length === 0 ? 'rozdaje kartki, link albo plik' : 'rozdaje drugi raz';
    case 'ZmieniaDane': return z.rozdane.includes(po.dane) ? 'wraca do rozdanych danych' : 'zmienia dane';
    case 'PokazujeZadanie': return doPoprzednich(po) ? 'otwiera poprawione zadanie' : naLiscie(z) ? 'wybiera je z listy albo klika link' : 'otwiera link';
    default: return SLOWA[akcja];
  }
};
