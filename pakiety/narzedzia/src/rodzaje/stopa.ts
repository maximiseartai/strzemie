import type { Json, PolaJson } from '@strzemie/edycja/json';
import { ksztalt, modelStopy, wysokosc, type Ksztalt } from '@strzemie/edycja/stopa';
import { rozdzialWarunku } from '@strzemie/edycja/kroki-warunku';
import { zastrzezenieStopy } from '@strzemie/edycja/zastrzezenia';
import { bezWarstwy, naRodzaj, nowaWarstwa, zWarstwa } from '@strzemie/edycja/profil-gruntu';
import { GRUNTY, krokiStopy, odczytajZTablic, zGrunt, zKsztaltStopy, zProfilGruntu, type Grunt, type ProfilGruntu, type WarstwaGruntu } from '@strzemie/silnik';
import { policzStopeUkladu, zElementStopa, type Uklad } from '@strzemie/uklady';
import { przyjmij, ustawPole } from '../sciezka.ts';
import { BladNarzedzia } from '../typ.ts';
import { nieLiczy, wTekscie, zdania, type Rachunek } from '../wspolne.ts';
import { dodana, jakoLiczba, jakoNapis, jakoTekst, nieDodaje, type Edytor } from './typ.ts';
import { cudze, idy, zdanie } from '../zdanie.ts';

const KSZTALTY = ['plaska', 'schodkowa', 'lawa'] as const satisfies readonly Ksztalt[];

export function rachunekStopy(u: Uklad, wezel: string | null): Rachunek {
  const w = policzStopeUkladu(u, modelStopy(wezel).stopaZ(u).id);

  if (!w.ok) return nieLiczy(zdania(w.uwagi));

  return { sprawdzenia: w.wynik.sprawdzenia, bledy: [], niesprawdzone: zdania(w.pominiete), nieObejmuje: [zastrzezenieStopy(w.wynik)].filter((tresc) => tresc !== ''), uwagi: w.wynik.uwagi, kroki: (id) => krokiStopy(w.dane, w.wynik).filter((r) => r.id === rozdzialWarunku(id)).flatMap((r) => r.czesci.flatMap((c) => c.kroki)) };
}

function zgodna(po: Uklad, chciane: number, jest: number, gdzie: string): Uklad {
  if (Math.abs(chciane - jest) > 2e-3) throw new BladNarzedzia(zdanie`${cudze(gdzie)} nie może mieć ${chciane} m, najbliżej ${jest} m. Słup musi się zmieścić na stopie, a stopa w gruncie.`);

  return po;
}

const WARSTWA = /^grunt\.warstwy\.(\d+)$/;

const idWarstwy = (nr: number): string => `grunt.warstwy.${nr}`;

const zWarstwaGruntu = zProfilGruntu.shape.warstwy.element;

const warstwyZ = (grunt: Grunt): readonly WarstwaGruntu[] => (grunt.rodzaj === 'profil' ? grunt.warstwy : []);

const ZE_STANU = new Set(['stan', 'konsolidacja', 'wilgotnosc']);

function nowaZTablic(dane: PolaJson): WarstwaGruntu {
  const { rodzaj, strop } = przyjmij({ surowe: { rodzaj: dane.rodzaj, strop: dane.strop } }, zWarstwaGruntu.pick({ rodzaj: true, strop: true }));
  const zeStanem = przyjmij({ surowe: { ...nowaWarstwa(rodzaj, strop), ...dane } }, zWarstwaGruntu);

  return przyjmij({ surowe: { ...odczytajZTablic(zeStanem), ...dane } }, zWarstwaGruntu);
}

function naWarstwy(grunt: Grunt): ProfilGruntu {
  if (grunt.rodzaj === 'profil') return grunt;
  const { woda, tarcie } = grunt.rodzaj === 'parametry' ? grunt : {};

  return { rodzaj: 'profil', warstwy: [], ...(woda !== undefined && { woda }), ...(tarcie !== undefined && { tarcie }) };
}

function dodanaWarstwa(grunt: Grunt, dane: PolaJson): ProfilGruntu {
  const nowa = nowaZTablic(dane);
  const profil = naWarstwy(grunt);

  if (profil.warstwy.length === 0 && nowa.strop > 0) throw new BladNarzedzia(zdanie`Ta stopa nie ma jeszcze warstw. Zacznij od warstwy ze strop: 0, a potem dodaj głębsze.`);

  return { ...profil, warstwy: zWarstwa(profil.warstwy, nowa) };
}

function zmienionyGrunt(grunt: Grunt, kroki: readonly string[], wartosc: Json): Grunt {
  const [pole, nr, cecha] = kroki;
  const po = przyjmij(ustawPole(grunt, kroki, wartosc), zGrunt);

  if (pole !== 'warstwy' || cecha === undefined || po.rodzaj !== 'profil') return po;

  return { ...po, warstwy: po.warstwy.map((w, i) => {
    if (String(i) !== nr) return w;

    return cecha === 'rodzaj' ? naRodzaj(warstwyZ(grunt)[i] ?? w, w.rodzaj) : ZE_STANU.has(cecha) ? odczytajZTablic(w) : w;
  }) };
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
    czesci: (u) => [...silyZ(u).map((z) => ({ id: z.id, co: `zestaw sił ${z.nazwa}, ${JSON.stringify(z.sily)}` })), ...warstwyZ(stopaZ(u).grunt).map((w, nr) => ({ id: idWarstwy(nr), co: `${GRUNTY[w.rodzaj].nazwa} od ${wTekscie(w.strop)} m` }))],
    rachunek: (u) => rachunekStopy(u, wezel),
    ustaw: (u, kroki, wartosc, gdzie) => {
      const [a, b] = kroki;

      if (zRamy(u) && (a === 'sily' || a === 'slup' || a === 'nazwa' || a === 'ksztalt')) throw new BladNarzedzia(a === 'sily' ? RAMA : zdanie`W ramie słup, nazwę i rodzaj stopy zmienia się w samej ramie.`);
      const podstawa = (q: Uklad) => stopaZ(q).stopa.stopnie[0]!;

      if (a === 'nazwa') return { ...u, nazwa: jakoNapis(wartosc, gdzie) };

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

      if (a === 'grunt' && b !== undefined) return zmienElement(u, { grunt: zmienionyGrunt(stopaZ(u).grunt, kroki.slice(1), wartosc) });

      if (a === 'slup') return ustawSlup(u, przyjmij(ustawPole(slupZ(u), kroki.slice(1), wartosc), zKsztaltStopy.shape.slup));

      if (a === 'stopnie' || a === 'zbrojenie' || a === 'zasypka') return zmienElement(u, { stopa: przyjmij(ustawPole(stopaZ(u).stopa, kroki, wartosc), zElementStopa.shape.stopa) });

      return zmienElement(u, przyjmij(ustawPole(stopaZ(u), kroki, wartosc), zElementStopa));
    },
    dodaj: (u, rodzaj, dane) => {
      if (rodzaj === 'warstwa') {
        const grunt = dodanaWarstwa(stopaZ(u).grunt, dane);

        return dodana(zmienElement(u, { grunt }), idWarstwy(grunt.warstwy.findIndex((w) => w.strop === dane.strop)));
      }

      if (rodzaj !== 'zestaw') return nieDodaje('Stopa', ['zestaw', 'warstwa'])(rodzaj);

      if (zRamy(u)) throw new BladNarzedzia(RAMA);
      const po = dodajZestaw(u);
      const nowy = silyZ(po).at(-1)!;
      const { id: _, ...pola } = dane;

      return dodana(zmienElement(po, { sily: silyZ(po).map((z) => (z === nowy ? { ...z, ...pola } : z)) }), nowy.id);
    },
    usun: (u, id) => {
      const nr = WARSTWA.exec(id)?.[1];

      if (nr !== undefined) {
        const { grunt } = stopaZ(u);
        const warstwy = warstwyZ(grunt);

        if (grunt.rodzaj !== 'profil' || !warstwy[Number(nr)] || warstwy.length === 1) throw new BladNarzedzia(zdanie`Nie usunięto ${cudze(id)}. Są: ${idy(warstwy.map((_, i) => idWarstwy(i)))}, a ostatnia zostaje.`);

        return zmienElement(u, { grunt: { ...grunt, warstwy: bezWarstwy(warstwy, Number(nr)) } });
      }

      if (zRamy(u)) throw new BladNarzedzia(RAMA);
      const po = usunZestaw(u, id);

      if (silyZ(po).length === silyZ(u).length) throw new BladNarzedzia(zdanie`Nie usunięto zestawu ${cudze(id)}. Są: ${idy(silyZ(u).map((z) => z.id))}, a ostatni zostaje.`);

      return po;
    },
  };
}
