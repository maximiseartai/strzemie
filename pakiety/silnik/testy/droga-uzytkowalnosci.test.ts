import { describe, expect, it } from 'vitest';
import { analizuj, droga, Liczba, sladObliczen, zrodlaKroku, type Krok, type Projekt } from '../src/index.ts';
import { g, losowaBelka, NAD_PODPORA, q, rownomiernie } from './droga-belki.ts';
import { przegubowe } from './pomoc.ts';
import { policzTex } from './policz-tex.ts';
import { sprawdzDroge, wszystkieZDrogi, type Obraz } from './sprawdz-droge.ts';

const zeZrodlami = (kroki: readonly Krok[]): readonly Krok[] => kroki.filter((k) => zrodlaKroku(k) !== null);

function slad(projekt: Projekt, warunek: string): readonly Krok[] {
  const wynik = analizuj(projekt);

  if (!wynik.ok) throw new Error('Tej belki nie da się policzyć.');

  return sladObliczen(wynik, warunek);
}

const nazwa = ({ pochodzenie }: Liczba): string => (pochodzenie.rodzaj === 'krok' ? pochodzenie.krok.symbol : 'nazwa' in pochodzenie ? pochodzenie.nazwa : '');

const obrazWarunku = (warunek: string) => (projekt: Projekt): Obraz | null => {
  const wynik = analizuj(projekt);

  if (!wynik.ok) return null;
  const kroki = zeZrodlami(sladObliczen(wynik, warunek));
  const liczby = wszystkieZDrogi(kroki.map(Liczba.zKroku));
  const { dlugosc } = projekt.belka;
  const gdzie = [...liczby.values()].flatMap((l) => (nazwa(l).startsWith('Przekrój') ? [(l.wartosc / dlugosc).toFixed(4)] : []));

  return { liczby, miejsce: JSON.stringify([gdzie, kroki.map((k) => `${k.symbol}${k.wzor}`), [...liczby.values()].map((l) => nazwa(l).replace(/ w x = .*$/u, '')).toSorted()]) };
};

const OPISOWE: ReadonlySet<string> = new Set(['I_I', 'I_{I}', 'I_{II}', 'x_{I}', 'x_{II}', 'f', String.raw`\kappa_y`, String.raw`\kappa_z`]);

const PRZYPADKI = [
  ['ugięcie w przęśle', losowaBelka(17), 'sgu-ugiecie-1'], ['naprężenie w stali', losowaBelka(29), 'sgu-stal'], ['rysa nad słupem', losowaBelka(2), 'sgu-rysa'], ['rysa nad podporą', losowaBelka(39), 'sgu-rysa'],
] as const;

describe('droga momentu do użytkowalności', () => {
  it.each(PRZYPADKI)('%s: zmienia się dokładnie to, co świeci', (_, projekt, warunek) => {
    const { par, urwane, zapomniane, naDarmo } = sprawdzDroge(projekt, obrazWarunku(warunek));

    expect({ zapomniane, naDarmo, urwane }).toEqual({ zapomniane: [], naDarmo: [], urwane: [] });
    expect(par).toBeGreaterThan(100);
  });

  it.each(PRZYPADKI)('%s: podstawienie policzone z tekstu daje wynik kroku', (_, projekt, warunek) => {
    for (const { symbol, podstawienie, wynik } of zeZrodlami(slad(projekt, warunek)).filter((k) => !OPISOWE.has(k.symbol))) expect(Math.abs(policzTex(podstawienie) - wynik), `${symbol} = ${podstawienie}`).toBeLessThan(0.02 + 0.005 * Math.abs(wynik));
  });

  it('prawie stały: 1,00 · g·l²/8 + ψ₂ · q·l²/8, a charakterystyczny: 1,00 · g·l²/8 + 1,00 · q·l²/8, EN 1990, 6.5.3', () => {
    const projekt = rownomiernie(6, przegubowe([0, 6]));
    const [Mg, Mq] = [(g * 6 ** 2) / 8, (q * 6 ** 2) / 8];
    const [prawieStaly, charakterystyczny] = ['sgu-ugiecie-1', 'sgu-stal'].map((warunek) => slad(projekt, warunek).find((k) => k.symbol === 'M'));

    expect(prawieStaly?.podstawienie).toBe(String.raw`1{,}00 \cdot 45{,}00 + 0{,}30 \cdot 36{,}00`);
    expect(prawieStaly?.wynik).toBeCloseTo(Mg + 0.3 * Mq, 6);
    expect(charakterystyczny?.podstawienie).toBe(String.raw`1{,}00 \cdot 45{,}00 + 1{,}00 \cdot 36{,}00`);
    expect(charakterystyczny?.wynik).toBeCloseTo(Mg + Mq, 6);
  });

  it('nad słupem moment do rys idzie przez lico i M_podp do obciążeń, 5.3.2.2(3)', () => {
    const kroki = slad(losowaBelka(2), 'sgu-rysa');
    const nadPodpora = kroki.find((k) => k.symbol === NAD_PODPORA);

    if (!nadPodpora) throw new Error('Rysa nie wypada nad słupem.');

    expect(droga(Liczba.zKroku(nadPodpora)).urwana).toEqual([]);
    expect(droga(Liczba.zKroku(nadPodpora)).dane.map((d) => d.sciezka.join('.'))).toEqual(expect.arrayContaining(['belka.podpory.1.szerokosc', 'obciazenia.0.q1']));
  });

  it('belka bez momentu nie mówi, że decyduje 65% pełnego utwierdzenia', () => {
    const projekt = { ...rownomiernie(6, przegubowe([0, 6])), obciazenia: [] };
    const wynik = analizuj(projekt);
    const zdania = wynik.ok ? wynik.analiza.sprawdzenia.flatMap((s) => (s.id.startsWith('sgu-') ? sladObliczen(wynik, s.id) : [])).filter((k) => k.opis.includes('65%')) : null;

    expect(zdania).toEqual([]);
  });
});
