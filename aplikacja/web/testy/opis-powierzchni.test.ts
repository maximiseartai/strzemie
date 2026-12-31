import { describe, expect, it } from 'vitest';
import type { Plyta, Siatka } from '@strzemie/powierzchnie';
import { coZPrzebiciem } from '@strzemie/edycja/przebicie-plyty';
import { licz } from '@strzemie/edycja/powierzchnia-wynik';
import { plytaKwadratowa, scianaZOknem } from '@strzemie/edycja/powierzchnia-wzory';
import { izolinia, poziomy } from '../src/opis/powierzchnia/izolinie.ts';
import { opisPowierzchni } from '../src/opis/powierzchnia/tresc.ts';

const N = 40;

function kratka(): Pick<Siatka, 'x' | 'y' | 'trojkaty'> {
  const wezly = Array.from({ length: (N + 1) ** 2 }, (_, i) => ({ x: (2 * (i % (N + 1))) / N - 1, y: (2 * Math.floor(i / (N + 1))) / N - 1 }));

  const trojkaty = Array.from({ length: N * N }, (_, i) => {
    const a = Math.floor(i / N) * (N + 1) + (i % N);

    return [a, a + 1, a + N + 2, a, a + N + 2, a + N + 1];
  }).flat();

  return { x: Float64Array.from(wezly, (q) => q.x), y: Float64Array.from(wezly, (q) => q.y), trojkaty: Int32Array.from(trojkaty) };
}

const dlugosc = (l: readonly { x: number; y: number }[]): number => l.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - l[i]!.x, q.y - l[i]!.y), 0);

describe('warstwice', () => {
  it('stożek ma warstwicę, która jest jednym zamkniętym okręgiem o długości 2πr', () => {
    const siatka = kratka();
    const linie = izolinia(siatka, (i) => Math.hypot(siatka.x[i]!, siatka.y[i]!), 0.6);

    expect(linie).toHaveLength(1);
    expect(linie[0]![0]).toEqual(linie[0]!.at(-1));
    expect(dlugosc(linie[0]!)).toBeCloseTo(2 * Math.PI * 0.6, 1);

    for (const q of linie[0]!) expect(Math.hypot(q.x, q.y)).toBeCloseTo(0.6, 2);
  });

  it('siodło ma przy każdym poziomie dwie osobne linie od brzegu do brzegu', () => {
    const siatka = kratka();

    expect(izolinia(siatka, (i) => siatka.x[i]! * siatka.y[i]!, 0.3)).toHaveLength(2);
  });

  it('podział ma okrągły krok i nie wychodzi poza wartości', () => {
    expect(poziomy(0, 13.2, 6)).toEqual([2, 4, 6, 8, 10, 12]);
    expect(poziomy(-16.7, 16.7, 6)).toEqual([-15, -10, -5, 0, 5, 10, 15]);
    expect(poziomy(3, 3, 6)).toEqual([]);
  });
});

const zlecenie = { wReku: false, gestosc: 1, kratownica: true, kombinacje: null } as const;

describe('opis ściany i płyty', () => {
  it('płyta mówi, jakie ma pręty i jak się ugina, a uwagi bierze z silnika', () => {
    const p = plytaKwadratowa();
    const wynik = licz({ powierzchnia: p, ...zlecenie });
    const o = opisPowierzchni(p, wynik);

    if (o.s.stan !== 'plyta') throw new Error('Płyta się nie liczy.');
    expect(o.zdanie).toMatch(/^Najgęstsze pręty to ⌀10 co \d+\u202fmm\. Płyta bez rys ugina się o \d,\d\u202fmm\.$/);
    expect(o.uwagi.map((u) => u.tresc)).toEqual([...new Set([...o.s.w.uwagi, ...o.s.w.zbrojenie!.uwagi].map((u) => u.tresc))]);
  });

  it('słup, który przebija płytę, zmienia zdanie nad wydrukiem i podaje grubość, która wystarczy', () => {
    const slup = { id: 'S', rodzaj: 'slup', x: 3, y: 3, a: 200, b: 200, ugiecie: 'zablokowany' } as const;
    const p = { ...plytaKwadratowa(), podpory: [...plytaKwadratowa().podpory, slup], zbrojenie: { otulina: 25, srednica: 16 }, obciazenia: [{ id: 'q1', rodzaj: 'powierzchniowe', przypadek: 'z1', q: 22 }] } satisfies Plyta;
    const o = opisPowierzchni(p, licz({ powierzchnia: p, ...zlecenie }));

    if (o.s.stan !== 'plyta') throw new Error('Płyta się nie liczy.');
    const [przebity] = o.s.w.zbrojenie?.przebicie ?? [];

    expect(o.zle).toBe(true);
    expect(o.zdanie).toMatch(/^Słup 5: tu beton nie wytrzyma siły skupionej, wykorzystanie do \d+%\. /);
    expect(przebity && coZPrzebiciem(przebity)).toMatch(/^Płyta zostanie przebita, wykorzystanie to \d+%\. .*Wystarczy płyta o grubości \d{3}\u202fmm\.$/);
  });

  it('bez podpór i bez równowagi mówi powód zamiast wyniku', () => {
    const p = scianaZOknem();
    const bezPodpor = { ...p, podpory: [] };
    const najednej = { ...p, podpory: p.podpory.slice(1) };

    expect(opisPowierzchni(bezPodpor, null)).toMatchObject({ s: { stan: 'bezWyniku' }, zle: true });
    expect(opisPowierzchni(najednej, licz({ powierzchnia: najednej, ...zlecenie })).zdanie).toMatch(/^Ściana się nie trzyma\./);
  });
});
