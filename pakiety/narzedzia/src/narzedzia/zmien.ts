import { zJson, zPolaJson } from '@strzemie/edycja/json';
import type { Tresc } from '@strzemie/dokumenty';
import { z } from 'zod';
import { cel } from '../cel.ts';
import { poprawnaTresc } from '../czytnik.ts';
import { czytaj, ZMIENIL_TUZ_PO, zrobione } from '../czytaj.ts';
import { zWersjaArgumentu } from '../okno.ts';
import { dodano, krotko, usunieto, ustawiono } from '../slowami.ts';
import { kluczPropozycji, odczytajIdPropozycji, policzPropozycje } from '../propozycje.ts';
import { BladNarzedzia, narzedzie, type Propozycje } from '../typ.ts';
import { werdykt, zWerdykt } from '../wspolne.ts';
import { cudze, zdanie } from '../zdanie.ts';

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

interface Praca {
  tresc: Tresc;
  opisy: string[];
  dodane: string[];
}

function wykonajJedno(przed: Tresc, { tresc, opisy, dodane }: Praca, d: Dzialanie, wersja: string, propozycje: Propozycje, nr: number): Praca {
  switch (d.co) {
    case 'ustaw': {
      const c = cel(tresc, d.element);

      return { tresc: c.ustaw(d.gdzie, d.wartosc), opisy: [...opisy, ustawiono(c, d.element, d.gdzie, d.wartosc)], dodane };
    }

    case 'dodaj': {
      const c = cel(tresc, d.element);
      const s = c.dodaj(d.rodzaj, d.dane);

      return { tresc: s.tresc, opisy: [...opisy, dodano(c, d.element, d.rodzaj, s.id, d.dane)], dodane: [...dodane, s.id] };
    }

    case 'usun': {
      const c = cel(tresc, d.element);

      return { tresc: c.usun(d.id), opisy: [...opisy, usunieto(c, d.element, d.id)], dodane };
    }

    case 'popraw': return { tresc: cel(tresc).popraw(d.nr), opisy: [...opisy, 'poprawiono podparcie'], dodane };
    case 'przyjmij': {
      const p = odczytajIdPropozycji(d.propozycja);
      const wybrana = propozycje.daj(kluczPropozycji(wersja, p.element, p.czego, p.granice), () => policzPropozycje(przed, p.element, p.czego, p.granice))[p.nr];

      if (!wybrana) throw new BladNarzedzia(zdanie`Nie ma propozycji ${cudze(d.propozycja)}. Wywołaj dobierz jeszcze raz.`);

      if (nr > 0 && !wybrana.doInnej) throw new BladNarzedzia(zdanie`przyjmij musi być tu pierwszym działaniem na liście, bo ta propozycja zmienia cały dokument sprzed zmian.`);

      return { tresc: nr > 0 ? poprawnaTresc(wybrana.doInnej!(tresc)) : wybrana.tresc, opisy: [...opisy, `${p.element === undefined ? '' : `${p.element}: `}propozycja silnika: ${krotko(wybrana.opis)}`], dodane };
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
    const { okno, przerwij, propozycje } = otoczenie;
    const m = await czytaj(otoczenie, { wersja });

    if (m.wersja !== wersja) zrobione({ stan: 'konflikt', wersja: m.wersja, zmieniono: 'dokument zmienił się po tamtym odczycie' });
    const przed = werdykt(m.cel.rachunek());
    const [pierwsze] = dzialania;

    if (dzialania.length === 1 && (pierwsze!.co === 'cofnij' || pierwsze!.co === 'ponow')) {
      if (naProbe) throw new BladNarzedzia(zdanie`Cofania nie pokazuje się na próbę.`);
      const nowa = zrobione(await okno.wykonaj({ co: pierwsze!.co, wersja }, otoczenie));
      const po = await czytaj(otoczenie, { wersja });

      return { wersja: nowa, zmieniono: true, zmiany: [pierwsze!.co === 'cofnij' ? 'cofnięto ostatnią zmianę' : 'ponowiono zmianę', ...(po.wersja === nowa ? [] : [ZMIENIL_TUZ_PO])], dodane: [], przed, po: werdykt(po.cel.rachunek()) };
    }

    const praca = dzialania.reduce<Praca>((p, d, nr) => wykonajJedno(m.tresc, p, d, wersja, propozycje, nr), { tresc: m.tresc, opisy: [], dodane: [] });
    const tresc = poprawnaTresc(praca.tresc);
    const po = werdykt(cel(tresc).rachunek());
    przerwij.throwIfAborted();
    const skutek = { zmiany: praca.opisy, dodane: praca.dodane, przed, po };

    if (naProbe) return { wersja, zmieniono: false, ...skutek };

    return { wersja: zrobione(await okno.wykonaj({ co: 'zapisz', wersja, tresc, opis: praca.opisy.join('; ').slice(0, NAJDLUZSZY_OPIS) }, otoczenie)), zmieniono: true, ...skutek };
  },
});
