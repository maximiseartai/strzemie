import { droga, Liczba, wymagane } from '@strzemie/silnik/wspolne';
import { describe, expect, it } from 'vitest';
import { sprawdzDroge, wszystkieZDrogi, type Obraz } from '../../silnik/testy/sprawdz-droge.ts';
import { krokiBelki, policzBelke, przekrojDwuteowy, type BelkaStalowa } from '../src/index.ts';

const profil = (nazwa: string) => wymagane(przekrojDwuteowy(nazwa) ?? undefined, `profil ${nazwa}`);

const BELKA: BelkaStalowa = {
  rozpietoscM: 6, przekroj: profil('IPE 300'), gatunek: 'S235', obliczenioweKNm: 19.3, charakterystyczneKNm: 14.1, ktoTrzyma: { rodzaj: 'nikt' }, obciazenieNa: 'gornyPas', metoda: 'walcowane', ugiecieGraniczne: 250,
  oparcie: { szerokoscMm: 120 }, strop: { prawieStaleKNm: 9.7, publiczny: true },
};

const SMUKLY = { ...profil('IPE 600'), tw: 5 };

const PRZYPADKI = [
  ['nikt nie trzyma pasa', BELKA],
  ['pas trzymają belki w nierównych odstępach', { ...BELKA, rozpietoscM: 8.4, ktoTrzyma: { rodzaj: 'belki', gdzieM: [2.1, 4.9] }, metoda: 'ogolna' }],
  ['pas trzymają belki, wzór dla walcowanych', { ...BELKA, rozpietoscM: 9.3, obliczenioweKNm: 14, ktoTrzyma: { rodzaj: 'belki', gdzieM: [2.6, 6.1] }, obciazenieNa: 'os' }],
  ['pas trzyma płyta', { ...BELKA, ktoTrzyma: { rodzaj: 'plyta' } }],
  ['najgorzej jest tam, gdzie siła spada do połowy nośności', { ...BELKA, rozpietoscM: 1.1, obliczenioweKNm: 560, charakterystyczneKNm: 380, przekroj: profil('HEB 240') }],
  ['krótka i mocno obciążona, środnik niesie dużo ścinania', { ...BELKA, rozpietoscM: 1.4, obliczenioweKNm: 520, charakterystyczneKNm: 380, przekroj: profil('IPE 240') }],
  ['przeciążona, ścinanie przekracza nośność', { ...BELKA, rozpietoscM: 1.4, obliczenioweKNm: 1500, charakterystyczneKNm: 900, przekroj: profil('IPE 240') }],
  ['smukły środnik', { ...BELKA, rozpietoscM: 7, obliczenioweKNm: 120, przekroj: SMUKLY, ktoTrzyma: { rodzaj: 'plyta' } }],
  ['długa belka w budynku publicznym', { ...BELKA, rozpietoscM: 14, obliczenioweKNm: 9, charakterystyczneKNm: 7, przekroj: profil('IPE 500'), oparcie: 'zebra', gatunek: 'S355' }],
] as const satisfies readonly (readonly [string, BelkaStalowa])[];

const SKRACA_SIE_ALBO_JEST_ZEREM = new Map<string, readonly string[]>([['smukły środnik', [
  ...[String.raw`\eta`, String.raw`\bar\eta_3`, 'V_{bw,Rd}'].flatMap((co) => [`${co} ⇐ przekroj.h`, `${co} ⇐ przekroj.tf`]), String.raw`\eta ⇐ przekroj.WplY`, String.raw`\bar\eta_1 ⇐ przekroj.WplY`, String.raw`\bar\eta_1 ⇐ obliczenioweKNm`, 'Moment ⇐ obliczenioweKNm',
]]]);

function obraz(belka: BelkaStalowa): Obraz | null {
  const policzona = policzBelke(belka);

  if (!policzona.ok) return null;
  const grupy = krokiBelki(belka, policzona.wynik);
  const kroki = grupy.flatMap((g) => g.kroki);

  return { liczby: wszystkieZDrogi(kroki.map(Liczba.zKroku)), miejsce: JSON.stringify(grupy.map((g) => [g.id, g.kroki.map((k) => `${k.symbol}${k.wzor}${k.opis.replaceAll(/\d+(?:,\d+)?/gu, '#')}`)])) };
}

describe('droga liczb belki stalowej', () => {
  it.each(PRZYPADKI)('%s: zmienia się dokładnie to, co świeci', (nazwa, belka) => {
    const { par, urwane, zapomniane, naDarmo } = sprawdzDroge<BelkaStalowa>(belka, obraz, [
      { sciezka: ['gatunek'], inne: ['S235', 'S275', 'S355'] }, { sciezka: ['obciazenieNa'], inne: ['gornyPas', 'os'] }, { sciezka: ['metoda'], inne: ['walcowane', 'ogolna'] },
    ]);

    expect({ urwane, zapomniane, naDarmo: naDarmo.toSorted() }).toEqual({ urwane: [], zapomniane: [], naDarmo: (SKRACA_SIE_ALBO_JEST_ZEREM.get(nazwa) ?? []).toSorted() });
    expect(par).toBeGreaterThan(250);
  });

  it('od wykorzystania zwichrzenia dochodzi się do profilu, długości, gatunku i tego, kto trzyma pas', () => {
    const policzona = policzBelke(BELKA);

    if (!policzona.ok) throw new Error(policzona.powod);
    const nosnosc = wymagane(krokiBelki(BELKA, policzona.wynik).find((g) => g.id === 'stal-zwichrzenie')?.kroki.at(-1), 'nośność na zwichrzenie');
    const { dane, urwana } = droga(Liczba.zKroku(nosnosc));

    expect(urwana).toEqual([]);
    expect(dane.map((d) => d.sciezka.join('.')).toSorted()).toEqual(['gatunek', 'ktoTrzyma.rodzaj', 'metoda', 'obciazenieNa', 'przekroj.It', 'przekroj.Iw', 'przekroj.Iz', 'przekroj.WplY', 'przekroj.h', 'rozpietoscM']);
  });
});
