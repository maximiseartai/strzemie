import { type PolaJson } from '@strzemie/edycja/json';
import {
  betonSlupa, dodajZestaw, odczytajSily, opisPretow, podparcie, PODPARCIA, przekrojSlupa, ustawPodparcie, ustawPrzekroj, ustawWysokosc, usunZestaw, wysokoscSlupa, zmienBeton, zmienElement, zmienSily, zmienZbrojenie, zSlupem,
  type IdPodparcia, type SilyZestawu,
} from '@strzemie/edycja/slup';
import { krokiWarunkuSlupa } from '@strzemie/edycja/kroki-warunku';
import { pret } from '@strzemie/edycja/uklad';
import { zapasSlupa } from '@strzemie/silnik';
import { zSlup } from '@strzemie/strop';
import { krokiSlupaUkladu, policzSlupUkladu, zElementSlup, zMaterial, type Uklad } from '@strzemie/uklady';
import { przyjmij, ustawPole } from '../sciezka.ts';
import { BladNarzedzia } from '../typ.ts';
import { nieLiczy, zdania, type Rachunek } from '../wspolne.ts';
import { jakoLiczba, jakoTekst, nieDodaje, type Edytor } from './typ.ts';

const SILY = ['N', 'H', 'Hbok', 'gora', 'dol', 'goraBok', 'dolBok'] as const satisfies readonly (keyof SilyZestawu)[];

const zPrzekrojSlupa = zSlup.shape.przekroj;

const zBeton = zMaterial.options[0];

export function rachunekSlupa(u0: Uklad, idPreta: string): Rachunek {
  const { u, e, przyklad } = zSlupem(u0, idPreta);
  const w = policzSlupUkladu(u, e.id);

  if (!w.ok) return nieLiczy(zdania(w.uwagi));
  const uwagi = zdania(w.wynik.uwagi);

  return {
    sprawdzenia: w.wynik.sprawdzenia, bledy: [], zapas: () => {
      const { mnoznik, zestaw } = zapasSlupa(w.dane);

      return { mnoznik, zrodlo: `potem wyczerpie się nośność przy zestawie „${w.dane.zestawy[zestaw]?.nazwa ?? ''}”` };
    }, uwagi: przyklad ? ['Zbrojenie słupa jest przykładowe, nikt go jeszcze nie wybrał.', ...uwagi] : uwagi,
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

export const edytorSlupa = (idPreta: string, sam: boolean): Edytor<Uklad> => ({
  co: 'słup',
  dane: (u) => daneSlupa(u, idPreta, sam),
  czesci: (u) => (sam ? u.przypadki.map((p, nr) => ({ id: String(nr), co: `zestaw sił ${p.nazwa}` })) : []),
  rachunek: (u) => rachunekSlupa(u, idPreta),
  ustaw: (u, kroki, wartosc, gdzie) => {
    const [a, b, c] = kroki;

    if (a === 'nazwa' && sam) return { ...u, nazwa: String(wartosc) };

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
      if (!sam) throw new BladNarzedzia('Wysokość słupa w ramie zmienia się na ramie: ustaw wezly.<id>.y albo prety.<id>.dlugosc bez pola element.');

      return ustawWysokosc(u, jakoLiczba(wartosc, gdzie));
    }

    if (a === 'podparcie' && sam) return ustawPodparcie(u, jakoTekst(wartosc, gdzie, Object.keys(PODPARCIA) as IdPodparcia[]));

    if (a === 'zestawy' && sam) {
      const nr = Number(b);

      if (!u.przypadki[nr]) throw new BladNarzedzia(`Nie ma zestawu ${b}. Są od 0 do ${u.przypadki.length - 1}.`);

      if (c === 'nazwa') return { ...u, przypadki: u.przypadki.map((p, i) => (i === nr ? { ...p, nazwa: String(wartosc) } : p)) };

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

    return { d: nazwa === undefined ? po : { ...po, przypadki: po.przypadki.map((p, i) => (i === nr ? { ...p, nazwa: String(nazwa) } : p)) }, id: String(nr) };
  },
  usun: (u, id) => {
    const nr = Number(id);

    if (!sam || !u.przypadki[nr]) throw new BladNarzedzia(`Nie ma zestawu „${id}”.`);

    if (u.przypadki.length < 2) throw new BladNarzedzia('Ostatniego zestawu sił się nie usuwa.');

    return usunZestaw(u, nr);
  },
});
