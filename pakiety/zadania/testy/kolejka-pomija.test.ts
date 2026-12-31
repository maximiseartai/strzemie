import { describe, expect, it } from 'vitest';
import { ileRoznych, kolejka, type Zadanie } from '../src/index.ts';
import { temat } from './pomoc.ts';

const odJednegoDoTrzech = (nazwa: string) => ({ nazwa, od: 1, do: 3, co: 1 });

const dwiesciePoKolei = (nazwa: string, od: number) => ({ nazwa, od, do: od + 199, co: 1 });

describe('kogo kolejka pomija', () => {
  const zebro = temat('zebro');
  const zakres = (zmiany: Partial<Zadanie['parametry']>): Zadanie => ({ ...zebro, dopuszczalne: {}, parametry: { ...zebro.parametry, ...zmiany } as Zadanie['parametry'] });

  it('belki, której nie da się zazbroić, nikt nie dostaje', () => {
    const k = kolejka(zakres({ L: { nazwa: 'Rozpiętość', jednostka: 'm', od: 6, do: 12, co: 0.5 } }));
    k.doNumeru(100);
    expect(k.odrzucone.zbrojenie).toBeGreaterThan(20);

    for (const w of k.warianty) expect(w.wyniki.ksi_podpora).toBeLessThan(0.494);
  });

  it('siła, która wyszłaby za podporę, to już inne zadanie', () => {
    const z = temat('gerbera');
    const k = kolejka({ ...z, parametry: { ...z.parametry, c: { nazwa: 'Siła od podpory A', jednostka: 'm', od: 4, do: 8, co: 1 } } });
    k.doNumeru(60);
    expect(k.odrzucone.uklad).toBeGreaterThan(20);

    for (const { parametry: { c, L1 } } of k.warianty) expect(Number(c)).toBeLessThan(Number(L1));
  });

  it('dwie kombinacje z tą samą belką to jeden wariant', () => {
    const { wzor } = zebro;
    const z: Zadanie = { ...zebro, wzor, typoweBledy: [], dopuszczalne: {}, dane: { 'obciazenia.0.q1': '=a+b', 'obciazenia.0.q2': '=a+b' }, parametry: { a: odJednegoDoTrzech('a'), b: odJednegoDoTrzech('b') } };
    const k = kolejka(z);
    k.doNumeru(100);
    expect(k.kombinacji).toBe(9);
    expect(k.warianty).toHaveLength(5);
    expect(ileRoznych(k)).toEqual({ ile: 5, dokladnie: true });
  });

  it('zakres, w którym nic nie pasuje, kończy się od razu, także przy setkach milionów kombinacji', () => {
    const z: Zadanie = {
      ...zebro, typoweBledy: [], dopuszczalne: {}, parametry: { a: dwiesciePoKolei('a', 900), b: dwiesciePoKolei('b', 900), c: dwiesciePoKolei('c', 1), d: dwiesciePoKolei('d', 1) },
      dane: { 'obciazenia.0.q1': '=a', 'obciazenia.0.q2': '=a', 'obciazenia.1.q1': '=b+c+d', 'obciazenia.1.q2': '=b+c+d' },
    };

    const k = kolejka(z);
    k.doNumeru(1);
    expect(k.kombinacji).toBe(1.6e9);
    expect([k.koniec, k.warianty.length]).toEqual([true, 0]);
  });
});
