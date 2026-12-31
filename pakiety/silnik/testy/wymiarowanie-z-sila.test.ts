import { describe, expect, it } from 'vitest';
import { analizuj, wymiarujZginanie, type Projekt, type Wymiarowanie } from '../src/index.ts';
import { belkaNaPodporach, losowe } from './pomoc.ts';

const L = 6;

interface Przypadek {
  readonly b: number;
  readonly h: number;
  readonly MEd: number;
  readonly NEd: number;
}

function belka({ b, h }: Pick<Przypadek, 'b' | 'h'>): Projekt {
  return belkaNaPodporach([0, L], L, [], (p) => {
    p.przekroj = { ksztalt: 'prostokat', b, h };
    p.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, odX: 0, doX: L, liczba: 3, srednica: 20 }];
    p.obciazenia = [{ id: 'g', nazwa: 'Stałe', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: L, q1: 10, q2: 10, mimosrod: 0 }];
  });
}

function wymiarowanie(q: Przypadek): Wymiarowanie {
  const w = analizuj(belka(q));

  if (!w.ok) throw new Error(w.uwagi[0]!.tresc);

  return wymiarujZginanie(w.model, w.analiza, 'dol', undefined, q)!;
}

const symbol = (w: Wymiarowanie, s: string): number => w.kroki.find((k) => k.symbol === s)!.wynik;

function nosnoscZRownowagi({ b, h, NEd }: Przypadek, As1: number, d: number, fcd: number, fyd: number): number {
  const x = (As1 * fyd - NEd * 1e3) / (fcd * b);

  return (fcd * b * x * (h / 2 - x / 2) + As1 * fyd * (d - h / 2)) / 1e6;
}

const LOSOWE = Array.from({ length: 80 }, (_, i): Przypadek & { readonly ziarno: number } => {
  const { los } = losowe(i + 1);
  const [b, h] = [50 * (5 + Math.floor(3 * los())), 50 * (10 + Math.floor(7 * los()))];

  return { ziarno: i + 1, b, h, MEd: b * h * h * 1e-6 * (1 + 2.6 * los()), NEd: Math.round(300 * (los() - 0.5)) };
});

describe('zbrojenie na moment i siłę podłużną', () => {
  it.each(LOSOWE)('$ziarno: $b × $h, M = $MEd, N = $NEd: z tymi prętami równowaga prostokąta daje dokładnie ten moment', (q) => {
    const w = wymiarowanie(q);
    const [fcd, fyd, d] = [symbol(w, 'f_{cd}'), symbol(w, 'f_{yd}'), symbol(w, 'd')];

    expect(w.As2).toBe(0);
    expect(nosnoscZRownowagi(q, w.As1, d, fcd, fyd)).toBeCloseTo(q.MEd, 6);
  });

  it('rozciąganie dokłada prętów, ściskanie ujmuje, a bez siły wynik jest ten sam co bez niej', () => {
    const q = { b: 350, h: 600, MEd: 200 };
    const [scisk, bez, rozciag] = [-120, 0, 120].map((NEd) => wymiarowanie({ ...q, NEd }).As1) as [number, number, number];
    const w = analizuj(belka(q));

    expect(scisk).toBeLessThan(bez);
    expect(rozciag).toBeGreaterThan(bez);
    expect(w.ok && bez).toBeCloseTo(w.ok ? wymiarujZginanie(w.model, w.analiza, 'dol', undefined, { MEd: q.MEd, NEd: 0 })!.As1 : NaN, 9);
  });

  it('kroki z siłą: moment względem prętów i pręty dla samej siły sumują się do potrzebnych', () => {
    const w = wymiarowanie({ b: 350, h: 600, MEd: 214.2, NEd: 41.5 });
    const zs = (symbol(w, 'd') - 300) / 1000;

    expect(symbol(w, 'M_s')).toBeCloseTo(214.2 - 41.5 * zs, 9);
    expect(symbol(w, 'A_{s,N}')).toBeCloseTo((41.5e3 / (500 / 1.15)) / 100, 9);
    expect(symbol(w, 'A_{s1,1}') + symbol(w, 'A_{s,N}')).toBeCloseTo(symbol(w, 'A_{s1}'), 9);
  });
});
