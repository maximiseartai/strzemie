/** Strona „Szybki algorytm”: liczby z zamkniętego testu i z silnika, a pierwsza wersja opisana jako ta, której program nie używa. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { nowyProjekt, PRZEKROJE_DOMYSLNE, projektStartowy, type Projekt } from '@strzemie/silnik';
import { obliczB, obliczC } from '@strzemie/uproszczony';
import Algorytm from '../src/algorytm/index.tsx';
import { BELEK_W_TESCIE, KOD, kodPierwszej, POTWIERDZONE, TEST } from '../src/algorytm/wersja2.ts';
import { useProjekt } from '../src/stan/projekt.ts';

const RAPORT = readFileSync(resolve(import.meta.dirname, '../../../eksperyment/wersja-2/RAPORT.md'), 'utf8');
const strona = (projekt: Projekt): string => {
  // Bez przeglądarki React bierze stan początkowy magazynu, więc podmieniamy właśnie jego.
  Object.assign(useProjekt.getInitialState(), { projekt });
  return renderToStaticMarkup(createElement(Algorytm)).replaceAll(/<[^>]+>/g, ' ').replaceAll('&lt;', '<').replaceAll(/\s+/g, ' ');
};
afterEach(() => { Object.assign(useProjekt.getInitialState(), { projekt: projektStartowy() }); });

describe('liczby z testu', () => {
  it('są takie same jak w raporcie', () => {
    const [ugiecie] = TEST.filter((w) => w.id === 'f_mm');
    const nosnosciIRysa = Math.max(...TEST.filter((w) => w.id !== 'f_mm').map((w) => w.najwieksza));
    expect(RAPORT).toContain(`najgorsza belka różni się o ${nosnosciIRysa.toFixed(2).replace('.', ',')}%`);
    expect(RAPORT).toContain(`a najgorzej o ${ugiecie!.najwieksza.toFixed(1).replace('.', ',')}%`);
    expect(RAPORT).toContain(`Test: ${BELEK_W_TESCIE} nowych belek`);
    expect(RAPORT).toContain(`w ${POTWIERDZONE.ile} z ${POTWIERDZONE.zadan} zadań`);
  });
});

describe('strona', () => {
  it('zaczyna się od tego, kto liczy belkę, a pierwszą wersję nazywa nieużywaną', () => {
    const tekst = strona(projektStartowy());
    expect(tekst.indexOf('a silnik ją potwierdza')).toBeLessThan(tekst.indexOf('Różnica w tej belce'));
    expect(tekst).toContain('Pierwsza wersja, której program nie używa');
    expect(tekst).toContain('zdane 1 z 5');
    expect(tekst).toContain('Rysę i ugięcie algorytm zna tylko przy stałym obciążeniu równomiernym.');
  });
  it('przy stałym obciążeniu równomiernym porównuje wszystkie pięć wielkości', () => {
    const p = nowyProjekt();
    const tekst = strona({ ...p, obciazenia: p.obciazenia.filter((o) => o.dzialanie === 'G') });
    for (const nazwa of ['Zginanie', 'Ścinanie', 'Skręcanie', 'Rysa', 'Ugięcie']) expect(tekst.split(nazwa).length - 1, nazwa).toBeGreaterThan(1);
    expect(tekst).not.toContain('Rysę i ugięcie algorytm zna tylko');
  });
  it('o belce, której algorytm nie zna, mówi jednym zdaniem', () => {
    expect(strona({ ...projektStartowy(), przekroj: PRZEKROJE_DOMYSLNE.dwuteowy })).toContain('Takiej belki algorytm nie zna.');
  });
});

it('pokazuje kod, który naprawdę działa: obecny i trzy pierwsze', () => {
  expect(KOD).toContain('export function policzSzybko(');
  expect(kodPierwszej('A')).toContain('export function oblicz(b)');
  for (const [wariant, funkcja, inna] of [['B', obliczB, 'obliczC'], ['C', obliczC, 'obliczB']] as const) {
    const kod = kodPierwszej(wariant);
    expect(kod).toContain(`export function ${funkcja.name}(`);
    expect(kod).not.toContain(inna);
    expect(kod.trimEnd().endsWith('}')).toBe(true);
  }
});
