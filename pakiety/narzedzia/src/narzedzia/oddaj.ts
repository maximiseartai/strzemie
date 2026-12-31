import { csvBelki } from '@strzemie/edycja/csv-belki';
import { koduj } from '@strzemie/edycja/kod';
import { nazwaPliku, slowa } from '@strzemie/edycja/slowa';
import { rysunekDxf } from '@strzemie/silnik';
import type { Tresc } from '@strzemie/dokumenty';
import { ukladZBelki, type Uklad } from '@strzemie/uklady';
import { zapiszSafZRazem, zapiszStr, type DoDopisania, type JezykRobota } from '@strzemie/wymiana';
import { z } from 'zod';
import { jestBelka, jestUkladem } from '../cel.ts';
import { czytaj, zrobione } from '../czytaj.ts';
import { zWersjaArgumentu } from '../okno.ts';
import { BladNarzedzia, narzedzie } from '../typ.ts';
import { zdanie, zUwag } from '../zdanie.ts';

const NAJWIECEJ_TEKSTU = 6000;

export const ADRES_DOMYSLNY = 'http://localhost:4310';

interface Plik {
  nazwa: string;
  typ: string;
  bajty: Uint8Array;
  uwagi: string[];
}

const tekstowy = (nazwa: string, typ: string, tekst: string, uwagi: string[] = []): Plik => ({ nazwa, typ, bajty: new TextEncoder().encode(tekst), uwagi });

const JEZYKI_ROBOTA = ['pl', 'en'] as const satisfies readonly JezykRobota[];

const dopisz = ({ co, nazwaPrzypadku, przypadek, lista, wartosci, jednostka }: DoDopisania): string => `Do wpisania w Robocie ręką: ${co}, przypadek ${przypadek} „${nazwaPrzypadku}”, ${lista}: ${wartosci} ${jednostka}.`;

const jakoUklad = (tresc: Tresc): Uklad => {
  if (jestBelka(tresc)) return ukladZBelki(tresc);

  if (jestUkladem(tresc)) return tresc;
  throw new BladNarzedzia(zdanie`Do innego programu idzie belka albo konstrukcja z prętów.`);
};

function doRobota(tresc: Tresc, jezyk: JezykRobota): Plik {
  const w = zapiszStr(jakoUklad(tresc), jezyk);

  if (!w.ok) throw new BladNarzedzia(zUwag(w.uwagi));

  return { nazwa: nazwaPliku(tresc.nazwa, 'str'), typ: 'text/plain', bajty: w.wartosc.bajty, uwagi: [...w.uwagi.map((u) => u.tresc), ...w.wartosc.recznie.map(dopisz)] };
}

async function plik(format: 'json' | 'csv' | 'dxf' | 'saf' | 'str', jezyk: JezykRobota, { tresc, cel: c }: Awaited<ReturnType<typeof czytaj>>): Promise<Plik> {
  if (format === 'str') return doRobota(tresc, jezyk);

  if (format === 'json') return tekstowy(nazwaPliku(tresc.nazwa, 'json'), 'application/json', JSON.stringify(tresc, null, 2));

  if (format === 'saf') {
    const w = await zapiszSafZRazem(jakoUklad(tresc));

    if (!w.ok) throw new BladNarzedzia(zUwag(w.uwagi));

    return { nazwa: nazwaPliku(tresc.nazwa, 'xlsx'), typ: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', bajty: w.wartosc.bajty, uwagi: w.uwagi.map((u) => u.tresc) };
  }

  const { projekt, wynik } = c.belka();

  if (!wynik.ok) throw new BladNarzedzia(zdanie`Tej belki nie da się policzyć, więc nie ma czego zapisać.`);

  return format === 'csv' ? tekstowy(nazwaPliku(projekt.nazwa, 'csv'), 'text/csv', csvBelki(projekt, wynik.analiza, 'teraz', 'excel')) : tekstowy(nazwaPliku(projekt.nazwa, 'dxf'), 'application/dxf', rysunekDxf(projekt, wynik));
}

export const oddaj = narzedzie({
  nazwa: 'oddaj',
  tytul: 'Link, plik i notka',
  dostep: 'widok',
  opis: [
    'Oddaje otwarty dokument: link z całym projektem, plik (json, csv z siłami, dxf z rysunkiem prętów, saf do RFEM, SCIA i AxisVM, str do Robota) albo podgląd notki do druku w oknie: tego, co jest otwarte na ekranie.',
    'Plik pobiera się w oknie Strzemienia. Niczego nie wysyła w sieć i nie drukuje. Mówi, czego format nie przeniósł i co trzeba tam dopisać ręką.',
  ].join(' '),
  wejscie: z.object({ wersja: zWersjaArgumentu.optional(), format: z.enum(['link', 'json', 'csv', 'dxf', 'saf', 'str', 'notka']), jezyk: z.enum(JEZYKI_ROBOTA).default('pl').describe('dla str: język Robota, bo czyta plik tylko w swoim'), element: z.string().max(40).optional().describe('belka ze stropu albo ramy, dla csv i dxf') }),
  wynik: z.object({ wersja: z.string(), link: z.string().optional(), plik: z.string().optional().describe('nazwa pobranego pliku'), tresc: z.string().optional(), uwagi: z.array(z.string()) }),
  wykonaj: async ({ wersja, format, element, jezyk }, otoczenie) => {
    const m = await czytaj(otoczenie, { wersja, element });

    if (format === 'link') {
      const { agent: _, ...tresc } = m.tresc;

      const { adres = null, strona } = m.bezOkna ?? { adres: m.adres };
      const kiedy = m.bezOkna?.adres === null && strona === undefined ? 'Link otworzy się na tym komputerze po uruchomieniu Strzemienia (npm start).' : 'Link otwiera się na tym komputerze, bo program działa tu lokalnie. Cały projekt jest w linku.';

      return { wersja: m.wersja, link: `${adres ?? strona ?? ADRES_DOMYSLNY}/#${slowa(tresc).link}=${await koduj(m.tresc)}`, uwagi: [kiedy] };
    }

    if (format === 'notka') {
      zrobione(await otoczenie.okno.wykonaj({ co: 'notka', wersja: m.wersja }, otoczenie));

      return { wersja: m.wersja, uwagi: ['Podgląd do druku jest otwarty w oknie. Drukuje użytkownik.'] };
    }

    const p = await plik(format, jezyk, m);

    if (m.bezOkna) {
      if (p.bajty.length > NAJWIECEJ_TEKSTU || format === 'saf' || format === 'str') throw new BladNarzedzia(zdanie`Bez okna Strzemienia nie ma gdzie pobrać pliku. Oddaj link: jest w nim cały projekt.`);

      return { wersja: m.wersja, tresc: new TextDecoder().decode(p.bajty), uwagi: p.uwagi };
    }

    zrobione(await otoczenie.okno.wykonaj({ co: 'pobierz', wersja: m.wersja, plik: { nazwa: p.nazwa, typ: p.typ, base64: Buffer.from(p.bajty).toString('base64') } }, otoczenie));

    return { wersja: m.wersja, plik: p.nazwa, uwagi: p.uwagi };
  },
});
