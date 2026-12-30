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

/**
 * Ta sama wielkość w tym samym miejscu na coraz gęstszych siatkach: MPa największego naprężenia głównego albo kNm/m największego momentu głównego.
 * Tam, gdzie wynik jest prawdziwy, liczby się nie zmieniają. Pod siłą w punkcie i we wklęsłym narożu rosną bez końca.
 * Trwa kilkaset milisekund, więc tylko na żądanie. `gestosci` od najrzadszej, jak w `OpcjeObliczen`. `null` poza betonem albo gdy powierzchnia nie stoi.
 */
export function zaleznoscOdSiatki(p: Powierzchnia, mnozniki: readonly number[], miejsce: Punkt, gestosci: readonly number[] = [1, 2, 4]): WartoscNaSiatce[] | null {
  const wynik: WartoscNaSiatce[] = [];
  for (const gestosc of gestosci) {
    const w = policz(p, { gestosc });
    if (!w.ok) return null;
    let glowne: [number, number];
    if (w.praca === 'tarcza') {
      const v = wPunkcieTarczy(w, stanTarczy(w, mnozniki), miejsce);
      if (!v) return null;
      glowne = [v.s1, v.s2];
    } else {
      const v = wPunkciePlyty(w, stanPlyty(w, mnozniki), miejsce);
      if (!v) return null;
      const [srodek, promien] = [(v.Mx + v.My) / 2, Math.hypot((v.Mx - v.My) / 2, v.Mxy)];
      glowne = [srodek + promien, srodek - promien];
    }
    wynik.push({ siatka: w.siatka, trojkatow: w.siatka.trojkaty.length / 3, wartosc: Math.abs(glowne[0]) > Math.abs(glowne[1]) ? glowne[0] : glowne[1] });
  }
  return wynik;
}

