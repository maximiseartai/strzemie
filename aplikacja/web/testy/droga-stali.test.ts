import { beforeEach, describe, expect, it } from 'vitest';
import { belkaStalowaNaStart, ustawKtoTrzyma, ustawRozpietoscBelki, wynikBelkiStalowej, zmienElementStalowy } from '@strzemie/edycja/belka-stalowa';
import type { Uklad } from '@strzemie/uklady';
import { czytajDroge, type CzytanaDroga } from '../src/droga/czytaj.ts';
import { otworzDroge, useDroga } from '../src/droga/stan.ts';
import { dokumentyStali, otworzPoleStali } from '../src/stal/Droga.tsx';
import { odNowa, stanStali } from '../src/stal/stan.ts';
import { useWidok } from '../src/stan/widok.ts';

const START = belkaStalowaNaStart();

const Z_BELKAMI = zmienElementStalowy(ustawKtoTrzyma(ustawRozpietoscBelki(START, 8), 'belki'), { metoda: 'ogolna', obciazenieNa: 'os', oparcie: 150, ugiecieGraniczne: 300 });

function ekran(u: Uklad) {
  const w = wynikBelkiStalowej(u);

  if (!w.ok) throw new Error('Tej belki nie da się policzyć.');

  return { kroki: w.kroki, dokumenty: dokumentyStali(u, w) };
}

function zejdz(e: ReturnType<typeof ekran>, dzial: string, symbol: string, ...nazwy: readonly string[]): CzytanaDroga {
  const kroki = e.kroki.find((g) => g.id === dzial)?.kroki ?? [];
  const krok = kroki.findIndex((k) => k.symbol === symbol);
  const wglab: number[] = [];

  const czytana = (): CzytanaDroga => {
    const d = czytajDroge(kroki, { krok, wglab }, e.dokumenty);

    if (!d) throw new Error(`Krok ${symbol} nie ma drogi.`);

    return d;
  };

  for (const nazwa of nazwy) {
    const { wiersze } = czytana();
    const nr = wiersze.findIndex((w) => w.nazwa === nazwa || w.symbol === nazwa);

    if (nr < 0) throw new Error(`Nie ma wiersza „${nazwa}”. Są: ${wiersze.map((w) => w.symbol ?? w.nazwa).join('; ')}.`);
    wglab.push(nr);
  }

  return czytana();
}

const zapisane = ({ wiersze }: CzytanaDroga): string[] => wiersze.map((w) => `${w.symbol ?? w.nazwa}: ${w.wartosc.replaceAll('\u202f', ' ')}`);

type Wiersz = CzytanaDroga['wiersze'][number];

function wszystkieWiersze(e: ReturnType<typeof ekran>): readonly Wiersz[] {
  const znalezione = new Map<string, Wiersz>();

  const wejdz = (kroki: Parameters<typeof czytajDroge>[0], krok: number, wglab: readonly number[]): void => {
    const { wiersze = [] } = czytajDroge(kroki, { krok, wglab }, e.dokumenty) ?? {};

    for (const [nr, w] of wiersze.entries()) {
      const klucz = `${w.symbol ?? w.nazwa}/${w.wartosc}/${w.pole ?? ''}`;

      if (znalezione.has(klucz)) continue;
      znalezione.set(klucz, w);

      if (w.dalej) wejdz(kroki, krok, [...wglab, nr]);
    }
  };

  for (const { kroki } of e.kroki) for (const nr of kroki.keys()) wejdz(kroki, nr, []);

  return [...znalezione.values()];
}

describe('droga liczb belki stalowej na ekranie', () => {
  beforeEach(odNowa);

  it('od nośności na zwichrzenie schodzi do profilu, rozpiętości i tego, kto trzyma pas', () => {
    const e = ekran(START);

    expect(zapisane(zejdz(e, 'stal-zwichrzenie', 'M_{b,Rd}')).map((w) => w.split(':')[0])).toEqual([String.raw`\chi_{LT,mod}`, 'M_{c,Rd}', 'PN-EN 1993-1-1']);
    expect(zapisane(zejdz(e, 'stal-zwichrzenie', 'M_{b,Rd}', String.raw`\chi_{LT,mod}`, String.raw`\chi_{LT}`, String.raw`\bar\lambda_{LT}`, 'M_{cr}'))).toEqual(['Wysokość obciążenia nad osią belki: 150 mm', 'Profil: IPE 300', 'Rozpiętość: 6 m', 'Co trzyma górny pas: nic']);
  });

  it('od momentu schodzi do grubości jastrychu', () => {
    const e = ekran(START);

    expect(zapisane(zejdz(e, 'stal-zginanie', 'M_{Ed}', 'q_{Ed}', 'g_k'))).toEqual(['Warstwy stropu: 4,05 kN/m²', 'Rozstaw belek: 2,5 m', 'Profil: IPE 300', 'Materiał belki, ciężar objętościowy: 78,5 kN/m³']);
    expect(zapisane(zejdz(e, 'stal-zginanie', 'M_{Ed}', 'q_{Ed}', 'g_k', 'Warstwy stropu', 'Warstwa „Jastrych”'))).toEqual(['Warstwa „Jastrych”, grubość: 50 mm', 'Warstwa „Jastrych”, ciężar objętościowy: 21 kN/m³']);
    expect(zapisane(zejdz(e, 'stal-zginanie', 'M_{Ed}', 'q_{Ed}', 'q_k', 'Obciążenie użytkowe stropu'))).toEqual(['Obciążenie użytkowe: 3 kN/m²', 'Sposób użytkowania: Biuro']);
  });

  it('każdy wiersz ma polską nazwę, a każda dana, którą da się zmienić na tym ekranie, otwiera swoje pole', () => {
    const wiersze = [START, Z_BELKAMI].flatMap((u) => wszystkieWiersze(ekran(u)));

    expect(wiersze.length).toBeGreaterThan(80);
    expect(wiersze.filter((w) => w.symbol === null && /undefined|NaN|[a-z]\.[a-z]/u.test(`${w.nazwa}${w.wartosc}`))).toEqual([]);

    const pola = [...new Set(wiersze.flatMap((w) => (w.pole === null ? [] : [w.pole.replaceAll(/\d+/gu, 'n')])))].toSorted();

    expect(pola).toEqual([
      'elementy.n.gatunek', 'elementy.n.metoda', 'elementy.n.obciazenieNa', 'elementy.n.oparcie', 'elementy.n.ugiecieGraniczne', 'obciazenia.n.zeStropu.strop.q', 'obciazenia.n.zeStropu.strop.rozklad.szerokosc', 'obciazenia.n.zeStropu.strop.uzytkowanie',
      'obciazenia.n.zeStropu.strop.warstwy.n.ciezar', 'obciazenia.n.zeStropu.strop.warstwy.n.grubosc', 'przekroje.n.A', 'przekroje.n.nazwa', 'wezly.n.x',
    ]);
  });

  it('kliknięta dana otwiera grupę po lewej albo zakładkę Norma i zamyka drogę', () => {
    otworzDroge('stal-zginanie', 0);
    otworzPoleStali('obciazenia.1.zeStropu.strop.warstwy.0.grubosc')?.();
    expect({ grupa: stanStali().otwarte, droga: useDroga.getState().otwarta }).toEqual({ grupa: 'strop', droga: null });

    otworzPoleStali('elementy.0.ugiecieGraniczne')?.();
    expect(useWidok.getState().panel).toBe('norma');
    expect(otworzPoleStali('materialy.0.ciezar')).toBeNull();
  });
});
