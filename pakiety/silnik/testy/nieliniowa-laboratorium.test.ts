/**
 * Próba porównana z belkami z laboratoriów. Wytrzymałości są zmierzone, a żaden parametr nie jest dopasowany do tych belek.
 * Pełne zestawienie 1238 belek liczy weryfikacja/laboratorium/licz.ts, a model belki pochodzi z tego samego miejsca.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { belkaSkrecana, belkaZginana, wczytajBadania } from '../../../weryfikacja/laboratorium/belki.ts';
import { statystyka } from '../../../weryfikacja/laboratorium/statystyka.ts';
import { nosnoscProby, probaModelu, type Model } from '../src/index.ts';

interface Krzywa { id: string; belka_w_badania_json: string; punkty: { u: number; P: number }[]; dokladnosc: { szczyt_z_tablicy_4: { P: number; u: number } } }
const { krzywe } = JSON.parse(readFileSync(new URL('../../../research/dane/krzywe-sila-ugiecie.json', import.meta.url), 'utf8')) as { krzywe: Krzywa[] };
const { belki } = wczytajBadania();
const badanie = (id: string) => belki.find((b) => b.id === id)!;
/** Stosunek siły zmierzonej do obliczonej. */
const stosunek = (model: Model): number => {
  const w = nosnoscProby(model, { materialy: 'srednie' });
  if (!w.ok) throw new Error(w.powod);
  return 1 / w.mnoznik;
};

/** Ugięcie przy danej sile na gałęzi rosnącej. */
function ugieciePrzy(punkty: { u: number; P: number }[], P: number): number {
  const i = punkty.findIndex((p, k) => k > 0 && p.P >= P && punkty[k - 1]!.P < P);
  const [a, b] = [punkty[i - 1]!, punkty[i]!];
  return a.u + ((b.u - a.u) * (P - a.P)) / (b.P - a.P);
}

describe('belki Breslera i Scordelisa oraz ich powtórzenie', () => {
  it.each(krzywe.map((k) => [k.id, k] as const))('%s: ugięcie przed zniszczeniem mieści się w 30%% pomiaru', (_, k) => {
    const w = badanie(k.belka_w_badania_json);
    const p = probaModelu(belkaZginana(w), { materialy: 'srednie' });
    if (!p.ok) throw new Error(p.powod);
    const { kroki, mnoznikGraniczny } = p.proba;
    const policzona = kroki.map((q) => ({ P: 2 * w.Vu! * q.mnoznik, u: q.ugiecieMax - kroki[0]!.ugiecieMax }));
    const P = 0.7 * Math.min(2 * w.Vu! * mnoznikGraniczny, k.dokladnosc.szczyt_z_tablicy_4.P);
    // Dwie serie tych samych belek różnią się między sobą bardziej niż to.
    expect(Math.abs(ugieciePrzy(policzona, P) / ugieciePrzy(k.punkty, P) - 1)).toBeLessThan(0.3);
  });

  it.each([
    ['VS-OA1', 'scinanie'], ['VS-A1', 'scinanie'], ['VS-B1', 'scinanie'], ['VS-A3', 'zmiazdzenie'], ['VS-B3', 'zmiazdzenie'], ['VS-C3', 'zmiazdzenie'],
  ] as const)('%s niszczy %s, tak jak w badaniu', (id, postac) => {
    const w = nosnoscProby(belkaZginana(badanie(id)), { materialy: 'srednie' });
    expect(w.ok && w.postac).toBe(postac);
  });

  it.each(['VS-A3', 'VS-B3', 'VS-C3'])('%s: siła niszcząca zgadza się do 10%%', (id) => {
    expect(Math.abs(stosunek(belkaZginana(badanie(id))) - 1)).toBeLessThan(0.1);
  });
});

describe('grupy belek', () => {
  const grupa = (id: string) => belki.filter((b) => b.grupa === id && b.w_statystyce);

  it('ścinanie ze strzemionami: średnio w punkt, z rozrzutem poniżej 16% (norma: 1,33 i 18%)', () => {
    const s = statystyka(grupa('scinanie_ze_strzemionami').map((w) => stosunek(belkaZginana(w))));
    expect(Math.abs(s.srednia - 1)).toBeLessThan(0.05);
    expect(s.zmiennosc).toBeLessThan(0.16);
  });

  it('ścinanie bez strzemion: wysokie belki nie są przeszacowane (norma: 0,85 przy d ponad 600 mm)', () => {
    const wysokie = grupa('scinanie_bez_strzemion').filter((w) => w.d! > 600);
    expect(statystyka(wysokie.map((w) => stosunek(belkaZginana(w)))).srednia).toBeGreaterThan(0.95);
  });

  it('czyste skręcanie, przekroje pełne: średnia od 0,9 do 1,1 i rozrzut poniżej 18% (norma: 22%)', () => {
    const s = statystyka(grupa('skrecanie').filter((w) => w.sciana_t === null).map((w) => stosunek(belkaSkrecana(w))));
    expect(Math.abs(s.srednia - 1)).toBeLessThan(0.1);
    expect(s.zmiennosc).toBeLessThan(0.18);
  });
});
