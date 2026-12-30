/** Czas pełnego przeliczenia przy przeciąganiu węzła. Limity mierzy `npm run szybkosc`, bo obok innych testów mierzyłyby głównie je. */
import { expect } from 'vitest';
import { limitCzasu, mierz } from '../../silnik/testy/szybkosc.ts';
import { osOdksztalcona, policzUklad, stanTeraz, wykresPreta, zbudujGotowy, type Uklad } from '../src/index.ts';

const PROBY = 40;

/** Najkrótszy czas jednej klatki, ms: węzeł w nowym miejscu, wszystkie siły i wykresy wszystkich prętów do narysowania. */
function klatka(uklad: Uklad, idWezla: string): number {
  return Math.min(...Array.from({ length: PROBY }, (_, i) => {
    const przesuniety = { ...uklad, wezly: uklad.wezly.map((w) => (w.id === idWezla ? { ...w, x: w.x + 0.01 * i, y: w.y + 0.005 * i } : w)) };
    const start = performance.now();
    const wynik = policzUklad(przesuniety);
    if (!wynik.ok) throw new Error(wynik.uwagi[0]!.tresc);
    const stan = stanTeraz(wynik);
    for (let nr = 0; nr < uklad.prety.length; nr++) {
      wykresPreta(wynik, stan, nr);
      osOdksztalcona(wynik, stan, nr);
    }
    return performance.now() - start;
  }));
}

mierz('rama płaska 204 pręty z wykresami w 8 ms', () => {
  const rama = zbudujGotowy('ramaWielopietrowa', { przesla: 8, pietra: 12 });
  expect(rama.prety).toHaveLength(204);
  expect(klatka(rama, 'C5')).toBeLessThan(limitCzasu(8));
});

mierz('szkielet przestrzenny 203 pręty z wykresami w 16 ms', () => {
  const szkielet = zbudujGotowy('ramaWielopietrowa', { przesla: 3, pietra: 7, ramy: 3 });
  expect(szkielet.prety).toHaveLength(203);
  expect(klatka(szkielet, 'C5/2')).toBeLessThan(limitCzasu(16));
});

mierz('układ, który nie stoi, razem z poprawkami w 50 ms', () => {
  const rama = zbudujGotowy('ramaWielopietrowa', { przesla: 8, pietra: 12 });
  const przeguby = { ...rama, prety: rama.prety.map((p) => (p.id.startsWith('Rygiel') ? { ...p, koniecOd: { obrot: 'wolny' as const }, koniecDo: { obrot: 'wolny' as const } } : p)), wezly: rama.wezly.map((w) => (w.podpora ? { ...w, podpora: { wiezy: { ...w.podpora.wiezy, wokolZ: 'wolny' as const } } } : w)) };
  const czasy = Array.from({ length: 5 }, () => {
    const start = performance.now();
    const wynik = policzUklad(przeguby);
    expect(wynik.ok || wynik.mechanizm?.poprawki.length).toBeGreaterThan(0);
    return performance.now() - start;
  });
  expect(Math.min(...czasy)).toBeLessThan(limitCzasu(50));
});
