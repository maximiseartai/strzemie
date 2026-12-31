import { noweZadanie, nowePytanie, zacznijZmieniac, zmienne, zmienParametr } from '@strzemie/edycja/zadanie';
import { kolejka, wielkosciZadania, zadanieZDanych, type Zadanie } from '@strzemie/zadania';
import { z } from 'zod';
import { jestBelka } from '../cel.ts';
import { czytaj } from '../czytaj.ts';
import { zWersjaArgumentu } from '../okno.ts';
import { BladNarzedzia, narzedzie } from '../typ.ts';
import { kolejneLiczby, zDaneDokumentu, zDokumentu, zKolejneLiczby } from '../wspolne.ts';
import { cudze, cytat, idy, zdanie } from '../zdanie.ts';

const NAJWIECEJ_WARIANTOW = 40;

function zZakresami(z0: Zadanie, zakresy: readonly { pole: string; od: number; do: number; co: number }[]): Zadanie {
  return zakresy.reduce((q, r) => {
    const pole = zmienne(q).pola.find((p) => p.id === r.pole);

    if (!pole) throw new BladNarzedzia(zdanie`Nie ma liczby ${cudze(r.pole)}. Są: ${idy(zmienne(q).pola.map((p) => p.id))}.`);
    const zmieniane = zmienne(q).wybor[pole.id] === undefined ? zacznijZmieniac(q, pole) : q;
    const symbol = zmienne(zmieniane).wybor[pole.id]!;

    return zmienParametr(symbol, { od: r.od, do: r.do, co: r.co })(zmieniane);
  }, z0);
}

const zKlucz = z.object({
  numerow: z.string(),
  dane: zDaneDokumentu.describe('kolejno, od numeru 1'),
  wyniki: z.array(zKolejneLiczby),
});

function policzKlucz(zadanie: Zadanie, mozliwe: ReturnType<typeof wielkosciZadania>, ile: number): z.output<typeof zKlucz> {
  const k = kolejka(zadanie);
  k.doNumeru(ile);
  const { warianty } = k;
  const { pola, wybor } = zmienne(zadanie);

  return {
    numerow: warianty.length < ile ? `${warianty.length}, bo tyle jest różnych. Poszerz zakresy albo zmniejsz krok` : String(ile),
    dane: zDokumentu(Object.fromEntries(pola.flatMap((p) => {
      const symbol = wybor[p.id];

      return symbol === undefined ? [] : [[[p.nazwa, p.jednostka].filter(Boolean).join(', '), warianty.map((w) => w.parametry[symbol])]];
    }))),
    wyniki: zadanie.pytania.flatMap(({ wielkosc }) => {
      const w = mozliwe.find((q) => q.id === wielkosc);

      return w ? [kolejneLiczby(w.nazwa, warianty.map((v) => v.wyniki[wielkosc]!), w.jednostka, 'klucz zadania')] : [];
    }),
  };
}

const zUlozone = z.object({ wersja: z.string(), ulozono: z.boolean(), liczbyDoZmiany: z.array(zDaneDokumentu), pytania: z.array(z.string()), mozliwePytania: z.array(z.string()), klucz: zKlucz.optional() });

export const zadanie = narzedzie({
  nazwa: 'zadanie',
  tytul: 'Zadanie dla studentów',
  dostep: 'otwarcie',
  opis: [
    'Dla prowadzącego: układa z otwartej belki zadanie z innymi liczbami dla każdego numeru na liście i pokazuje je w oknie. Bez zakresy i pytania oddaje, co w tej belce da się zmieniać i o co pytać.',
    'Klucz daje wyniki dla wszystkich numerów naraz. Nie rozwiązuje zadań: gdy w oknie jest otwarte zadanie od prowadzącego, każde narzędzie odmawia. Kartki i klucz drukuje prowadzący z okna.',
  ].join(' '),
  wejscie: z.object({
    wersja: zWersjaArgumentu,
    tytul: z.string().trim().min(1).max(120).optional(),
    zakresy: z.array(z.object({ pole: z.string().max(60), od: z.number(), do: z.number(), co: z.number().positive().describe('krok') })).max(12).optional(),
    pytania: z.array(z.string().max(60)).min(1).max(20).optional(),
    klucz: z.number().int().min(1).max(NAJWIECEJ_WARIANTOW).optional().describe('wyniki dla numerów od 1 do tylu'),
  }),
  wynik: zUlozone,
  wykonaj: async ({ wersja, tytul, zakresy, pytania, klucz }, otoczenie) => {
    const m = await czytaj(otoczenie, { wersja });

    if (!jestBelka(m.tresc)) throw new BladNarzedzia(zdanie`Zadanie układa się z belki. Otwórz belkę.`);
    const { agent: _, ...wzor } = m.tresc;
    const otwarte = m.zadanie === undefined ? null : zadanieZDanych(m.zadanie);
    const start = otwarte?.ok ? otwarte.zadanie : noweZadanie(wzor, Math.floor(Date.now() / 1000) % 1_000_000);
    const mozliwe = wielkosciZadania(start);
    const obce = pytania?.filter((p) => !mozliwe.some((w) => w.id === p)) ?? [];

    if (obce.length > 0) throw new BladNarzedzia(zdanie`Nie ma pytań: ${idy(obce)}. Są: ${idy(mozliwe.map((w) => w.id))}.`);
    const zPytaniami: Zadanie = { ...start, ...(tytul !== undefined && { tytul }), ...(pytania && { pytania: mozliwe.filter((w) => pytania.includes(w.id)).map(nowePytanie) }) };
    const nowe = zZakresami(zPytaniami, zakresy ?? []);
    const ulozono = tytul !== undefined || zakresy !== undefined || pytania !== undefined;

    const opisane = (naWersji: string): z.output<typeof zUlozone> => ({
      wersja: naWersji, ulozono, liczbyDoZmiany: zmienne(nowe).pola.map((p) => zDokumentu({ pole: p.id, nazwa: p.nazwa, jednostka: p.jednostka, wartosc: p.wartosc, zmieniaSie: zmienne(nowe).wybor[p.id] !== undefined })),
      pytania: nowe.pytania.map((p) => p.wielkosc), mozliwePytania: mozliwe.map((w) => `${w.id}: ${w.nazwa}`),
      ...(klucz !== undefined && { klucz: policzKlucz(nowe, mozliwe, klucz) }),
    });

    if (!ulozono) return opisane(m.wersja);
    const w = zadanieZDanych(nowe);

    if (!w.ok) throw new BladNarzedzia(cytat(w.powod));

    return otoczenie.zlec({ co: 'uloz', wersja, zadanie: nowe }, ({ wersja: nowaWersja }) => opisane(nowaWersja));
  },
});
