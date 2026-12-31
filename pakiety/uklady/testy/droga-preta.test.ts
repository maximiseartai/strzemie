import { stalowe, wynikPretaStalowego } from '@strzemie/edycja/belka-stalowa';
import { skadDanePreta } from '@strzemie/edycja/droga-preta';
import { ustawProfil } from '@strzemie/edycja/uklad';
import { droga, Liczba, wymagane } from '@strzemie/silnik/wspolne';
import { describe, expect, it } from 'vitest';
import { sprawdzDroge, wszystkieZDrogi, type Obraz } from '../../silnik/testy/sprawdz-droge.ts';
import { ramaWielopietrowa, type ElementBelkaStalowa, type Uklad } from '../src/index.ts';

const NA_PIETRZE = { przesla: 1, rozpietosc: 6, pietra: 1, wysokosc: 3.5, ramy: 1, rozstaw: 5, uzytkowe: 18, wiatr: 9 } as const;

function zeStali(zmiana: Partial<Omit<ElementBelkaStalowa, 'id' | 'rodzaj' | 'prety'>>, nr: number): Uklad {
  const u = ramaWielopietrowa(NA_PIETRZE);
  const stalowa = ustawProfil(u, new Set(u.prety.map((p) => p.id)), 'HEB 200');
  const element = wymagane(stalowe(stalowa)[nr], `pręt ${nr}`);

  return { ...stalowa, elementy: [{ ...element, ...zmiana }] };
}

function obraz(u: Uklad): Obraz | null {
  const element = u.elementy?.[0];
  const w = element && wynikPretaStalowego(u, element.id);

  if (!w?.ok || w.rodzaj !== 'dowolna') return null;
  const skad = skadDanePreta(u, w);

  return { liczby: wszystkieZDrogi(w.kroki.flatMap((g) => g.kroki).map(Liczba.zKroku)), droga: (l) => droga(l, skad), miejsce: JSON.stringify(w.kroki.map((g) => [g.id, g.kroki.map((k) => `${k.symbol}${k.wzor}${k.opis.replaceAll(/\d+(?:,\d+)?/gu, '#')}`)])) };
}

const SILA_ZMIENIA_SIE_O_MILIONOWA_CZESC = ['Mnożnik krytyczny (2)', 'Mnożnik krytyczny (3)', 'Mnożnik krytyczny (6)'].map((co) => `${co} ⇐ przekroje.0.I`);

const DOLNA_GRANICA_C_YY = ['Współczynnik z załącznika A', '\\eta', '\\eta_y', 'k_{yy}'].flatMap((co) => ['0', '1'].map((nr) => `${co} ⇐ elementy.0.gornyPas.czescDlugosci.${nr}`));

const PRZYPADKI = [
  ['słup', zeStali({}, 0), SILA_ZMIENIA_SIE_O_MILIONOWA_CZESC],
  ['rygiel z belkami poprzecznymi', zeStali({ gornyPas: { trzyma: 'belki', czescDlugosci: [0.3, 0.65] }, ugiecieGraniczne: 300 }, 2), DOLNA_GRANICA_C_YY],
] as const satisfies readonly (readonly [string, Uklad, readonly string[]])[];

describe('droga liczb pręta stalowego do danych ramy', () => {
  it.each(PRZYPADKI)('%s: zmienia się dokładnie to, co świeci', (_, u, wyjatki) => {
    const { par, urwane, zapomniane, naDarmo } = sprawdzDroge<Uklad>(u, obraz, [{ sciezka: ['elementy', '0', 'gatunek'], inne: ['S275', 'S355'] }, { sciezka: ['przekroje', '0', 'nazwa'], inne: ['HEB 220'] }]);

    expect({ urwane, zapomniane, naDarmo: naDarmo.toSorted() }).toEqual({ urwane: [], zapomniane: [], naDarmo: wyjatki });
    expect(par).toBeGreaterThan(400);
  });
});
