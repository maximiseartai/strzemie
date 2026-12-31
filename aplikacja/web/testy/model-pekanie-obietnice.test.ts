import { expect, it } from 'vitest';

import {
  ciagnij, cofnij, ekran, filmDobiegaKonca, kodWatkuSieNieWczytuje, migawka, mija5Sekund, obliczeniaSieWykladaja, odwolaj, otworz, pokazOdRazu, ponow, przychodzi, pusc, wskaz, wszystkoPrzychodzi, zacznijOdNowa, zdanieNaGorze, zdaniePodBelka,
  zgadnij, zmien,
} from './pekanie-program.ts';

const NIE_WIADOMO = 'Belka nie wytrzyma';

const PEKA = { slaba: 'Belka pęka: beton się kruszy', krucha: 'Belka pęka: ścina się, bo nie ma strzemion' };

function lezyPeknieta(): void {
  zacznijOdNowa('slaba');
  wszystkoPrzychodzi();
}

function pytanieOSlaba(): void {
  zacznijOdNowa('mocna');
  wszystkoPrzychodzi();
  zmien('slaba');
  przychodzi('proba');
}

it('po zmianie belki, która niosła, na taką, która pęka, ani przez chwilę nie stoi „choć by nie pękła”', () => {
  zacznijOdNowa('mocna');
  wszystkoPrzychodzi();
  zmien('slaba');
  expect(zdanieNaGorze()).toBe(NIE_WIADOMO);
  wszystkoPrzychodzi();
  expect(ekran()).toMatchObject({ belka: 'slaba', stan: 'pytanie' });
});

it('po puszczeniu obciążenia liczy się tylko pomiar tej belki, a nie położenia sprzed chwili', () => {
  zacznijOdNowa('mocna');
  wszystkoPrzychodzi();
  ciagnij('slaba');
  expect(ekran()).toMatchObject({ gest: true, mowiZeNiesie: true });
  pusc();
  expect([ekran().mowiZeNiesie, zdanieNaGorze()]).toEqual([false, NIE_WIADOMO]);
});

it('powrót do belki, która niesie i jeszcze się liczy, nie kończy się filmem jej pękania', () => {
  lezyPeknieta();
  const wrocDoPeknietej = migawka();
  otworz('mocna');
  przychodzi('proba');
  const wrocDoMocnej = migawka();
  wrocDoPeknietej();
  wrocDoMocnej();
  zgadnij();
  wskaz();
  wszystkoPrzychodzi();
  expect(ekran()).toMatchObject({ belka: 'mocna', stan: 'niesie', wynik: 'mocna', film: null, liczy: null });
});

it('Cofnij, Ponów i Esc oddają tę samą belkę, więc program od razu wie, czy niesie, i niczego nie liczy od nowa', () => {
  const zbadanaMocna = { belka: 'mocna', stan: 'niesie', wynik: 'mocna' };
  zacznijOdNowa('mocna');
  wszystkoPrzychodzi();
  ciagnij('slaba');
  odwolaj();
  expect(ekran()).toMatchObject(zbadanaMocna);
  wszystkoPrzychodzi();
  zmien('slaba');
  wszystkoPrzychodzi();
  cofnij();
  expect(ekran()).toMatchObject({ ...zbadanaMocna, liczy: null });
  ponow();
  expect(ekran()).toMatchObject({ belka: 'slaba', wynik: 'slaba', liczy: null });
});

it('nowo otwarta belka jest cała, a „Zgadnij, gdzie” nie pyta o nią, dopóki program jej nie zbada', () => {
  lezyPeknieta();
  otworz('mocna');
  zgadnij();
  expect(ekran()).toMatchObject({ belka: 'mocna', stan: 'liczy', film: null, wynik: null });
  lezyPeknieta();
  zmien('mocna');
  zgadnij();
  expect(ekran()).toMatchObject({ belka: 'mocna', stan: 'liczy', film: null });
});

it('zmiana na belkę zbyt cienką, żeby policzyć film, zabiera kawałki poprzedniej i mówi, gdzie i dlaczego pęka ta', () => {
  lezyPeknieta();
  zmien('krucha');
  przychodzi('proba');
  expect([ekran().film, zdanieNaGorze()]).toEqual([null, PEKA.krucha]);
  mija5Sekund();
  expect(ekran()).toMatchObject({ belka: 'krucha', stan: 'bezFilmu', dlaczegoBezFilmu: 'przerwany', film: null, liczy: null });
  expect(zdaniePodBelka()).toMatch(/^Pęka w \d,\d\d m, bo tam siła ścina belkę, a strzemion nie ma\. Filmu nie ma, bo dla tak cienkiej belki liczyłby się za długo\.$/u);
});

it('wybór zostaje przy belce, przy której ktoś wybierał', () => {
  lezyPeknieta();
  zgadnij();
  wskaz();
  filmDobiegaKonca();
  expect(zdaniePodBelka()).toMatch(/^Twój wybór: 2,00 m\. (?:Pękła|Mogła pęknąć)/u);
  otworz('krucha');
  wszystkoPrzychodzi();
  expect(ekran()).toMatchObject({ belka: 'krucha', wybor: null, film: { belka: 'krucha', koniec: true } });
  expect(zdaniePodBelka()).toMatch(/^Pękła w /u);
});

it('awaria filmu w trakcie pytania: po odpowiedzi stoi prawdziwe zdanie, gdzie i dlaczego belka pęka, i że filmu nie ma', () => {
  pytanieOSlaba();
  obliczeniaSieWykladaja();
  expect(ekran()).toMatchObject({ stan: 'pytanie', liczy: null });
  wskaz();
  expect([ekran().stan, ekran().dlaczegoBezFilmu, zdanieNaGorze()]).toEqual(['bezFilmu', 'awaria', PEKA.slaba]);
  expect(zdaniePodBelka()).toMatch(/^Twój wybór: 2,00 m\. .*w 3,00 m, bo tam zgina się najmocniej, a pręty już się wydłużyły\. Filmu nie ma, bo nie udało się go policzyć\.$/u);
});

it('awaria nie zostaje na zawsze: po cofnięciu i ponowieniu ta sama belka liczy się od nowa i pokazuje film', () => {
  pytanieOSlaba();
  obliczeniaSieWykladaja();
  pokazOdRazu();
  zmien('mocna');
  zmien('slaba');
  wszystkoPrzychodzi();
  expect(ekran()).toMatchObject({ belka: 'slaba', stan: 'film', film: { belka: 'slaba', koniec: false } });
});

it('gdy sama próba się wywróci, program mówi, że nie sprawdził, czy belka pęka', () => {
  zacznijOdNowa('slaba');
  obliczeniaSieWykladaja();
  expect([zdanieNaGorze(), zdaniePodBelka()]).toEqual([NIE_WIADOMO, 'Nie udało się sprawdzić, czy belka pęka. Każda zmiana sprawdza to od nowa.']);
  zmien('krucha');
  wszystkoPrzychodzi();
  zmien('slaba');
  wszystkoPrzychodzi();
  expect(ekran()).toMatchObject({ belka: 'slaba', stan: 'film' });
});

it('kod wątku się nie wczytał: belka zostaje bez próby, a następna dostaje nowy wątek i odpowiedź', () => {
  zacznijOdNowa('slaba');
  kodWatkuSieNieWczytuje();
  expect([ekran().stan, zdanieNaGorze()]).toEqual(['nieudana', NIE_WIADOMO]);
  zmien('krucha');
  wszystkoPrzychodzi();
  expect(ekran()).toMatchObject({ belka: 'krucha', stan: 'pytanie' });
});

it('„Filmu nie ma” nie stoi, gdy film tej belki właśnie liczy się drugi raz', () => {
  zacznijOdNowa('slaba');
  przychodzi('proba');
  zmien('mocna');
  zmien('slaba');
  mija5Sekund();
  przychodzi('proba');
  expect(ekran()).toMatchObject({ belka: 'slaba', stan: 'czekaNaFilm', liczy: { co: 'ruch', belka: 'slaba' } });
  przychodzi('ruch');
  expect(ekran()).toMatchObject({ stan: 'film', film: { belka: 'slaba' } });
});
