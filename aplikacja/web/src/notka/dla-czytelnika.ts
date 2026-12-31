const ROZKAZY = [
  'anuluj', 'cofnij', 'daj', 'dobierz', 'dociąż', 'dodaj', 'dogęść', 'domknij', 'dopilnuj', 'dopisz', 'dotknij', 'dołóż', 'drukuj', 'kliknij', 'kopiuj', 'narysuj', 'obejrzyj', 'oblicz', 'obniż', 'obróć', 'oddziel', 'odejmij', 'odsuń', 'odsłoń', 'ogranicz', 'oprzyj', 'opuść', 'osłoń', 'otwórz',
  'pamiętaj', 'patrz', 'pobierz', 'pociągnij', 'podaj', 'podeprzyj', 'podnieś', 'podwyższ', 'podziel', 'pogrub', 'pokaż', 'policz', 'pomiń', 'popraw', 'porównaj', 'posadów', 'postaw', 'poszerz', 'potwierdź', 'powiększ', 'połóż', 'połącz', 'przeciągnij', 'przeczytaj', 'przedłuż', 'przenieś', 'przesuń', 'przetnij',
  'przełóż', 'przyjmij', 'przywróć', 'rozsuń', 'rozwiąż', 'rozrysuj', 'schowaj', 'skopiuj', 'skróć', 'sprawdź', 'spróbuj', 'ustaw', 'usuń', 'utwierdź', 'uzupełnij', 'użyj', 'weź', 'wpisz', 'wróć', 'wskaż', 'wstaw', 'wybierz', 'wydłuż', 'wymień', 'wytnij', 'wyłącz', 'włącz', 'zablokuj', 'zacznij', 'zagnij', 'zagęść',
  'zakotwij', 'zamień', 'zamknij', 'zapisz', 'zapytaj', 'zastosuj', 'zaznacz', 'zdejmij', 'zmień', 'zmniejsz', 'znajdź', 'zobacz', 'zostaw', 'zrób', 'zwiększ', 'zwolnij', 'złóż', 'możesz', 'musisz',
] as const;

const ROZKAZ = new RegExp(String.raw`(?<!\p{L})(?:${ROZKAZY.join('|')})(?!\p{L})`, 'iu');

const MIEDZY_ZDANIAMI = /(?<=[.?!])\s+(?=[\p{Lu}⌀])/u;

const PO_DWUKROPKU = /^[^:]*:\s*(b)(rakuje .*)$/u;

const PRZED_WNIOSKIEM = /^(.*\S),\s*(?:więc|dlatego)$/u;

export const maRozkaz = (tekst: string): boolean => ROZKAZ.test(tekst);

function bezRady(zdanie: string): string[] {
  const rozkaz = ROZKAZ.exec(zdanie);

  if (!rozkaz) return [zdanie];
  const [, litera = '', brak = ''] = PO_DWUKROPKU.exec(zdanie) ?? [];

  if (brak !== '' && !maRozkaz(brak)) return [`${litera.toUpperCase()}${brak}`];
  const stan = PRZED_WNIOSKIEM.exec(zdanie.slice(0, rozkaz.index).trim())?.[1];

  return stan === undefined ? [] : [`${stan}.`];
}

export const dlaCzytelnika = (tekst: string): string => (maRozkaz(tekst) ? tekst.split(MIEDZY_ZDANIAMI).flatMap(bezRady).join(' ') : tekst);

export const uwagiDlaCzytelnika = <U extends { readonly tresc: string }>(uwagi: readonly U[]): U[] => uwagi.filter(({ tresc }) => dlaCzytelnika(tresc) !== '');
