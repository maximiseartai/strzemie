import { describe, expect, it } from 'vitest';
import { nowyProjekt, zbudujModel, type Obciazenie, type Projekt } from '../src/index.ts';
import { przygotujZginanie, type Skutek } from '../src/sgn/ukosnie.ts';
import { zakotwieniaGrup } from '../src/sgn/zakotwienie.ts';
import { przypadkiPodstawowe } from '../src/statyka/belka.ts';
import { obwiedniaSgn } from '../src/statyka/kombinacje.ts';
import { liniowe, losowe, przegubowe } from './pomoc.ts';

const wzdluz = (id: string, dzialanie: Obciazenie['dzialanie'], x: number, N: number): Obciazenie => ({ id, nazwa: id, dzialanie, rodzaj: 'sila', x, P: -N, mimosrod: 0, pochylenie: 90 });

function sciskanaBelka(ziarno: number): Projekt {
  const { miedzy } = losowe(ziarno * 7919);
  const wzor = nowyProjekt();
  const L = miedzy(4, 8);

  return {
    ...wzor, ciezarWlasny: false, przekroj: { ksztalt: 'prostokat', b: miedzy(250, 400), h: miedzy(400, 700) }, belka: { dlugosc: L, podpory: przegubowe([0, L]) },
    parametry: { ...wzor.parametry, kombinacja: '6.10' },
    obciazenia: [liniowe('g', 'G', miedzy(5, 20), 0, L), liniowe('q', 'B', miedzy(5, 20), 0, L), wzdluz('N', 'G', L, miedzy(100, 500)), wzdluz('Nq', 'B', L, miedzy(50, 200))],
    zbrojenie: { ...wzor.zbrojenie, prety: (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: L })) },
  };
}

const KOMBINACJE = [1, 1.35].flatMap((g) => [1, 1.35].flatMap((N) => [0, 1.5].flatMap((q) => [0, 1.5].map((Nq) => ({ g, N, q, Nq })))));

function wSrodku(projekt: Projekt) {
  const model = zbudujModel(projekt);
  const przypadki = przypadkiPodstawowe(model);

  if (!przypadki.ok) throw new Error('Tej belki nie da się policzyć.');
  const zginanie = przygotujZginanie(model, obwiedniaSgn(model, przypadki.wartosc), przypadki.wartosc, zakotwieniaGrup(model));
  const i = model.x.indexOf(model.projekt.belka.dlugosc / 2) >= 0 ? model.x.indexOf(model.projekt.belka.dlugosc / 2) : Math.floor(model.x.length / 2);
  const { pion, bok } = zginanie.sciskanie ?? {};

  if (!pion || !bok) throw new Error('Tej belki nic nie ściska.');
  const w = (tablica: ArrayLike<number> | null | undefined): number => tablica?.[i] ?? 0;

  const wKombinacjach = KOMBINACJE.map((razy) => {
    const suma = (co: 'M' | 'N'): number => przypadki.wartosc.reduce((s, p) => s + (p.idObciazenia === 'g' ? razy.g : p.idObciazenia === 'q' ? razy.q : p.idObciazenia === 'N' ? razy.N : razy.Nq) * w(p.sily[co]), 0);
    const [N, M] = [suma('N'), suma('M')];

    const zMimosrodami = (odchylkaWPionie: boolean): Skutek => ({
      N, M: Math.max(M - N * (w(pion.e2) + (odchylkaWPionie ? w(pion.ei) : 0)), odchylkaWPionie ? -N * pion.e0 : 0), Mbok: Math.max(-N * (w(bok.e2) + (odchylkaWPionie ? 0 : w(bok.ei))), odchylkaWPionie ? 0 : -N * bok.e0),
    });

    return Math.max(zginanie.wytezenie(i, zMimosrodami(true)), zginanie.wytezenie(i, zMimosrodami(false)));
  });

  return { obwiednia: zginanie.policz(() => 0)[i] ?? Number.NaN, wKombinacjach };
}

describe('belka ściskana: moment drugiego rzędu idzie w parze z siłą, która go wywołuje, 5.8.8.2(1)', () => {
  it.each(Array.from({ length: 24 }, (_, i) => i + 1))('belka %i: wytężenie to najgorsza z 16 kombinacji, ani mniej, ani więcej', (ziarno) => {
    const { obwiednia, wKombinacjach } = wSrodku(sciskanaBelka(ziarno));

    expect(obwiednia).toBeGreaterThanOrEqual(Math.max(...wKombinacjach) * (1 - 1e-9));
    expect(obwiednia / Math.max(...wKombinacjach)).toBeLessThan(1.01);
  });
});
