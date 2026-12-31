/** Obwiednia ramy z silnika przeciw siłom z PyNite i kombinacjom wypisanym jedna po drugiej w Pythonie (`obwiednia.py`). Kod wyjścia: 0 = zgodne. */
import { readFileSync } from 'node:fs';
import { wczytajUklad } from '../../pakiety/dokumenty/src/index.ts';
import { miejscePreta, ramaWKombinacjach, skrajnaWMiejscu } from '../../pakiety/uklady/src/index.ts';

interface Rama { uklad: { nazwa: string }; theta: number; kombinacji: number; min: number[][]; max: number[][] }
const { biblioteka, miejsc, ramy } = JSON.parse(readFileSync(new URL('./obwiednia.json', import.meta.url), 'utf8')) as { biblioteka: string; miejsc: number; ramy: Rama[] };

/** Część największej siły w ramie. Ustalona przed pierwszym porównaniem, taka sama jak dla ram i belek. */
const TOLERANCJA = 0.001;
const SILY = ['N', 'V', 'M'] as const;
const najgorsze = { N: 0, V: 0, M: 0, theta: 0 };
const zle: string[] = [];
let liczb = 0;

for (const { uklad, theta, min, max } of ramy) {
  const r = ramaWKombinacjach(wczytajUklad(uklad));
  if (!r.ok) { zle.push(`${uklad.nazwa}: ${r.uwagi[0]!.tresc}`); continue; }
  const roznica = Math.abs((r.przechyl?.theta ?? 0) - theta) / Math.max(theta, 1e-9);
  najgorsze.theta = Math.max(najgorsze.theta, theta === 0 ? Number(r.przechyl !== null) : roznica);
  const skala = SILY.map((_, s) => Math.max(...r.rama.model.prety.flatMap(({ nr }) => [...min[3 * nr + s]!, ...max[3 * nr + s]!].map(Math.abs))));
  for (const { nr, L, dane } of r.rama.model.prety) {
    SILY.forEach((sila, s) => {
      for (let i = 0; i < miejsc; i++) {
        const gdzie = miejscePreta(r, nr, (L * i) / (miejsc - 1), i === miejsc - 1 ? -1 : 1);
        for (const [znak, v] of [[1, max[3 * nr + s]![i]!], [-1, min[3 * nr + s]![i]!]] as const) {
          const nasza = skrajnaWMiejscu(r, 'sgn', sila, gdzie, znak).wartosc;
          const odchylka = Math.abs(nasza - v) / skala[s]!;
          liczb++;
          najgorsze[sila] = Math.max(najgorsze[sila], odchylka);
          if (odchylka > TOLERANCJA) zle.push(`${uklad.nazwa}, ${dane.id}, ${sila} ${znak === 1 ? 'max' : 'min'} w x = ${gdzie.x.toFixed(2)}: ${nasza.toFixed(3)}, ${biblioteka} ${v}`);
        }
      }
    });
  }
}
console.log(`${ramy.length} ram, ${liczb} wartości obwiedni, ${ramy.reduce((s, r) => s + r.kombinacji, 0)} wypisanych kombinacji, ${biblioteka}`);
console.log(`największa odchyłka: ${Object.entries(najgorsze).map(([k, v]) => `${k} ${(100 * v).toFixed(4)}%`).join(', ')}`);
if (najgorsze.theta > 1e-6) zle.push('Kąt przechyłu jest inny.');
if (zle.length > 0) console.log(`Poza tolerancją: ${zle.length}\n${zle.slice(0, 20).join('\n')}`);
process.exit(zle.length > 0 ? 1 : 0);
