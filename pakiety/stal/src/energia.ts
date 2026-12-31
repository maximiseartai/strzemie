import { dodajPasmowo, kombinacja, nowaPasmowa, rozlozLDL, rozwiazLDL, type MacierzPasmowa } from './pasmo.ts';

export interface SztywnosciNaZwichrzenie {
  EIz: number;
  GIt: number;
  EIw: number;
}

export interface TrzymanieZBoku {
  wysokosc: number;
  gdzie: 'wszedzie' | readonly number[];
}

export interface SilaSkupiona {
  x: number;
  P: number;
  wysokosc: number;
}

export type KoniecZBoku = 'widelki' | 'utwierdzony' | 'wolny';

const WIDELKI = ['widelki', 'widelki'] as const;

export interface BelkaNaZwichrzenie {
  L: number;
  sztywnosci: SztywnosciNaZwichrzenie;
  moment: (x: number) => number;
  obciazenie: { q: (x: number) => number; wysokosc: number };
  sciskanie?: { N: (x: number) => number; promien2: number };
  konce?: readonly [KoniecZBoku, KoniecZBoku];
  sily: readonly SilaSkupiona[];
  trzymanie: TrzymanieZBoku | null;
}

export interface PunktPostaci {
  x: number;
  u: number;
  fi: number;
}

export interface Zwichrzenie {
  mnoznik: number;
  postac: PunktPostaci[];
}

const NA_WEZEL = 4;

const PASMO = 2 * NA_WEZEL - 1;

const NAJMNIEJ_ELEMENTOW = 24;

const NAJMNIEJ_W_ODCINKU = 6;

const DOKLADNOSC = 1e-11;

const PUNKTOW_POSTACI = 48;

const GAUSS = [
  { t: 0.5 - 0.430568155797026, w: 0.173927422568727 }, { t: 0.5 - 0.169990521792428, w: 0.326072577431273 },
  { t: 0.5 + 0.169990521792428, w: 0.326072577431273 }, { t: 0.5 + 0.430568155797026, w: 0.173927422568727 },
] as const;

type Ksztalt = readonly [number, number, number, number];

const hermite = (t: number, l: number): Ksztalt => [1 - 3 * t ** 2 + 2 * t ** 3, l * (t - 2 * t ** 2 + t ** 3), 3 * t ** 2 - 2 * t ** 3, l * (t ** 3 - t ** 2)];

const pochodna = (t: number, l: number): Ksztalt => [(6 * t ** 2 - 6 * t) / l, 1 - 4 * t + 3 * t ** 2, (6 * t - 6 * t ** 2) / l, 3 * t ** 2 - 2 * t];

const krzywizna = (t: number, l: number): Ksztalt => [(12 * t - 6) / l ** 2, (6 * t - 4) / l, (6 - 12 * t) / l ** 2, (6 * t - 2) / l];

const przesuniecia = ([a, b, c, d]: Ksztalt): readonly number[] => [a, b, 0, 0, c, d, 0, 0];

const obroty = ([a, b, c, d]: Ksztalt): readonly number[] => [0, 0, a, b, 0, 0, c, d];

function podziel({ L, trzymanie, sily }: BelkaNaZwichrzenie): number[] {
  const stezone = trzymanie === null || trzymanie.gdzie === 'wszedzie' ? [] : trzymanie.gdzie;
  const punkty = [...stezone, ...sily.map((s) => s.x)].filter((x) => x > 0 && x < L);
  const granice = [...new Set([0, ...punkty, L])].toSorted((a, b) => a - b);

  return granice.flatMap((a, i) => {
    const b = granice[i + 1];

    if (b === undefined) return [a];
    const n = Math.max(NAJMNIEJ_W_ODCINKU, Math.ceil(((b - a) / L) * NAJMNIEJ_ELEMENTOW));

    return Array.from({ length: n }, (_, k) => a + ((b - a) * k) / n);
  });
}

function zlozMacierze({ sztywnosci: { EIz, GIt, EIw }, moment, obciazenie: { q, wysokosc }, sily, trzymanie, sciskanie }: BelkaNaZwichrzenie, wezly: readonly number[]): [MacierzPasmowa, MacierzPasmowa] {
  const zs = trzymanie?.wysokosc ?? 0;
  const [K, Kg] = [nowaPasmowa(NA_WEZEL * wezly.length, PASMO), nowaPasmowa(NA_WEZEL * wezly.length, PASMO)];

  for (let e = 0; e + 1 < wezly.length; e++) {
    const [x0, l] = [wezly[e]!, wezly[e + 1]! - wezly[e]!];

    for (const { t, w } of GAUSS) {
      const [d0, d1, d2] = [obroty(hermite(t, l)), obroty(pochodna(t, l)), obroty(krzywizna(t, l))];
      const srodkowe = przesuniecia(krzywizna(t, l)).map((v, i) => v - zs * d2[i]!);
      const x = x0 + t * l;
      const [M, dx, qx] = [moment(x), w * l, q(x)];
      const N = sciskanie?.N(x) ?? 0;
      const nachylenie = N === 0 ? [] : przesuniecia(pochodna(t, l)).map((v, i) => v - zs * d1[i]!);

      for (let i = 0; i < 2 * NA_WEZEL; i++) {
        for (let j = 0; j <= i; j++) {
          const [wi, wj] = [NA_WEZEL * e + i, NA_WEZEL * e + j];
          dodajPasmowo(K, wi, wj, dx * (EIz * srodkowe[i]! * srodkowe[j]! + EIw * d2[i]! * d2[j]! + GIt * d1[i]! * d1[j]!));
          dodajPasmowo(Kg, wi, wj, dx * (M * (srodkowe[i]! * d0[j]! + d0[i]! * srodkowe[j]!) - qx * wysokosc * d0[i]! * d0[j]! - (N === 0 ? 0 : N * (nachylenie[i]! * nachylenie[j]! + sciskanie!.promien2 * d1[i]! * d1[j]!))));
        }
      }
    }
  }

  for (const s of sily) {
    const stopien = NA_WEZEL * wezly.indexOf(s.x) + 2;
    dodajPasmowo(Kg, stopien, stopien, -s.P * s.wysokosc);
  }

  return [K, Kg];
}

function trzymane({ L, trzymanie, konce = WIDELKI }: BelkaNaZwichrzenie, wezly: readonly number[]): number[] {
  const punkty = trzymanie?.gdzie ?? [];

  return wezly.flatMap((x, w) => {
    const koniec = x === 0 ? konce[0] : x === L ? konce[1] : 'wolny';
    const naPodporze = koniec !== 'wolny';
    const nachylenia = koniec === 'utwierdzony' ? [1, 3] : [];
    const pas = punkty === 'wszedzie' ? [0, 1] : naPodporze || punkty.includes(x) ? [0] : [];

    return [...new Set([...pas, ...(naPodporze ? [2] : []), ...nachylenia])].map((k) => NA_WEZEL * w + k);
  });
}

function odbierz(m: MacierzPasmowa, stopnie: readonly number[], naPrzekatnej: number): void {
  const s = m.pasmo + 1;

  for (const i of stopnie) {
    for (let k = 0; k <= m.pasmo; k++) {
      if (i - k >= 0) m.a[i * s + k] = 0;

      if (i + k < m.n) m.a[(i + k) * s + k] = 0;
    }

    m.a[i * s] = naPrzekatnej;
  }
}

function najmniejszyMnoznik(ileUjemnych: (mnoznik: number) => number, najwiecej: number, dokladnosc = DOKLADNOSC): number | null {
  let dol = 0;
  let gora = najwiecej;

  if (ileUjemnych(gora) === 0) return null;

  while (gora > 1e-9 * najwiecej && ileUjemnych(gora / 4) > 0) gora /= 4;
  dol = gora / 4;

  while (gora - dol > dokladnosc * gora) {
    const srodek = (dol + gora) / 2;

    if (srodek === dol || srodek === gora) break;

    if (ileUjemnych(srodek) > 0) gora = srodek;
    else dol = srodek;
  }

  return dol;
}

function postacWlasna(K: MacierzPasmowa, Kg: MacierzPasmowa, mnoznik: number, zajete: readonly number[]): Float64Array {
  const m = kombinacja(K, Kg, mnoznik);
  rozlozLDL(m);
  let v: Float64Array = Float64Array.from({ length: K.n }, (_, i) => (zajete.includes(i) ? 0 : 1 + (i % 7) / 10));

  for (let krok = 0; krok < 4; krok++) {
    v = rozwiazLDL(m, v);
    const najwiekszy = v.reduce((s, q) => Math.max(s, Math.abs(q)), 0);
    v = v.map((q) => q / najwiekszy);
  }

  return v;
}

function probkuj({ L, trzymanie }: BelkaNaZwichrzenie, wezly: readonly number[], v: Float64Array): PunktPostaci[] {
  const zs = trzymanie?.wysokosc ?? 0;
  let e = 0;

  return Array.from({ length: PUNKTOW_POSTACI + 1 }, (_, k) => {
    const x = (L * k) / PUNKTOW_POSTACI;

    while (e + 2 < wezly.length && x > wezly[e + 1]!) e++;
    const l = wezly[e + 1]! - wezly[e]!;
    const N = hermite((x - wezly[e]!) / l, l);
    const zbierz = (od: number): number => N[0] * v[NA_WEZEL * e + od]! + N[1] * v[NA_WEZEL * e + od + 1]! + N[2] * v[NA_WEZEL * (e + 1) + od]! + N[3] * v[NA_WEZEL * (e + 1) + od + 1]!;
    const fi = zbierz(2);

    return { x, u: zbierz(0) - zs * fi, fi };
  });
}

function doJednosci(postac: PunktPostaci[], polowaWysokosci: number): PunktPostaci[] {
  const najwiekszy = postac.flatMap(({ u, fi }) => [u + polowaWysokosci * fi, u - polowaWysokosci * fi]).reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0);

  return postac.map(({ x, u, fi }) => ({ x, u: u / najwiekszy, fi: fi / najwiekszy }));
}

export function zwichrzenieZEnergii(belka: BelkaNaZwichrzenie, najwiekszyMnoznik: number, polowaWysokosci: number): Zwichrzenie | null {
  const wezly = podziel(belka);
  const [K, Kg] = zlozMacierze(belka, wezly);
  const zajete = trzymane(belka, wezly);
  odbierz(K, zajete, 1);
  odbierz(Kg, zajete, 0);
  const mnoznik = najmniejszyMnoznik((m) => rozlozLDL(kombinacja(K, Kg, m)), najwiekszyMnoznik);

  return mnoznik === null ? null : { mnoznik, postac: doJednosci(probkuj(belka, wezly, postacWlasna(K, Kg, mnoznik, zajete)), polowaWysokosci) };
}

const DO_SPRAWDZENIA = 1e-7;

export function mnoznikKrytyczny(belka: BelkaNaZwichrzenie, najwiekszyMnoznik: number): number | null {
  const wezly = podziel(belka);
  const [K, Kg] = zlozMacierze(belka, wezly);
  const zajete = trzymane(belka, wezly);
  odbierz(K, zajete, 1);
  odbierz(Kg, zajete, 0);
  const bufor = nowaPasmowa(K.n, K.pasmo);

  return najmniejszyMnoznik((m) => rozlozLDL(kombinacja(K, Kg, m, bufor)), najwiekszyMnoznik, DO_SPRAWDZENIA);
}
