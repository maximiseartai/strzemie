import { jestLista, jestPolami, zJson, zPolaJson } from '@strzemie/edycja/json';
import type { Tresc } from '@strzemie/dokumenty';
import { z } from 'zod';
import { cel, jestElement, type Cel } from '../cel.ts';
import { poprawnaTresc } from '../czytnik.ts';
import { czytaj, otwarty, ZMIENIL_TUZ_PO } from '../czytaj.ts';
import { zrobione } from '../zrobione.ts';
import { zWersjaArgumentu } from '../okno.ts';
import { teSame, zachowajWspolne } from '@strzemie/edycja/slad';
import { dodano, krotko, ustawiono, usunieto, wartoscPola } from '../slowami.ts';
import { kluczPropozycji, odczytajIdPropozycji, policzPropozycje } from '../propozycje.ts';
import { BladNarzedzia, narzedzie, type Propozycje } from '../typ.ts';
import { werdykt, zWerdykt } from '../wspolne.ts';
import { cudze, nic, zdanie } from '../zdanie.ts';

const element = z.string().optional().describe('rygiel, słup albo stopa ramy, element stropu');

const zDzialanie = z.discriminatedUnion('co', [
  z.object({ co: z.literal('ustaw'), element, gdzie: z.string().describe('ścieżka, na listach po id: przekroj.h, zbrojenie.prety.dol-1.srednica'), wartosc: zJson.describe('liczba, tekst, true, obiekt; null usuwa pole') }),
  z.object({ co: z.literal('dodaj'), element, rodzaj: z.string().describe('obciazenie, prety, podpora…'), dane: zPolaJson.describe('pola podaje opis, pominięte dostają zwykłe wartości') }),
  z.object({ co: z.literal('usun'), element, id: z.string() }),
  z.object({ co: z.literal('popraw'), nr: z.number().describe('poprawka układu, który nie stoi') }),
  z.object({ co: z.literal('przyjmij'), propozycja: z.string().describe('z dobierz') }),
  z.object({ co: z.enum(['cofnij', 'ponow']) }),
]);

type Dzialanie = z.output<typeof zDzialanie>;

type OpisPoFakcie = (koniec: Tresc) => string | null;

interface Praca {
  tresc: Tresc;
  opisy: OpisPoFakcie[];
  dodane: string[];
}

const maElement = (t: Tresc, nazwa: string | undefined): boolean => nazwa === undefined || jestElement(t, nazwa);

const odPoczatku = (przed: Tresc, c: Cel, { element: id, gdzie }: Extract<Dzialanie, { co: 'ustaw' }>): Cel => {
  const poczatek = maElement(przed, id) ? cel(przed, id) : null;

  return poczatek && wartoscPola(poczatek, gdzie) !== undefined ? poczatek : c;
};

function ustaw(c: Cel, tresc: Tresc, { element: gdzieJest, gdzie, wartosc }: Extract<Dzialanie, { co: 'ustaw' }>): Tresc {
  const bylo = wartoscPola(c, gdzie);

  if (bylo !== undefined && teSame(bylo, wartosc)) return tresc;
  const po = c.ustaw(gdzie, wartosc);
  const jest = maElement(po, gdzieJest) ? wartoscPola(cel(po, gdzieJest), gdzie) : undefined;
  const bezSkutku = teSame(bylo, jest) && (bylo !== undefined || teSame(tresc, po));

  if (!bezSkutku || (bylo === undefined && wartosc === null)) return po;
  const ile = bylo === undefined || jestLista(bylo) || jestPolami(bylo) ? zdanie`` : zdanie`: ${cudze(krotko(bylo))}`;
  throw new BladNarzedzia(nic`Nic nie zmieniono. ${cudze(gdzie)} zostaje bez zmian${ile}. Program liczy to sam albo nie przyjmuje tej wartości.`);
}

function wykonajJedno(przed: Tresc, { tresc, opisy, dodane }: Praca, d: Dzialanie, wersja: string, propozycje: Propozycje, nr: number): Praca {
  const poFakcie = (opis: (koniec: Cel) => string | null, id: string | undefined): OpisPoFakcie[] => [...opisy, (koniec) => (maElement(koniec, id) ? opis(cel(koniec, id)) : null)];

  switch (d.co) {
    case 'ustaw': {
      const c = cel(tresc, d.element);

      return { tresc: ustaw(c, tresc, d), opisy: poFakcie((koniec) => ustawiono(odPoczatku(przed, c, d), koniec, d.element, d.gdzie), d.element), dodane };
    }

    case 'dodaj': {
      const s = cel(tresc, d.element).dodaj(d.rodzaj, d.dane);

      return { tresc: s.tresc, opisy: poFakcie((koniec) => dodano(koniec, d.element, d.rodzaj, s.id), d.element), dodane: [...dodane, s.id] };
    }

    case 'usun': {
      const c = cel(tresc, d.element);

      return { tresc: c.usun(d.id), opisy: poFakcie((koniec) => usunieto(c, koniec, d.element, d.id), d.element), dodane };
    }

    case 'popraw': return { tresc: cel(tresc).popraw(d.nr), opisy: [...opisy, () => 'poprawiono podparcie'], dodane };
    case 'przyjmij': {
      const p = odczytajIdPropozycji(d.propozycja);
      const wybrana = propozycje.daj(kluczPropozycji(wersja, p.element, p.czego, p.granice), () => policzPropozycje(przed, p.element, p.czego, p.granice))[p.nr];

      if (!wybrana) throw new BladNarzedzia(zdanie`Nie ma propozycji ${cudze(d.propozycja)}. Wywołaj dobierz jeszcze raz.`);

      if (nr > 0 && !wybrana.doInnej) throw new BladNarzedzia(zdanie`przyjmij musi być tu pierwszym działaniem na liście, bo ta propozycja zmienia cały dokument sprzed zmian.`);
      const po = nr > 0 ? poprawnaTresc(wybrana.doInnej!(tresc)) : wybrana.tresc;

      return { tresc: po, opisy: [...opisy, () => (teSame(tresc, po) ? null : `${p.element === undefined ? '' : `${p.element}: `}propozycja silnika: ${krotko(wybrana.opis)}`)], dodane };
    }

    case 'cofnij':
    case 'ponow': throw new BladNarzedzia(zdanie`${d.co} musi być jedynym działaniem na liście.`);
    default: return d satisfies never;
  }
}

const NAJDLUZSZY_OPIS = 300;

export const zmien = narzedzie({
  nazwa: 'zmien',
  tytul: 'Zmień otwarty dokument',
  dostep: 'zapis',
  opis: [
    'Zmienia otwarty dokument listą działań. Cała lista to jeden krok cofania i od razu widać ją na ekranie. Podaj wersja z ostatniego wyniku.',
    'Gdy jedno działanie jest złe, nie wykona żadnego i powie, co poprawić. Z naProbe pokazuje skutek i niczego nie zmienia.',
    'Oddaje werdykt przed i po. Nie dobiera wartości (dobierz) i nie otwiera innego dokumentu (dokument).',
  ].join(' '),
  wejscie: z.object({ wersja: zWersjaArgumentu, dzialania: z.array(zDzialanie).min(1).max(40), naProbe: z.boolean().optional() }),
  wynik: z.object({ wersja: z.string(), zmieniono: z.boolean(), zmiany: z.array(z.string()), dodane: z.array(z.string()).describe('id nowych części, po kolei'), przed: zWerdykt, po: zWerdykt }),
  wykonaj: async ({ wersja, dzialania, naProbe }, otoczenie) => {
    const { przerwij, propozycje } = otoczenie;
    const m = await czytaj(otoczenie, { wersja, takzePusty: true });

    if (m.wersja !== wersja) zrobione({ stan: 'konflikt', wersja: m.wersja, zmieniono: 'dokument zmienił się po tamtym odczycie' });
    const przed = werdykt(m.cel.rachunek());
    const [pierwsze] = dzialania;

    if (dzialania.length === 1 && (pierwsze?.co === 'cofnij' || pierwsze?.co === 'ponow')) {
      if (naProbe) throw new BladNarzedzia(zdanie`Cofania nie pokazuje się na próbę.`);
      const { co } = pierwsze;

      return otoczenie.zlecIOdczytaj({ co, wersja }, ({ wersja: nowa, migawka }) => ({
        wersja: nowa, zmieniono: true, zmiany: [co === 'cofnij' ? 'cofnięto ostatnią zmianę' : 'ponowiono zmianę', ...(migawka.wersja === nowa ? [] : [ZMIENIL_TUZ_PO])], dodane: [], przed, po: werdykt(otwarty(migawka).cel.rachunek()),
      }));
    }

    const praca = dzialania.reduce<Praca>((p, d, nr) => wykonajJedno(m.tresc, p, d, wersja, propozycje, nr), { tresc: m.tresc, opisy: [], dodane: [] });
    const tresc = zachowajWspolne(m.tresc, poprawnaTresc(praca.tresc));
    const po = werdykt(cel(tresc).rachunek());
    przerwij.throwIfAborted();
    const zmiany = [...new Set(praca.opisy.flatMap((opis) => opis(tresc) ?? []))];
    const skutek = { zmiany, dodane: praca.dodane, przed, po };

    if (naProbe) return { wersja, zmieniono: false, ...skutek };

    return otoczenie.zlec({ co: 'zapisz', wersja, tresc, opis: (zmiany.join('; ') || 'poprawki w dokumencie').slice(0, NAJDLUZSZY_OPIS) }, ({ wersja: nowa }) => ({ wersja: nowa, zmieniono: true, ...skutek }));
  },
});
