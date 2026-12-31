import { type PolaJson } from '@strzemie/edycja/json';
import { ksztalt, modelStopy, wysokosc, type Ksztalt } from '@strzemie/edycja/stopa';
import { rozdzialWarunku } from '@strzemie/edycja/kroki-warunku';
import { zastrzezenieStopy } from '@strzemie/edycja/zastrzezenia';
import { krokiStopy, zKsztaltStopy } from '@strzemie/silnik';
import { policzStopeUkladu, zElementStopa, type Uklad } from '@strzemie/uklady';
import { przyjmij, ustawPole } from '../sciezka.ts';
import { BladNarzedzia } from '../typ.ts';
import { nieLiczy, zdania, type Rachunek } from '../wspolne.ts';
import { jakoLiczba, jakoTekst, nieDodaje, type Edytor } from './typ.ts';
import { cudze, idy, zdanie } from '../zdanie.ts';

const KSZTALTY = ['plaska', 'schodkowa', 'lawa'] as const satisfies readonly Ksztalt[];

export function rachunekStopy(u: Uklad, wezel: string | null): Rachunek {
  const w = policzStopeUkladu(u, modelStopy(wezel).stopaZ(u).id);

  if (!w.ok) return nieLiczy(zdania(w.uwagi));

  return { sprawdzenia: w.wynik.sprawdzenia, bledy: [], niesprawdzone: [], nieObejmuje: [zastrzezenieStopy(w.wynik)], uwagi: w.wynik.uwagi, kroki: (id) => krokiStopy(w.dane, w.wynik).filter((r) => r.id === rozdzialWarunku(id)).flatMap((r) => r.czesci.flatMap((c) => c.kroki)) };
}

function zgodna(po: Uklad, chciane: number, jest: number, gdzie: string): Uklad {
  if (Math.abs(chciane - jest) > 2e-3) throw new BladNarzedzia(zdanie`${cudze(gdzie)} nie może mieć ${chciane} m, najbliżej ${jest} m. Słup musi się zmieścić na stopie, a stopa w gruncie.`);

  return po;
}

const RAMA = zdanie`Siły tej stopy przychodzą z ramy. Zmień obciążenia ramy bez pola element.`;

export function edytorStopy(wezel: string | null): Edytor<Uklad> {
  const { dodajZestaw, silyZ, slupZ, stopaZ, ustawBok, ustawGlebokosc, ustawKsztalt, ustawPrzesuniecie, ustawSlup, ustawWysokosc, usunZestaw, zmienElement, zRamy } = modelStopy(wezel);

  const daneStopy = (u: Uklad): PolaJson => {
    const { id: _, rodzaj: __, wezel: ___, parametry: ____, stopa, ...reszta } = stopaZ(u);
    const [podstawa] = stopa.stopnie;

    return {
      nazwa: wezel === null ? u.nazwa : `Stopa ${wezel}`, ksztalt: ksztalt(stopa), L: podstawa?.L, B: podstawa?.B, wysokosc: wysokosc(stopa), stopnie: stopa.stopnie, glebokosc: stopa.glebokosc, przesuniecie: stopa.przesuniecie,
      zasypka: stopa.zasypka, slup: slupZ(u), zbrojenie: stopa.zbrojenie, ...reszta,
    };
  };

  return {
    co: 'stopa',
    dane: daneStopy,
    czesci: (u) => silyZ(u).map((z) => ({ id: z.id, co: `zestaw sił ${z.nazwa}, ${JSON.stringify(z.sily)}` })),
    rachunek: (u) => rachunekStopy(u, wezel),
    ustaw: (u, kroki, wartosc, gdzie) => {
      const [a, b] = kroki;

      if (zRamy(u) && (a === 'sily' || a === 'slup' || a === 'nazwa' || a === 'ksztalt')) throw new BladNarzedzia(a === 'sily' ? RAMA : zdanie`W ramie słup, nazwę i rodzaj stopy zmienia się w samej ramie.`);
      const podstawa = (q: Uklad) => stopaZ(q).stopa.stopnie[0]!;

      if (a === 'nazwa') return { ...u, nazwa: String(wartosc) };

      if (a === 'ksztalt') return ustawKsztalt(u, jakoTekst(wartosc, gdzie, KSZTALTY));

      if (a === 'L' || a === 'B') {
        const v = jakoLiczba(wartosc, gdzie);
        const po = ustawBok(u, a, v);

        return zgodna(po, v, podstawa(po)[a], gdzie);
      }

      if (a === 'wysokosc') {
        const v = jakoLiczba(wartosc, gdzie);
        const po = ustawWysokosc(u, v - (wysokosc(stopaZ(u).stopa) - stopaZ(u).stopa.stopnie.at(-1)!.h));

        return zgodna(po, v, wysokosc(stopaZ(po).stopa), gdzie);
      }

      if (a === 'glebokosc') {
        const v = jakoLiczba(wartosc, gdzie);
        const po = ustawGlebokosc(u, v);

        return zgodna(po, v, stopaZ(po).stopa.glebokosc, gdzie);
      }

      if (a === 'przesuniecie' && (b === 'L' || b === 'B')) return ustawPrzesuniecie(u, { ...stopaZ(u).stopa.przesuniecie, [b]: jakoLiczba(wartosc, gdzie) });

      if (a === 'slup') return ustawSlup(u, przyjmij(ustawPole(slupZ(u), kroki.slice(1), wartosc), zKsztaltStopy.shape.slup));

      if (a === 'stopnie' || a === 'zbrojenie' || a === 'zasypka') return zmienElement(u, { stopa: przyjmij(ustawPole(stopaZ(u).stopa, kroki, wartosc), zElementStopa.shape.stopa) });

      return zmienElement(u, przyjmij(ustawPole(stopaZ(u), kroki, wartosc), zElementStopa));
    },
    dodaj: (u, rodzaj, dane) => {
      if (rodzaj !== 'zestaw') return nieDodaje('Stopa', ['zestaw'])(rodzaj);

      if (zRamy(u)) throw new BladNarzedzia(RAMA);
      const po = dodajZestaw(u);
      const nowy = silyZ(po).at(-1)!;
      const { id: _, ...pola } = dane;

      return { d: zmienElement(po, { sily: silyZ(po).map((z) => (z === nowy ? { ...z, ...pola } : z)) }), id: nowy.id };
    },
    usun: (u, id) => {
      if (zRamy(u)) throw new BladNarzedzia(RAMA);
      const po = usunZestaw(u, id);

      if (silyZ(po).length === silyZ(u).length) throw new BladNarzedzia(zdanie`Nie usunięto zestawu ${cudze(id)}. Są: ${idy(silyZ(u).map((z) => z.id))}, a ostatni zostaje.`);

      return po;
    },
  };
}
