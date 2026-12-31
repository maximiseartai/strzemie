import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sprawdzarka, wykrywalnosc, zlozDane, type Ocena, type Wyniki, type Zadanie } from '../src/index.ts';
import { ELEMENTY } from '../src/elementy.ts';
import { temat, warianty } from './pomoc.ts';

const trzyCyfry = (v: number): number => Number(v.toPrecision(3));
const zebro = temat('zebro');
const [, , , , , , siodmy] = warianty(zebro, 7);
const sprawdz = sprawdzarka(zebro, siodmy!);
const klucz = siodmy!.wyniki;
const jedna = (wielkosc: string, v: number): Ocena | undefined => sprawdz({ [wielkosc]: v })[wielkosc];

describe('kolejność odpowiedzi', () => {
  it('dobrze, zły znak, typowy błąd, zła jednostka, nie zgadza się', () => {
    const teowa = temat('teowa');
    const [w] = warianty(teowa, 1);
    const reakcje: Zadanie = { ...teowa, pytania: [{ wielkosc: 'R_A', tolerancja: 0.02, punkty: 1 }] };
    const R = w!.wyniki.R_A!;
    const oceny = [R, -R, 1000 * R, 1.31 * R].map((v) => sprawdzarka(reakcje, w!)({ R_A: v }).R_A);
    expect(oceny).toEqual([{ rodzaj: 'dobrze' }, { rodzaj: 'znak' }, { rodzaj: 'jednostka', razy: 1000 }, { rodzaj: 'nie' }]);
    expect(jedna('M_Ed', klucz.M_Ed! * 1.019)).toEqual({ rodzaj: 'dobrze' });
    expect(jedna('A_s1', klucz.A_s1! * 100)).toEqual({ rodzaj: 'jednostka', razy: 100 });
  });

  it('moment nad podporą można wpisać z minusem i bez', () => {
    for (const znak of [1, -1]) expect(jedna('M_Ed_podpora', znak * klucz.M_Ed_podpora!)).toEqual({ rodzaj: 'dobrze' });
  });
});

describe('jeden błąd nie psuje reszty', () => {
  // Rachunek studenta na kartce: zły moment, a dalej wszystko dobrze.
  const M = 1.3 * klucz.M_Ed!;
  const fcd = 30 / 1.4;
  const mi = (M * 1e6) / (fcd * 250 * klucz.d! ** 2);
  const ksi = 1 - Math.sqrt(1 - 2 * mi);
  const As = (M * 1e6) / ((1 - ksi / 2) * klucz.d! * (500 / 1.15)) / 100;

  it('dalsze kroki liczy od liczby studenta i pokazuje, gdzie leży błąd', () => {
    const oceny = sprawdz({ M_Ed: M, V_Ed: klucz.V_Ed!, ksi: trzyCyfry(ksi), A_s1: trzyCyfry(As) });
    expect(oceny).toEqual({ M_Ed: { rodzaj: 'nie' }, V_Ed: { rodzaj: 'dobrze' }, ksi: { rodzaj: 'dalej', od: 'M_Ed' }, A_s1: { rodzaj: 'dalej', od: 'M_Ed' } });
  });

  it('bez złego momentu te same dalsze liczby są po prostu złe', () => {
    expect(sprawdz({ M_Ed: klucz.M_Ed!, ksi: trzyCyfry(ksi) }).ksi).toEqual({ rodzaj: 'nie' });
  });

  it('na każdej belce: z większym momentem liczy się d ze wzoru i d po dołożeniu drugiego rzędu prętów', () => {
    const fcd = { 'C25/30': 25 / 1.4, 'C30/37': 30 / 1.4 };
    const z: Zadanie = { ...zebro, typoweBledy: [] };
    for (const w of warianty(z, 40)) {
      const [zlyM, d] = [1.3 * w.wyniki.M_Ed_podpora!, w.wyniki.d_podpora!];
      const fc = fcd[w.parametry.beton as keyof typeof fcd];
      const zleKsi = 1 - Math.sqrt(1 - (2 * zlyM * 1e6) / (fc * 250 * d * d));
      if (!Number.isFinite(zleKsi) || zleKsi > 0.49) continue;
      const oceny = sprawdzarka(z, w)({ M_Ed_podpora: zlyM, ksi_podpora: trzyCyfry(zleKsi), A_s1_podpora: trzyCyfry((zlyM * 1e6) / ((1 - zleKsi / 2) * d * (500 / 1.15)) / 100) });
      expect([oceny.ksi_podpora, oceny.A_s1_podpora], `numer ${w.numer}`).toEqual([{ rodzaj: 'dalej', od: 'M_Ed_podpora' }, { rodzaj: 'dalej', od: 'M_Ed_podpora' }]);
    }
  });

  it('druga pomyłka po pierwszej też wychodzi, a pole prętów bierze się już od złego ξ', () => {
    const zleKsi = 1.4 * ksi;
    const oceny = sprawdz({ M_Ed: M, ksi: zleKsi, A_s1: (M * 1e6) / ((1 - zleKsi / 2) * klucz.d! * (500 / 1.15)) / 100 });
    expect([oceny.ksi, oceny.A_s1?.rodzaj]).toEqual([{ rodzaj: 'nie' }, 'dalej']);
  });

  it('zła reakcja przenosi się na momenty', () => {
    const z = temat('gerbera');
    const [w] = warianty(z, 1);
    const { q, L1, c, P } = w!.parametry as Record<'q' | 'L1' | 'c' | 'P', number>;
    const A = 1.1 * w!.wyniki.R_A!;
    // Największy moment jest pod siłą albo tam, gdzie siła poprzeczna z tej reakcji przechodzi przez zero.
    const x = [A / q, (A - P) / q].find((v, i) => (i === 0 ? v <= c : v >= c && v <= L1)) ?? c;
    const Mmax = A * x - (q * x * x) / 2 - (x > c ? P * (x - c) : 0);
    expect(sprawdzarka(z, w!)({ R_A: A, M_max: trzyCyfry(Mmax) }).M_max).toEqual({ rodzaj: 'dalej', od: 'R_A' });
  });

  it('teownik: zła wysokość użyteczna przechodzi do μ, ξ i A_s1', () => {
    const z = temat('teowa');
    const [w] = warianty(z, 1);
    const { d, M_Ed, mi: dobreMi } = w!.wyniki as Record<string, number>;
    const zleD = d! * 0.9;
    const zleMi = dobreMi! / 0.81;
    const zleKsi = 1 - Math.sqrt(1 - 2 * zleMi);
    const oceny = sprawdzarka(z, w!)({ M_Ed: M_Ed!, d: zleD, mi: trzyCyfry(zleMi), ksi: trzyCyfry(zleKsi), A_s1: (M_Ed! * 1e6) / ((1 - zleKsi / 2) * zleD * (500 / 1.15)) / 100 });
    expect([oceny.d, oceny.mi, oceny.ksi, oceny.A_s1]).toEqual([{ rodzaj: 'nie' }, ...Array(3).fill({ rodzaj: 'dalej', od: 'd' })]);
  });
});

/** Kartka studenta, który zrobił jeden błąd: wszystkie liczby z tym błędem, zaokrąglone do trzech cyfr. Liczy się nazwa przy pierwszej złej. */
function dopiszSkutecznosc(wynik: { nazwa: string; widoczny: number; nazwany: number }[], z: Zadanie, belki: ReturnType<typeof warianty>): void {
  for (const w of belki) {
    const ocen = sprawdzarka(z, w);
    z.typoweBledy.forEach((b, i) => {
      const dane = zlozDane(z, w.parametry, b.zmiana);
      const zle = dane && ELEMENTY.belka.policzZBledem(dane)?.wyniki;
      if (!zle) return;
      const odpowiedzi: Wyniki = Object.fromEntries(z.pytania.flatMap((p) => (zle[p.wielkosc] === undefined ? [] : [[p.wielkosc, trzyCyfry(zle[p.wielkosc]!)]])));
      const pierwsza = Object.values(ocen(odpowiedzi)).find((o) => o.rodzaj !== 'dobrze');
      if (!pierwsza) return;
      wynik[i]!.widoczny++;
      if (pierwsza.rodzaj === 'blad' && pierwsza.nazwa === b.nazwa) wynik[i]!.nazwany++;
    });
  }
}

describe.each(['gerbera', 'teowa', 'zebro'] as const)('typowe błędy na 60 belkach, %s', (nazwa) => {
  const z = temat(nazwa);
  const wynik = z.typoweBledy.map((b) => ({ nazwa: b.nazwa, widoczny: 0, nazwany: 0 }));

  it.each([0, 20, 40])('kartki do 20 belek od numeru %i', (od) => {
    dopiszSkutecznosc(wynik, z, warianty(z, 60).slice(od, od + 20));
    expect(wynik.some((w) => w.widoczny > 0)).toBe(true);
  });

  it('co najmniej 95% widocznych błędów dostaje swoją nazwę', () => {
    // Liczby do dokumentacji: docs/ZADANIA.md.
    if (process.env.SKUTECZNOSC) writeFileSync(`${process.env.SKUTECZNOSC}/${nazwa}.json`, JSON.stringify(wynik, null, 1));
    const suma = (k: 'widoczny' | 'nazwany') => wynik.reduce((s, w) => s + w[k], 0);
    expect(suma('nazwany') / suma('widoczny')).toBeGreaterThanOrEqual(0.95);
  });
});

describe('ostrzeżenie dla układającego', () => {
  it('mówi, których błędów nie wykryje żadne pytanie, a które pytanie by pomogło', () => {
    const z: Zadanie = { ...zebro, pytania: zebro.pytania.filter((p) => p.wielkosc === 'M_Ed' || p.wielkosc === 'A_s1') };
    const wynik = Object.fromEntries(wykrywalnosc(z, warianty(z, 20)).map((w) => [w.nazwa, w.udzial]));
    expect(wynik['pominięty ciężar własny']!.M_Ed).toBe(1);
    const gamma = wynik['γ_C = 1,5 zamiast 1,4']!;
    expect([gamma.M_Ed, gamma.A_s1, gamma.ksi]).toEqual([0, 0, 1]);
  });
});
