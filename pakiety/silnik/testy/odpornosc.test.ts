/** Projekt, który przechodzi przez schemat, nigdy nie kończy się wyjątkiem ani pustą liczbą, choćby nie miał sensu. */
import { describe, expect, it } from 'vitest';
import { analizuj, dobierzZbrojenie, ileUniesie, krzywaMK, nowyProjekt, ruchZniszczenia, probaModelu, wykazStali, zbudujModel, zProjekt, type Projekt } from '../src/index.ts';
import { obejdzSilnik } from './caly-silnik.ts';
import { losowyProjekt } from './losowy-projekt.ts';
import { liniowe, policz, swobodna } from './pomoc.ts';
import krzywaNan from './projekty/krzywa-nan.json' with { type: 'json' };
import propozycjeWyjatek from './projekty/propozycje-wyjatek.json' with { type: 'json' };

const wczytaj = (surowy: unknown): Projekt => zProjekt.parse(surowy);

describe('zgłoszone błędy', () => {
  it('krzywa moment-krzywizna: gdy pręty płyną w chwili pęknięcia, płynięcie leży na początku gałęzi po rysie', () => {
    const model = zbudujModel(wczytaj(krzywaNan));
    let zbadane = 0;
    for (const sekcja of model.sekcje) {
      const k = krzywaMK(model, sekcja, 'gora', 'srednie');
      // Góra to 2 fi 10. Sama ich nośność przy płynięciu, As·fy·z, jest mniejsza od momentu rysującego.
      expect((2 * 25 * Math.PI * 500 * 0.95 * 457) / 1e6).toBeLessThan(k.Mcr);
      expect(k.Mu).toBeGreaterThan(k.Mcr);
      expect(k.My! / k.Mcr).toBeCloseTo(1, 6);
      // Trzy punkty przed rysą, a czwarty to pierwszy po niej: ten sam moment i większa krzywizna.
      expect(k.krzywiznaY).toBeCloseTo(k.punkty[3]!.krzywizna, 12);
      expect(k.krzywiznaY!).toBeGreaterThan(k.punkty[2]!.krzywizna);
      zbadane++;
    }
    expect(zbadane).toBeGreaterThan(0);
  });

  it('dobór w belce 120 × 100 z otuliną 45 nie rzuca wyjątku, a program mówi, że pręty się nie mieszczą', () => {
    const p = wczytaj(propozycjeWyjatek);
    expect(obejdzSilnik(p)).toEqual([]);
    expect(dobierzZbrojenie(p).przekroczone.length).toBeGreaterThan(0);
    // Otulina 45, strzemię 8 i druga warstwa: oś pręta wypadałaby 114 mm nad spodem belki, która ma 100 mm.
    const druga = policz({ ...p, zbrojenie: { ...p.zbrojenie, prety: [p.zbrojenie.prety[0]!, { ...p.zbrojenie.prety[0]!, id: 'd2', warstwa: 2 }] } });
    expect(druga.jedno('odstepPretow')).toMatchObject({ status: 'przekroczone', wartosc: 0 });
    expect(druga.jedno('odstepPretow').opis).toContain('nie mieszczą się w belce o wysokości 100 mm');
    for (const pret of druga.model.prety.flat()) expect(pret.y + pret.srednica / 2).toBeLessThanOrEqual(100);
  });

  it('rada przy przekroczeniu o dwie dziesiąte procenta nie mówi, że brakuje 0,0 cm²', () => {
    const belka = (q: number) => swobodna(6, [liniowe('g', 'G', q, 0, 6)], (p) => { p.zbrojenie.strzemiona[0]!.rozstaw = 100; });
    const q = 40;
    const dokladnie = q / policz(belka(q)).jedno('zginanie').wytezenie;
    const s = policz(belka(dokladnie * 1.002)).jedno('zginanie');
    expect(s.wytezenie).toBeCloseTo(1.002, 4);
    expect(s.opis).toContain('brakuje około 0,1 cm², czyli 1 pręt fi 20');
  });
});

describe('to, co znalazły losowe projekty', () => {
  it('pytanie o obciążenie belki bez prętów i bez innych obciążeń ma koniec', () => {
    const p: Projekt = { ...nowyProjekt(), ciezarWlasny: false, obciazenia: [] };
    p.zbrojenie = { ...p.zbrojenie, prety: [], strzemiona: [] };
    const o = ileUniesie(p, { obciazenie: { rodzaj: 'liniowe' }, pochodzenie: { rodzaj: 'uzytkowe' }, warunki: 'nosnosc' });
    expect(o.rodzaj === 'uniesie' ? o.wartosc : 0).toBeLessThan(1e-3);
  });

  it('pręt krótszy niż centymetr nie trafia do wykazu', () => {
    const p = nowyProjekt();
    p.zbrojenie.prety.push({ id: 'okruch', polozenie: 'gora', warstwa: 2, liczba: 2, srednica: 12, odX: 2, doX: 2.004 });
    const w = wykazStali(p);
    expect(w.pozycje.every((q) => q.ksztalt.odcinki.length > 0 && q.dlugosc > 0)).toBe(true);
    expect(w.masa).toBeCloseTo(wykazStali({ ...p, zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.slice(0, 2) } }).masa, 9);
  });

  it('teownik z półką grubszą niż belka albo węższą od środnika nie przechodzi przez schemat, tak jak inne kształty', () => {
    const teowy = (bf: number, hf: number) => zProjekt.safeParse({ ...nowyProjekt(), przekroj: { ksztalt: 'teowy', bw: 250, h: 500, bf, hf, polka: 'gora' } });
    expect([teowy(1000, 120).success, teowy(250, 120).success, teowy(1000, 500).success, teowy(200, 120).success]).toEqual([true, true, false, false]);
  });

  it('element niższy na długość niż na wysokość nie dostaje próby do zniszczenia ani propozycji zbrojenia', () => {
    const p = swobodna(1, [liniowe('g', 'G', 5000, 0, 1)], (q) => { q.przekroj = { ksztalt: 'prostokat', b: 300, h: 1200 }; });
    const w = probaModelu(zbudujModel(p), { materialy: 'srednie' });
    expect(w).toMatchObject({ ok: false, powod: expect.stringContaining('krótszy niż wysoki') });
    const d = dobierzZbrojenie(p);
    expect(d.przekroczone.map((s) => s.id)).toContain('granicaBelki');
    expect(d.propozycje).toEqual([]);
  });

  it('szeroka podpora przy końcu krótkiej belki nie wyrzuca pęknięcia poza belkę', () => {
    const p = losowyProjekt(930088, true);
    const model = zbudujModel(p);
    const w = probaModelu(model, { materialy: 'srednie' });
    if (!w.ok) throw new Error(w.powod);
    const { czesci } = ruchZniszczenia(model, w.proba);
    for (const c of czesci) {
      expect(c.masa).toBeGreaterThan(0);
      expect(c.doX).toBeGreaterThan(c.odX);
    }
  });
});

/** Ziarna stałe, więc test zawsze bada te same projekty. Połowa to przekroje od 20 do 250 mm, w których pręty zwykle się nie mieszczą. */
const grupa = (od: number, ile: number, wolne: Parameters<typeof obejdzSilnik>[1]) => {
  let policzone = 0;
  for (let ziarno = od; ziarno < od + ile; ziarno++) {
    const p = losowyProjekt(ziarno, ziarno % 2 === 0);
    expect(obejdzSilnik(p, wolne), `ziarno ${ziarno}`).toEqual([]);
    if (analizuj(p).ok) policzone++;
  }
  return policzone;
};

describe.each([
  { co: 'analiza, ślady, zapas, wykaz, rysunek i próba', wolne: {}, od: 1, ile: 50, porcja: 10, policzonych: 25 },
  { co: 'ile jeszcze uniesie', wolne: { uniesie: true }, od: 2001, ile: 25, porcja: 25, policzonych: 12 },
  { co: 'dobór zbrojenia', wolne: { dobor: true }, od: 4001, ile: 8, porcja: 2, policzonych: 3 },
  { co: 'ruch po pęknięciu', wolne: { pekniecie: true }, od: 6001, ile: 35, porcja: 35, policzonych: 17 },
])('losowe projekty, $co: żadnego wyjątku i żadnej pustej liczby', ({ wolne, od, ile, porcja, policzonych }) => {
  let razem = 0;

  it.each(Array.from({ length: Math.ceil(ile / porcja) }, (_, i) => od + i * porcja))('od ziarna %i', (ziarno) => {
    razem += grupa(ziarno, Math.min(porcja, od + ile - ziarno), wolne);
  });

  it('większość projektów daje się policzyć', () => { expect(razem).toBeGreaterThan(policzonych); });
});
