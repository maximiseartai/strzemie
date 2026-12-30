import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RODZAJE_PODPOR, analizuj, nowyProjekt, zProjekt, type Projekt } from '@strzemie/silnik';
import { DANE } from '../src/sprawdzenie/dane.ts';
import Sprawdzenie from '../src/sprawdzenie/index.tsx';
import { Belki, GrupyBelek } from '../src/sprawdzenie/Laboratoria.tsx';
import { cechyBelki, znajdzPodobne } from '../src/sprawdzenie/podobne.ts';
import { projektBelki } from '../src/sprawdzenie/projekt.ts';
import { RODZAJE, wycinek, type Rodzaj } from '../src/sprawdzenie/rodzaje.ts';
import type { BelkaZbadana, Cechy } from '../src/sprawdzenie/typy.ts';
import { ZnaneBledy } from '../src/sprawdzenie/ZnaneBledy.tsx';
import { Porownania, ZrodloDowodu } from '../src/sprawdzenie/Zrodlo.tsx';

const REPO = resolve(import.meta.dirname, '../../..');

/** Teksty kolejnych elementów, bez znaczników. */
const teksty = (e: ReactElement): string[] => renderToStaticMarkup(e).split(/<[^>]+>/).map((t) => t.trim()).filter(Boolean);
/** Liczba tak, jak ją czyta człowiek, i połowa ostatniej pokazanej cyfry. NaN = to nie jest sama liczba. */
function odczytaj(tekst: string): { v: number; dokladnosc: number } {
  const [, minus, cyfry, procent] = /^([+\u2212]?)([\d\u202f]+(?:,\d+)?)(%?)$/.exec(tekst) ?? [];
  if (cyfry === undefined) return { v: Number.NaN, dokladnosc: 0 };
  const v = Number(cyfry.replaceAll('\u202f', '').replace(',', '.')) * (minus === '\u2212' ? -1 : 1) / (procent ? 100 : 1);
  return { v, dokladnosc: 0.5000001 * 10 ** -(cyfry.split(',')[1]?.length ?? 0) / (procent ? 100 : 1) };
}
/** Każda oczekiwana liczba stoi na ekranie, w tej kolejności. */
function maLiczby(e: ReactElement, oczekiwane: readonly number[]): void {
  const liczby = teksty(e).map(odczytaj).filter(({ v }) => !Number.isNaN(v));
  expect(liczby).toHaveLength(oczekiwane.length);
  liczby.forEach(({ v, dokladnosc }, i) => expect(Math.abs(v - oczekiwane[i]!), `liczba ${i}: ${v} zamiast ${oczekiwane[i]}`).toBeLessThanOrEqual(dokladnosc));
}

describe('dane strony Sprawdzenie', () => {
  it('są takie, jakie dziś liczy silnik', () => {
    const wynik = execFileSync(process.execPath, ['--import', 'tsx', 'weryfikacja/ekran/zbierz.ts', '--sprawdz'], { cwd: REPO, encoding: 'utf8' });
    expect(wynik).toContain('aktualny');
  }, 150_000);

  it('każda różnica z książek i bibliotek mieści się w swojej tolerancji', () => {
    for (const t of [...DANE.ksiazki.tematy, ...DANE.programy.tematy]) expect(t.najwieksza, t.nazwa).toBeLessThanOrEqual(t.tolerancja[1]);
  });

  it('zdanie i pasmo na wykresie mówią prawdę: tyle belek na dziesięć mieści się w podanym błędzie', () => {
    const { belki } = DANE.laboratoria;
    const wPasmie = belki.filter((b) => Math.abs(b.model - b.zmierzone) <= DANE.glowne.blad * b.zmierzone).length;
    expect(wPasmie / belki.length).toBeGreaterThanOrEqual(DANE.glowne.naDziesiec / 10);
  });

  it('każdy zbiór ma autorów, licencję i adres', () => {
    for (const b of DANE.laboratoria.belki) expect(DANE.laboratoria.zbiory[b.zbior], b.id).toMatchObject({ autorzy: expect.stringMatching(/\w/), licencja: expect.stringContaining('CC BY'), url: expect.stringContaining('https://') });
  });
});

describe('liczby na ekranie są liczbami z pliku', () => {
  it('zdanie mówi o liczeniu, a nie o pękaniu: żaden temat nie różni się od innych programów średnio bardziej', () => {
    const zdanie = teksty(createElement(Sprawdzenie)).find((t) => t.startsWith('Program liczy dobrze'))!.replaceAll('\u00a0', ' ');
    const ponizej = Number(/^Program liczy dobrze\. Od innych różni się średnio o mniej niż (\d+,\d)%\.$/.exec(zdanie)![1]!.replace(',', '.')) / 100;
    const najgorszy = Math.max(...DANE.programy.tematy.map((t) => t.srednia));
    expect(najgorszy).toBeLessThanOrEqual(ponizej);
    expect(ponizej - najgorszy).toBeLessThan(0.001);
  });

  it('każda belka z laboratorium należy do jednego rodzaju zniszczenia, a zdanie nad wykresem nie obiecuje za dużo', () => {
    const { blad } = DANE.glowne;
    const wycinki = (Object.keys(RODZAJE) as Rodzaj[]).map((r) => wycinek(DANE.laboratoria, r, blad));
    expect(wycinki.reduce((n, w) => n + w.belki.length, 0)).toBe(DANE.laboratoria.belki.length);
    for (const { belki, naDziesiec } of wycinki) {
      expect(new Set(belki.map((b) => b.wielkosc)).size).toBe(1);
      expect(belki.filter((b) => Math.abs(b.model - b.zmierzone) <= blad * b.zmierzone).length / belki.length).toBeGreaterThanOrEqual(naDziesiec / 10);
    }
  });

  it('rozrzut takich samych belek pokazuje się dopiero wtedy, gdy dane go mają', () => {
    const { laboratoria: dane } = DANE;
    expect(renderToStaticMarkup(createElement(GrupyBelek, { dane }))).not.toContain('Takie same belki');
    const zRozrzutem = { ...dane, grupy: dane.grupy.map((g) => ({ ...g, takieSame: 0.088 })) };
    expect(teksty(createElement(GrupyBelek, { dane: zRozrzutem })).filter((t) => t === '9%')).toHaveLength(dane.grupy.length);
  });

  it.each([['książki', DANE.ksiazki], ['biblioteki', DANE.programy]] as const)('%s: tematy', (_, dane) => {
    maLiczby(createElement(ZrodloDowodu, { dane: { ...dane, pominiete: [] }, projekty: {}, pominiete: '' }), dane.tematy.flatMap((t) => [t.liczba, t.srednia, t.najwieksza]));
  });

  it('książki i biblioteki: każde porównanie', () => {
    for (const { tematy, zrodla } of [DANE.ksiazki, DANE.programy]) {
      for (const temat of tematy) maLiczby(createElement(Porownania, { temat, zrodla, projekty: {} }), temat.porownania.flatMap((p) => [p.zrodlo, p.program, p.roznica]));
    }
  });

  it('laboratoria: grupy i najgorsze belki', () => {
    const dane = DANE.laboratoria;
    maLiczby(createElement(GrupyBelek, { dane }), dane.grupy.flatMap((g) => [g.liczba, g.model.srednia, g.norma.srednia]));
    for (const grupa of dane.grupy) {
      const najgorsze = dane.belki.filter((b) => b.grupa === grupa.id).map((b) => ({ b, r: b.model / b.zmierzone - 1 })).sort((a, b) => Math.abs(b.r) - Math.abs(a.r)).slice(0, 10);
      maLiczby(createElement(Belki, { grupa, dane }), najgorsze.flatMap(({ b, r }) => [b.zmierzone, b.model, r]));
    }
  });

  it('znane błędy: wszystkie otwarte są na wierzchu', () => {
    const widoczne = teksty(createElement(ZnaneBledy, { pomylki: DANE.pomylki, bledy: DANE.znaneBledy }));
    for (const b of DANE.znaneBledy) expect(widoczne.includes(b.tytul), b.tytul).toBe(b.naprawiony === null);
  });
});

describe('belki do otwarcia', () => {
  const policz = (p: Projekt) => {
    const w = analizuj(zProjekt.parse(p));
    if (!w.ok) throw new Error(w.uwagi.map((u) => u.tresc).join(' '));
    return w.analiza;
  };

  it('przykład z książki otwarty w programie ma w środku nośność z tabeli', () => {
    const zBelka = DANE.ksiazki.tematy.flatMap((t) => t.porownania).filter((p) => p.belka);
    expect(zBelka.length).toBeGreaterThan(5);
    for (const p of zBelka) {
      const { x, nosnosci } = policz(projektBelki(p.belka!, p.opis)!);
      expect(nosnosci.MRdDol[x.indexOf(3)]! / p.program, p.opis).toBeCloseTo(1, 2);
    }
  });

  it('każda belka z laboratorium i z zestawu bibliotek jest poprawnym projektem', () => {
    const zLaboratorium = DANE.laboratoria.belki.filter((b) => b.belka);
    expect(zLaboratorium.length).toBeGreaterThan(50);
    for (const b of zLaboratorium) policz(projektBelki(b.belka!, b.id)!);
    for (const p of Object.values(DANE.projekty)) policz(p);
  });
});

describe('podobne belki', () => {
  const cechy: Cechy = { b: 300, h: 500, d: 450, fc: 38, ro: 1, ad: 3, row: 0 };
  const belka = (id: string, zmiany: Partial<Cechy>, seria = id, model = 100): BelkaZbadana => ({
    id, nazwa: id, autor: 'Autor', rok: 2000, seria, zbior: 'Z', grupa: 'scinanieBezStrzemion', wielkosc: 'V', zmierzone: 100, model, norma: 100, cechy: { ...cechy, ...zmiany },
  });

  it('bierze najbliższą belkę z każdego badania, od najbliższej', () => {
    const w = znajdzPodobne('scinanie', cechy, [belka('dalsza', { d: 330 }, 'S1', 90), belka('bliska', { d: 440 }, 'S1', 110), belka('druga', { fc: 30 }, 'S2', 80)]);
    if (w.stan !== 'sa') throw new Error('nie znaleziono');
    expect(w.podobne.map((p) => p.belka.id)).toEqual(['bliska', 'druga']);
    expect([w.od, w.do]).toEqual([expect.closeTo(-0.2), expect.closeTo(0.1)]);
  });

  it('odrzuca belkę, której jedna cecha odstaje, i mówi która', () => {
    // Wysokość może różnić się 1,5 raza: 450 / 1,5 = 300.
    expect(znajdzPodobne('scinanie', cechy, [belka('a', { d: 301 })]).stan).toBe('sa');
    expect(znajdzPodobne('scinanie', cechy, [belka('a', { d: 299 }), belka('b', { d: 80 })])).toMatchObject({ stan: 'brak', powod: 'cecha', cecha: 'd', najblizsza: { id: 'a' } });
  });

  it('nie porównuje belki bez strzemion z belką ze strzemionami', () => {
    const zeStrzemionami: BelkaZbadana = { ...belka('s', { row: 0.2 }), grupa: 'scinanieZeStrzemionami' };
    expect(znajdzPodobne('scinanie', cechy, [zeStrzemionami, belka('b', { ro: 5 })])).toMatchObject({ stan: 'brak', najblizsza: { id: 'b' } });
  });

  const zmierz = (zmien: (p: Projekt) => void) => {
    const p = nowyProjekt();
    zmien(p);
    const w = analizuj(p);
    if (!w.ok) throw new Error('nie policzono');
    return cechyBelki(w.model, w.analiza);
  };

  it('obciążenie równomierne: a = L/4, pręty 4ø20 na wysokości 457 mm', () => {
    const w = zmierz(() => {});
    if ('stan' in w) throw new Error(w.powod);
    expect(w.sposob).toBe('zginanie');
    expect(w.cechy).toMatchObject({ b: 300, d: 457, fc: 38, ro: expect.closeTo((100 * 4 * Math.PI * 100) / (300 * 457), 6), ad: expect.closeTo(1500 / 457, 2) });
  });

  it('wspornik z siłą na końcu: a = L, liczą się górne pręty', () => {
    const w = zmierz((p) => {
      p.belka = { dlugosc: 2, podpory: [{ ...p.belka.podpory[0]!, wiezy: RODZAJE_PODPOR.utwierdzenie.wiezy }] };
      p.zbrojenie.prety = [{ id: 'g', polozenie: 'gora', warstwa: 1, liczba: 4, srednica: 16, odX: 0, doX: 2 }];
      p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 2, srednica: 8, ramiona: 2, rozstaw: 100 }];
      p.ciezarWlasny = false;
      p.obciazenia = [{ id: 'P', nazwa: 'P', dzialanie: 'A', rodzaj: 'sila', x: 2, P: 50, mimosrod: 0 }];
    });
    if ('stan' in w) throw new Error(w.powod);
    // Otulina 25 + strzemię 8 + pół pręta 8 = 41 mm od góry. Strzemiona: 2 · 50,3 / (300 · 100).
    expect(w).toMatchObject({ sposob: 'zginanie', cechy: { d: 459, ad: expect.closeTo(2000 / 459, 2), row: expect.closeTo((100 * 2 * Math.PI * 16) / 30_000, 6) } });
  });

  it('teownik i skręcanie ze zginaniem nie mają z czym się porównać', () => {
    expect(zmierz((p) => { p.przekroj = { ksztalt: 'teowy', bw: 300, h: 500, bf: 900, hf: 120, polka: 'gora' }; })).toMatchObject({ stan: 'brak', powod: 'ksztalt' });
    expect(zmierz((p) => { p.obciazenia.push({ id: 'T', nazwa: 'T', dzialanie: 'A', rodzaj: 'skrecajacy', x: 3, T: 120 }); })).toMatchObject({ stan: 'brak', powod: 'zlozone' });
  });
});
