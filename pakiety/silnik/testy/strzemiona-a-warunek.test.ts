import { describe, expect, it } from 'vitest';
import { zaprojektujStrzemiona } from '../src/index.ts';
import { mocnoScinana } from './mocno-scinana.ts';
import { losowe, policz } from './pomoc.ts';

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
