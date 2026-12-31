import { elementStaliPreta, skrotPretaStalowego, ustawStalPreta, wynikPretaStalowego, zeStala } from '@strzemie/edycja/belka-stalowa';
import { nazwaPoRoli, pret, usun, ustawProfil } from '@strzemie/edycja/uklad';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import type { Uklad } from '@strzemie/uklady';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ekranTeraz, otworzNaEkranie } from '../src/agent/ekran.ts';
import { czytajDroge } from '../src/droga/czytaj.ts';
import { zakladkiKonstrukcji } from '../src/powloka/widoki.ts';
import { dokumentyStali } from '../src/stal/Droga.tsx';
import { otworzStalRamy } from '../src/stal/otworz.ts';
import { krokiUkladu, otworzUklad, pretStalowyNaEkranie, useUklad, zamknijElement, zamknijUklad, zmienUklad } from '../src/stan/uklad.ts';
import { useWidok } from '../src/stan/widok.ts';

function stalowa(): Uklad {
  const u = zbudujZaczatek('rama');

  return ustawProfil(u, new Set(u.prety.map((p) => p.id)), 'HEB 240');
}

const RAMA = stalowa();

const KRATOWNICA = zbudujZaczatek('kratownica');

const elementPreta = (u: Uklad, id: string) => elementStaliPreta(u, id) ?? expect.fail(`pręt ${id} nie jest ze stali`);

const pierwszeTrzy = (nazwa: string, u: Uklad) => u.prety.slice(0, 3).map((p) => [`${nazwa}, ${nazwaPoRoli(u, p)}`, u, p.id] as const);

const PRETY = [...pierwszeTrzy('rama', RAMA), ...pierwszeTrzy('kratownica', KRATOWNICA)];

const naEkranie = (): string | null => pretStalowyNaEkranie(useUklad.getState());

beforeEach(() => {
  zamknijUklad();
  useWidok.setState({ strona: 'belka', widok: 'wykresy', sprawdzenie: null });
});

afterEach(() => {
  zamknijUklad();
  vi.unstubAllGlobals();
});

describe('pręt stalowy ramy na ekranie', () => {
  it.each(PRETY)('%s otwiera obliczenia na tym warunku, który decyduje, a „Wróć” oddaje poprzedni widok', (_, u, id) => {
    otworzUklad(u);
    otworzStalRamy(id);
    const sprawdzenia = skrotPretaStalowego(u, elementPreta(u, id).id)?.sprawdzenia.filter((s) => s.grupa !== 'konstrukcja') ?? [];
    const najwiecej = Math.max(...sprawdzenia.map((s) => s.wytezenie));
    const { widok, sprawdzenie } = useWidok.getState();

    expect({ naEkranie: naEkranie(), widok, zakladki: zakladkiKonstrukcji() }).toEqual({ naEkranie: id, widok: 'obliczenia', zakladki: ['obliczenia'] });
    expect(sprawdzenia.find((s) => s.id === sprawdzenie)?.wytezenie).toBe(najwiecej);

    zamknijElement();
    expect({ naEkranie: naEkranie(), widok: useWidok.getState().widok }).toEqual({ naEkranie: null, widok: 'wykresy' });
  });

  it.each(PRETY)('%s: każda liczba schodzi do danych, a każdy wiersz ma polską nazwę', (_, u, id) => {
    const element = elementPreta(u, id);
    const w = wynikPretaStalowego(u, element.id);

    if (!w.ok) throw new Error('Tego pręta nie da się policzyć.');
    const dokumenty = dokumentyStali(zeStala(u, element).u, w);
    const [zle, bezZrodel]: [string[], string[]] = [[], []];
    let wierszy = 0;

    for (const { id: dzial, kroki } of w.kroki) {
      for (const [krok, { symbol }] of kroki.entries()) {
        const { wiersze = [] } = czytajDroge(kroki, { krok, wglab: [] }, dokumenty) ?? {};
        wierszy += wiersze.length;

        if (wiersze.length === 0) bezZrodel.push(`${dzial}: ${symbol}`);

        for (const [nr, wiersz] of wiersze.entries()) {
          const nizej = wiersz.dalej ? czytajDroge(kroki, { krok, wglab: [nr] }, dokumenty)?.wiersze ?? [] : [];

          if (wiersz.dalej && nizej.length === 0) bezZrodel.push(`${dzial}: ${symbol}, ${wiersz.nazwa}`);
          zle.push(...[wiersz, ...nizej].flatMap((q) => (q.symbol === null && /undefined|NaN|[a-z]\.[a-z\d]/u.test(`${q.nazwa} ${q.wartosc}`) ? [`${q.nazwa}: ${q.wartosc}`] : [])));
        }
      }
    }

    expect({ zle: [...new Set(zle)], bezZrodel }).toEqual({ zle: [], bezZrodel: [] });
    expect(wierszy).toBeGreaterThan(20);
  });

  it('zmiana w panelu trafia do dokumentu ramy i cofa się jednym krokiem', () => {
    otworzUklad(RAMA);
    const [p] = RAMA.prety;

    if (!p) throw new Error('Rama nie ma prętów.');
    otworzStalRamy(p.id);
    zmienUklad((u) => ustawStalPreta(u, elementPreta(u, p.id).prety, { gatunek: 'S355' }));

    expect({ gatunek: elementPreta(useUklad.getState().uklad ?? RAMA, p.id).gatunek, naEkranie: naEkranie() }).toEqual({ gatunek: 'S355', naEkranie: p.id });

    krokiUkladu.cofnij();
    expect({ gatunek: elementPreta(useUklad.getState().uklad ?? RAMA, p.id).gatunek, naEkranie: naEkranie() }).toEqual({ gatunek: 'S235', naEkranie: p.id });
  });

  it('pręt, którego nie ma już w ramie, zamyka się sam i oddaje widok', () => {
    otworzUklad(KRATOWNICA);
    const [p] = KRATOWNICA.prety;

    if (!p) throw new Error('Kratownica nie ma prętów.');
    otworzStalRamy(p.id);
    zmienUklad((u) => usun(u, new Set([p.id])));

    expect({ naEkranie: naEkranie(), stal: useUklad.getState().stal, widok: useWidok.getState().widok }).toEqual({ naEkranie: null, stal: null, widok: 'wykresy' });
  });

  it('agent otwiera pręt nazwą z ekranu i tą samą nazwą go widzi', async () => {
    vi.stubGlobal('document', { visibilityState: 'visible' });
    otworzUklad(RAMA);
    const rygiel = RAMA.prety.find((p) => nazwaPoRoli(RAMA, p).startsWith('Rygiel')) ?? expect.fail('rama nie ma rygla');

    expect(await otworzNaEkranie(nazwaPoRoli(RAMA, rygiel))).toBe(true);
    expect(naEkranie()).toBe(rygiel.id);
    expect(ekranTeraz().otwartyElement).toEqual({ id: rygiel.id, nr: 0, nazwa: nazwaPoRoli(RAMA, pret(RAMA, rygiel.id)) });
  });
});
