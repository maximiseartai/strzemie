/** Ugięcie wobec dzisiejszego silnika, który liczy też szybsze pełzanie mocno ściśniętego betonu (3.7). Belki rozwojowe. */
import { policzSzybko } from '../../pakiety/uproszczony/src/szybki.ts';
import { naBelke, zbiorPierwszegoEtapu } from './miernik.ts';
import { losuj, zSilnika } from './rozszerzenia.ts';

const zbiory = {
  'w zakresie': ['pokazowy', 'sprawdzajacy', 'kalibracyjny'].flatMap(zbiorPierwszegoEtapu).map(naBelke),
  trudne: zbiorPierwszegoEtapu('trudny').map(naBelke), wspornik: losuj('wspornik', 2001, 300).map((b) => b.belka), teowy: losuj('teowy', 2001, 300).map((b) => b.belka),
};
for (const [nazwa, belki] of Object.entries(zbiory)) {
  const q = belki.map((b) => ({ e: policzSzybko(b).f! / zSilnika(b, {})!.f! - 1, zmiana: policzSzybko(b).f! / policzSzybko(b, undefined, 'liniowe').f! - 1 }));
  const bledy = q.map((v) => Math.abs(v.e) * 100).sort((a, b) => a - b);
  console.log(`${nazwa}: ${belki.length} belek, pełzanie szybsze w ${q.filter((v) => v.zmiana !== 0).length} (do +${(100 * Math.max(...q.map((v) => v.zmiana))).toFixed(0)}% ugięcia), średni błąd ${(bledy.reduce((s, v) => s + v, 0) / bledy.length).toFixed(3)}%, p95 ${bledy[Math.ceil(0.95 * bledy.length) - 1]!.toFixed(2)}%, najgorsza po niebezpiecznej ${(-100 * Math.min(...q.map((v) => v.e))).toFixed(2)}%`);
}
