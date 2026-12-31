const zapisana = (k) => (k.zapisana ? 'zapisana' : 'niezapisana');

export const title = 'Zmieniam belkę i chcę ją mieć jutro';

export const state = ({ karta, odlozone, kopie, lista, uzyte, porzucone }) => {
  const [k] = Object.values(karta);
  if (!k.zyje) return odlozone.some((o) => o.tresc.some((z) => !lista.tresc.includes(z))) ? 'Okno zamknięte, zmiana czeka na dysku' : 'Okno zamknięte';
  if (k.pyta.co === 'pytanie') return 'Pytanie: która wersja ma zostać?';
  if (k.powrot.co === 'praca') return 'Inna belka na ekranie, przycisk „Wróć do tamtej”';
  if (k.lot.co !== 'nic') return 'Zapis w drodze';
  if (k.inna) {
    const zginela = uzyte.some((z) => !porzucone.includes(z) && !lista.tresc.includes(z) && ![...odlozone, ...kopie.map((tresc) => ({ tresc }))].some((o) => o.tresc.includes(z)));
    return zginela ? 'Inna belka na ekranie, tamta zmiana przepadła' : 'Inna belka na ekranie';
  }
  if (k.tresc.length === 0) return 'Nowa belka';
  if (k.zapisana) return 'Belka zapisana na liście';
  return k.brak ? 'Niezapisana, serwer nie odpowiada' : 'Zmieniona, zapis za chwilę';
};

export const group = ({ karta }) => {
  const [k] = Object.values(karta);
  if (!k.zyje) return 'Zamknięte';
  return k.pyta.co === 'pytanie' ? 'Pytanie' : k.brak || k.powrot.co === 'praca' ? 'Bez serwera' : 'Praca';
};

export const colors = { Praca: 'teal', Pytanie: 'yellow', 'Bez serwera': 'orange', Zamknięte: 'tan' };

const SLOWA = {
  Zmieniasz: 'zmieniasz belkę',
  ZapisWychodzi: 'program zapisuje sam',
  OdpowiedzNieDochodzi: 'serwer nie odpowiada',
  ZostawiaszMoja: 'zostawiasz swoją',
  BierzeszNowsza: 'bierzesz nowszą',
  ZapisujeszKopie: 'zapisujesz swoją jako kopię',
  OtwieraszInna: 'zaczynasz nową belkę',
  WracaszDoTamtej: 'wracasz do tamtej',
  PrzyciskPowrotuZnika: 'mija 20 s i przycisk znika',
  ZamykaszOkno: 'zamykasz okno',
  OtwieraszZListy: 'otwierasz ją z listy',
  OtwieraszOkno: 'otwierasz program',
  OdlozoneTrafiaNaListe: 'odłożona zmiana trafia na listę',
};

const W_TLE = {
  SerwerZapisuje: 'serwer zapisuje',
  SerwerPada: 'serwer pada',
  SerwerWstaje: 'serwer wstaje',
  InneOknoZapisuje: 'inne okno zapisuje swoją zmianę',
  SerwerKonczyDlaZamknietego: 'zapis z zamkniętego okna dochodzi',
};

const inna = ({ karta }) => Object.values(karta)[0].inna;

export const step = (akcja, z, po) => {
  if ((akcja === 'ZamykaszOkno' && inna(z)) || (akcja === 'OtwieraszOkno' && inna(po))) return null;
  if (akcja === 'OdpowiedzWraca') {
    const [k] = Object.values(po.karta);
    return k.pyta.co === 'pytanie' ? 'ktoś zapisał inną wersję' : zapisana(k) === 'zapisana' ? 'serwer potwierdza' : 'zmieniono w trakcie';
  }
  const slowa = SLOWA[akcja] ?? W_TLE[akcja];
  if (akcja === 'ZamykaszOkno' && state(z) !== 'Belka zapisana na liście' && state(po) === 'Okno zamknięte' && z.uzyte.length > 0) return `${slowa} [zmiana jest już na liście]`;
  if (akcja === 'OtwieraszOkno' && state(z) === 'Okno zamknięte' && state(po) === 'Zmieniona, zapis za chwilę') return `${slowa} [kopia nie wie o zapisie]`;
  return slowa;
};
