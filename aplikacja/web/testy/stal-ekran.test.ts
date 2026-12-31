import { createElement, Fragment, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { belkaStalowaNaStart, elementStalowy, ID_BELKI_STALOWEJ, najlzejszyProfil, przesunStezenie, rozstawStezeniaRowno, stropBelki, ustawKtoTrzyma, ustawProfilBelki, ustawRozpietoscBelki, ustawRozstawBelek, wynikBelkiStalowej, wynikPretaStalowego, zmienElementStalowy } from '@strzemie/edycja/belka-stalowa';
import type { BelkaStalowaUkladu, Uklad } from '@strzemie/uklady';
import { kadrCalosci } from '../src/kamera/prawo.ts';
import { kameraKadru } from '../src/kamera/rownolegla.ts';
import { katyKamery, KIERUNKI_KAMERY, rzut } from '../src/kamera/rzut.ts';
import { Dane, Odpowiedz } from '../src/stal/Kolumna.tsx';
import { ogladanaBelka } from '../src/stal/kadr.ts';
import { ksztaltBelki, POWIEKSZENIE_UGIECIA, przekrojW, wierzchPasa, wPrzekroju, type KsztaltBelki } from '../src/stal/ksztalt.ts';
import NormaStali from '../src/stal/Norma.tsx';
import { Obliczenia } from '../src/stal/Obliczenia.tsx';
import { obrazBelki } from '../src/stal/obraz.ts';
import { coWidac, odpowiedzStali } from '../src/stal/slowa.ts';
import WidokStali from '../src/stal/Widok.tsx';
import { jestSamaBelkaStalowa, useUklad } from '../src/stan/uklad.ts';
import { DostawcaDymkow } from '../src/ui/index.tsx';

const START = belkaStalowaNaStart();

const Z_BELKA = ustawKtoTrzyma(START, 'belki');

const PRZYPADKI = {
  nic: START, 'belka w środku': Z_BELKA, 'belka w ćwiartce': przesunStezenie(Z_BELKA, 0, 0.25), 'trzy belki': rozstawStezeniaRowno(Z_BELKA, 3), płyta: ustawKtoTrzyma(START, 'plyta'),
} as const satisfies Record<string, Uklad>;

function policz(u: Uklad): BelkaStalowaUkladu {
  const w = wynikBelkiStalowej(u);

  if (!w.ok) throw new Error(w.uwagi[0]!.tresc);

  return w;
}

const ksztalt = (u: Uklad): KsztaltBelki => ksztaltBelki(policz(u));

const pasWBok = (k: KsztaltBelki, x: number): number => wPrzekroju(przekrojW(k, x), 0, k.h / 2).z;

const najdalej = (k: KsztaltBelki): number => Math.max(...k.przekroje.map((p) => Math.abs(wPrzekroju(p, 0, k.h / 2).z)));

describe('kształt belki stalowej na rysunku', () => {
  it('im lepiej trzymany pas, tym mniej ucieka, a pod płytą nie rusza się wcale', () => {
    const wBok = [PRZYPADKI.nic, PRZYPADKI['belka w ćwiartce'], PRZYPADKI['belka w środku'], PRZYPADKI.płyta].map((u) => najdalej(ksztalt(u)));

    expect(wBok).toEqual(wBok.toSorted((a, b) => b - a));
    expect(new Set(wBok).size).toBe(4);
    expect(wBok[3]).toBe(0);
  });

  it('w miejscu, które trzyma belka poprzeczna, i na podporach pas stoi', () => {
    for (const u of [PRZYPADKI['belka w środku'], PRZYPADKI['belka w ćwiartce'], PRZYPADKI['trzy belki']]) {
      const k = ksztalt(u);
      const { ktoTrzyma } = policz(u).belka;

      for (const x of [0, k.L, ...(ktoTrzyma.rodzaj === 'belki' ? ktoTrzyma.gdzieM : [])]) expect(pasWBok(k, x)).toBeCloseTo(0, 6);
    }
  });

  it('większe obciążenie zawsze wygląda na większe wychylenie, aż do ucieczki', () => {
    const strop = stropBelki(START)!;
    const wBok = [0.5, 0.8, 1.1, 1.4, 1.7, 2.5].map((a) => najdalej(ksztalt(ustawRozstawBelek(START, strop, a))));

    expect(wBok).toEqual(wBok.toSorted((a, b) => a - b));
    expect(new Set(wBok).size).toBe(wBok.length);
    expect(ksztalt(START).pas).toMatchObject({ rodzaj: 'ucieka' });
  });

  it('ugięcie na rysunku to ugięcie z rachunku razy stałe powiększenie', () => {
    for (const u of Object.values(PRZYPADKI)) expect(przekrojW(ksztalt(u), 3).wDol).toBeCloseTo((POWIEKSZENIE_UGIECIA * policz(u).wynik.ugiecieMm) / 1000, 9);
  });

  it('strop leży na pasie i nigdzie w niego nie wchodzi', () => {
    const k = ksztalt(START);

    for (const p of k.przekroje) for (const bok of [-1, 1]) expect(wPrzekroju(p, (bok * k.b) / 2, k.h / 2).y).toBeLessThanOrEqual(wierzchPasa(k, p) + 1e-9);
  });

  it('gdy belka ucieka, program mówi, że dalej to już pokaz', () => {
    expect(coWidac(ksztalt(START), 17)).toContain('pokaz');

    for (const u of [PRZYPADKI['belka w środku'], PRZYPADKI.płyta]) expect(coWidac(ksztalt(u), 17)).not.toContain('pokaz');
  });
});

describe('belka stalowa mieści się w oknie laptopa', () => {
  const OKNA = { '1440×900': { szer: 1440, wys: 852 }, '1366×690': { szer: 1366, wys: 642 }, '1280×640': { szer: 1280, wys: 592 } } as const;
  const BELKI = { ...PRZYPADKI, długa: ustawRozpietoscBelki(ustawProfilBelki(START, 'IPE 600'), 14), 'gęsty rozstaw': ustawRozstawBelek(START, stropBelki(START)!, 0.6) };

  it.each(Object.keys(OKNA) as (keyof typeof OKNA)[])('%s: cała belka ze stropem i wymiarami jest obok paska i nad legendą', (okno) => {
    const miejsce = { ...OKNA[okno], lewo: 320, prawo: 0, dol: 52 };

    for (const u of Object.values(BELKI)) {
      for (const strona of Object.values(KIERUNKI_KAMERY)) {
        const rzecz = ogladanaBelka(obrazBelki(u, policz(u), true));
        const katy = katyKamery(strona);
        const E = rzut(kameraKadru(katy, kadrCalosci(rzecz, miejsce, katy, rzecz.podpisy!(miejsce, katy))));

        for (const [x, y] of rzecz.punkty.map(E)) {
          expect(x).toBeGreaterThanOrEqual(miejsce.lewo);
          expect(x).toBeLessThanOrEqual(miejsce.szer);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(miejsce.wys - miejsce.dol);
        }
      }
    }
  });
});

const html = (e: ReactElement): string => renderToStaticMarkup(createElement(DostawcaDymkow, null, e)).replaceAll(/<[^>]+>/g, ' ').replaceAll(/[\s\u202f]+/g, ' ');

const pasek = (u: Uklad): string => {
  const co = { u, w: wynikBelkiStalowej(u) };

  return html(createElement(Fragment, null, createElement(Odpowiedz, co), createElement(Dane, co)));
};

describe('pasek belki stalowej', () => {
  it('zaczyna od odpowiedzi i pytania, a obok profilu stoi lżejszy albo mocniejszy do wzięcia', () => {
    const tekst = pasek(START);

    expect(tekst).toMatch(/IPE 300 nie wytrzyma, ucieknie w bok.*Kto trzyma górny pas\?.*Nic.*Belki.*Płyta.*Weź IPE 360.*57 zamiast 42 kg\/m.*Rozpiętość.*6,00 m co 2,50 m.*Strop.*4,05 kN\/m².*Użytkowe.*3,00 kN\/m².*Profil.*IPE 300.*Stal.*S235/);
    expect(pasek(PRZYPADKI.płyta)).toMatch(/IPE 300 wytrzyma, zapas .*Lżejszy profil nie wystarczy/);
    expect(pasek(PRZYPADKI['trzy belki'])).toContain('Ile belek');
  });

  it('proponowany profil naprawdę wystarcza, a po jego wzięciu nie ma już czego proponować', () => {
    for (const u of Object.values(PRZYPADKI)) {
      const { nazwa } = najlzejszyProfil(policz(u)).wybrany!.przekroj;
      const wziety = ustawProfilBelki(u, nazwa);

      expect(policz(wziety).sprawdzenia.filter((s) => s.status === 'przekroczone')).toEqual([]);
      expect(pasek(wziety)).toContain('Lżejszy profil nie wystarczy');
    }
  });

  it('obliczenia mają rozdział dla każdego warunku, a zakładka Norma wartości, z którymi liczy silnik', () => {
    const b = policz(START);
    const tekst = html(createElement(Obliczenia, { b }));

    for (const { nazwa } of b.kroki) expect(tekst).toContain(nazwa);
    expect(b.sprawdzenia.filter((s) => s.status !== 'nieDotyczy' && !b.kroki.some((g) => g.id === s.id))).toEqual([]);

    Object.assign(useUklad.getInitialState(), { uklad: zmienElementStalowy(START, { metoda: 'ogolna' }) });
    expect(html(createElement(NormaStali))).toMatch(/Metoda.*Ogólna.*Strop leży na.*Górny pas.*Dokładnie.*kNm.*W uproszczeniu.*48,1 kNm.*Ugięcie do L \//);
    expect(tekst).toMatch(/Zwichrzenie metodą uproszczoną 48,1 kNm/);
    expect(html(createElement(Obliczenia, { b: policz(PRZYPADKI.płyta) }))).not.toContain('uproszczoną');
    expect(html(createElement(WidokStali))).toContain('Strop');
  });

  it('niepoliczona belka ma zdanie i dalej da się ją poprawić', () => {
    const niesiona = { ...START, obciazenia: [], przypadki: START.przypadki.map((p) => ({ ...p, ciezarWlasny: false })) };

    expect(wynikBelkiStalowej(niesiona).ok).toBe(false);
    expect(pasek(niesiona)).toMatch(/Kto trzyma górny pas\?.*Profil/);
    expect(elementStalowy(niesiona).id).toBe(ID_BELKI_STALOWEJ);
  });

  it('belka ściskana z pliku otwiera się jako konstrukcja i ma zdanie o tym, co ją niszczy', () => {
    const sciskana: Uklad = { ...PRZYPADKI.płyta, obciazenia: [...START.obciazenia, { id: 'n', przypadek: START.obciazenia.at(-1)!.przypadek, rodzaj: 'silaWezla', wezel: 'B', P: -3000, pochylenie: 90 }] };
    const w = wynikPretaStalowego(sciskana, ID_BELKI_STALOWEJ);

    expect([START, sciskana].map((u) => jestSamaBelkaStalowa(u))).toEqual([true, false]);
    expect(w.ok && odpowiedzStali(w).zdanie).toBe('IPE 300 nie wytrzyma, wyboczy się');
    expect(w.ok && w.sprawdzenia.find((s) => s.id === 'stal-sila')?.wartosc).toBeCloseTo(4500, 6);
  });
});
