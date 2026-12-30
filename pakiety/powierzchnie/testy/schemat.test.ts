import { describe, expect, it } from 'vitest';
import { policz, zPowierzchnia } from '../src/index.ts';
import { belkaSciana, okno, prostokat } from './pomoc.ts';

const bledy = (p: unknown) => zPowierzchnia.safeParse(p).error?.issues.map((i) => i.message) ?? [];

describe('dokument', () => {
  it('poprawna ściana przechodzi bez zmian', () => {
    const p = belkaSciana({ otwory: [okno(2, 1, 1.5, 1.2)] });
    expect(zPowierzchnia.parse(p)).toEqual(p);
  });

  it.each([
    ['otwór przecina krawędź', { otwory: [okno(4.5, 1, 1.5, 1.2)] }, 'wychodzi poza obrys'],
    ['otwory na sobie', { otwory: [okno(1, 1, 1.5, 1.2), okno(2, 1.5, 1.5, 1.2)] }, 'zachodzą na siebie'],
    ['otwór w otworze', { otwory: [okno(1, 0.5, 3, 2), okno(2, 1, 0.5, 0.5)] }, 'zachodzą na siebie'],
    ['obrys przecina sam siebie', { obrys: [prostokat(5.4, 3)[0]!, prostokat(5.4, 3)[2]!, prostokat(5.4, 3)[1]!, prostokat(5.4, 3)[3]!] }, 'przecina sam siebie'],
  ])('%s: kształtu nie da się wyciąć i mówi o tym też `policz`', (_, zmiana, zdanie) => {
    const p = belkaSciana(zmiana);
    expect(bledy(p).join()).toContain(zdanie);
    const w = policz(p);
    expect(w.ok).toBe(false);
    expect(w.uwagi[0]!.tresc).toContain(zdanie);
  });

  it('podpora na krawędzi, której nie ma, i siła poza krawędzią to błędy', () => {
    const p = belkaSciana();
    expect(bledy({ ...p, podpory: [{ ...p.podpory[0], krawedz: 'nie ma' }] }).join()).toContain('której nie ma');
    expect(bledy({ ...p, obciazenia: [{ id: 'F', rodzaj: 'sila', przypadek: 'P', krawedz: 'gora', s: 9, P: 1, szerokosc: 100 }] }).join()).toContain('wystaje poza krawędź');
  });
});
