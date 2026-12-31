import type { PretModelu } from '../model.ts';
import { wiersz } from '../osie.ts';
import { skrajneN, sredniaN, wytnij } from './podzial.ts';
import type { Stan } from './rozwiaz.ts';
import { NA_PRZEDZIAL, WIELKOSCI, WSPOLCZYNNIKI } from './pret.ts';
import { macierzZSila, podatnoscZginania, type SilaPodluzna } from './pret-sciskany.ts';

const R = 12;

const KONIEC = 6;

const DLUGOSC_BEZ_STRATY_CYFR = 6;

const NAJWIEKSZA_SMUKLOSC = 2000;

const naciag = (p: PretModelu, rozciaganie: number): number => p.L * Math.sqrt(Math.max(0, rozciaganie) * podatnoscZginania(p));

export function najwyzejJakStruna(p: PretModelu, rozciaganie: number): PretModelu {
  const kL = naciag(p, rozciaganie);

  if (!(kL > NAJWIEKSZA_SMUKLOSC)) return p;
  const ile = (NAJWIEKSZA_SMUKLOSC / kL) ** 2;
  const { podatnosc: c } = p;

  return { ...p, podatnosc: { ...c, c11: ile * c.c11, c12: ile * c.c12, c22: ile * c.c22 } };
}

export const jestNaciagniety = (p: PretModelu, rozciaganie: number): boolean => naciag(p, rozciaganie) > DLUGOSC_BEZ_STRATY_CYFR * (1 + 1e-9);

export const kawalkiNaciagnietego = (p: PretModelu, rozciaganie: number): number =>
  Math.max(1, Math.ceil(Math.min(NAJWIEKSZA_SMUKLOSC, naciag(p, rozciaganie)) / DLUGOSC_BEZ_STRATY_CYFR));

export interface MacierzNaciagnietego {
  k: Float64Array;
  ujemne: number;
  logarytm: number;
}

function polacz(lewy: MacierzNaciagnietego, prawy: MacierzNaciagnietego): MacierzNaciagnietego {
  const [a, b] = [lewy.k, prawy.k];
  const k = new Float64Array(R * R);
  const srodek = new Float64Array(KONIEC * KONIEC);
  const zKoncami = new Float64Array(KONIEC * R);
  let [ujemne, logarytm] = [lewy.ujemne + prawy.ujemne, lewy.logarytm + prawy.logarytm];

  for (let i = 0; i < KONIEC; i++) {
    for (let j = 0; j < KONIEC; j++) {
      k[i * R + j] = a[i * R + j]!;
      k[(i + KONIEC) * R + j + KONIEC] = b[(i + KONIEC) * R + j + KONIEC]!;
      srodek[i * KONIEC + j] = a[(i + KONIEC) * R + j + KONIEC]! + b[i * R + j]!;
      zKoncami[i * R + j] = a[(i + KONIEC) * R + j]!;
      zKoncami[i * R + j + KONIEC] = b[i * R + j + KONIEC]!;
    }
  }

  const pelne = Array.from({ length: KONIEC }, (_, i) => Math.abs(srodek[i * KONIEC + i]!));

  for (let s = 0; s < KONIEC; s++) {
    if (pelne[s] === 0) continue;
    const przekatna = srodek[s * KONIEC + s]! || -1e-14 * pelne[s]!;

    if (przekatna < 0) ujemne++;
    logarytm += Math.log(Math.abs(przekatna));

    for (let i = 0; i < R; i++) {
      const c = zKoncami[s * R + i]! / przekatna;

      if (c !== 0) for (let j = 0; j < R; j++) k[i * R + j]! -= c * zKoncami[s * R + j]!;
    }

    for (let i = s + 1; i < KONIEC; i++) {
      const c = srodek[i * KONIEC + s]! / przekatna;

      if (c === 0) continue;

      for (let j = s; j < KONIEC; j++) srodek[i * KONIEC + j]! -= c * srodek[s * KONIEC + j]!;

      for (let j = 0; j < R; j++) zKoncami[i * R + j]! -= c * zKoncami[s * R + j]!;
    }
  }

  return { k, ujemne, logarytm };
}

const jednakowaNaDlugosci = (sila: SilaPodluzna): boolean => sila.every((v, i) => v === (i % 3 === 0 ? sila[0] : 0));

const NAJWIECEJ_PODZIALOW = 8;

function zPolowek(p: PretModelu, granice: Float64Array, sila: SilaPodluzna, mnoznik: number, podzialow: number): MacierzNaciagnietego {
  if (!jestNaciagniety(p, mnoznik * skrajneN(granice, sila).max)) return { k: macierzZSila(p, granice, sila, mnoznik), ujemne: 0, logarytm: 0 };
  const polowa = { ...p, L: p.L / 2 };

  if (jednakowaNaDlugosci(sila)) {
    const jedna = zPolowek(polowa, Float64Array.of(0, polowa.L), sila.slice(0, 3), mnoznik, podzialow);

    return polacz(jedna, jedna);
  }

  if (podzialow === 0) return zPolowek(p, Float64Array.of(0, p.L), Float64Array.of(sredniaN(granice, sila), 0, 0), mnoznik, 0);
  const [lewa, prawa] = [wytnij(granice, sila, 0, polowa.L), wytnij(granice, sila, polowa.L, p.L)];

  return polacz(zPolowek(polowa, lewa.granice, lewa.sila, mnoznik, podzialow - 1), zPolowek(polowa, prawa.granice, prawa.sila, mnoznik, podzialow - 1));
}

export const macierzNaciagnietego = (p: PretModelu, granice: Float64Array, sila: SilaPodluzna, mnoznik: number): MacierzNaciagnietego =>
  zPolowek(p, granice, sila, mnoznik, NAJWIECEJ_PODZIALOW);

type Kawalek = ReturnType<typeof wytnij>;

export interface PretPrzeciety {
  polowa: PretModelu;
  lewa: Kawalek;
  prawa: Kawalek | 'taka sama';
}

export function przetnij(p: PretModelu, granice: Float64Array, sila: SilaPodluzna): PretPrzeciety {
  const polowa = { ...p, L: p.L / 2 };

  return { polowa, lewa: wytnij(granice, sila, 0, polowa.L), prawa: jednakowaNaDlugosci(sila) ? 'taka sama' : wytnij(granice, sila, polowa.L, p.L) };
}

export function macierzZeSrodkiem({ polowa, lewa, prawa }: PretPrzeciety, mnoznik: number): MacierzNaciagnietego {
  const pierwsza = macierzNaciagnietego(polowa, lewa.granice, lewa.sila, mnoznik);

  return polacz(pierwsza, prawa === 'taka sama' ? pierwsza : macierzNaciagnietego(polowa, prawa.granice, prawa.sila, mnoznik));
}

export function poProstej({ osie, od, do: dokad }: PretModelu, granice: Float64Array, { ruch, W }: Pick<Stan, 'ruch' | 'W'>, gdzie: number): void {
  const L = granice[granice.length - 1]!;

  const wzdluzOsi = (wezel: number, przesuniecie: 0 | 3, os: 0 | 1 | 2): number =>
    wiersz(osie, os).reduce((suma, v, k) => suma + v * ruch[6 * wezel + przesuniecie + k]!, 0);

  for (const [wielkosc, przesuniecie, os, znak] of [['u', 0, 0, 1], ['w', 0, 1, -1], ['wbok', 0, 2, 1], ['fi', 3, 0, 1]] as const) {
    const poczatek = znak * wzdluzOsi(od, przesuniecie, os);
    const nachylenie = (znak * wzdluzOsi(dokad, przesuniecie, os) - poczatek) / L;

    for (let j = 0; j < granice.length - 1; j++) {
      const i = gdzie + j * NA_PRZEDZIAL + WIELKOSCI.indexOf(wielkosc) * WSPOLCZYNNIKI;
      W[i] = poczatek + nachylenie * granice[j]!;
      W[i + 1] = nachylenie;
    }
  }
}
