import type { Calkowania } from './clebsch.ts';
import { MIARY, potegaDlugosci, potegaSztywnosci, type BelkaNaLiterach, type LiteraObciazenia, type MiaraWyniku, type NaLiterach, type NiewiadomaNaLiterach, type WarunekNaLiterach } from './literyBelki.ts';
import { iloczyn, jestZerem, mniejszy, potega, przeciwny, roznica, rowny, suma, ulamek, ZERO, type Ulamek } from './ulamek.ts';

const ZNAK_LITERY: Record<LiteraObciazenia, { licznik: string; mianownik: string }> = {
  q: { licznik: 'q', mianownik: '' },
  P: { licznik: 'P', mianownik: '' },
  M: { licznik: 'M', mianownik: '' },
  obrot: { licznik: String.raw`\Phi`, mianownik: '' },
  osiadanie: { licznik: String.raw`\Delta`, mianownik: '' },
  krzywizna: { licznik: String.raw`\alpha_t\,\Delta t`, mianownik: 'h' },
};

const KOLEJNOSC: readonly LiteraObciazenia[] = ['q', 'P', 'M', 'obrot', 'osiadanie', 'krzywizna'];

const potegaL = (n: number): string => (n <= 0 ? '' : n === 1 ? 'L' : `L^{${n}}`);

const zlozone = (czesci: readonly string[]): string => czesci.filter((c) => c !== '').join(String.raw`\,`);

interface Wyraz {
  ujemny: boolean;
  tekst: string;
}

const razem = (wyrazy: readonly Wyraz[]): string => (wyrazy.length === 0 ? '0' : wyrazy.map(({ ujemny, tekst }, i) => `${ujemny ? '-' : i > 0 ? '+' : ''} ${tekst}`).join(' ').trim());

const ulamekTex = (licznik: string, mianownik: string): string => (mianownik === '' ? licznik : String.raw`\frac{${licznik}}{${mianownik}}`);

function wyrazLitery(l: LiteraObciazenia, v: Ulamek, miara: MiaraWyniku, sztywnosc: string, reszta = ''): Wyraz {
  const [n, zEI] = [potegaDlugosci(l, miara), potegaSztywnosci(l, miara)];
  const modul = v.licznik < 0n ? -v.licznik : v.licznik;
  const licznik = zlozone([modul === 1n ? '' : String(modul), zEI > 0 ? sztywnosc : '', `${ZNAK_LITERY[l].licznik}${l === 'krzywizna' ? '' : potegaL(n)}`, l === 'krzywizna' ? potegaL(n) : '']);
  const mianownik = zlozone([v.mianownik === 1n ? '' : String(v.mianownik), ZNAK_LITERY[l].mianownik, potegaL(-n), zEI < 0 ? sztywnosc : '']);

  return { ujemny: v.licznik < 0n, tekst: zlozone([ulamekTex(licznik, mianownik), reszta]) };
}

export const naLiterachTex = (v: NaLiterach, miara: MiaraWyniku, sztywnosc: string): string => razem(KOLEJNOSC.flatMap((l) => (v[l] && !jestZerem(v[l]) ? [wyrazLitery(l, v[l], miara, sztywnosc)] : [])));

export function wielokrotnoscTex(v: Ulamek, litera: string): string {
  if (jestZerem(v)) return '0';

  const modul = v.licznik < 0n ? -v.licznik : v.licznik;
  const liczba = v.mianownik === 1n ? (modul === 1n ? '' : String(modul)) : String.raw`\tfrac{${modul}}{${v.mianownik}}`;

  return `${v.licznik < 0n ? '-' : ''}${zlozone([liczba, litera]) || '1'}`;
}

const silnia = (n: number): bigint => (n < 2 ? 1n : BigInt(n) * silnia(n - 1));

function nawias(a: Ulamek, n: number): string {
  if (n === 0) return jestZerem(a) ? '' : String.raw`\langle x - ${wielokrotnoscTex(a, 'L')}\rangle^0`;

  const podstawa = jestZerem(a) ? 'x' : String.raw`\langle x - ${wielokrotnoscTex(a, 'L')}\rangle`;

  return n === 1 ? podstawa : `${podstawa}^{${n}}`;
}

export function wzorNaLiterach({ obciazenia, niewiadome, dlugosc }: BelkaNaLiterach, calkowania: Calkowania, jak: 'symbole' | 'wartosci', sztywnosc: string): string {
  const znak = calkowania === 0 ? 1n : -1n;
  const przedKoncem = (q: { a: Ulamek }): boolean => mniejszy(q.a, dlugosc);

  const zWartoscia = (n: NiewiadomaNaLiterach, miara: MiaraWyniku, odwrocony: boolean, potegaX: number): Wyraz[] => KOLEJNOSC.flatMap((l) => {
    const v = n.wartosc[l];

    if (!v || jestZerem(v)) return [];

    return [wyrazLitery(l, iloczyn(odwrocony ? przeciwny(v) : v, ulamek(1n, silnia(potegaX))), miara, sztywnosc, nawias(n.a, potegaX))];
  });

  const wyrazNiewiadomej = (n: NiewiadomaNaLiterach): Wyraz[] => {
    const wzgledemX = n.co === 'C' || n.co === 'zalamanie' ? calkowania - 1 : n.co === 'D' ? calkowania - 2 : (n.co === 'reakcja' ? 1 : 0) + calkowania;

    if (wzgledemX < 0) return [];

    const odwrocony = (n.co === 'reakcja' || n.co === 'moment') && znak < 0n;

    if (jak === 'wartosci') return zWartoscia(n, MIARA_NIEWIADOMEJ[n.co], odwrocony, wzgledemX);

    return [{ ujemny: odwrocony, tekst: zlozone([ulamekTex(n.symbol, wzgledemX > 1 ? String(silnia(wzgledemX)) : ''), nawias(n.a, wzgledemX)]) }];
  };

  const stale = niewiadome.filter((n) => n.co === 'C' || n.co === 'D').toReversed();
  const pozostale = niewiadome.filter((n) => n.co !== 'C' && n.co !== 'D' && przedKoncem(n));

  return razem([
    ...stale.flatMap(wyrazNiewiadomej),
    ...pozostale.flatMap(wyrazNiewiadomej),
    ...obciazenia.filter((q) => przedKoncem(q) && (calkowania > 0 || q.litera !== 'krzywizna')).map((q) => wyrazLitery(q.litera, iloczyn(q.wartosc, ulamek(znak, silnia(q.stopien + calkowania))), { przesuniecieL: -q.stopien, przezSztywnosc: false }, sztywnosc, nawias(q.a, q.stopien + calkowania))),
  ]);
}

export const MIARA_NIEWIADOMEJ = { reakcja: MIARY.sila, moment: MIARY.moment, zalamanie: MIARY.obrotRazyEI, C: MIARY.obrotRazyEI, D: MIARY.ugiecieRazyEI } as const satisfies Record<NiewiadomaNaLiterach['co'], MiaraWyniku>;

const MIARA_WARUNKU = { silaZaKoncem: MIARY.sila, momentZaKoncem: MIARY.moment, przegub: MIARY.moment, obrot: MIARY.obrotRazyEI, ugiecie: MIARY.ugiecieRazyEI, sprezyna: MIARY.ugiecieRazyEI } as const satisfies Record<WarunekNaLiterach['co'], MiaraWyniku>;

export function warunekNaLiterachTex({ co, wspolczynniki, prawa }: WarunekNaLiterach, niewiadome: readonly NiewiadomaNaLiterach[], sztywnosc: string): string {
  const miara = MIARA_WARUNKU[co];

  const wyrazy = wspolczynniki.flatMap((v, i): Wyraz[] => {
    const n = niewiadome[i]!;

    if (jestZerem(v)) return [];

    const tekst = wielokrotnoscTex(v.licznik < 0n ? przeciwny(v) : v, zlozone([potegaL(miara.przesuniecieL - MIARA_NIEWIADOMEJ[n.co].przesuniecieL), n.symbol]));

    return [{ ujemny: v.licznik < 0n, tekst }];
  });

  return `${razem(wyrazy)} = ${naLiterachTex(prawa, miara, sztywnosc)}`;
}

export interface PrzedzialNaLiterach {
  od: Ulamek;
  do: Ulamek;
  moment: NaLiterach[];
}

const dwumian = (n: number, k: number): bigint => silnia(n) / (silnia(k) * silnia(n - k));

export function przedzialyNaLiterach({ obciazenia, niewiadome, dlugosc }: BelkaNaLiterach): PrzedzialNaLiterach[] {
  const czlony = [
    ...obciazenia.filter((q) => q.litera !== 'krzywizna').map((q) => ({ a: q.a, stopien: q.stopien, wartosc: { [q.litera]: q.wartosc } as NaLiterach })),
    ...niewiadome.filter((n) => n.co === 'reakcja' || n.co === 'moment').map((n) => ({ a: n.a, stopien: n.co === 'reakcja' ? 1 : 0, wartosc: n.wartosc })),
  ];

  const granice = [...niewiadome.map((n) => n.a), ...obciazenia.map((q) => q.a), ZERO, dlugosc].toSorted((p, q) => (mniejszy(p, q) ? -1 : mniejszy(q, p) ? 1 : 0)).filter((v, i, lista) => i === 0 || !rowny(v, lista[i - 1]!));

  return granice.slice(1).map((koniec, i) => {
    const od = granice[i]!;
    const czynne = czlony.filter((q) => !mniejszy(od, q.a));

    const przyPotedze = (k: number): NaLiterach => {
      const wynik: Partial<Record<LiteraObciazenia, Ulamek>> = {};

      for (const { a, stopien, wartosc } of czynne.filter((q) => q.stopien >= k)) {
        const mnoznik = iloczyn(ulamek(dwumian(stopien, k), silnia(stopien)), potega(roznica(ZERO, a), stopien - k));

        for (const l of KOLEJNOSC) if (wartosc[l]) wynik[l] = suma(wynik[l] ?? ZERO, iloczyn(wartosc[l], mnoznik));
      }

      return wynik;
    };

    return { od, do: koniec, moment: [0, 1, 2, 3].map(przyPotedze) };
  });
}

export function wielomianNaLiterachTex(wspolczynniki: readonly NaLiterach[], pochodna: 0 | 1, sztywnosc: string): string {
  return razem(wspolczynniki.flatMap((v, k) => {
    if (k < pochodna) return [];

    const zmienna = k - pochodna === 0 ? '' : k - pochodna === 1 ? 'x' : `x^{${k - pochodna}}`;

    return KOLEJNOSC.flatMap((l) => (v[l] && !jestZerem(v[l]) ? [wyrazLitery(l, pochodna === 1 ? iloczyn(v[l], ulamek(BigInt(k))) : v[l], { przesuniecieL: -k, przezSztywnosc: false }, sztywnosc, zmienna)] : []));
  }));
}
