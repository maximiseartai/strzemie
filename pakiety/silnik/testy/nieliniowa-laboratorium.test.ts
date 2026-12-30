/**
 * Próba porównana ze zmierzonymi krzywymi siła-ugięcie: belki Breslera i Scordelisa (1963) i ich powtórzenie
 * przez Vecchio i Shima (2004). Wytrzymałości są zmierzone, a żaden parametr nie jest dopasowany do tych belek.
 *
 * Źródło nie podaje wzmocnienia stali, więc zostaje takie, jak w B500SP. Górne pręty mają w modelu tę samą granicę
 * plastyczności co dolne. Zmierzone ugięcie nie obejmuje ciężaru własnego, więc odejmujemy ugięcie od niego.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { nowyProjekt, zbudujModel, type Model, type Proba } from '../src/index.ts';
import { krzywaMK } from '../src/nieliniowa/krzywa-mk.ts';
import { probaModelu } from '../src/nieliniowa/proba.ts';

interface Badanie {
  id: string; b: number; h: number | null; d: number; fc_walec: number; As: number; fy: number; As2: number | null; d2: number | null;
  Asw: number | null; s: number | null; fyw: number | null; schemat: { L_mm: number };
}
interface Krzywa { id: string; belka_w_badania_json: string; punkty: { u: number; P: number }[]; dokladnosc: { szczyt_z_tablicy_4: { P: number; u: number } } }

const wczytaj = <T,>(plik: string): T => JSON.parse(readFileSync(new URL(`../../../research/dane/${plik}`, import.meta.url), 'utf8')) as T;
const { belki } = wczytaj<{ belki: Badanie[] }>('badania.json');
const { krzywe } = wczytaj<{ krzywe: Krzywa[] }>('krzywe-sila-ugiecie.json');

function modelBelki(w: Badanie): Model {
  const L = w.schemat.L_mm / 1000;
  // Zbiór nie podaje h belki BS-OA1. Bliźniacza BS-A1 ma otulinę do osi 95 mm.
  const h = w.h ?? w.d + 95;
  const srednica = (As: number, ile: number) => Math.sqrt((4 * As) / ile / Math.PI);
  const p = nowyProjekt();
  p.belka.dlugosc = L;
  p.belka.podpory[1]!.x = L;
  p.przekroj = { ksztalt: 'prostokat', b: w.b, h };
  p.obciazenia = [{ id: 'P', nazwa: 'P', dzialanie: 'A', rodzaj: 'sila', x: L / 2, P: 100, mimosrod: 0 }];
  p.zbrojenie.prety = [{ id: 'd', polozenie: 'dol', warstwa: 1, liczba: 4, srednica: srednica(w.As, 4), odX: 0, doX: L }];
  if (w.As2) p.zbrojenie.prety.push({ id: 'g', polozenie: 'gora', warstwa: 1, liczba: 2, srednica: srednica(w.As2, 2), odX: 0, doX: L });
  p.zbrojenie.strzemiona = w.Asw && w.s ? [{ id: 's', odX: 0, doX: L, srednica: srednica(w.Asw, 2), ramiona: 2, rozstaw: w.s }] : [];
  const model = zbudujModel(p);
  const fcm = w.fc_walec;
  const fck = fcm - 8;
  return {
    ...model,
    beton: { ...model.beton, fck, fcm, fctm: 0.3 * fck ** (2 / 3), Ecm: 22_000 * (fcm / 10) ** 0.3, epsC1: (0.7 * fcm ** 0.31) / 1000 },
    stal: { ...model.stal, fyk: w.fy },
    stalStrzemion: { ...model.stalStrzemion, fyk: w.fyw ?? 500 },
    sekcje: model.sekcje.map((s) => ({ ...s, prety: s.prety.map((q) => ({ ...q, y: q.indeksGrupy === 0 ? h - w.d : h - w.d2! })) })),
  };
}

/** Ugięcie przy danej sile na gałęzi rosnącej. */
function ugieciePrzy(punkty: { u: number; P: number }[], P: number): number {
  const i = punkty.findIndex((p, k) => k > 0 && p.P >= P && punkty[k - 1]!.P < P);
  const [a, b] = [punkty[i - 1]!, punkty[i]!];
  return a.u + ((b.u - a.u) * (P - a.P)) / (b.P - a.P);
}

const wyniki = krzywe.map((k) => {
  const badanie = belki.find((b) => b.id === k.belka_w_badania_json)!;
  const model = modelBelki(badanie);
  const w = probaModelu(model, { materialy: 'srednie' });
  if (!w.ok) throw new Error(w.powod);
  const p: Proba = w.proba;
  const L = badanie.schemat.L_mm / 1000;
  const odCiezaru = p.kroki[0]!.ugiecieMax;
  const policzona = p.kroki.map((q) => ({ P: 100 * q.mnoznik, u: q.ugiecieMax - odCiezaru }));
  const zmierzone = k.dokladnosc.szczyt_z_tablicy_4;
  const Mg = (model.geometria.A * 25e-6 * L * L) / 8;
  const P = 100 * p.mnoznikGraniczny;
  const wspolna = 0.7 * Math.min(P, zmierzone.P);
  return {
    id: k.id, postac: p.postac, P, zmierzone, u: policzona.at(-1)!.u,
    zginanie: (4 * (krzywaMK(model, model.sekcje[0]!, 'dol', 'srednie').Mu - Mg)) / L,
    ugiecieRobocze: ugieciePrzy(policzona, wspolna) / ugieciePrzy(k.punkty, wspolna),
  };
});
const wynik = (id: string) => wyniki.find((w) => w.id === id)!;

if (process.env['TABELA']) {
  for (const w of wyniki) {
    console.log([w.id, w.P.toFixed(0), w.zmierzone.P, (w.P / w.zmierzone.P).toFixed(2), w.zginanie.toFixed(0), (w.zginanie / w.zmierzone.P).toFixed(2),
      w.u.toFixed(1), w.zmierzone.u, (w.u / w.zmierzone.u).toFixed(2), w.ugiecieRobocze.toFixed(2), w.postac].join(' | '));
  }
}

describe('próba a belki z laboratorium', () => {
  it.each(wyniki.map((w) => [w.id, w] as const))('%s: ugięcie przed zniszczeniem mieści się w 30% pomiaru', (_, w) => {
    // Dwie serie tych samych belek różnią się między sobą bardziej niż to.
    expect(w.ugiecieRobocze).toBeGreaterThan(0.7);
    expect(w.ugiecieRobocze).toBeLessThan(1.3);
  });

  it.each(['VS-A3', 'BS-A3', 'VS-C3', 'BS-C3'])('%s: siła niszcząca przy zginaniu zgadza się do 8%%', (id) => {
    const w = wynik(id);
    expect(Math.abs(w.zginanie / w.zmierzone.P - 1)).toBeLessThan(0.08);
  });

  it.each(['VS-OA1', 'BS-OA1', 'VS-A1', 'BS-A1', 'VS-B1', 'BS-B1'])('%s: niszczy ją ścinanie, tak jak w badaniu', (id) => {
    expect(wynik(id).postac).toBe('scinanie');
  });

  it('VS-C3 niszczy zmiażdżenie po uplastycznieniu, tak jak w badaniu', () => {
    const w = wynik('VS-C3');
    expect(w.postac).toBe('zmiazdzenie');
    expect(Math.abs(w.P / w.zmierzone.P - 1)).toBeLessThan(0.12);
  });

  /**
   * Znane ograniczenie: kratownica EC2 pomija udział betonu, więc przy słabych strzemionach przewiduje ścięcie za wcześnie.
   * Dlatego A3 i BS-C3, które w badaniu zniszczyło zginanie, w próbie się ścinają. Odchyłka jest zawsze po bezpiecznej stronie.
   */
  it('próba nigdy nie obiecuje więcej, niż belka uniosła', () => {
    for (const w of wyniki) expect(w.P / w.zmierzone.P, w.id).toBeLessThan(1.02);
  });
});
