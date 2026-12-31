import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analizuj, krokiStopy, sladObliczen, wymiarujZginanie } from '@strzemie/silnik';
import { krokiSlupaUkladu, policzSlupUkladu } from '@strzemie/uklady';
import { rozdzialWarunku } from '@strzemie/edycja/kroki-warunku';
import { rygielRamy } from '@strzemie/edycja/rygiel';
import { zSlupem } from '@strzemie/edycja/slup';
import { modelStopy, zeStopaRamy } from '@strzemie/edycja/stopa';
import { uporzadkuj } from '@strzemie/edycja/uklad';
import { DZIAL_WYMIAROWANIA, miejscaZbrojeniaRygla } from '@strzemie/edycja/wymiarowanie-rygla';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { liczbyZmiany, ocen, ulozRozmowe, wlasciwyNr, zadajPytania, type OdpowiedzStudenta, type Pytanie } from '@strzemie/obrona';
import { losowaRama } from '../../../pakiety/uklady/testy/losowa-rama.ts';
import { RysunekFigury } from '../src/obrona/Figura.tsx';
import { figury, MARGINES_FIGURY, PODPIS_PX, rozlozFigury, type Figura } from '../src/obrona/figury.ts';
import { dalej, doPowtorki, kolejna, NIEZACZETA, odpowiedz, udzielona, wrocDo, zadane, type Rozmowa } from '../src/obrona/rozmowa.ts';

const RAMA = zbudujZaczatek('projekt');

const RAMY = [RAMA, ...[1, 2, 5, 8].map((ziarno) => uporzadkuj(losowaRama(ziarno, {})))];

const PYTANIA = zadajPytania(RAMA);

const dobra = ({ odpowiedz: o }: Pytanie): OdpowiedzStudenta => (o.rodzaj === 'liczba' ? { rodzaj: 'liczba', wartosc: o.wlasciwa.wartosc } : { rodzaj: 'wybor', nr: wlasciwyNr(o) });

const NIE_WIEM = { rodzaj: 'nieWiem' } as const satisfies OdpowiedzStudenta;

function odpowiedzNaWszystko(poczatek: Rozmowa, co: (p: Pytanie, nr: number) => OdpowiedzStudenta): Rozmowa {
  const lista = zadane(poczatek, PYTANIA);

  return lista.reduce((r, p, nr) => dalej(odpowiedz(r, p, co(p, nr)), lista.length), poczatek);
}

describe('rozmowa', () => {
  const start = kolejna(NIEZACZETA, PYTANIA);
  const lista = zadane(start, PYTANIA);

  it('kończy się listą pytań, na które nie było dobrej odpowiedzi, i niczym więcej', () => {
    const koniec = odpowiedzNaWszystko(start, (p, nr) => (nr === 1 || nr === 4 ? NIE_WIEM : dobra(p)));

    expect(koniec.nr).toBe(lista.length);
    expect(doPowtorki(koniec, PYTANIA).map((q) => q.nr)).toEqual([1, 4]);
  });

  it('powrót do pytania czyści tylko tę odpowiedź, a po niej wraca się na listę', () => {
    const koniec = odpowiedzNaWszystko(start, (p, nr) => (nr === 4 ? NIE_WIEM : dobra(p)));
    const p = lista[4]!;
    const zPowrotem = wrocDo(koniec, p, 4);

    expect(udzielona(zPowrotem, p)).toBeNull();
    expect(udzielona(zPowrotem, lista[3]!)).not.toBeNull();
    const poprawione = dalej(odpowiedz(zPowrotem, p, dobra(p)), lista.length);

    expect(poprawione.nr).toBe(lista.length);
    expect(doPowtorki(poprawione, PYTANIA)).toEqual([]);
  });

  it('po zmianie ramy odpowiedź na pytanie z inną liczbą przestaje się liczyć', () => {
    const koniec = odpowiedzNaWszystko(start, dobra);
    const inne = zadajPytania(zbudujZaczatek('projekt', { lewa: 6, prawa: 6, wysokosc: 3, stale: 24, uzytkowe: 15, snieg: 4.8, wiatr: 3.5 }));

    expect(doPowtorki(koniec, PYTANIA)).toEqual([]);
    expect(doPowtorki(koniec, inne).length).toBeGreaterThan(0);
  });

  it('jeszcze raz zaczyna od pierwszego pytania, bez starych odpowiedzi, z innymi pytaniami', () => {
    const druga = kolejna(odpowiedzNaWszystko(start, dobra), PYTANIA);

    expect([druga.nr, druga.odpowiedzi.size]).toEqual([0, 0]);
    expect(zadane(druga, PYTANIA)).toEqual(ulozRozmowe(PYTANIA, [lista.map((p) => p.id)]));
  });
});

const ZE_ZMIANA = RAMY.flatMap((u, nr) => zadajPytania(u).flatMap((p) => (p.zmiana && p.zmiana.widok !== 'rama' ? [{ nazwa: `${p.id}, rama ${nr}`, p, zmiana: p.zmiana, widok: p.zmiana.widok }] : [])));

const OKNA = [{ szer: 385, wys: 590 }, { szer: 420, wys: 640 }] as const;

const ODSTEP = 16;

const zajmuje = (f: Figura, skala: number) => ({ szer: MARGINES_FIGURY.lewo + f.szer * skala + MARGINES_FIGURY.brzeg, wys: MARGINES_FIGURY.brzeg + f.wys * skala + MARGINES_FIGURY.dol + PODPIS_PX });

describe('rysunek przed i po', () => {
  it.each(ZE_ZMIANA)('$nazwa: zmianę widać, liczb jest tyle co rysunków i wszystko mieści się w oknie laptopa', ({ p, zmiana, widok }) => {
    const [przed, ...po] = figury(widok, [zmiana.przed, ...zmiana.warianty.map((q) => q.u)], p.krok.miejsce.idElementu);

    expect(po).toHaveLength(zmiana.warianty.length);
    expect(liczbyZmiany(p)).toHaveLength(1 + po.length);
    expect(po.filter((f) => JSON.stringify(f) === JSON.stringify(przed)).length).toBeLessThanOrEqual(zmiana.warianty.filter((q) => q.nazwa.tekst.startsWith('beton')).length);

    for (const okno of OKNA) {
      const { kolumny, wiersze, skala } = rozlozFigury([przed!, ...po], okno, ODSTEP);
      const pola = [przed!, ...po].map((f) => zajmuje(f, skala));

      expect(skala).toBeGreaterThan(0);
      expect(Math.max(...pola.map((q) => q.szer)) * kolumny + ODSTEP * (kolumny - 1)).toBeLessThanOrEqual(okno.szer + 1e-6);
      expect(Math.max(...pola.map((q) => q.wys)) * wiersze + ODSTEP * (wiersze - 1)).toBeLessThanOrEqual(okno.wys + 1e-6);
    }

    expect([przed!, ...po].map((f) => renderToStaticMarkup(createElement(RysunekFigury, { f, skala: 0.2, opis: 'x' }))).join('')).not.toMatch(/NaN|undefined|Infinity/);
  });

  it('cieńsze pręty: kropek jest tyle, ile prętów w pytaniu', () => {
    const { p, zmiana, widok } = ZE_ZMIANA.find((q) => q.p.id === 'rygiel-rysa')!;
    const [przed, po] = figury(widok, [zmiana.przed, ...zmiana.warianty.map((q) => q.u)], p.krok.miejsce.idElementu);

    expect([przed!.kropki.length, po!.kropki.length]).toEqual([4 + 4, 6 + 4]);
  });
});

type Krok = NonNullable<Pytanie['krok']['krok']>;

const zKrokow = (kroki: readonly Krok[]) => kroki.map((k) => k.wynik);

function liczbyWDziale(u: typeof RAMA, { element, idElementu: id }: Pytanie['krok']['miejsce'], dzial: string): readonly number[] {
  if (element === 'rygiel') {
    const r = rygielRamy(u, id);
    const w = analizuj(r.poczatek, undefined, r.sily(r.poczatek)!);

    const zginanie = dzial === DZIAL_WYMIAROWANIA ? (miejscaZbrojeniaRygla(u, id) ?? []) : [];

    return w.ok ? [...zKrokow(sladObliczen(w, dzial)), ...zginanie.flatMap((m) => zKrokow(wymiarujZginanie(w.model, w.analiza, m.strona, m, m.sily)?.kroki ?? [])), ...w.analiza.sprawdzenia.flatMap((s) => (s.id === dzial ? [s.wartosc, s.granica] : []))] : [];
  }

  const zE = element === 'slup' ? zSlupem(u, id) : null;
  const s = zE ? policzSlupUkladu(zE.u, zE.e.id) : modelStopy(id).policzona(zeStopaRamy(u, id));

  if (!s.ok) return [];
  const rozdzialy = 'rama' in s ? krokiSlupaUkladu(s) : krokiStopy(s.dane, s.wynik);
  const rozdzial = element === 'stopa' ? rozdzialWarunku(dzial) : dzial;

  return [...rozdzialy.flatMap((r) => (r.id === rozdzial ? zKrokow(r.czesci.flatMap((c) => c.kroki)) : [])), ...s.wynik.sprawdzenia.flatMap((q) => (q.id === dzial ? [q.wartosc, q.granica] : []))];
}

const liczbaSprzedZmiany = ({ odpowiedz: o, zmiana, krok }: Pytanie): number | null => (zmiana === null ? krok.wartosc : o.rodzaj === 'zmiana' ? o.przed.wartosc : null);

describe('„Pokaż w obliczeniach”', () => {
  it.each(RAMY.map((u, nr) => ({ nr, u })))('rama $nr: w otwartym dziale stoi ta sama liczba, a gdzie jej nie ma, tam nie ma przycisku', ({ u }) => {
    const pytania = zadajPytania(u).map((p) => ({ p, miejsce: ocen(p, NIE_WIEM).miejsce })).filter((q) => q.miejsce.wObliczeniach !== null);

    expect(pytania.length).toBeGreaterThan(8);

    for (const { p, miejsce } of pytania) {
      const liczba = liczbaSprzedZmiany(p);
      const liczby = liczbyWDziale(u, miejsce, miejsce.wObliczeniach!);

      expect(liczby.length, p.id).toBeGreaterThan(0);

      if (liczba !== null) expect(Math.min(...liczby.map((v) => Math.abs(v - liczba))), `${p.id}: ${liczba}`).toBeLessThan(1e-6 * Math.max(1, Math.abs(liczba)));
    }
  });
});
