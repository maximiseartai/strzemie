import { type PolaJson } from '@strzemie/edycja/json';
import {
  betonSlupa, dodajZestaw, odczytajSily, opisPretow, podparcie, PODPARCIA, przekrojSlupa, ustawPodparcie, ustawPrzekroj, ustawWysokosc, usunZestaw, wysokoscSlupa, zmienBeton, zmienElement, zmienSily, zmienZbrojenie, zSlupem,
  type SilyZestawu,
} from '@strzemie/edycja/slup';
import { krokiWarunkuSlupa } from '@strzemie/edycja/kroki-warunku';
import { pret } from '@strzemie/edycja/uklad';
import { PRETY_PRZYKLADOWE, zastrzezenieSlupa } from '@strzemie/edycja/zastrzezenia';
import { zapasSlupa, type DaneSlupa } from '@strzemie/silnik';
import { klucze } from '@strzemie/silnik/krotki';
import { zSlup } from '@strzemie/strop';
import { ID_SLUPA, krokiSlupaUkladu, policzSlupUkladu, zElementSlup, zMaterial, type SlupUkladu, type Uklad } from '@strzemie/uklady';
import { przyjmij, ustawPole } from '../sciezka.ts';
import { BladNarzedzia } from '../typ.ts';
import { informacja, liczba, nieLiczy, zdania, type Liczba, type Rachunek } from '../wspolne.ts';
import { silyWPretach } from './sily-ramy.ts';
import { statecznoscSlupa } from './statecznosc.ts';
import { dodana, jakoLiczba, jakoNapis, jakoTekst, nieDodaje, type Edytor, type Statecznosc } from './typ.ts';
import { cudze, zdanie, zUwag } from '../zdanie.ts';

const SILY = ['N', 'H', 'Hbok', 'gora', 'dol', 'goraBok', 'dolBok'] as const satisfies readonly (keyof SilyZestawu)[];

const zPrzekrojSlupa = zSlup.shape.przekroj;

const zBeton = zMaterial.options[0];

export function rachunekSlupa(u0: Uklad, idPreta: string): Rachunek {
  const { u, e, przyklad } = zSlupem(u0, idPreta);
  const w = policzSlupUkladu(u, e.id);

  if (!w.ok) return nieLiczy(zdania(w.uwagi));
  const { uwagi } = w.wynik;

  return {
    sprawdzenia: w.wynik.sprawdzenia, bledy: [], niesprawdzone: zdania(w.sily.pominiete), nieObejmuje: [zastrzezenieSlupa(e.odpornosc !== undefined)].filter((z) => z !== ''), zapas: () => {
      const { mnoznik, zestaw } = zapasSlupa(w.dane);

      return { mnoznik, zrodlo: `potem wyczerpie się nośność przy zestawie „${w.dane.zestawy[zestaw]?.nazwa ?? ''}”` };
    }, uwagi: przyklad ? [informacja(PRETY_PRZYKLADOWE), ...uwagi] : uwagi,
    kroki: (id) => krokiWarunkuSlupa(w, id)?.kroki ?? krokiSlupaUkladu(w).filter((r) => r.id === 'slup-konstrukcja').flatMap((r) => r.czesci.flatMap((c) => c.kroki)),
  };
}

export function daneSlupa(u0: Uklad, idPreta: string, sam: boolean): PolaJson {
  const { u, e, przyklad } = zSlupem(u0, idPreta);
  const beton = u.materialy.find((m) => m.id === pret(u, idPreta).material);
  const { id: _, rodzaj: __, prety: ___, parametry: ____, zbrojenie, ...ustawienia } = e;

  return {
    nazwa: u.nazwa, wysokosc: wysokoscSlupa(u, e), przekroj: przekrojSlupa(u, pret(u, idPreta)), beton, zbrojenie, prety: opisPretow(zbrojenie.prety), ...(przyklad && { zbrojeniePrzykladowe: true }), ...ustawienia,
    ...(sam && { podparcie: podparcie(u), zestawy: u.przypadki.map((p, nr) => ({ nazwa: p.nazwa, ...odczytajSily(u, nr) })) }),
  };
}

const NAJWIECEJ_ZESTAWOW = 12;

function silyZestawow({ zestawy }: Pick<DaneSlupa, 'zestawy'>, x: number | undefined): Liczba[] {
  if (x !== undefined) throw new BladNarzedzia(zdanie`Siły słupa są podane na dole i na górze. Pomiń x.`);

  return zestawy.slice(0, NAJWIECEJ_ZESTAWOW).flatMap(({ nazwa, N, T, pion, bok }) => {
    const zrodlo = `zestaw sił „${nazwa}”`;
    const wBok = pion !== bok && Math.abs(bok.poczatek) + Math.abs(bok.koniec) > 0 ? [liczba('M w bok na dole', -bok.poczatek, 'kNm', zrodlo), liczba('M w bok na górze', -bok.koniec, 'kNm', zrodlo)] : [];

    return [liczba('N, ściskanie dodatnie', N, 'kN', zrodlo), liczba('M na dole', -pion.poczatek, 'kNm', zrodlo), liczba('M na górze', -pion.koniec, 'kNm', zrodlo), ...wBok, ...(T === 0 ? [] : [liczba('T, skręcanie', T, 'kNm', zrodlo)])];
  });
}

function policzonySlup(u0: Uklad, idPreta: string): SlupUkladu {
  const { u, e } = zSlupem(u0, idPreta);
  const w = policzSlupUkladu(u, e.id);

  if (!w.ok) throw new BladNarzedzia(zUwag(w.uwagi));

  return w;
}

export const silySamegoSlupa = (u: Uklad, x: number | undefined): Liczba[] => silyZestawow(policzonySlup(u, ID_SLUPA).dane, x);

export const statecznoscPreta = (u: Uklad, idPreta: string): Statecznosc => statecznoscSlupa(policzonySlup(u, idPreta));

export const edytorSlupa = (idPreta: string, sam: boolean): Edytor<Uklad> => ({
  co: 'słup',
  dane: (u) => daneSlupa(u, idPreta, sam),
  czesci: (u) => (sam ? u.przypadki.map((p, nr) => ({ id: String(nr), co: `zestaw sił ${p.nazwa}` })) : []),
  rachunek: (u) => rachunekSlupa(u, idPreta),
  sily: (u, x) => (sam ? silySamegoSlupa(u, x) : silyWPretach(u, idPreta, x)),
  statecznosc: (u) => statecznoscPreta(u, idPreta),
  ustaw: (u, kroki, wartosc, gdzie) => {
    const [a, b, c] = kroki;

    if (a === 'nazwa' && sam) return { ...u, nazwa: jakoNapis(wartosc, gdzie) };

    if (a === 'przekroj') {
      const stary = przekrojSlupa(u, pret(u, idPreta))!;

      return ustawPrzekroj(u, idPreta, przyjmij(ustawPole(stary, kroki.slice(1), wartosc), zPrzekrojSlupa));
    }

    if (a === 'beton') {
      const { id: _, rodzaj: __, ...beton } = przyjmij(ustawPole(betonSlupa(u, idPreta), kroki.length === 1 ? ['beton'] : kroki.slice(1), wartosc), zBeton);

      return zmienBeton(u, idPreta, beton);
    }

    if (a === 'zbrojenie') return zmienZbrojenie(u, idPreta, (z) => przyjmij(ustawPole(z, kroki.slice(1), wartosc), zElementSlup.shape.zbrojenie));

    if (a === 'wysokosc') {
      if (!sam) throw new BladNarzedzia(zdanie`Wysokość słupa w ramie zmienia się na ramie: ustaw wezly.<id>.y albo prety.<id>.dlugosc bez pola element.`);

      return ustawWysokosc(u, jakoLiczba(wartosc, gdzie));
    }

    if (a === 'podparcie' && sam) return ustawPodparcie(u, jakoTekst(wartosc, gdzie, klucze(PODPARCIA)));

    if (a === 'zestawy' && sam) {
      const nr = Number(b);

      if (!u.przypadki[nr]) throw new BladNarzedzia(zdanie`Nie ma zestawu ${cudze(b)}. Są od 0 do ${u.przypadki.length - 1}.`);

      if (c === 'nazwa') return { ...u, przypadki: u.przypadki.map((p, i) => (i === nr ? { ...p, nazwa: jakoNapis(wartosc, gdzie) } : p)) };

      return zmienSily(u, nr, { [jakoTekst(c, gdzie, SILY)]: jakoLiczba(wartosc, gdzie) });
    }

    return zmienElement(u, idPreta, (e) => przyjmij(ustawPole(e, kroki, wartosc), zElementSlup));
  },
  dodaj: (u, rodzaj, dane) => {
    if (rodzaj !== 'zestaw' || !sam) return nieDodaje('Słup', sam ? ['zestaw'] : [])(rodzaj);
    const { nazwa, ...sily } = dane;
    const nr = u.przypadki.length;
    const zNazwa = dodajZestaw(u, 0);
    const po = zmienSily(zNazwa, nr, Object.fromEntries(SILY.map((s) => [s, sily[s] === undefined ? 0 : jakoLiczba(sily[s], s)])));

    return dodana(nazwa === undefined ? po : { ...po, przypadki: po.przypadki.map((p, i) => (i === nr ? { ...p, nazwa: jakoNapis(nazwa, 'nazwa') } : p)) }, String(nr));
  },
  usun: (u, id) => {
    const nr = Number(id);

    if (!sam || !u.przypadki[nr]) throw new BladNarzedzia(zdanie`Nie ma zestawu ${cudze(id)}.`);

    if (u.przypadki.length < 2) throw new BladNarzedzia(zdanie`Ostatniego zestawu sił się nie usuwa.`);

    return usunZestaw(u, nr);
  },
});
