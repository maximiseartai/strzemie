import { describe, expect, it } from 'vitest';
import { analizujPlyte, momentyWyrownane, modelPlyty, nowaPlyta, obieMetody, pretyGorneWPrzesle, sladPlyty, wymiarujPlyte, zapasBelki, zPlyta, type Obciazenie, type Plyta } from '../src/index.ts';

const plyta = (przesla: readonly number[], z: Partial<Plyta> = {}, szerokosc = 200): Plyta => {
  const n = nowaPlyta();
  const osie = przesla.reduce<number[]>((x, l) => [...x, x.at(-1)! + l], [0]);
  const L = osie.at(-1)!;
  const [skrajna, posrednia] = n.belka.podpory as [Plyta['belka']['podpory'][number], Plyta['belka']['podpory'][number]];
  return {
    ...n, metoda: 'plastyczna', grubosc: 120, belka: { dlugosc: L, podpory: osie.map((x, i) => ({ ...(i === 0 ? skrajna : posrednia), id: String.fromCharCode(65 + i), x, szerokosc })) },
    zbrojenie: { ...n.zbrojenie, prety: n.zbrojenie.prety.map((g) => ({ ...g, doX: L })) }, obciazenia: n.obciazenia.map((o) => ({ ...o, x2: L })) as Plyta['obciazenia'], ...z,
  };
};
const policz = (p: Plyta) => { const w = analizujPlyte(p); if (!w.ok) throw new Error('płyta'); return w; };
const metoda = (p: Plyta) => policz(p).analiza.sprawdzenia.find((s) => s.id === 'plyta-wyrownanie')!;
const piec = [2.4, 2.4, 2.4, 2.4, 2.4];

describe('momenty po wyrównaniu', () => {
  const w = momentyWyrownane(modelPlyty(plyta(piec)))!;
  const p = w.p;
  it('ql²/11 w skrajnych przęsłach i nad pierwszą podporą, ql²/16 dalej, z rozpiętości w świetle', () => {
    expect(w.przesla.map((s) => [s.l.toFixed(3), s.dzielnik])).toEqual([['2.200', 11], ['2.200', 16], ['2.200', 16], ['2.200', 16], ['2.200', 11]]);
    expect(w.podpory.map((s) => s.dzielnik)).toEqual([11, 16, 16, 11]);
    expect(w.przesla[0]!.M).toBeCloseTo((p * 2.2 ** 2) / 11, 9);
    expect(w.podpory[1]!.M).toBeCloseTo((p * 2.2 ** 2) / 16, 9);
  });
  it('najmniejszy moment w przęśle bierze się z g + q/4 między momentami podpór', () => {
    expect(w.zastepcze).toBeCloseTo(w.g + w.q / 4, 9);
    expect(w.przesla[1]!.Mmin).toBeCloseTo(((w.g + w.q / 4) * 2.2 ** 2) / 8 - (w.podpory[0]!.M + w.podpory[1]!.M) / 2, 9);
    expect([w.przesla[0]!.Mmin, w.przesla[4]!.Mmin]).toEqual([null, null]);
  });
  it('w równowadze: przy pełnym obciążeniu statyka nigdzie nie żąda więcej', () => {
    for (const przesla of [[2.4, 2.4], piec, [2.4, 2.1, 2.5, 2.2]]) {
      const { analiza: { x, sgn }, model } = policz(plyta(przesla));
      const m = momentyWyrownane(model)!;
      for (const s of m.przesla) {
        const [l, r] = [m.podpory[s.nr - 2]?.M ?? 0, m.podpory[s.nr - 1]?.M ?? 0];
        x.forEach((v, i) => { const t = v - s.od; if (t > 0 && t < s.l) expect(sgn.Mmax[i]!, `${przesla.join()} ${v}`).toBeGreaterThanOrEqual((m.p * t * (s.l - t)) / 2 - l - ((r - l) * t) / s.l - 1e-9); });
      }
      expect(sgn.Mmin.every((v, i) => v <= sgn.Mmax[i]! + 1e-9)).toBe(true);
    }
  });
});

describe('wybór metody', () => {
  it('zmienia nośność, a siły, ugięcie i ścinanie zostawia', () => {
    const [plast, sprez] = [policz(plyta(piec)), policz(plyta(piec, { metoda: 'sprezysta' }))];
    const s = (w: typeof plast, id: string) => w.analiza.sprawdzenia.find((q) => q.id === id);
    expect(s(plast, 'zginanie')?.wytezenie).toBeLessThan(s(sprez, 'zginanie')!.wytezenie);
    for (const id of ['scinanie', 'sgu-ugiecie-1', 'sgu-stal']) expect(s(plast, id)?.wartosc, id).toBe(s(sprez, id)?.wartosc);
    expect(plast.analiza.reakcje).toEqual(sprez.analiza.reakcje);
    expect(s(sprez, 'plyta-wyrownanie')).toBeUndefined();
  });
  it('zapas liczy się z tych samych momentów co nośność', () => {
    const w = policz(plyta(piec));
    expect(zapasBelki(w).mnoznik).toBeCloseTo(1 / w.analiza.sprawdzenia.find((s) => s.id === 'zginanie')!.wytezenie, 1);
  });
  it('obie liczby stoją obok siebie, a góra przęsła jest osobnym miejscem', () => {
    const o = obieMetody(plyta(piec, { metoda: 'sprezysta' }))!;
    expect(o.dozwolona).toBe(true);
    const podpora = o.miejsca.find((m) => m.nazwa === 'Podpora C')!;
    expect(podpora.wyrownany).toBeLessThan(podpora.sprezysty);
    expect(o.wyrownanie).toBeGreaterThan(0.15);
    expect(o.miejsca.filter((m) => m.rodzaj === 'goraPrzesla').map((m) => m.nazwa)).toContain('Przęsło 2, góra');
  });
  it('wymiarowanie dostaje moment z tablicy co do cyfry, a przy ujemnym momencie także górę przęsła', () => {
    const p = plyta(piec, { obciazenia: plyta(piec).obciazenia.map((o) => (o.dzialanie !== 'G' ? { ...o, q1: 9, q2: 9 } : o)) as Plyta['obciazenia'] });
    const w = policz(p);
    const m = momentyWyrownane(w.model)!;
    expect(wymiarujPlyte(w).find((r) => r.nazwa === 'Przęsło 1')!.MEd).toBe(m.przesla[0]!.M);
    const gora = pretyGorneWPrzesle(w).find((r) => r.nazwa === 'Przęsło 2, góra')!;
    expect(gora.MEd).toBeCloseTo(-m.przesla[1]!.Mmin!, 9);
    expect(gora.As1).toBeGreaterThan(0);
  });
});

describe('warunki stosowania', () => {
  const L = 12;
  const kawalek: Obciazenie = { id: 'r', nazwa: 'Regał', dzialanie: 'E', rodzaj: 'liniowe', x1: 1, x2: 2, q1: 3, q2: 3, mimosrod: 0 };
  it.each([
    ['przęsła różne o ponad 20%', plyta([2.4, 1.9, 2.4]), 'różnią się o'],
    ['stal A', plyta(piec, { materialy: { ...nowaPlyta().materialy, stalPodluzna: 'B500A' } }), 'małą ciągliwość'],
    ['obciążenie na kawałku', plyta(piec, { obciazenia: [...plyta(piec).obciazenia, kawalek] as Plyta['obciazenia'] }), 'równego na całej długości'],
    ['jedno przęsło', plyta([2.4]), 'co najmniej dwa przęsła'],
    ['płyta tylko położona', plyta(piec, { belka: { dlugosc: L, podpory: plyta(piec).belka.podpory.map((s) => ({ ...s, zespolona: false })) } }), 'zespolonej z żebrami'],
    ['za dużo prętów', plyta(piec, { zbrojenie: { ...plyta(piec).zbrojenie, prety: plyta(piec).zbrojenie.prety.map((g) => ({ ...g, srednica: 16, rozstaw: 90 })) } }), 'Strefa ściskana'],
  ])('%s: program mówi dlaczego i liczy sprężyście', (_, p, zdanie) => {
    const s = metoda(p);
    expect(s.status).toBe('przekroczone');
    expect(s.opis).toContain(zdanie);
    expect(s.opis).toContain('Program policzył więc momenty sprężyście.');
    expect(policz(p).analiza.sgn).toEqual(policz({ ...p, metoda: 'sprezysta' }).analiza.sgn);
    expect(sladPlyty(policz(p), 'plyta-wyrownanie')).toEqual([]);
  });
});

it('wyrównanie o ponad 15% każe w pożarze liczyć przęsło jak swobodnie podparte', () => {
  const os = (z: Partial<Plyta>) => sladPlyty(policz(plyta(piec, { odpornosc: 60, ...z })), 'pozar-plyta').find((k) => k.symbol === 'a_{min}')!.wynik;
  expect([os({ metoda: 'sprezysta' }), os({})]).toEqual([10, 20]);
});

it('stara płyta bez metody jest sprężysta, a zapis nieznanej metody jest odrzucany', () => {
  const { metoda: _, ...stara } = plyta(piec);
  expect(policz(stara).analiza.sgn).toEqual(policz({ ...stara, metoda: 'sprezysta' }).analiza.sgn);
  expect(zPlyta.safeParse({ ...stara, metoda: 'inna' }).success).toBe(false);
});
