import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analizuj, projektStartowy, type Projekt } from '@strzemie/silnik';
import { licz } from '@strzemie/edycja/powierzchnia-wynik';
import { plytaKwadratowa, scianaZOknem } from '@strzemie/edycja/powierzchnia-wzory';
import { slupStartowy, zmienZbrojenie } from '@strzemie/edycja/slup';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';
import { stropHali, type Teczka } from '@strzemie/strop';
import type { Uklad } from '@strzemie/uklady';
import { dlaCzytelnika, maRozkaz, uwagiDlaCzytelnika } from '../src/notka/dla-czytelnika.ts';
import { zlozSekcje as sekcjeNotki } from '../src/notka/index.tsx';
import { Podsumowanie, ZWIEZLOSC } from '../src/notka/Podsumowanie.tsx';
import type { Sekcja } from '../src/notka/Strony.tsx';
import { zlozSekcje, type DokumentOpisu } from '../src/opis/Dokument.tsx';
import { dokumentStropu } from '../src/opis/index.tsx';
import { doDopisania } from '../src/opis/koniec.tsx';
import { dokumentPowierzchni } from '../src/opis/powierzchnia/index.tsx';
import { opisPowierzchni } from '../src/opis/powierzchnia/tresc.ts';
import { dokumentRamy } from '../src/opis/rama/index.tsx';
import { opisRamy } from '../src/opis/rama/tresc.ts';
import { opisStropu } from '../src/opis/tresc.ts';
import { zeStopaRamy } from '../src/stopa/model.ts';
import { otwartyPret } from '../src/uklad/otwarty-pret.ts';

const wszystkieSekcje = (d: DokumentOpisu): Sekcja[] => zlozSekcje(d, { wybrane: new Set(['zalozenia', ...d.czesci.map((c) => c.id)]), pelne: true, zapisLiter: 'mi' });

const napisy = (sekcje: readonly Sekcja[]): string[] => sekcje.flatMap((s) => [s.tytul ?? '', ...renderToStaticMarkup(createElement(Fragment, null, s.tresc)).replaceAll(/<annotation[\s\S]*?<\/annotation>/g, '').replaceAll(/<\/?(?:p|li|div|h\d|td|th|dd|dt|figcaption|section|tr|figure)[^>]*>/g, '\n').replaceAll(/<[^>]+>/g, '').split('\n')]).flatMap((t) => t.replaceAll(/\s+/g, ' ').trim() || []);

const cienkiStrop = (): Teczka => { const t = stropHali();

 return { ...t, elementy: t.elementy.map((e) => (e.rodzaj === 'plyta' ? { ...e, plyta: { ...e.plyta, grubosc: 60 } } : e.rodzaj === 'belka' && e.projekt.przekroj.ksztalt === 'teowy' ? { ...e, projekt: { ...e.projekt, przekroj: { ...e.projekt.przekroj, h: 300 } } } : e)) }; };

function zRyglem(): Uklad {
  const zeSlupem = zmienZbrojenie(zeStopaRamy(zbudujZaczatek('projekt'), 'B'), 'BE', (z) => ({ ...z, otulina: z.otulina + 5 }));
  const o = otwartyPret(zeSlupem, 'DE');

  return o.doUkladu({ ...o.poczatek, zbrojenie: { ...o.poczatek.zbrojenie, prety: o.poczatek.zbrojenie.prety.map((g) => ({ ...g, srednica: 12 })) } });
}

const NOTKI: readonly Projekt[] = [projektStartowy(), { ...projektStartowy(), belka: { ...projektStartowy().belka, dlugosc: 11, podpory: projektStartowy().belka.podpory.map((p) => ({ ...p, x: p.x > 0 ? 11 : 0 })) } }];

function notka(projekt: Projekt): Sekcja[] {
  const wynik = analizuj(projekt);

  return sekcjeNotki(projekt, wynik, 'obliczenia', wynik.ok ? wynik.analiza.sprawdzenia.map((s) => s.id) : [], createElement(Podsumowanie, { projekt, wynik, szerokosc: 657, zwiezlosc: ZWIEZLOSC[0]! }));
}

const OPISY: readonly (readonly [string, DokumentOpisu])[] = [
  ['strop', dokumentStropu(opisStropu(stropHali()))], ['strop za cienki', dokumentStropu(opisStropu(cienkiStrop()))], ['rama z ryglem', dokumentRamy(opisRamy(zRyglem()))], ['słup', dokumentRamy(opisRamy(slupStartowy()))],
  ...(Object.keys(ZACZATKI) as IdZaczatku[]).map((id) => [ZACZATKI[id].nazwa, dokumentRamy(opisRamy(zbudujZaczatek(id)))] as const),
  ...[scianaZOknem(), plytaKwadratowa()].map((p) => [p.nazwa, dokumentPowierzchni(opisPowierzchni(p, licz({ powierzchnia: p, wReku: false, gestosc: 1, kratownica: true, kombinacje: null })))] as const),
];

const DOKUMENTY: readonly (readonly [string, readonly string[]])[] = [...OPISY.map(([nazwa, d]) => [nazwa, napisy(wszystkieSekcje(d))] as const), ...NOTKI.map((p, i) => [`notka ${i + 1}`, napisy(notka(p))] as const)];

const SRC = join(import.meta.dirname, '../src');

const ZRODLA = globSync('**/*.tsx', { cwd: SRC }).map((plik) => readFileSync(join(SRC, plik), 'utf8')).join('\n');

const NAZWY_PRZYCISKOW = [...new Set([...ZRODLA.matchAll(/<(?:Przycisk|Pozycja)\b[^>]*>([^<{]+)<\//g), ...ZRODLA.matchAll(/ikona="([^"]+)"/g)].flatMap(([, napis]) => (/\S\s+\S/.test(napis!) ? [napis!.trim()] : [])))];

describe('dokument dla prowadzącego', () => {
  it.each(DOKUMENTY)('%s: żadne zdanie nie każe nic zrobić użytkownikowi programu', (_, zdania) => {
    expect(zdania.length).toBeGreaterThan(10);
    expect(zdania.filter(maRozkaz)).toEqual([]);
  });

  it('i nie ma w nim nazw przycisków', () => {
    expect(NAZWY_PRZYCISKOW.length).toBeGreaterThan(60);
    expect(DOKUMENTY.flatMap(([nazwa, zdania]) => zdania.flatMap((z) => NAZWY_PRZYCISKOW.flatMap((p) => (z.includes(p) ? [`${nazwa}: „${p}” w „${z.slice(0, 80)}”`] : []))))).toEqual([]);
  });

  it('to, czego trzeba dopisać, stoi w oknie: przy stropie jest opis obiektu, warstwy i rysunki', () => {
    const [, strop] = OPISY[0]!;
    const lista = doDopisania(strop.luki(new Set(strop.czesci.map((c) => c.id)))).flatMap((d) => d.punkty);
    expect(lista).toEqual(expect.arrayContaining([expect.stringMatching(/^Opis obiektu/), expect.stringMatching(/^Warstwy podłogi/), expect.stringMatching(/^Rysunki zbrojenia/)]));
  });
});

describe('tekst silnika na kartce', () => {
  it.each([
    ['rada znika, a stan zostaje', 'Belka ugina się o 30 mm. Zwiększ wysokość przekroju albo klasę betonu.', 'Belka ugina się o 30 mm.'],
    ['ze zdania z wnioskiem zostaje przyczyna', 'Pręty leżą o 5 mm za płytko, więc zwiększ otulinę z 20 do 25 mm.', 'Pręty leżą o 5 mm za płytko.'],
    ['sam warunek bez zdania głównego znika', 'Gdy teren leży niżej, podaj głębokość od niższego. Woda stoi 2 m niżej.', 'Woda stoi 2 m niżej.'],
    ['ile brakuje, zostaje', 'Dodaj w x = 2,60 m pręty dolne: brakuje około 3,2 cm², czyli 2 pręty fi 16. Możesz też zwiększyć wysokość belki.', 'Brakuje około 3,2 cm², czyli 2 pręty fi 16.'],
    ['skrót i numer tablicy nie dzielą zdania', 'Otulina według tabl. 4.3N i 4.4N wynosi 20 mm.', 'Otulina według tabl. 4.3N i 4.4N wynosi 20 mm.'],
    ['rozstaw i zapas to nie rozkazy', 'Rozstaw prętów wynosi 190 mm.', 'Rozstaw prętów wynosi 190 mm.'],
  ])('%s', (_, tekst, wynik) => { expect(dlaCzytelnika(tekst)).toBe(wynik); });

  it('uwaga, która jest samą radą, nie zostawia pustego punktu', () => { expect(uwagiDlaCzytelnika([{ tresc: 'Zwiększ grubość.' }, { tresc: 'Płyta jest cienka.' }])).toEqual([{ tresc: 'Płyta jest cienka.' }]); });
});
