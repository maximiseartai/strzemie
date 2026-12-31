import { noweZadanie, nowePytanie, zacznijZmieniac, zmienne, zmienParametr } from '@strzemie/edycja/zadanie';
import { kolejka, wielkosciZadania, zadanieZDanych, type Zadanie } from '@strzemie/zadania';
import { z } from 'zod';
import { jestBelka } from '../cel.ts';
import { czytaj, zrobione } from '../czytaj.ts';
import { zWersjaArgumentu } from '../okno.ts';
import { BladNarzedzia, narzedzie } from '../typ.ts';
import { liczba, zDaneDokumentu, zDokumentu, zLiczba } from '../wspolne.ts';

const NAJWIECEJ_WARIANTOW = 40;

function zZakresami(z0: Zadanie, zakresy: readonly { pole: string; od: number; do: number; co: number }[]): Zadanie {
  return zakresy.reduce((q, r) => {
    const pole = zmienne(q).pola.find((p) => p.id === r.pole);
    if (!pole) throw new BladNarzedzia(`Nie ma liczby „${r.pole}”. Są: ${zmienne(q).pola.map((p) => p.id).join(', ')}.`);
    const zmieniane = zmienne(q).wybor[pole.id] === undefined ? zacznijZmieniac(q, pole) : q;
    const symbol = zmienne(zmieniane).wybor[pole.id]!;
    return zmienParametr(symbol, { od: r.od, do: r.do, co: r.co })(zmieniane);
  }, z0);
}

export const zadanie = narzedzie({
  nazwa: 'zadanie',
  tytul: 'Zadanie dla studentów',
  dostep: 'otwarcie',
  opis: [
    'Dla prowadzącego: układa z otwartej belki zadanie z innymi liczbami dla każdego numeru na liście i pokazuje je w oknie. Bez zakresy i pytania oddaje, co w tej belce da się zmieniać i o co pytać.',
    'Nie rozwiązuje zadań: gdy w oknie jest otwarte zadanie od prowadzącego, każde narzędzie odmawia. Kartki i klucz drukuje prowadzący z okna.',
  ].join(' '),
  wejscie: z.object({
    wersja: zWersjaArgumentu,
    tytul: z.string().trim().min(1).max(120).optional(),
    zakresy: z.array(z.object({ pole: z.string().max(60), od: z.number(), do: z.number(), co: z.number().positive().describe('krok') })).max(12).optional(),
    pytania: z.array(z.string().max(60)).min(1).max(20).optional(),
    wariant: z.number().min(1).max(NAJWIECEJ_WARIANTOW).optional().describe('pokaż wyniki dla tego numeru'),
  }),
  wynik: z.object({ wersja: z.string(), ulozono: z.boolean(), liczbyDoZmiany: z.array(zDaneDokumentu), pytania: z.array(z.string()), mozliwePytania: z.array(z.string()), wariant: z.array(zLiczba).optional() }),
  wykonaj: async ({ wersja, tytul, zakresy, pytania, wariant }, otoczenie) => {
    const m = await czytaj(otoczenie, { wersja });
    if (!jestBelka(m.tresc)) throw new BladNarzedzia('Zadanie układa się z belki. Otwórz belkę.');
    const { agent: _, ...wzor } = m.tresc;
    const otwarte = m.zadanie === undefined ? null : zadanieZDanych(m.zadanie);
    const start = otwarte?.ok ? otwarte.zadanie : noweZadanie(wzor, Math.floor(Date.now() / 1000) % 1_000_000);
    const mozliwe = wielkosciZadania(start);
    const obce = pytania?.filter((p) => !mozliwe.some((w) => w.id === p)) ?? [];
    if (obce.length > 0) throw new BladNarzedzia(`Nie ma pytań: ${obce.join(', ')}. Są: ${mozliwe.map((w) => w.id).join(', ')}.`);
    const zPytaniami: Zadanie = { ...start, ...(tytul !== undefined && { tytul }), ...(pytania && { pytania: mozliwe.filter((w) => pytania.includes(w.id)).map(nowePytanie) }) };
    const nowe = zZakresami(zPytaniami, zakresy ?? []);
    const ulozono = tytul !== undefined || zakresy !== undefined || pytania !== undefined;
    let nowaWersja = m.wersja;
    if (ulozono) {
      const w = zadanieZDanych(nowe);
      if (!w.ok) throw new BladNarzedzia(w.powod);
      nowaWersja = zrobione(await otoczenie.okno.wykonaj({ co: 'uloz', wersja, zadanie: nowe }, otoczenie));
    }
    const nazwaWielkosci = new Map(mozliwe.map((w) => [w.id, w]));
    const policzony = wariant === undefined ? undefined : (() => { const k = kolejka(nowe); k.doNumeru(wariant); return k.warianty[wariant - 1]; })();
    if (wariant !== undefined && !policzony) throw new BladNarzedzia(`Nie ma wariantu ${wariant}. Poszerz zakresy.`);
    return {
      wersja: nowaWersja, ulozono, liczbyDoZmiany: zmienne(nowe).pola.map((p) => zDokumentu({ pole: p.id, nazwa: p.nazwa, jednostka: p.jednostka, wartosc: p.wartosc, zmieniaSie: zmienne(nowe).wybor[p.id] !== undefined })),
      pytania: nowe.pytania.map((p) => p.wielkosc), mozliwePytania: mozliwe.map((w) => `${w.id}: ${w.nazwa}`),
      ...(policzony && { wariant: nowe.pytania.flatMap((p) => { const v = policzony.wyniki[p.wielkosc]; const w = nazwaWielkosci.get(p.wielkosc); return v === undefined || !w ? [] : [liczba(w.nazwa, v, w.jednostka, `klucz, numer ${wariant}`)]; }) }),
    };
  },
});
