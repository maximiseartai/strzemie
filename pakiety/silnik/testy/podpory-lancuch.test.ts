/**
 * Cały łańcuch obliczeń na nowych podporach porównany z belką, która musi zachować się tak samo: łyżwa to oś symetrii, przegub nad podporą
 * to dwie osobne belki, a sprężyna na obrót to sąsiednie przęsło. Do tego wyboczenie i obwiednie względem rachunku od zera.
 */
import { describe, expect, it } from 'vitest';
import {
  analizuj, POZAR_PO_WLACZENIU, probaModelu, RODZAJE_PRZEGUBOW, ugiecieWCzasie, zapasBelki, zbudujModel,
  type IdRodzajuPrzegubu, type Obciazenie, type Podpora, type Proba, type Projekt, type PrzegubBelki, type Tablica, type WynikAnalizy,
} from '../src/index.ts';
import { rozpietosciZastepcze } from '../src/przekroj/wspolpraca.ts';
import { przypadkiPodstawowe } from '../src/statyka/belka.ts';
import { obwiedniaSgn } from '../src/statyka/kombinacje.ts';
import { podzialZginania } from '../src/statyka/uklad.ts';
import { wyboczenie } from '../src/statyka/wyboczenie.ts';
import { belkaNaPodporach, liniowe, podpora, policz, sila } from './pomoc.ts';

const przegub = (id: string, x: number, rodzaj: IdRodzajuPrzegubu = 'przegub'): PrzegubBelki => ({ id, x, zwalnia: { ...RODZAJE_PRZEGUBOW[rodzaj].zwalnia } });
const na = (L: number, podpory: Podpora[], obciazenia: Obciazenie[], przeguby: PrzegubBelki[] = [], zmien: (p: Projekt) => void = () => {}): Projekt =>
  belkaNaPodporach([0], L, obciazenia, (p) => {
    p.belka.podpory = podpory;
    if (przeguby.length > 0) p.belka.przeguby = przeguby;
    p.ciezarWlasny = true;
    zmien(p);
  });
const wynik = (p: Projekt): Extract<WynikAnalizy, { ok: true }> => {
  const w = analizuj(p);
  if (!w.ok) throw new Error(w.uwagi[0]!.tresc);
  return w;
};
const proba = (p: Projekt): Proba => {
  const w = probaModelu(zbudujModel(p), { materialy: 'srednie' });
  if (!w.ok) throw new Error(w.powod);
  return w.proba;
};
const wMiejscu = (x: Tablica, t: Tablica, gdzie: number) => t[x.indexOf(gdzie)]!;
const blisko = (jest: number, ma: number, tolerancja = 0.005) => expect(Math.abs(jest / ma - 1), `${jest} zamiast ${ma}`).toBeLessThan(tolerancja);

describe('łyżwa to oś symetrii', () => {
  const L = 4;
  const obc = (dl: number) => [liniowe('g', 'G', 18, 0, dl), liniowe('q', 'A', 14, 0, dl)];
  for (const [nazwa, rodzaj] of [['przegubowa', 'przegubowaNieprzesuwna'], ['utwierdzona', 'utwierdzenie']] as const) {
    const drugi = rodzaj === 'utwierdzenie' ? 'utwierdzeniePrzesuwneWzdluz' : 'przegubowaPrzesuwna';
    const polowa = na(L, [podpora('A', 0, rodzaj), podpora('B', L, 'utwierdzeniePrzesuwneWPoprzek')], obc(L));
    const cala = na(2 * L, [podpora('A', 0, rodzaj), podpora('B', 2 * L, drugi)], obc(2 * L));

    it(`belka ${nazwa}: momenty, rysy, naprężenia i ugięcie po latach`, () => {
      const [p, c] = [policz(polowa), policz(cala)];
      for (const x of [0, L / 2, L]) {
        blisko(1 + p.analiza.sgn.Mmax[p.model.x.indexOf(x)]!, 1 + c.analiza.sgn.Mmax[c.model.x.indexOf(x)]!, 1e-6);
        blisko(1 - p.analiza.sgn.Mmin[p.model.x.indexOf(x)]!, 1 - c.analiza.sgn.Mmin[c.model.x.indexOf(x)]!, 1e-6);
      }
      const [pp, cc] = [p.analiza.stany.quasiStala, c.analiza.stany.quasiStala];
      blisko(wMiejscu(p.model.x, pp.ugiecie, L), wMiejscu(c.model.x, cc.ugiecie, L));
      blisko(wMiejscu(p.model.x, pp.rysa, L), wMiejscu(c.model.x, cc.rysa, L));
      // Granica L/250 liczy się od całego przęsła, więc wytężenie też jest to samo.
      blisko(p.jedno('sgu-ugiecie-1').wytezenie!, c.jedno('sgu-ugiecie-1').wytezenie!);
      blisko(p.jedno('granicaBelki').wartosc, c.jedno('granicaBelki').wartosc, 1e-9);
      expect(p.jedno('sgu-ugiecie-1').nazwa).toContain('przęsło 1');
    });

    it(`belka ${nazwa}: próba, zapas i ugięcie w czasie`, () => {
      const [p, c] = [proba(polowa), proba(cala)];
      blisko(p.mnoznikGraniczny, c.mnoznikGraniczny);
      expect(p.postac).toBe(c.postac);
      const [wp, wc] = [wynik(polowa), wynik(cala)];
      blisko(zapasBelki(wp).mnoznik, zapasBelki(wc).mnoznik);
      const poLatach = (w: typeof wp) => ugiecieWCzasie(w)!.czesci[0]!.koncowe;
      blisko(poLatach(wp), poLatach(wc));
    });

    it(`belka ${nazwa}: czas w pożarze`, () => {
      const czas = (q: Projekt) => wynik({ ...q, pozar: { ...POZAR_PO_WLACZENIU } }).analiza.pozar!.przebieg.zginanie.czas;
      expect(Math.abs(czas(polowa) - czas(cala))).toBeLessThanOrEqual(1);
    });
  }
});

describe('przegub nad podporą to dwie osobne belki', () => {
  const [L1, L2] = [5, 7];
  // Zerowa siła daje stację dokładnie w środku przęsła.
  const obc = (od: number, dokad: number, srodki: number[]) => [liniowe('g', 'G', 14, od, dokad), liniowe('q', 'A', 10, od, dokad), ...srodki.map((x, i) => sila(`z${i}`, 'G', x, 0))];
  const razem = policz(na(L1 + L2, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', L1, 'przegubowaPrzesuwna'), podpora('C', L1 + L2, 'przegubowaPrzesuwna')], obc(0, L1 + L2, [L1 / 2, L1 + L2 / 2]), [przegub('p', L1)]));

  it('każde przęsło ma to samo ugięcie i ten sam moment co belka swobodna', () => {
    for (const [nr, L] of [[1, L1], [2, L2]] as const) {
      const osobno = policz(na(L, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', L, 'przegubowaPrzesuwna')], obc(0, L, [L / 2])));
      blisko(razem.jedno(`sgu-ugiecie-${nr}`).wartosc, osobno.jedno('sgu-ugiecie-1').wartosc);
      blisko(wMiejscu(razem.model.x, razem.analiza.sgn.Mmax, nr === 1 ? L1 / 2 : L1 + L2 / 2), wMiejscu(osobno.model.x, osobno.analiza.sgn.Mmax, L / 2), 1e-6);
    }
    expect(Math.abs(wMiejscu(razem.model.x, razem.analiza.sgn.Mmin, L1))).toBeLessThan(1e-9);
  });
});

describe('sprężyna', () => {
  it('na obrót o sztywności 3EI/l zastępuje nieobciążone sąsiednie przęsło', () => {
    const [L, l] = [6, 4];
    const q = [liniowe('g', 'G', 20, 0, L)];
    const bez = (p: Projekt) => { p.ciezarWlasny = false; };
    const ciagla = zbudujModel(na(L + l, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', L, 'przegubowaPrzesuwna'), podpora('C', L + l, 'przegubowaPrzesuwna')], q, [], bez));
    const c = (3 * ciagla.beton.Ecm * ciagla.geometria.I * 1e-9) / l;
    const zeSprezyna = zbudujModel(na(L, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', L, 'utwierdzenieSprezyste', { wiezy: { pion: 'zablokowany', wzdluz: 'wolny', obrot: { sztywnosc: c } } })], q, [], bez));
    const [a, b] = [ciagla, zeSprezyna].map((m) => {
      const w = przypadkiPodstawowe(m);
      if (!w.ok) throw new Error(w.blad.opis);
      const p = w.wartosc.find((r) => r.idObciazenia === 'g')!;
      return [p.sily.M[m.x.indexOf(L)]!, p.ugiecie[m.x.indexOf(L / 2)]!];
    }) as [[number, number], [number, number]];
    blisko(b[0], a[0], 1e-9);
    blisko(b[1], a[1], 1e-9);
  });

  it('pod belką zarysowaną ugina się o swoją reakcję, choć rysy zmieniły podział sił', () => {
    const k = 12_000;
    const p = na(10, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', 5, 'sprezysta', { wiezy: { pion: { sztywnosc: k }, wzdluz: 'wolny', obrot: 'wolny' } }), podpora('C', 10, 'przegubowaPrzesuwna')], [liniowe('g', 'G', 22, 0, 10)]);
    const { analiza, model } = policz(p);
    const w = wMiejscu(model.x, analiza.stany.quasiStala.ugiecie, 5);
    const sprezyste = (1000 * analiza.reakcje.quasiStala[1]!.R) / k;
    // Belka popękała i przez pełzanie zmiękła, więc bardziej leży na podporze. Podpora ma wtedy większą reakcję i siada niżej.
    expect(w).toBeGreaterThan(sprezyste);
    expect(w).toBeLessThan((1000 * 1.25 * 25.75 * 10 * 0.625) / k);
    const ugietaObok = wMiejscu(model.x, analiza.stany.quasiStala.ugiecie, 2.5);
    expect(ugietaObok).toBeGreaterThan(w / 2);
  });
});

describe('obwiednia', () => {
  /** Każdy kawałek obciążenia zmiennego działa tylko wtedy, gdy powiększa moment w danym przekroju. Żaden układ nie może dać więcej. */
  it.each([
    ['belka Gerbera', na(18, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', 6, 'przegubowaPrzesuwna'), podpora('C', 12, 'przegubowaPrzesuwna'), podpora('D', 18, 'przegubowaPrzesuwna')], [], [przegub('p', 7.5), przegub('r', 10.5)]), 1e-6],
    // Blisko utwierdzenia linia wpływu zmienia znak wewnątrz przęsła, a obciążenie dzielimy przęsłami, jak norma. W zwykłej belce utwierdzonej
    // różnica w tych przekrojach sięga 8% największego momentu, a w ciągłej 10%.
    ['łyżwa między utwierdzeniami', na(8, [podpora('A', 0, 'utwierdzenie'), podpora('B', 8, 'utwierdzeniePrzesuwneWzdluz')], [], [przegub('l', 3, 'lyzwa')]), 0.06],
    ['utwierdzenie, przegub, podpora', na(9, [podpora('A', 0, 'utwierdzenie'), podpora('B', 9, 'przegubowaPrzesuwna')], [], [przegub('p', 3)]), 1e-6],
  ])('%s: podział na przęsła daje tyle samo co obciążenie pocięte co 25 cm', (_, p, tolerancja) => {
    const L = p.belka.dlugosc;
    const licz = (obciazenia: Obciazenie[]) => {
      const model = zbudujModel({ ...p, ciezarWlasny: false, obciazenia });
      const w = przypadkiPodstawowe(model);
      if (!w.ok) throw new Error(w.blad.opis);
      return { model, przypadki: w.wartosc };
    };
    const cale = licz([liniowe('q', 'A', 10, 0, L)]);
    const { Mmin, Mmax } = obwiedniaSgn(cale.model, cale.przypadki);
    const pociete = licz(Array.from({ length: 4 * L }, (_q, i) => liniowe(`q${i}`, 'A', 10, i / 4, (i + 1) / 4)));
    const skala = Math.max(...Mmax, ...Mmin.map((v) => -v));
    for (let x = 0; x <= L; x += 0.25) {
      const j = pociete.model.x.indexOf(x);
      const i = cale.model.x.indexOf(x);
      if (i < 0 || j < 0) continue;
      const wklad = pociete.przypadki.map((c) => 1.5 * c.sily.M[j]!);
      const [max, min] = [1, -1].map((z) => wklad.reduce((s, v) => (v * z > 0 ? s + v : s), 0)) as [number, number];
      expect(Math.abs(Mmax[i]! - max) / skala, `x = ${x}, Mmax`).toBeLessThan(tolerancja);
      expect(Math.abs(Mmin[i]! - min) / skala, `x = ${x}, Mmin`).toBeLessThan(tolerancja);
    }
  });
});

describe('wyboczenie, 5.8.3.2(6)', () => {
  const l0 = (p: Projekt, EI = 5e4) => {
    const model = zbudujModel(p);
    const podzial = podzialZginania(model);
    if (!podzial.ok) throw new Error(podzial.blad.opis);
    return wyboczenie(podzial.wartosc, model.x, EI).l0;
  };
  const L = 6;
  /** Najmniejszy dodatni pierwiastek, gdy funkcja zmienia tam znak bez skoku. */
  const pierwiastek = (f: (v: number) => number, a: number, b: number) => {
    let [od, dokad] = [a, b];
    for (let i = 0; i < 80; i++) { const c = (od + dokad) / 2; if (f(c) * f(od) > 0) od = c; else dokad = c; }
    return od;
  };

  it('łyżwa: 2L przy podporze przegubowej i L przy utwierdzeniu, jak na rysunku 5.7', () => {
    blisko(l0(na(L, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', L, 'utwierdzeniePrzesuwneWPoprzek')], [])), 2 * L, 1e-3);
    blisko(l0(na(L, [podpora('A', 0, 'utwierdzenie'), podpora('B', L, 'utwierdzeniePrzesuwneWPoprzek')], [])), L, 1e-3);
  });

  it('utwierdzenie sprężyste na jednym końcu: tg v = v/(1 + v²·EI/cL)', () => {
    const EI = 5e4;
    for (const c of [2000, 20_000, 200_000]) {
      const v = pierwiastek((u) => Math.sin(u) * (1 + (u * u * EI) / (c * L)) - u * Math.cos(u), Math.PI * 1.0001, Math.PI * 1.4999);
      const p = na(L, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', L, 'utwierdzenieSprezyste', { wiezy: { pion: 'zablokowany', wzdluz: 'wolny', obrot: { sztywnosc: c } } })], []);
      blisko(l0(p, EI), (Math.PI * L) / v, 1e-3);
    }
  });

  it('wspornik, na którym przez przegub opiera się wahacz: tg ka = k(a + b)', () => {
    const [a, b] = [2, 4];
    const v = pierwiastek((k) => Math.sin(k * a) - k * (a + b) * Math.cos(k * a), 1e-3, Math.PI / 2 / a);
    blisko(l0(na(a + b, [podpora('A', 0, 'utwierdzenie'), podpora('B', a + b, 'przegubowaPrzesuwna')], [], [przegub('p', a)])), Math.PI / v, 1e-3);
  });
});

describe('miejsca zerowe momentów do szerokości współpracującej', () => {
  const l0 = (p: Projekt) => rozpietosciZastepcze(p).map((r) => [r.odX, r.doX, r.przeslo, r.podpora].map((v) => (v === null ? null : Math.round(v * 1000) / 1000)));
  it('przegub kończy strefę nad podporą, a przęsło zawieszone liczy się od przegubu do przegubu', () => {
    const gerber = na(18, [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', 6, 'przegubowaPrzesuwna'), podpora('C', 12, 'przegubowaPrzesuwna'), podpora('D', 18, 'przegubowaPrzesuwna')], [], [przegub('p', 7.5), przegub('r', 10.5)]);
    const wynik = l0(gerber);
    expect(wynik.map(([od, dokad]) => [od, dokad])).toEqual([[0, 6], [6, 7.5], [7.5, 10.5], [10.5, 12], [12, 18]]);
    expect(wynik[2]).toEqual([7.5, 10.5, 3, null]);
    // Nad podporą B góra jest rozciągana od 0,15 przęsła AB do przegubu.
    expect(wynik[1]![3]).toBeCloseTo(0.15 * 6 + 1.5, 9);
  });

  it('połowa przęsła przy łyżwie ma tę samą rozpiętość zastępczą co całe', () => {
    expect(l0(na(4, [podpora('A', 0, 'utwierdzenie'), podpora('B', 4, 'utwierdzeniePrzesuwneWPoprzek')], []))[0]!.slice(2))
      .toEqual(l0(na(8, [podpora('A', 0, 'utwierdzenie'), podpora('B', 8, 'utwierdzeniePrzesuwneWzdluz')], []))[0]!.slice(2));
  });
});
