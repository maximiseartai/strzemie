import { belkaStalowaNaStart, elementStalowy, stropBelki, ustawKtoTrzyma, ustawRozpietoscBelki, wynikBelkiStalowej, zmienElementStalowy } from '@strzemie/edycja/belka-stalowa';
import { skadDaneBelki } from '@strzemie/edycja/droga-stali';
import { ulozStrop } from '@strzemie/edycja/warstwy-rygla';
import { droga, Liczba, wymagane } from '@strzemie/silnik/wspolne';
import { describe, expect, it } from 'vitest';
import { sprawdzDroge, wszystkieZDrogi, type Obraz } from '../../silnik/testy/sprawdz-droge.ts';
import type { Uklad } from '../src/index.ts';

const START = belkaStalowaNaStart();

const zNowaWarstwaStropu = (u: Uklad): Uklad => ulozStrop({ ...u, obciazenia: [] }, wymagane(stropBelki(u) ?? undefined, 'strop nad belką'), [elementStalowy(u).prety]);

function obraz(zmieniony: Uklad): Obraz | null {
  const u = zNowaWarstwaStropu(zmieniony);
  const w = u.elementy ? wynikBelkiStalowej(u) : null;

  if (!w?.ok) return null;
  const skad = skadDaneBelki(u, w);
  const kroki = w.kroki.flatMap((g) => g.kroki);

  return { liczby: wszystkieZDrogi(kroki.map(Liczba.zKroku)), droga: (l) => droga(l, skad), miejsce: JSON.stringify(w.kroki.map((g) => [g.id, g.kroki.map((k) => `${k.symbol}${k.wzor}${k.opis.replaceAll(/\d+(?:,\d+)?/gu, '#')}`)])) };
}

const WYBORY = [
  { sciezka: ['elementy', '0', 'gatunek'], inne: ['S275', 'S355'] }, { sciezka: ['elementy', '0', 'metoda'], inne: ['ogolna'] }, { sciezka: ['elementy', '0', 'obciazenieNa'], inne: ['os'] },
  { sciezka: ['przekroje', '0', 'nazwa'], inne: ['IPE 330', 'IPE 360'] },
] as const;

const STEZENIA_IDA_ZA_DLUGOSCIA = ['Poprawka na kształt wykresu momentów', 'Wyrównanie wykresu momentów', 'k_c'].map((co) => `${co} ⇐ wezly.1.x`);

const PRZYPADKI = [
  ['belka ze stropem na start', START, []],
  ['belki trzymają pas w nierównych odstępach', zmienElementStalowy(ustawRozpietoscBelki(START, 7.3), { gornyPas: { trzyma: 'belki', czescDlugosci: [0.21, 0.58] }, oparcie: 140, ugiecieGraniczne: 300 }), STEZENIA_IDA_ZA_DLUGOSCIA],
  ['pod płytą, z podporami o znanej szerokości', { ...ustawKtoTrzyma(START, 'plyta'), wezly: START.wezly.map((w, i) => ({ ...w, ...(w.podpora && { podpora: { ...w.podpora, szerokosc: 150 + 30 * i } }) })) }, []],
] as const satisfies readonly (readonly [string, Uklad, readonly string[]])[];

describe('droga liczb belki stalowej do danych konstrukcji', () => {
  it.each(PRZYPADKI)('%s: zmienia się dokładnie to, co świeci', (_, u, skracaSie) => {
    const { par, urwane, zapomniane, naDarmo } = sprawdzDroge<Uklad>(u, obraz, WYBORY);

    expect({ urwane, zapomniane, naDarmo: naDarmo.toSorted() }).toEqual({ urwane: [], zapomniane: [], naDarmo: skracaSie });
    expect(par).toBeGreaterThan(400);
  });
});
