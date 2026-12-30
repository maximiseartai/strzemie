/** Czas jednej klatki przy przeciąganiu otworu: siatka, rozwiązanie i to, co widać. Mierzy `npm run szybkosc`. */
import { expect } from 'vitest';
import { limitCzasu, mierz } from '../../silnik/testy/szybkosc.ts';
import { nitki, podpowiedzKratownice, policz, policzKratownice, polePlyty, poleTarczy, stanPlyty, stanTarczy, trajektorie, zbrojeniePlyty, zbrojenieTarczy } from '../src/index.ts';
import { belkaSciana, okno, plyta, prostokat } from './pomoc.ts';

/** Najkrótszy czas jednej klatki, ms. Otwór jest za każdym razem w nowym miejscu. */
const klatka = (f: (i: number) => void): number => Math.min(...Array.from({ length: 40 }, (_, i) => { const t = performance.now(); f(i); return performance.now() - t; }));

mierz('ściana z otworem, trajektorie, nitki, zbrojenie i kratownica w 40 ms', () => {
  const zOtworem = (i: number) => belkaSciana({ otwory: [okno(1.5 + 0.02 * i, 1, 1.5, 1.2)] });
  const start = policz(zOtworem(0));
  if (!start.ok) throw new Error();
  const kratownica = podpowiedzKratownice(start, stanTarczy(start, [1]), [1])!;
  expect(klatka((i) => {
    const p = zOtworem(i);
    const w = policz(p);
    if (!w.ok) throw new Error();
    const s = stanTarczy(w, [1]);
    poleTarczy(w, s, 'sigma2');
    trajektorie(w, s);
    nitki(w, s, [1]);
    zbrojenieTarczy(w, [s]);
    policzKratownice(p, [1], kratownica);
  })).toBeLessThan(limitCzasu(40));
});

const naObwodzie = (tylkoDociska?: true) => (['dol', 'prawa', 'gora', 'lewa'] as const).map((krawedz) => ({ id: krawedz, rodzaj: 'krawedz' as const, krawedz, ugiecie: 'zablokowany' as const, obrot: 'wolny' as const, ...(tylkoDociska ? { tylkoDociska } : {}) }));
const zOtworem = (i: number, tylkoDociska?: true) => plyta({ obrys: prostokat(6, 5), otwory: [okno(1.5 + 0.02 * i, 1.5, 1.2, 1)], podpory: naObwodzie(tylkoDociska), obciazenia: [{ id: 'q', rodzaj: 'powierzchniowe', przypadek: 'P', q: 10 }] });

function klatkaPlyty(tylkoDociska?: true): number {
  return klatka((i) => {
    const w = policz(zOtworem(i, tylkoDociska));
    if (!w.ok) throw new Error();
    const s = stanPlyty(w, [1]);
    polePlyty(w, s, 'Mx');
    zbrojeniePlyty(w, [s]);
  });
}

mierz('płyta z otworem i zbrojenie w 50 ms', () => expect(klatkaPlyty()).toBeLessThan(limitCzasu(50)));
mierz('płyta z otworem, która unosi się z podpór, w 100 ms', () => expect(klatkaPlyty(true)).toBeLessThan(limitCzasu(100)));
