/** Belka jest układem: zamiana niczego nie gubi, a oba silniki dają te same siły, reakcje, ugięcia, obwiednie i nośności. */
import { describe, expect, it } from 'vitest';
import {
  analizuj, obwiedniaSgn, PRZYKLADY, przypadkiPodstawowe, zbudujModel, zlozStan, zProjekt, type Model, type Obwiednia, type Projekt, type Przypadek,
} from '@strzemie/silnik';
import { nosnoscBelki } from '../../silnik/src/sgn/sytuacje.ts';
import { belkaNaPodporach, liniowe, sila } from '../../silnik/testy/pomoc.ts';
import { losowyUklad as losowaBelka } from '../../silnik/testy/losowe-podpory.ts';
import { belkaZUkladu, przypadkiElementu, ukladZBelki, wczytajDokument, zUklad } from '../src/index.ts';
import { silyBezOdmowy } from './pomoc.ts';

const przyklady = PRZYKLADY.map((p) => ({ nazwa: p.projekt.nazwa, projekt: zProjekt.parse(p.projekt) }));
const losowe = Array.from({ length: 200 }, (_, i) => ({ nazwa: `losowa ${i + 1}`, projekt: zProjekt.parse(losowaBelka(i + 1)) }));
const wszystkie = [...przyklady, ...losowe];

/** Puste i domyślne znaczy to samo, a identyfikator przeguba nad podporą jest identyfikatorem podpory. */
function ujednolic(p: Projekt): unknown {
  const { przeguby = [], podpory, ...belka } = p.belka;
  const x = (v: number) => Math.round(v * 1e6) / 1e6;
  return JSON.parse(JSON.stringify({
    ...p,
    belka: {
      ...belka, dlugosc: x(belka.dlugosc),
      podpory: podpory.map(({ wBok, ...q }) => ({ ...q, x: x(q.x), osiadanie: Math.round(q.osiadanie * 1e9) / 1e9 + 0, wBok: wBok ?? { przesuw: q.wiezy.pion, obrot: q.wiezy.obrot } })),
      przeguby: przeguby.map((g) => ({ x: x(g.x), zwalnia: g.zwalnia })).sort((a, b) => a.x - b.x),
    },
  }));
}

const najwieksza = (...t: (ArrayLike<number> | null | undefined)[]) => t.reduce<number>((m, v) => (v ? Array.from(v).reduce((n, q) => Math.max(n, Math.abs(q)), m) : m), 0);
function zgodne(a: ArrayLike<number> | null | undefined, b: ArrayLike<number> | null | undefined, skala: number, co: string, dokladnosc = 1e-6): void {
  if (!a || !b) { expect(Boolean(a), co).toBe(Boolean(b)); return; }
  expect(a.length, co).toBe(b.length);
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && !(Math.abs(a[i]! - b[i]!) <= dokladnosc * skala + 1e-9)) expect.fail(`${co} [${i}]: układ ${a[i]}, belka ${b[i]}, skala ${skala}`);
}

/** Silnik belek ogranicza rozciąganie od ochłodzenia, bo beton wtedy pęka. Układ jest liniowy, więc takich belek nie porównujemy. */
const pekaOdZimna = (p: Projekt) => p.obciazenia.some((o) => o.rodzaj === 'temperatura' && (o.rownomierna ?? 0) < 0);
const policzalne = (p: Projekt) => przypadkiPodstawowe(zbudujModel(p)).ok;

it('zamiana na układ i z powrotem niczego nie gubi', () => {
  for (const { nazwa, projekt } of wszystkie) {
    const zapisany = wczytajDokument(JSON.parse(JSON.stringify(ukladZBelki(projekt))));
    if (zapisany.rodzaj !== 'uklad') throw new Error();
    expect(ujednolic(zProjekt.parse(belkaZUkladu(zapisany.uklad, 'belka'))), nazwa).toEqual(ujednolic(projekt));
  }
});

it('belka, która nie stoi, nie stoi też jako układ', () => {
  let lezace = 0;
  for (const { nazwa, projekt } of wszystkie) {
    if (policzalne(projekt)) continue;
    lezace++;
    const u = ukladZBelki(projekt);
    expect(przypadkiElementu(u, 'belka', zbudujModel(projekt)).ok, nazwa).toBe(false);
  }
  expect(lezace).toBeGreaterThan(10);
});

describe.each([['przykłady', przyklady], ['losowe belki', losowe]] as const)('%s', (_, lista) => {
  const belki = lista.filter(({ projekt: p }) => policzalne(p) && !pekaOdZimna(p) && !p.obciazenia.some((o) => o.rodzaj === 'pojazd' && o.przejazd)).map(({ nazwa, projekt }) => {
    const model = zbudujModel(projekt);
    const w = przypadkiPodstawowe(model);
    if (!w.ok) throw new Error();
    return { nazwa, projekt, model, belki: w.wartosc, ukladu: silyBezOdmowy(ukladZBelki(projekt), 'belka', model) };
  });
  const teraz = (p: readonly Przypadek[]) => zlozStan(p, p.map((q) => (q.zwrot === -1 ? 0 : 1)));

  it('te same siły, reakcje i ugięcia od obciążeń jak położone', () => {
    expect(belki.length).toBeGreaterThan(6);
    for (const { nazwa, model, belki: b, ukladu: u } of belki) {
      const [s, t] = [teraz(u), teraz(b)];
      const L = model.projekt.belka.dlugosc;
      const M = Math.max(najwieksza(t.sily.M, t.sily.bok?.M), 1e-3);
      const V = Math.max(najwieksza(t.sily.V, t.sily.bok?.V), M / L);
      zgodne(s.sily.M, t.sily.M, M, `${nazwa}, M`);
      zgodne(s.sily.V, t.sily.V, V, `${nazwa}, V`);
      zgodne(s.sily.T, t.sily.T, Math.max(najwieksza(t.sily.T), 1e-3), `${nazwa}, T`);
      zgodne(s.sily.N, t.sily.N, Math.max(najwieksza(t.sily.N), V), `${nazwa}, N`);
      zgodne(s.sily.bok?.M, t.sily.bok?.M, M, `${nazwa}, M w bok`);
      zgodne(s.sily.bok?.V, t.sily.bok?.V, V, `${nazwa}, V w bok`);
      const w = najwieksza(t.ugiecie, t.ugiecieBok);
      // Belka całkuje krzywiznę odcinkami między stacjami, a układ dokładnie.
      zgodne(s.ugiecie, t.ugiecie, w, `${nazwa}, ugięcie`, 1e-4);
      zgodne(s.ugiecieBok, t.ugiecieBok, w, `${nazwa}, ugięcie w bok`, 1e-4);
      s.reakcje.forEach((r, i) => {
        const q = t.reakcje[i]!;
        zgodne([r.R, r.bok?.R ?? 0, r.wzdluz ?? 0], [q.R, q.bok?.R ?? 0, q.wzdluz ?? 0], Math.max(V, najwieksza(t.sily.N)), `${nazwa}, reakcja ${r.idPodpory}`);
        zgodne([r.M, r.bok?.M ?? 0, r.T], [q.M, q.bok?.M ?? 0, q.T], M, `${nazwa}, moment podpory ${r.idPodpory}`);
      });
    }
  });

  it('ta sama obwiednia i te same sprawdzenia nośności, gdy silnik dostanie siły z układu', () => {
    let policzone = 0;
    for (const { nazwa, projekt, model, belki: b, ukladu: u } of belki) {
      const obwiednie = (m: Model, p: readonly Przypadek[]): Obwiednia => obwiedniaSgn(m, p);
      const [s, t] = [obwiednie(model, u), obwiednie(model, b)];
      const skala = Math.max(najwieksza(t.Mmin, t.Mmax), 1e-3);
      // Układ dzieli obciążenie także w przegubach, więc bywa ostrzejszy, ale nigdy łagodniejszy.
      const bezPrzegubow = !projekt.belka.przeguby?.length;
      if (bezPrzegubow) {
        zgodne(s.Mmin, t.Mmin, skala, `${nazwa}, M min`);
        zgodne(s.Mmax, t.Mmax, skala, `${nazwa}, M max`);
        const [n, wprost] = [nosnoscBelki(model, u), nosnoscBelki(model, b)];
        expect(n.sprawdzenia.map((q) => q.id), nazwa).toEqual(wprost.sprawdzenia.map((q) => q.id));
        [...n.sprawdzenia, ...n.graniczne].forEach((q, i) => {
          const r = [...wprost.sprawdzenia, ...wprost.graniczne][i]!;
          // Ten warunek liczy się w miejscu największego momentu, a przy dwóch równych o wyborze decyduje ostatnia cyfra.
          zgodne([q.wytezenie], [r.wytezenie], Math.max(1, r.wytezenie), `${nazwa}, ${q.id}`, q.id === 'zbrojenieMinimalneUkosnie' ? 0.02 : 1e-4);
        });
        policzone++;
      } else s.Mmax.forEach((v, i) => expect(v, nazwa).toBeGreaterThanOrEqual(t.Mmax[i]! - 1e-6 * skala - 1e-9));
    }
    expect(policzone).toBeGreaterThan(6);
  });
});

it('stary projekt belki wczytuje się bez zmian, a zły układ mówi, co jest nie tak', () => {
  const projekt = belkaNaPodporach([0, 5], 5, [liniowe('q', 'A', 10, 0, 5), sila('P', 'G', 2, 20)]);
  const dokument = wczytajDokument(JSON.parse(JSON.stringify(projekt)));
  expect(dokument.rodzaj === 'belka' && dokument.projekt).toEqual(zProjekt.parse(projekt));
  expect(analizuj(projekt).ok).toBe(true);
  const u = ukladZBelki(projekt);
  expect(() => wczytajDokument({ ...u, wersja: 99 })).toThrow(/nowszej wersji/);
  const zle = zUklad.safeParse({ ...u, prety: [{ ...u.prety[0]!, do: 'nigdzie' }] });
  expect(zle.error?.issues.map((i) => i.message)).toContain('Pręt p1 kończy się w węźle nigdzie, którego nie ma.');
});
