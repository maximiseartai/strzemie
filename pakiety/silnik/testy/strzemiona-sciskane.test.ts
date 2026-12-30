/**
 * Pręty ściskane liczą się tylko wtedy, gdy trzymają je strzemiona co najwyżej co 15 średnic, 9.2.1.2(3). Gdy przez rzadsze strzemiona brakuje
 * nośności na zginanie, rada ma mówić o strzemionach. Każdą taką radę test wykonuje i liczy belkę od nowa.
 */
import { describe, expect, it } from 'vitest';
import { dobierzZbrojenie } from '../src/dobor/index.ts';
import type { Projekt } from '../src/index.ts';
import { belkaNaPodporach, liniowe, losowe, policz, swobodna } from './pomoc.ts';

/** 200 × 500 z C20/25, dołem 6 φ20 w dwóch rzędach, górą 3 φ16. M_Ed = 1,35·40·36/8 = 243 kNm. Pręt φ16 trzymają strzemiona co 240 mm. */
const belka = (rozstaw: number, q = 40, zmien: (p: Projekt) => void = () => {}) => swobodna(6, [liniowe('g', 'G', q, 0, 6)], (p) => {
  p.przekroj = { ksztalt: 'prostokat', b: 200, h: 500 };
  p.materialy.beton = 'C20/25';
  p.zbrojenie.prety = [
    { id: 'd1', polozenie: 'dol', warstwa: 1, liczba: 3, srednica: 20, odX: 0, doX: 6 }, { id: 'd2', polozenie: 'dol', warstwa: 2, liczba: 3, srednica: 20, odX: 0, doX: 6 },
    { id: 'g', polozenie: 'gora', warstwa: 1, liczba: 3, srednica: 16, odX: 0, doX: 6 },
  ];
  p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: 6, srednica: 10, ramiona: 2, rozstaw }];
  // O doborze ma decydować samo zginanie.
  p.parametry.ugiecieGraniczne = 1;
  p.belka.przyrostGraniczny = null;
  zmien(p);
});
const zginanie = (p: Projekt) => policz(p).jedno('zginanie');

describe('nośność psują tylko za rzadkie strzemiona', () => {
  it('rada mówi, do ilu je zagęścić i ile to da, a po zagęszczeniu belka przechodzi', () => {
    const [zla, dobra] = [zginanie(belka(250)), zginanie(belka(240))];
    expect([zla.status, dobra.status]).toEqual(['przekroczone', 'spelnione']);
    expect(zla.opis).toMatch(/pręty górne.*15 ich średnic.*9\.2\.1\.2\(3\).*Zagęść strzemiona z 250 do najwyżej 240 mm/);
    expect(zla.opis).toContain(`z ${zla.granica.toFixed(0)} do ${dobra.granica.toFixed(0)} kNm`);
    expect(zla.opis).not.toMatch(/miażdży się beton|Zwiększ/);
  });

  it('uwaga o nagłym zniszczeniu nie każe wtedy powiększać przekroju', () => {
    const uwaga = (p: Projekt) => policz(p).analiza.uwagi.find((u) => u.tresc.includes('przezbrojony'))?.tresc;
    expect(uwaga(belka(250))).toContain('Zagęść strzemiona do najwyżej 240 mm');
    expect(uwaga(belka(240))).toBeUndefined();
  });

  it('gdy zagęszczenie nie wystarczy, zostaje rada o przekroju', () => {
    const q = 60;
    expect(zginanie(belka(240, q)).status).toBe('przekroczone');
    expect(zginanie(belka(250, q)).opis).toMatch(/miażdży się beton.*Zwiększ/);
  });

  it('pierwsza propozycja doboru to same strzemiona', () => {
    const [pierwsza] = dobierzZbrojenie(belka(250)).propozycje;
    expect(pierwsza!.zmiany.map((z) => z.rodzaj)).toEqual(['strzemiona']);
    expect(pierwsza!.projekt.zbrojenie.strzemiona[0]).toMatchObject({ srednica: 10, ramiona: 2, rozstaw: 200 });
    expect(pierwsza!.pozostale).toEqual([]);
  });

  it('w belce zginanej też w bok rada jest ta sama', () => {
    const wBok = (rozstaw: number) => belka(rozstaw, 38, (p) => { p.obciazenia.push({ ...liniowe('w', 'wiatr', 0.5, 0, 6), kat: 90 } as Projekt['obciazenia'][number]); });
    expect([zginanie(wBok(250)).status, zginanie(wBok(240)).status]).toEqual(['przekroczone', 'spelnione']);
    expect(zginanie(wBok(250)).opis).toContain('Zagęść strzemiona z 250 do najwyżej 240 mm');
  });
});

it('300 losowych belek: rada o strzemionach zawsze działa, a rada o przekroju pada tylko wtedy, gdy strzemiona nie pomogą', () => {
  const r = losowe(921);
  let [strzemiona, przekroj] = [0, 0];
  for (let k = 0; k < 300; k++) {
    const osie = r.los() < 0.5 ? [0, r.miedzy(5, 8)] : [0, 6, 12];
    const L = osie.at(-1)!;
    const [fi1, fi2, dol, gora] = [r.z([20, 25]), r.z([12, 16]), r.z([5, 6, 8]), r.z([2, 3, 4])];
    const p = belkaNaPodporach(osie, L, [liniowe('g', 'G', r.miedzy(30, 110), 0, L)], (q) => {
      q.przekroj = { ksztalt: 'prostokat', b: 250, h: 450 };
      q.materialy.beton = 'C20/25';
      q.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: dol, srednica: fi1, odX: 0, doX: L }, { id: 'g', polozenie: 'gora', warstwa: 1, liczba: gora, srednica: fi2, odX: 0, doX: L }];
      q.zbrojenie.strzemiona = [0, 1].map((i) => ({ id: `s${i}`, odX: (i * L) / 2, doX: ((i + 1) * L) / 2, srednica: 10, ramiona: 2, rozstaw: r.z([200, 250, 300]) }));
    });
    const zRozstawem = (rozstaw: number): Projekt => ({ ...p, zbrojenie: { ...p.zbrojenie, strzemiona: p.zbrojenie.strzemiona.map((s) => ({ ...s, rozstaw: Math.min(s.rozstaw, rozstaw) })) } });
    const { opis, status } = zginanie(p);
    if (status !== 'przekroczone') continue;
    const do_ = /Zagęść strzemiona.* do najwyżej (\d+) mm/.exec(opis);
    if (do_) {
      strzemiona++;
      expect(zginanie(zRozstawem(Number(do_[1]))).status, `belka ${k}: ${opis}`).not.toBe('przekroczone');
    } else if (/miażdży się beton/.test(opis)) {
      przekroj++;
      expect(zginanie(zRozstawem(Math.floor((15 * fi2) / 10) * 10)).status, `belka ${k}: ${opis}`).toBe('przekroczone');
    }
  }
  expect(strzemiona).toBeGreaterThan(5);
  expect(przekroj).toBeGreaterThan(5);
});
