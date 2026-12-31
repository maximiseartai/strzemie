/** Zapis z ćwiczeń to widok: zmienia litery i kolejność, a liczby zostają te same. */
import { describe, expect, it } from 'vitest';
import { analizuj, miejscaWymiarowania, nowyProjekt, wymiarujZginanie, zaprojektujStrzemiona, type Krok, type Projekt } from '@strzemie/silnik';
import { LITERY, wZapisie } from '../src/obliczenia/oznaczenia.ts';

const TEOWNIK = { ksztalt: 'teowy', bw: 250, h: 500, bf: 600, hf: 100, polka: 'gora' } as const;
/** Belka 6 m pod obciążeniem q, z prętami na całej długości. */
function krokiBelki(q: number, przekroj: Projekt['przekroj'] = { ksztalt: 'prostokat', b: 300, h: 500 }): { zginanie: Krok[]; scinanie: Krok[] } {
  const p = nowyProjekt();
  p.przekroj = przekroj;
  p.obciazenia = [{ id: 'q', nazwa: '', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: p.belka.dlugosc, q1: q, q2: q, mimosrod: 0 }];
  const w = analizuj(p);
  if (!w.ok) throw new Error('belka nie stoi');
  const m = miejscaWymiarowania(w.model).find((s) => s.rodzaj === 'przeslo')!;
  return { zginanie: wymiarujZginanie(w.model, w.analiza, m.strona, m)!.kroki, scinanie: zaprojektujStrzemiona(w)!.miejsca[0]!.kroki };
}
const BELKI = [krokiBelki(12), krokiBelki(30), krokiBelki(80), krokiBelki(40, TEOWNIK), krokiBelki(110, TEOWNIK), krokiBelki(190, TEOWNIK)];
const TOKI = BELKI.flatMap((b) => [b.zginanie, b.scinanie]);
const liczby = (kroki: readonly Krok[]) => kroki.map((k) => `${k.podstawienie} = ${k.wynik} ${k.jednostka}, ${k.punkt}`).sort();
const symbole = (kroki: readonly Krok[]) => kroki.map((k) => k.symbol);

describe('zapis z ćwiczeń', () => {
  it('nie zmienia żadnej liczby, nie gubi kroku i nie zostawia starej litery', () => {
    const stare = new RegExp(Object.keys(LITERY).map((l) => `${l.replace(/[\\{}]/g, String.raw`\$&`)}(?![A-Za-z0-9_{])`).join('|'));
    for (const kroki of TOKI) {
      const inne = wZapisie(kroki, 'a0');
      expect(liczby(inne)).toEqual(liczby(kroki));
      for (const k of inne) expect(`${k.symbol} ${k.wzor}`.replaceAll(String.raw`\Delta M_{Ed`, '')).not.toMatch(stare);
      // Litera w podstawieniu wymagałaby zamiany także tam, a stoją tam same liczby.
      for (const k of kroki) expect(k.podstawienie.replaceAll('V_{Ed}', '')).not.toMatch(stare);
    }
    expect(wZapisie(TOKI[0]!, 'mi')).toBe(TOKI[0]);
  });

  it('każda litera ze słownika występuje w rachunku', () => {
    const wszystkie = new Set(TOKI.flatMap(symbole));
    for (const litera of Object.keys(LITERY)) expect([...wszystkie], litera).toContain(litera);
  });

  it('prostokąt podwójnie zbrojony w kolejności z ćwiczeń', () => {
    const kroki = symbole(wZapisie(BELKI[2]!.zginanie, 'a0'));
    const kolejno = ['a_1', 'd', String.raw`\xi_{eff,lim}`, 'A_0', String.raw`\xi_{eff}`, 'A_{0,lim}', 'M_{Rd,lim}', 'A_{s1,1}', String.raw`\Delta M_{Ed}`, 'A_{s2}', 'A_{s1,2}', 'A_{s1}', 'A_{s1,prov}', String.raw`\rho`, 'A_{s,min}', 'A_{s,max}', 'b_{potrz}'];
    expect(kroki.filter((s) => kolejno.includes(s))).toEqual(kolejno);
  });

  it('w teowniku podwójnie zbrojonym drugi nadmiar momentu ma numer, a pręty trzy części', () => {
    const kroki = symbole(wZapisie(BELKI[5]!.zginanie, 'a0'));
    const kolejno = ['M_{Rd,hf}', 'M_{Rd,1}', 'A_{s1,1}', String.raw`\Delta M_{Ed}`, 'A_0', 'M_{Rd,lim}', 'A_{s1,2}', String.raw`\Delta M_{Ed,2}`, 'A_{s2}', 'A_{s1,3}', 'A_{s1}'];
    expect(kroki.filter((s) => kolejno.includes(s))).toEqual(kolejno);
  });

  it('strzemiona: siła z gwiazdką, stopień zbrojenia zaraz po rozstawie, a odcinek po nim', () => {
    const kroki = symbole(wZapisie(BELKI[2]!.scinanie, 'a0'));
    const kolejno = ['V_{Ed}^{*}', 'V_{Rd,c}', String.raw`\cot\theta`, 'V_{Rd,max}', 's', 's_{prov}', String.raw`\rho_w`, String.raw`\rho_{w,min}`, 'l_w', 'V_{Rd,s}', 'A_{sw,max}'];
    expect(kroki.filter((s) => kolejno.includes(s))).toEqual(kolejno);
  });
});
