import { describe, expect, it } from 'vitest';
import { analizuj, zaprojektujStrzemiona, type Projekt } from '../src/index.ts';
import { belkaNaPodporach, liniowe, losowe, policz, sila } from './pomoc.ts';

type Los = ReturnType<typeof losowe>;

const mocnoScinana = (r: Los, zmien: (p: Projekt) => void = () => {}): Projekt => {
  const przesla = Array.from({ length: r.z([1, 1, 2, 3]) }, () => r.miedzy(2.5, 6));
  const osie = [0];

  for (const przeslo of przesla) {
    osie.push(Math.round((osie.at(-1)! + przeslo) * 100) / 100);
  }

  const L = osie.at(-1)!;

  return belkaNaPodporach(osie, L, [liniowe('g', 'G', r.miedzy(60, 330), 0, L)], (p) => {
    p.przekroj = { ksztalt: 'prostokat', b: r.z([200, 250, 300]), h: r.z([400, 500, 600]) };
    p.materialy.beton = r.z(['C20/25', 'C25/30', 'C30/37']);

    for (const s of p.belka.podpory) s.szerokosc = r.z([200, 300, 400]);

    for (const g of p.zbrojenie.prety) Object.assign(g, { srednica: 32, liczba: 4 });
    Object.assign(p.zbrojenie.strzemiona[0]!, { srednica: r.z([8, 10, 12]), ramiona: r.z([2, 4]), rozstaw: r.z([60, 80, 100, 125, 150, 200, 250, 300]) });
    zmien(p);
  });
};

const zCot = (p: Projekt, cotTheta: number | null): Projekt => ({ ...p, parametry: { ...p.parametry, cotTheta } });

const KATY = [1, 1.15, 1.3, 1.45, 1.6, 1.8, 2];

const razy = (p: Projekt, ile: number): Projekt => ({ ...p, obciazenia: p.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, q1: o.q1 * ile, q2: o.q2 * ile } : o)) });

describe('projektowanie strzemion i warunek „Ścinanie” mówią to samo', () => {
  it('przyjęte przy podporach strzemiona spełniają warunek bez zagęszczania', () => {
    const r = losowe(5);
    let zmiazdzenieBlisko = 0;
    let obliczeniowych = 0;

    for (let k = 0; k < 260; k++) {
      const p = mocnoScinana(r);
      const przed = policz(p);
      const projekt = zaprojektujStrzemiona(przed)!;
      const zginanieDecyduje = przed.jedno('zginanie').wytezenie > 1;

      if (!projekt.strefy || zginanieDecyduje) continue;
      obliczeniowych += Number(projekt.miejsca.some((m) => m.stan === 'obliczeniowe'));
      zmiazdzenieBlisko += Number(projekt.miejsca.some((m) => m.cotTheta > 1 && m.cotTheta < 2));
      expect(projekt.zageszczone, `belka ${k}`).toEqual([]);
      const po = policz({ ...p, zbrojenie: { ...p.zbrojenie, strzemiona: projekt.strefy } });
      expect(po.jedno('scinanie').status, `belka ${k}: ${po.jedno('scinanie').opis}`).not.toBe('przekroczone');
    }

    expect(obliczeniowych).toBeGreaterThan(40);
    expect(zmiazdzenieBlisko).toBeGreaterThan(20);
  });

  it('strzemiona, które przechodzą warunek, projektowanie też uznaje', () => {
    const r = losowe(6);
    const bilans = { przeszlo: 0, nie: 0 };

    for (let k = 0; k < 120; k++) {
      const p = mocnoScinana(r);
      const w = policz(p);
      const przechodzi = w.jedno('scinanie').wytezenie <= 1;
      const { miejsca } = zaprojektujStrzemiona(w)!;
      const { rozstaw } = p.zbrojenie.strzemiona[0]!;
      const uznane = miejsca.every((m) => m.stan === 'konstrukcyjne' || (m.sPotrzebny !== null && rozstaw <= m.sPotrzebny * (1 + 1e-9)));
      bilans[przechodzi ? 'przeszlo' : 'nie']++;
      expect(uznane, `belka ${k}: wytężenie ${w.jedno('scinanie').wytezenie}, ${miejsca.map((m) => `${m.stan} ${m.sPotrzebny}`).join(', ')}`).toBe(przechodzi);
    }

    expect(Math.min(bilans.przeszlo, bilans.nie)).toBeGreaterThan(25);
  });

  it('przy potrzebnym rozstawie warunek jest wykorzystany dokładnie w całości', () => {
    const r = losowe(9);
    let zPosrednimKatem = 0;

    for (let k = 0; k < 200; k++) {
      const p = mocnoScinana(r);
      const { miejsca } = zaprojektujStrzemiona(policz(p))!;
      const potrzebne = miejsca.flatMap((m) => (m.sPotrzebny === null ? [] : [m.sPotrzebny]));

      if (potrzebne.length === 0 || miejsca.some((m) => m.stan === 'zmiazdzenie')) continue;
      zPosrednimKatem += Number(miejsca.some((m) => m.cotTheta > 1 && m.cotTheta < 2));
      p.zbrojenie.strzemiona[0]!.rozstaw = Math.min(...potrzebne);
      expect(policz(p).jedno('scinanie').wytezenie, `belka ${k}`).toBeCloseTo(1, 6);
    }

    expect(zPosrednimKatem).toBeGreaterThan(15);
  });

  it('rozstaw z rady warunku naprawdę wystarcza', () => {
    const r = losowe(8);
    let rad = 0;

    for (let k = 0; k < 260; k++) {
      const p = mocnoScinana(r);
      const { opis, status, x } = policz(p).jedno('scinanie');
      const co = /do najwyżej (\d+)/.exec(opis)?.[1];

      if (status !== 'przekroczone' || !co || Number(co) < 20) continue;
      p.zbrojenie.strzemiona[0]!.rozstaw = Number(co);
      rad++;
      const po = policz(p);
      const wTymMiejscu = po.analiza.wytezenia.scinanie.filter((_, i) => po.model.x[i] === x);
      expect(Math.max(...wTymMiejscu), `belka ${k}: ${opis}`).toBeLessThanOrEqual(1 + 1e-9);
    }

    expect(rad).toBeGreaterThan(20);
  });
});

const najmniejsze = (p: Projekt, id: string) => {
  const wytezenie = (q: Projekt) => {
    const w = analizuj(q);

    if (!w.ok) throw new Error('belka nie stoi');

    return w.analiza.sprawdzenia.find((s) => s.id === id)!.wytezenie;
  };

  return { sam: wytezenie(zCot(p, null)), reczny: Math.min(...KATY.map((c) => wytezenie(zCot(p, c)))) };
};

const wBok = (r: Los) => (p: Projekt) => {
  const g = p.obciazenia[0]!;

  if (g.rodzaj !== 'liniowe') throw new Error('obciążenie');
  p.obciazenia.push({ ...liniowe('w', 'G', r.miedzy(0.1, 0.4) * g.q1, 0, p.belka.dlugosc), kat: 90 } as typeof g);
};

const skrecana = (r: Los) => (p: Projekt) => {
  const g = p.obciazenia[0]!;

  if (g.rodzaj !== 'liniowe') throw new Error('obciążenie');
  [g.q1, g.q2, g.mimosrod] = [g.q1 / 3, g.q2 / 3, r.miedzy(20, 150)];
};

describe('cot θ dobrany przez program', () => {
  it.each([
    ['obciążenie równomierne', () => () => {}],
    ['siła blisko podpory', (r: Los) => (p: Projekt) => {
      p.obciazenia = [liniowe('g', 'G', r.miedzy(20, 120), 0, p.belka.dlugosc), sila('P', 'G', r.miedzy(0.3, 1.2), r.miedzy(100, 700))];

      for (const s of p.belka.podpory) s.zakotwienie = 1200;
    }],
  ] as const)('nie jest gorszy od żadnego wybranego ręcznie: %s', (_, zmien) => {
    const r = losowe(12);

    for (let k = 0; k < 40; k++) {
      const { sam, reczny } = najmniejsze(mocnoScinana(r, zmien(r)), 'scinanie');
      expect(sam, `belka ${k}`).toBeLessThanOrEqual(reczny * (1 + 1e-9));
    }
  });

  it.each([['z siłą z boku', 'scinanie', wBok], ['ze skręcaniem', 'scinanieISkrecanie', skrecana]] as const)('%s przechodzi zawsze, gdy przechodzi któryś ręczny', (_, id, zmien) => {
    const r = losowe(13);
    let naGranicy = 0;

    for (let k = 0; k < 24; k++) {
      const p = mocnoScinana(r, (q) => {
        zmien(r)(q);
        q.zbrojenie.prety.push({ id: 'b', polozenie: 'bok', warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: q.belka.dlugosc });
      });

      const tuzPodGranica = razy(p, 0.98 / najmniejsze(p, id).reczny);
      const { sam, reczny } = najmniejsze(tuzPodGranica, id);

      if (reczny > 1) continue;
      naGranicy += Number(reczny > 0.9);
      expect(sam, `belka ${k}, ręcznie ${reczny}`).toBeLessThanOrEqual(1 + 1e-9);
    }

    expect(naGranicy).toBeGreaterThan(12);
  });
});
