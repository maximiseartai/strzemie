/**
 * Czy podobne belki mówią coś o błędzie programu na danej belce. Każdą zbadaną belkę traktujemy jak belkę użytkownika
 * i szukamy podobnych we wszystkich badaniach poza jej własnym.
 *
 *   npx tsx weryfikacja/ekran/ocen-podobne.ts
 */
import { DANE } from '../../aplikacja/web/src/sprawdzenie/dane.ts';
import { znajdzPodobne, type Sposob } from '../../aplikacja/web/src/sprawdzenie/podobne.ts';
import type { BelkaZbadana, IdGrupy } from '../../aplikacja/web/src/sprawdzenie/typy.ts';

const { belki } = DANE.laboratoria;
const GRUPY: readonly [IdGrupy, Sposob][] = [['zginanie', 'zginanie'], ['scinanieBezStrzemion', 'scinanie'], ['scinanieZeStrzemionami', 'scinanie'], ['skrecanie', 'skrecanie']];
const blad = (b: BelkaZbadana): number => b.model / b.zmierzone - 1;
const srednia = (l: readonly number[]): number => l.reduce((s, v) => s + v, 0) / l.length;

for (const [grupa, sposob] of GRUPY) {
  const swoje = belki.filter((b) => b.grupa === grupa);
  const pary = swoje.flatMap((b) => {
    const inne = belki.filter((q) => q.seria !== b.seria);
    const w = znajdzPodobne(sposob, b.cechy, inne);
    if (w.stan !== 'sa') return [];
    return [{ swoj: blad(b), podobnych: srednia(w.podobne.map((p) => blad(p.belka))), grupy: srednia(inne.filter((q) => q.grupa === grupa).map(blad)) }];
  });
  const [mx, my] = [srednia(pary.map((p) => p.swoj)), srednia(pary.map((p) => p.podobnych))];
  const korelacja = srednia(pary.map((p) => (p.swoj - mx) * (p.podobnych - my)))
    / Math.sqrt(srednia(pary.map((p) => (p.swoj - mx) ** 2)) * srednia(pary.map((p) => (p.podobnych - my) ** 2)));
  const odchylka = (co: 'podobnych' | 'grupy') => `${(100 * srednia(pary.map((p) => Math.abs(p.swoj - p[co])))).toFixed(1)}%`;
  console.log(`${grupa.padEnd(24)} ma podobne ${pary.length} z ${swoje.length}, korelacja ${korelacja.toFixed(2)}, średnia odchyłka od podobnych ${odchylka('podobnych')}, od średniej grupy ${odchylka('grupy')}`);
}
