/**
 * Moment nad podporą pośrednią, 5.3.2.2(3) i (4), i pozostałe liczby żebra z research/22c, rozdział 9: zadania 7, 8 i 11. Żebro pochodzi
 * z przykładu stropu hali (http://minch.pl/projekt/Hala%20zelbetowa.pdf), a wyniki policzono tam od nowa osobnym skryptem.
 * Przegląd wszystkich kombinacji na 100 losowych belkach jest w `weryfikacja/lico.py`.
 */
import { describe, expect, it } from 'vitest';
import { analizuj, RODZAJE_PRZEGUBOW, sladObliczen, zbudujModel, type Podpora, type Projekt } from '../src/index.ts';
import { dlugoscZakotwienia } from '../src/sgn/zakotwienie.ts';
import { belkaNaPodporach, liniowe, losowe, policz, utwierdzona } from './pomoc.ts';

const OSIE = [0, 6.625, 13.625, 20.25];

/** Żebro stropu hali. ψ₀ = 0,7 jak w źródle, więc decyduje 6.10b. */
function zebro(podpora: Partial<Podpora> = {}, zmien: (p: Projekt) => void = () => {}): Projekt {
  return belkaNaPodporach(OSIE, 20.25, [liniowe('G', 'G', 10.76, 0, 20.25), liniowe('Q', 'D', 15.89, 0, 20.25)], (p) => {
    p.belka.podpory = p.belka.podpory.map((s, i) => (i === 1 || i === 2 ? { ...s, szerokosc: 350, ...podpora } : s));
    p.przekroj = { ksztalt: 'teowy', bw: 250, h: 500, bf: 1770, hf: 100, polka: 'gora' };
    p.materialy.beton = 'C25/30';
    p.zbrojenie.prety.forEach((g) => { g.liczba = 3; });
    p.zbrojenie.strzemiona[0]!.rozstaw = 250;
    // W źródle współczynnik ciężaru to 1,15, a dokładny iloczyn 0,85 · 1,35 = 1,1475.
    p.parametry.ksi = 1.15 / 1.35;
    zmien(p);
  });
}
const nadB = (p: Projekt) => policz(p).analiza.sgn.nadPodporami!.podpory[0]!;

describe('zadanie 7: żebro nad podporą, 6.10b, a = 175 mm', () => {
  it('oś 185,0, wierzchołek ścięty o F·t/8 172,4, lico 161,2 kNm', () => {
    const [lezy, zespolona] = [nadB(zebro()), nadB(zebro({ zespolona: true }))];
    expect(lezy).toMatchObject({ idPodpory: 'B', zasada: 'wierzcholek', od: 6.45, do: 6.8 });
    expect(lezy.wOsi).toBeCloseTo(185, 1);
    expect(lezy.przyjety).toBeCloseTo(172.4, 1);
    expect(lezy.wOsi - lezy.przyjety).toBeCloseTo((lezy.reakcja! * 0.35) / 8, 6);
    expect(zespolona).toMatchObject({ zasada: 'lico', reakcja: null });
    expect(zespolona.przyjety).toBeCloseTo(161.2, 1);
    expect(zespolona.lico).toBe(zespolona.przyjety);
    // Przęsło skrajne w świetle: 6,625 - 0,125 - 0,175 m, z jednej strony utwierdzone.
    expect(zespolona.najmniej).toBeCloseTo((0.65 * (1.15 * 10.76 + 1.5 * 15.89) * 6.325 ** 2) / 8, 1);
  });

  it('z momentem z osi żebra by nie przeszło, a z licem przechodzi', () => {
    const { analiza, jedno } = policz(zebro({ zespolona: true }));
    expect(analiza.sgn.nadPodporami!.podpory[0]!.wOsi).toBeGreaterThan(173.5);
    expect(jedno('zginanie')).toMatchObject({ status: 'blisko' });
    expect(jedno('zginanie').wartosc).toBeCloseTo(161.2, 1);
  });

  it('ślad idzie od osi, przez lico, do momentu porównywanego z nośnością', () => {
    const slad = (p: Projekt) => { const w = analizuj(p); return w.ok ? sladObliczen(w, 'zginanie').slice(0, 4).map((k) => [k.symbol, Number(k.wynik.toFixed(1))]) : []; };
    expect(slad(zebro({ zespolona: true }))).toEqual([['M_{\\text{oś}}', 185], ['M_{\\text{lico}}', 161.2], ['M_{\\text{podp}}', 161.2], ['M_{Ed}', 161.2]]);
    expect(slad(zebro()).slice(0, 3)).toEqual([['M_{\\text{oś}}', 185], ['M_{\\text{podp}}', 172.4], ['M_{Ed}', 172.4]]);
    // Opis to zwykłe zdanie, więc liczba ma w nim zwykły przecinek, a nie zapis ze wzoru.
    for (const p of [zebro(), zebro({ zespolona: true })]) { const w = analizuj(p); if (w.ok) for (const k of sladObliczen(w, 'zginanie')) expect(k.opis).not.toContain('{'); }
  });
});

it('zadanie 8: poziomy nośności żebra przy f_yd = 420 MPa', () => {
  // Źródło liczy prostokątem naprężeń i bez prętów ściskanych, a program parabolą, stąd tolerancja 1%.
  const nosnosc = (polozenie: 'dol' | 'gora', liczba: number) => {
    const { analiza } = policz(zebro({}, (p) => {
      p.parametry.gammaS = 500 / 420;
      p.zbrojenie.prety = [{ ...p.zbrojenie.prety.find((g) => g.polozenie === polozenie)!, liczba }];
    }));
    const [t, x] = polozenie === 'dol' ? [analiza.nosnosci.MRdDol, 3] : [analiza.nosnosci.MRdGora, 6.625];
    return t[analiza.x.findIndex((v) => v >= x)]!;
  };
  for (const [polozenie, liczba, MRd] of [['dol', 2, 119.5], ['dol', 3, 178.4], ['gora', 2, 112.8], ['gora', 3, 163.4]] as const) {
    expect(Math.abs(nosnosc(polozenie, liczba) / MRd - 1), `${liczba}φ20 ${polozenie}`).toBeLessThan(0.01);
  }
});

it('zadanie 11: zakotwienie φ20 w złych warunkach przy 280 MPa to 691 mm', () => {
  // Skrypt brał f_ctk z tablicy 3.1, 1,8 MPa, a program liczy je ze wzoru pod tablicą, 1,795 MPa.
  const { lbd } = dlugoscZakotwienia(zbudujModel(zebro()), 20, { przyczepnosc: 'zla', sigmaSd: 280 });
  expect(lbd * (0.7 * 0.3 * 25 ** (2 / 3)) / 1.8).toBeCloseTo(691, 0);
});

describe('kiedy moment wolno zmniejszyć', () => {
  const dwa = (podpora: Partial<Podpora>, zmien: (p: Projekt) => void = () => {}) => belkaNaPodporach([0, 5, 10], 10, [liniowe('G', 'G', 30, 0, 10)], (p) => {
    p.belka.podpory[1] = { ...p.belka.podpory[1]!, szerokosc: 400, ...podpora };
    zmien(p);
  });

  it('dwa równe przęsła: q·L²/8 w osi, a w licu wzór na odległość a', () => {
    const [q, L, a] = [1.35 * 30, 5, 0.2];
    const m = nadB(dwa({ zespolona: true }));
    expect(m.wOsi).toBeCloseTo((q * L * L) / 8, 6);
    expect(m.przyjety).toBeCloseTo((q * L * L) / 8 - (5 / 8) * q * L * a + (q * a * a) / 2, 6);
    expect(nadB(dwa({})).przyjety).toBeCloseTo((q * L * L) / 8 - (1.25 * q * L * 0.4) / 8, 6);
  });

  it('gdy lico daje za mało, zostaje 65% pełnego utwierdzenia', () => {
    // Podpora, która się ugina, zdejmuje z siebie moment. Norma nie pozwala na tym oszczędzić prętów.
    const m = nadB(dwa({ zespolona: true, wiezy: { pion: { sztywnosc: 5000 }, wzdluz: 'wolny', obrot: 'wolny' } }));
    expect(m.lico!).toBeLessThan(m.najmniej!);
    expect(m.przyjety).toBe(m.najmniej);
    expect(m.najmniej).toBeCloseTo((0.65 * 1.35 * 30 * (5 - 0.2 - 0.125) ** 2) / 8, 6);
  });

  it('przęsło między dwiema podporami pośrednimi jest utwierdzone z obu stron', () => {
    const p = belkaNaPodporach([0, 2, 8, 10], 10, [liniowe('G', 'G', 30, 2, 8)], (q) => { q.belka.podpory = q.belka.podpory.map((s, i) => (i === 1 || i === 2 ? { ...s, szerokosc: 400, zespolona: true } : s)); });
    expect(nadB(p).najmniej).toBeCloseTo((0.65 * 1.35 * 30 * 5.6 ** 2) / 12, 6);
  });

  it('bez szerokości, na końcu belki i przy przegubie nad podporą zostaje moment z osi', () => {
    expect(policz(dwa({ szerokosc: 0 })).analiza.sgn.nadPodporami).toBeUndefined();
    expect(policz(belkaNaPodporach([0], 3, [liniowe('G', 'G', 10, 0, 3)], (p) => { p.belka.podpory = p.belka.podpory.map(utwierdzona); })).analiza.sgn.nadPodporami).toBeUndefined();
    const zPrzegubem = dwa({ zespolona: true }, (p) => { p.belka.przeguby = [{ id: '1', x: 5, zwalnia: RODZAJE_PRZEGUBOW.przegub.zwalnia }]; });
    expect(policz(zPrzegubem).analiza.sgn.nadPodporami).toBeUndefined();
  });

  it('przegub w sąsiednim przęśle zostawia ostrożniejszą zasadę także przy podporze zespolonej', () => {
    const p = belkaNaPodporach([0, 5, 10, 15, 20], 20, [liniowe('G', 'G', 30, 0, 20)], (q) => {
      q.belka.podpory = q.belka.podpory.map((s) => ({ ...s, zespolona: true }));
      q.belka.przeguby = [{ id: '1', x: 6, zwalnia: RODZAJE_PRZEGUBOW.przegub.zwalnia }];
    });
    expect(policz(p).analiza.sgn.nadPodporami!.podpory.map((s) => s.zasada)).toEqual(['wierzcholek', 'wierzcholek', 'lico']);
  });

  it('belka zginana też w bok zostaje przy momencie z osi i mówi o tym', () => {
    const { analiza } = policz(dwa({ zespolona: true }, (p) => { p.obciazenia.push({ ...liniowe('W', 'wiatr', 2, 0, 10), kat: 90 } as Projekt['obciazenia'][number]); }));
    expect(analiza.sgn.nadPodporami).toBeUndefined();
    expect(analiza.uwagi.some((u) => u.tresc.startsWith('Nad podporami pośrednimi'))).toBe(true);
  });
});

it('200 losowych belek: zmienia się tylko odcinek nad podporą, a moment rośnie wyłącznie do 65% pełnego utwierdzenia', () => {
  const r = losowe(532);
  let [zmniejszonych, podniesionych] = [0, 0];
  for (let k = 0; k < 200; k++) {
    const osie = [r.los() < 0.3 ? r.miedzy(0.8, 2) : 0];
    for (let i = r.z([1, 2, 3]); i > 0; i--) osie.push(osie.at(-1)! + r.miedzy(2.5, 8));
    const L = osie.at(-1)! + r.z([0, 0, r.miedzy(0.8, 2)]);
    const p = belkaNaPodporach(osie, L, [liniowe('g', 'G', r.miedzy(3, 20), 0, L), liniowe('q', r.z(['A', 'E']), r.miedzy(3, 30), 0, L)], (q) => {
      q.belka.podpory = q.belka.podpory.map((s) => ({ ...s, szerokosc: r.z([0, 200, 400, 900]), zespolona: r.los() < 0.5, osiadanie: r.z([0, 0, r.miedzy(0, 8)]) }));
    });
    const { analiza: { x, sgn } } = policz(p);
    if (!sgn.nadPodporami) continue;
    const { MminWOsi, podpory } = sgn.nadPodporami;
    x.forEach((v, i) => {
      const nad = podpory.find((s) => v >= s.od - 1e-9 && v <= s.do + 1e-9);
      const [bylo, jest] = [-MminWOsi[i]!, -sgn.Mmin[i]!];
      if (!nad) expect(jest).toBe(bylo);
      else if (jest > Math.max(bylo, 0) + 1e-9) {
        podniesionych++;
        expect(jest, `belka ${k}, x = ${v}`).toBeLessThanOrEqual(nad.najmniej! + 1e-9);
      } else if (jest < bylo - 1e-9) zmniejszonych++;
      expect(sgn.Mmin[i]!).toBeLessThanOrEqual(sgn.Mmax[i]! + 1e-9);
    });
  }
  expect(zmniejszonych).toBeGreaterThan(500);
  expect(podniesionych).toBeGreaterThan(20);
});
