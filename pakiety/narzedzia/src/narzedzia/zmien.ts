import type { Tresc } from '@strzemie/dokumenty';
import { z } from 'zod';
import { cel, poprawnaTresc } from '../cel.ts';
import { czytaj, zrobione } from '../czytaj.ts';
import { zWersjaArgumentu } from '../okno.ts';
import { kluczPropozycji, odczytajIdPropozycji, policzPropozycje } from '../propozycje.ts';
import { BladNarzedzia, narzedzie, type Propozycje } from '../typ.ts';
import { werdykt, zWerdykt } from '../wspolne.ts';

const element = z.string().optional().describe('rygiel, słup ramy albo element stropu');
const zDzialanie = z.discriminatedUnion('co', [
  z.object({ co: z.literal('ustaw'), element, gdzie: z.string().describe('ścieżka, na listach po id: przekroj.h, zbrojenie.prety.dol-1.srednica'), wartosc: z.unknown().describe('liczba, tekst, true, obiekt; null usuwa pole') }),
  z.object({ co: z.literal('dodaj'), element, rodzaj: z.string().describe('obciazenie, prety, podpora…'), dane: z.record(z.string(), z.unknown()).describe('pola podaje opis, pominięte dostają zwykłe wartości') }),
  z.object({ co: z.literal('usun'), element, id: z.string() }),
  z.object({ co: z.literal('popraw'), nr: z.number().describe('poprawka układu, który nie stoi') }),
  z.object({ co: z.literal('przyjmij'), propozycja: z.string().describe('z dobierz') }),
  z.object({ co: z.enum(['cofnij', 'ponow']) }),
]);
type Dzialanie = z.output<typeof zDzialanie>;

const KROTKO = 40;
const krotko = (v: unknown): string => { const t = typeof v === 'string' ? v : JSON.stringify(v) ?? 'brak'; return t.length > KROTKO ? `${t.slice(0, KROTKO)}…` : t; };

interface Praca {
  tresc: Tresc;
  opisy: string[];
  dodane: string[];
}

function wykonajJedno({ tresc, opisy, dodane }: Praca, d: Dzialanie, wersja: string, propozycje: Propozycje, nr: number): Praca {
  switch (d.co) {
    case 'ustaw': {
      const c = cel(tresc, d.element);
      const bylo = c.odczytaj(d.gdzie);
      return { tresc: c.ustaw(d.gdzie, d.wartosc), opisy: [...opisy, `${d.element ? `${d.element}: ` : ''}${d.gdzie} ${bylo === undefined ? '' : `${krotko(bylo)} → `}${krotko(d.wartosc)}`], dodane };
    }
    case 'dodaj': {
      const s = cel(tresc, d.element).dodaj(d.rodzaj, d.dane);
      return { tresc: s.tresc, opisy: [...opisy, `${d.element ? `${d.element}: ` : ''}dodano ${d.rodzaj} ${s.id}`], dodane: [...dodane, s.id] };
    }
    case 'usun': return { tresc: cel(tresc, d.element).usun(d.id), opisy: [...opisy, `${d.element ? `${d.element}: ` : ''}usunięto ${d.id}`], dodane };
    case 'popraw': return { tresc: cel(tresc).popraw(d.nr), opisy: [...opisy, 'poprawiono podparcie'], dodane };
    case 'przyjmij': {
      if (nr > 0) throw new BladNarzedzia('przyjmij musi być pierwszym działaniem na liście, bo propozycja dotyczy dokumentu sprzed zmian.');
      const p = odczytajIdPropozycji(d.propozycja);
      const wybrana = propozycje.daj(kluczPropozycji(wersja, p.element, p.czego, p.granice), () => policzPropozycje(tresc, p.element, p.czego, p.granice))[p.nr];
      if (!wybrana) throw new BladNarzedzia(`Nie ma propozycji „${d.propozycja}”. Wywołaj dobierz jeszcze raz.`);
      return { tresc: wybrana.tresc, opisy: [...opisy, `propozycja silnika: ${krotko(wybrana.opis)}`], dodane };
    }
    case 'cofnij':
    case 'ponow': throw new BladNarzedzia(`${d.co} musi być jedynym działaniem na liście.`);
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
    if (m.wersja !== wersja) zrobione({ stan: 'konflikt', wersja: m.wersja, zmieniono: 'zmienił się po tamtym odczycie' });
    const przed = werdykt(m.cel.rachunek());
    const [pierwsze] = dzialania;
    if (dzialania.length === 1 && (pierwsze!.co === 'cofnij' || pierwsze!.co === 'ponow')) {
      if (naProbe) throw new BladNarzedzia('Cofania nie pokazuje się na próbę.');
      zrobione(await okno.wykonaj({ co: pierwsze!.co, wersja }, otoczenie));
      const po = await czytaj(otoczenie, { wersja });
      return { wersja: po.wersja, zmieniono: true, zmiany: [pierwsze!.co === 'cofnij' ? 'cofnięto ostatnią zmianę' : 'ponowiono zmianę'], dodane: [], przed, po: werdykt(po.cel.rachunek()) };
    }
    const praca = dzialania.reduce<Praca>((p, d, nr) => wykonajJedno(p, d, wersja, propozycje, nr), { tresc: m.tresc, opisy: [], dodane: [] });
    const tresc = poprawnaTresc(praca.tresc);
    const po = werdykt(cel(tresc).rachunek());
    przerwij.throwIfAborted();
    const skutek = { zmiany: praca.opisy, dodane: praca.dodane, przed, po };
    if (naProbe) return { wersja, zmieniono: false, ...skutek };
    return { wersja: zrobione(await okno.wykonaj({ co: 'zapisz', wersja, tresc, opis: praca.opisy.join('; ').slice(0, NAJDLUZSZY_OPIS) }, otoczenie)), zmieniono: true, ...skutek };
  },
});
