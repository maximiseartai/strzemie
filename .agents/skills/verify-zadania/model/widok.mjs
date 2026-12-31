export const title = 'Prowadzący rozdaje zadanie, student je rozwiązuje i oddaje';

const pierwszy = (wartosci) => Object.values(wartosci)[0];

const dawne = ({ ekran }) => pierwszy(ekran).liczby.some((l) => l[3] !== pierwszy(ekran).wersja);

function prowadzacy({ dane, rozdane, uLudzi }) {
  if (uLudzi.length === 0) return 'Układa zadanie';
  if (rozdane.some((w) => w !== dane)) return 'Zmienił dane i widzi ostrzeżenie';
  return uLudzi.some((w) => w !== dane) ? 'Pod jednym numerem są dwie różne belki, ekran milczy' : 'Rozdane, każdy numer to jedna belka';
}

function student(v) {
  const { numer, liczby } = pierwszy(v.ekran);
  if (v.oddane > 0) return 'Oddał kartkę';
  if (pierwszy(v.tryb) !== 'zadanie') return v.pamiec.liczby.length > 0 ? 'Zadanie zniknęło z programu, wraca tylko z linku' : 'Nie ma zadania';
  if (numer === 0) return 'Program pyta o numer z listy';
  if (liczby.length === 0) return 'Ma swoją belkę i liczy';
  return dawne(v) ? 'Przy dawnych liczbach stoi „Nie zgadza się”, bez wyjaśnienia' : 'Liczby się zgadzają';
}

export const state = (v) => ({ Prowadzący: prowadzacy(v), Student: student(v) });

const SLOWA = {
  WracaDoRozdanych: 'wraca do rozdanych danych',
  WszyscyMajaTeDane: 'mówi, że wszyscy mają te dane',
  OtwieraLink: 'klika link',
  WpisujeNumer: 'wpisuje swój numer',
  WpisujeLiczbe: 'wpisuje policzoną liczbę',
  OdswiezaOkno: 'zamyka zadanie albo okno',
  WychodziZZadania: 'zamyka zadanie albo okno',
  WracaDoZaczetego: 'wybiera zadanie z listy',
  Oddaje: 'drukuje i oddaje kartkę',
};

export const step = (akcja, z, po) => {
  switch (akcja) {
    case 'Rozdaje': return z.uLudzi.length === 0 ? 'rozdaje kartki, link albo plik' : 'rozdaje drugi raz';
    case 'ZmieniaDane': return z.rozdane.includes(po.dane) ? 'wraca do rozdanych danych' : 'zmienia dane';
    case 'PokazujeZadanie': return dawne(po) ? 'otwiera link do poprawionego zadania' : dawne(z) ? 'otwiera dawny link' : 'otwiera link';
    default: return SLOWA[akcja];
  }
};
