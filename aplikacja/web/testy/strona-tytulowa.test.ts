import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { blokiSekcji } from '../src/docx/z-tresci.ts';
import { zeStronaTytulowa } from '../src/druk/StronaTytulowa.tsx';
import { pamietane, wierszeTytulowej, zTematem, type DaneTytulowe } from '../src/druk/tytulowa.ts';
import type { Sekcja } from '../src/notka/Strony.tsx';
import { drzewoHtml } from './html-do-drzewa.ts';

const PUSTE: DaneTytulowe = { temat: '', autor: '', grupa: '', prowadzacy: '' };

const TRESC: readonly Sekcja[] = [{ klucz: 'zalozenia', tytul: '0. Założenia', tresc: 'tekst' }];

const napis = (sekcje: readonly Sekcja[]): string => renderToStaticMarkup(createElement(Fragment, null, sekcje[0]?.tresc)).replaceAll(/<[^>]+>/g, '|').replaceAll(/\|+/g, '|');

describe('strona tytułowa', () => {
  it('ma to, co wpisano, a puste pole nie zostawia ani podpisu, ani linii', () => {
    const sekcje = zeStronaTytulowa(TRESC, 'Strop hali', { ...PUSTE, temat: 'Projekt stropu', autor: 'Jan Próbny', grupa: '  ' }, '31 grudnia 2026');
    expect(napis(sekcje)).toBe('|Projekt stropu|Strop hali|Autor|Jan Próbny|Data|31 grudnia 2026|');
    expect(sekcje[1]).toMatchObject({ klucz: 'zalozenia', odNowejStrony: true });
  });

  it('bez żadnego pola nie ma jej wcale, choć data jest znana', () => { expect(zeStronaTytulowa(TRESC, 'Strop hali', { ...PUSTE, autor: ' ' }, '31 grudnia 2026')).toEqual(TRESC); });

  it('bez tematu tytułem jest nazwa projektu, raz', () => { expect(napis(zeStronaTytulowa(TRESC, 'Strop hali', { ...PUSTE, autor: 'Jan Próbny' }, ''))).toBe('|Strop hali|Autor|Jan Próbny|'); });

  it('w Wordzie tytuł jest nagłówkiem, a dane tabelą', () => {
    const [strona] = zeStronaTytulowa(TRESC, 'Strop hali', { ...PUSTE, temat: 'Projekt stropu', prowadzacy: 'dr Próbna' }, '');
    expect(blokiSekcji(drzewoHtml(renderToStaticMarkup(createElement(Fragment, null, strona?.tresc))), false).map((b) => b.rodzaj)).toEqual(['naglowek', 'akapit', 'tabela']);
  });
});

const zPamieciPrzegladarki = (zapis: string | null) => {
  vi.stubGlobal('localStorage', { getItem: () => zapis });

  return pamietane();
};

describe('pamięć na tym komputerze', () => {
  it('temat jest osobny dla każdego projektu, a wyczyszczony znika', () => {
    const dwa = zTematem(zTematem([], 'Strop', 'Projekt nr 1'), 'Rama', 'Projekt nr 2');
    expect(dwa).toEqual([['Rama', 'Projekt nr 2'], ['Strop', 'Projekt nr 1']]);
    expect(zTematem(dwa, 'Rama', '')).toEqual([['Strop', 'Projekt nr 1']]);
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it('wraca to, co było zapisane', () => { expect(zPamieciPrzegladarki('{"autor":"Jan Próbny","grupa":"","prowadzacy":"","tematy":[["Strop","Projekt"]]}')).toMatchObject({ autor: 'Jan Próbny', tematy: [['Strop', 'Projekt']] }); });

  it.each([null, '', 'to nie jest JSON', '{"autor":1}', '[]'])('uszkodzony zapis „%s” to puste pola', (zapis) => { expect(zPamieciPrzegladarki(zapis)).toEqual({ autor: '', grupa: '', prowadzacy: '', tematy: [] }); });

  it('wiersze idą w stałej kolejności', () => { expect(wierszeTytulowej({ temat: 'x', autor: 'A', grupa: 'B', prowadzacy: 'C' }, 'D').map(([p]) => p)).toEqual(['Autor', 'Grupa', 'Prowadzący', 'Data']); });
});
