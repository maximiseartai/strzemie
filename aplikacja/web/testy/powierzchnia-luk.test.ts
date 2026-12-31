import { describe, expect, it } from 'vitest';
import { zPowierzchnia, type Plyta } from '@strzemie/powierzchnie';
import { jestPoliczone, licz } from '@strzemie/edycja/powierzchnia-wynik';
import { brzegPlyty, lezy, podeprzyjZwykle, ustawBrzeg, ustawLezenie } from '@strzemie/edycja/powierzchnia';
import { plytaKwadratowa } from '@strzemie/edycja/powierzchnia-wzory';

function okragla(n: number): Plyta {
  const obrys = Array.from({ length: n }, (_, i) => ({ id: `K${i}`, x: 3 + 3 * Math.cos((2 * Math.PI * i) / n), y: 3 + 3 * Math.sin((2 * Math.PI * i) / n) }));
  const p = podeprzyjZwykle({ ...plytaKwadratowa(), obrys, podpory: [] });

  if (p.praca !== 'plyta') throw new Error('To miała być płyta.');

  return p;
}

const uwagi = (p: Plyta): string[] => {
  const w = licz({ powierzchnia: p, wReku: false, gestosc: 1, kratownica: false, kombinacje: null });

  return jestPoliczone(w) && w.praca === 'plyta' ? w.uwagi.map((u) => u.tresc) : ['nie policzone'];
};

describe('wybór, czy brzeg płyty to łuk', () => {
  it('każda z dwóch odpowiedzi kończy pytanie i zapisuje się w dokumencie', () => {
    const p = okragla(20);

    expect(brzegPlyty(p)).toBe('niewybrany');
    expect(uwagi(p)).toHaveLength(1);

    for (const [luk, nazwa] of [[true, 'luk'], [false, 'proste']] as const) {
      const wybrana = ustawBrzeg(p, luk);

      expect(brzegPlyty(wybrana)).toBe(nazwa);
      expect(uwagi(wybrana)).toEqual([]);
      expect(zPowierzchnia.parse(wybrana)).toEqual(wybrana);
    }
  });

  it('łuk i płyta, która tylko leży, nie spotkają się w jednym dokumencie', () => {
    const lezaca = ustawLezenie(okragla(20), true);

    expect(lezy(lezaca)).toBe(true);
    expect(lezy(ustawBrzeg(lezaca, false))).toBe(true);

    for (const p of [ustawBrzeg(lezaca, true), ustawLezenie(ustawBrzeg(okragla(20), true), true)]) {
      expect(lezy(p)).toBe(false);
      expect(zPowierzchnia.safeParse(p).success).toBe(true);
    }
  });

  it('kwadrat nie pyta o łuk', () => {
    expect(brzegPlyty(plytaKwadratowa())).toBeNull();
  });
});
