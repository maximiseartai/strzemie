import { z } from 'zod';
import { czytaj } from '../czytaj.ts';
import { zWersjaArgumentu } from '../okno.ts';
import { cel } from '../cel.ts';
import { DO_DOBRANIA, idPropozycji, kluczPropozycji, policzPropozycje } from '../propozycje.ts';
import { narzedzie } from '../typ.ts';
import { werdykt, zLiczba, zWerdykt } from '../wspolne.ts';

export const dobierz = narzedzie({
  nazwa: 'dobierz',
  tytul: 'Propozycje silnika',
  dostep: 'odczyt',
  opis: [
    'Do trzech propozycji silnika. zbrojenie: pręty belki, słupa, stopy albo całego stropu, a gdy belce same pręty nie pomogą, wyższa belka. wymiary: belka z przeglądu wszystkich przekrojów, najlżejszy profil belki stalowej, najmniejsza stopa albo strop z wymiarami.',
    'Każda mówi, co zmienia, co dalej jest przekroczone i ile kosztuje. Niczego nie wstawia: wstawia zmien z przyjmij. Przegląd belek trwa kilkanaście sekund.',
    'Nie obiecuje, że lepszej nie ma. Pojedynczego rygla ramy i ściany nie dobiera.',
  ].join(' '),
  wejscie: z.object({
    wersja: zWersjaArgumentu.optional(),
    czego: z.enum(DO_DOBRANIA),
    element: z.string().max(40).optional().describe('słup w ramie'),
    najwyzej: z.number().positive().optional().describe('mm, największa wysokość belki w przeglądzie'),
    kryterium: z.enum(['koszt', 'stal', 'wysokosc']).optional(),
  }),
  wynik: z.object({ wersja: z.string(), propozycje: z.array(z.object({ propozycja: z.string().describe('podaj w zmien: przyjmij'), opis: z.string(), zmiany: z.array(z.string()), liczby: z.array(zLiczba), werdykt: zWerdykt })) }),
  wykonaj: async ({ wersja, czego, element, najwyzej, kryterium }, otoczenie) => {
    const m = await czytaj(otoczenie, { wersja });
    const granice = { najwyzej, kryterium };
    const lista = otoczenie.propozycje.daj(kluczPropozycji(m.wersja, element, czego, granice), () => policzPropozycje(m.tresc, element, czego, granice));

    return { wersja: m.wersja, propozycje: lista.map((p, nr) => ({ propozycja: idPropozycji(element, czego, granice, nr), opis: p.opis, zmiany: p.zmiany, liczby: p.liczby, werdykt: werdykt(cel(p.tresc, element).rachunek()) })) };
  },
});
