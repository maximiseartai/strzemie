import {
  dodajZestaw, ksztalt, slupZ, stopaZ, ustawBok, ustawGlebokosc, ustawKsztalt, ustawPrzesuniecie, ustawSlup, ustawWysokosc, usunZestaw, wysokosc, zmienElement, type Ksztalt,
} from '@strzemie/edycja/stopa';
import { rozdzialWarunku } from '@strzemie/edycja/kroki-warunku';
import { krokiStopy, zKsztaltStopy } from '@strzemie/silnik';
import { policzStopeUkladu, zElementStopa, type Uklad } from '@strzemie/uklady';
import { przyjmij, ustawPole } from '../sciezka.ts';
import { BladNarzedzia } from '../typ.ts';
import { nieLiczy, zdania, type Rachunek } from '../wspolne.ts';
import { jakoLiczba, jakoTekst, nieDodaje, type Edytor } from './typ.ts';

const KSZTALTY = ['plaska', 'schodkowa', 'lawa'] as const satisfies readonly Ksztalt[];

export function rachunekStopy(u: Uklad): Rachunek {
  const w = policzStopeUkladu(u, stopaZ(u).id);
  if (!w.ok) return nieLiczy(zdania(w.uwagi));
  return { sprawdzenia: w.wynik.sprawdzenia, bledy: [], uwagi: zdania(w.wynik.uwagi), kroki: (id) => krokiStopy(w.dane, w.wynik).filter((r) => r.id === rozdzialWarunku(id)).flatMap((r) => r.czesci.flatMap((c) => c.kroki)) };
}

export function daneStopy(u: Uklad): Record<string, unknown> {
  const { id: _, rodzaj: __, wezel: ___, parametry: ____, stopa, ...reszta } = stopaZ(u);
  const [podstawa] = stopa.stopnie;
  return {
    nazwa: u.nazwa, ksztalt: ksztalt(stopa), L: podstawa?.L, B: podstawa?.B, wysokosc: wysokosc(stopa), stopnie: stopa.stopnie, glebokosc: stopa.glebokosc, przesuniecie: stopa.przesuniecie,
    zasypka: stopa.zasypka, slup: slupZ(u), zbrojenie: stopa.zbrojenie, ...reszta,
  };
}

function zgodna(po: Uklad, chciane: number, jest: number, gdzie: string): Uklad {
  if (Math.abs(chciane - jest) > 2e-3) throw new BladNarzedzia(`„${gdzie}” nie może mieć ${chciane} m, najbliżej ${jest} m. Słup musi się zmieścić na stopie, a stopa w gruncie.`);
  return po;
}

export const edytorStopy: Edytor<Uklad> = {
  co: 'stopa',
  dane: daneStopy,
  czesci: (u) => stopaZ(u).sily.map((z) => ({ id: z.id, co: `zestaw sił ${z.nazwa}, ${JSON.stringify(z.sily)}` })),
  rachunek: rachunekStopy,
  ustaw: (u, kroki, wartosc, gdzie) => {
    const [a, b] = kroki;
    const podstawa = (q: Uklad) => stopaZ(q).stopa.stopnie[0]!;
    if (a === 'nazwa') return { ...u, nazwa: String(wartosc) };
    if (a === 'ksztalt') return ustawKsztalt(u, jakoTekst(wartosc, gdzie, KSZTALTY));
    if (a === 'L' || a === 'B') { const v = jakoLiczba(wartosc, gdzie); const po = ustawBok(u, a, v); return zgodna(po, v, podstawa(po)[a], gdzie); }
    if (a === 'wysokosc') { const v = jakoLiczba(wartosc, gdzie); const po = ustawWysokosc(u, v - (wysokosc(stopaZ(u).stopa) - stopaZ(u).stopa.stopnie.at(-1)!.h)); return zgodna(po, v, wysokosc(stopaZ(po).stopa), gdzie); }
    if (a === 'glebokosc') { const v = jakoLiczba(wartosc, gdzie); const po = ustawGlebokosc(u, v); return zgodna(po, v, stopaZ(po).stopa.glebokosc, gdzie); }
    if (a === 'przesuniecie' && (b === 'L' || b === 'B')) return ustawPrzesuniecie(u, { ...stopaZ(u).stopa.przesuniecie, [b]: jakoLiczba(wartosc, gdzie) });
    if (a === 'slup') return ustawSlup(u, przyjmij(ustawPole(slupZ(u), kroki.slice(1), wartosc), zKsztaltStopy.shape.slup));
    if (a === 'stopnie' || a === 'zbrojenie' || a === 'zasypka') return zmienElement(u, { stopa: przyjmij(ustawPole(stopaZ(u).stopa, kroki, wartosc), zElementStopa.shape.stopa) });
    return zmienElement(u, przyjmij(ustawPole(stopaZ(u), kroki, wartosc), zElementStopa));
  },
  dodaj: (u, rodzaj, dane) => {
    if (rodzaj !== 'zestaw') return nieDodaje('Stopa', ['zestaw'])(rodzaj);
    const po = dodajZestaw(u);
    const nowy = stopaZ(po).sily.at(-1)!;
    const { id: _, ...pola } = dane;
    return { d: zmienElement(po, { sily: stopaZ(po).sily.map((z) => (z === nowy ? { ...z, ...pola } : z)) }), id: nowy.id };
  },
  usun: (u, id) => {
    const po = usunZestaw(u, id);
    if (stopaZ(po).sily.length === stopaZ(u).sily.length) throw new BladNarzedzia(`Nie usunięto zestawu „${id}”. Są: ${stopaZ(u).sily.map((z) => z.id).join(', ')}, a ostatni zostaje.`);
    return po;
  },
};
