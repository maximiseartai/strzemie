import { z } from 'zod';
import { czytaj, zrobione } from '../czytaj.ts';
import { zWersjaArgumentu, zZmianaEkranu } from '../okno.ts';
import { BladNarzedzia, narzedzie } from '../typ.ts';
import { zdanie } from '../zdanie.ts';

export const ekran = narzedzie({
  nazwa: 'ekran',
  tytul: 'Pokaż w oknie',
  dostep: 'widok',
  opis: [
    'Zmienia to, na co patrzy użytkownik: stronę, widok, kamerę, kolory, miejsce przekroju, zaznaczenie. otworz pokazuje rygiel, słup ramy albo element stropu na jego ekranie.',
    'Ze zrzut oddaje obraz bryły. Z obrazu nie odczytuj liczb: daje je policz. Nie zmienia dokumentu ani wyniku.',
  ].join(' '),
  wejscie: z.object({ wersja: zWersjaArgumentu, ...zZmianaEkranu.shape, zrzut: z.boolean().optional() }),
  wynik: z.object({ wersja: z.string(), strona: z.string(), widok: z.string(), otwartyElement: z.string().nullable(), uwagi: z.array(z.string()) }),
  wykonaj: async ({ wersja, zrzut = false, ...zmiana }, otoczenie) => {
    await czytaj(otoczenie, { wersja });
    const o = await otoczenie.okno.wykonaj({ co: 'ekran', wersja, zmiana, zrzut }, otoczenie);
    const nowa = zrobione(o);

    if (o.stan !== 'ekran') throw new BladNarzedzia(zdanie`Okno nie pokazało tego widoku.`);
    const wynik = { wersja: nowa, strona: o.ekran.strona, widok: o.ekran.widok, otwartyElement: o.ekran.otwartyElement && `${o.ekran.otwartyElement.id} (${o.ekran.otwartyElement.nazwa})`, uwagi: zrzut && !o.zrzut ? ['Na tym ekranie nie ma bryły, więc nie ma obrazu.'] : [] };

    return o.zrzut ? { wynik, zrzut: o.zrzut } : wynik;
  },
});
