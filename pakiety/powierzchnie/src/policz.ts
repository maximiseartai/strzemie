/** Wejście dla ekranu: jedna funkcja dla ściany i płyty, układy obciążeń i pytanie, czy wynikowi w danym miejscu można wierzyć. */
import { wPunkciePlyty, wPunkcieTarczy } from './pole.ts';
import { policzPlyte, stanPlyty, type PoliczonaPlyta } from './plyta.ts';
import type { Plyta, Powierzchnia, Punkt, Tarcza } from './schemat.ts';
import type { Siatka } from './siatka/index.ts';
import { policzTarcze, stanTarczy, type NiePoliczona, type OpcjeObliczen, type PoliczonaTarcza } from './tarcza.ts';

export function policz(p: Tarcza, opcje?: OpcjeObliczen): PoliczonaTarcza | NiePoliczona;
export function policz(p: Plyta, opcje?: OpcjeObliczen): PoliczonaPlyta | NiePoliczona;
export function policz(p: Powierzchnia, opcje?: OpcjeObliczen): PoliczonaTarcza | PoliczonaPlyta | NiePoliczona;
export function policz(p: Powierzchnia, opcje: OpcjeObliczen = {}): PoliczonaTarcza | PoliczonaPlyta | NiePoliczona {
  return p.praca === 'tarcza' ? policzTarcze(p, opcje) : policzPlyte(p, opcje);
}

/** Wszystkie obciążenia tak, jak je położono. */
export const mnoznikiTeraz = ({ przypadki }: Pick<Powierzchnia, 'przypadki'>): number[] => przypadki.map(() => 1);

export function mnoznikiKombinacji({ przypadki, kombinacje }: Pick<Powierzchnia, 'przypadki' | 'kombinacje'>, idKombinacji: string): number[] {
  const { mnozniki } = kombinacje!.find((k) => k.id === idKombinacji)!;
  return przypadki.map((p) => mnozniki[p.id] ?? 0);
}

export interface WartoscNaSiatce { trojkatow: number; wartosc: number; /** Do pokazania, na czym ta liczba stoi. */ siatka: Siatka }

export type NaSiatce = { stan: 'policzona'; wartosc: WartoscNaSiatce } | { stan: 'nieStoi' | 'pozaBetonem' };

function glowneWPunkcie(w: PoliczonaTarcza | PoliczonaPlyta, mnozniki: readonly number[], miejsce: Punkt): readonly [number, number] | null {
  if (w.praca === 'tarcza') {
    const v = wPunkcieTarczy(w, stanTarczy(w, mnozniki), miejsce);

    return v && [v.s1, v.s2];
  }
  const v = wPunkciePlyty(w, stanPlyty(w, mnozniki), miejsce);

  if (!v) return null;
  const [srodek, promien] = [(v.Mx + v.My) / 2, Math.hypot((v.Mx - v.My) / 2, v.Mxy)];

  return [srodek + promien, srodek - promien];
}

export function wartoscNaSiatce(p: Powierzchnia, mnozniki: readonly number[], miejsce: Punkt, gestosc: number): NaSiatce {
  const w = policz(p, { gestosc });

  if (!w.ok) return { stan: 'nieStoi' };
  const glowne = glowneWPunkcie(w, mnozniki, miejsce);

  if (!glowne) return { stan: 'pozaBetonem' };
  const [a, b] = glowne;

  return { stan: 'policzona', wartosc: { siatka: w.siatka, trojkatow: w.siatka.trojkaty.length / 3, wartosc: Math.abs(a) > Math.abs(b) ? a : b } };
}

/**
 * Ta sama wielkość w tym samym miejscu na coraz gęstszych siatkach: MPa największego naprężenia głównego albo kNm/m największego momentu głównego.
 * Tam, gdzie wynik jest prawdziwy, liczby się nie zmieniają. Pod siłą w punkcie i we wklęsłym narożu rosną bez końca.
 * Trwa kilkaset milisekund, więc tylko na żądanie. `gestosci` od najrzadszej, jak w `OpcjeObliczen`. `null` poza betonem albo gdy powierzchnia nie stoi.
 */
export function zaleznoscOdSiatki(p: Powierzchnia, mnozniki: readonly number[], miejsce: Punkt, gestosci: readonly number[] = [1, 2, 4]): WartoscNaSiatce[] | null {
  const wynik: WartoscNaSiatce[] = [];

  for (const gestosc of gestosci) {
    const w = wartoscNaSiatce(p, mnozniki, miejsce, gestosc);

    if (w.stan !== 'policzona') return null;
    wynik.push(w.wartosc);
  }

  return wynik;
}
