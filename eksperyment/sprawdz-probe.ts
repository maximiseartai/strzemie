/**
 * Sprawdza kod z jednej rundy na zbiorze sprawdzającym i przygotowuje polecenie następnej rundy.
 * Na ekran, do `wynik.json` i do polecenia trafiają tylko zbiorcze miary, nigdy pojedyncza belka.
 *   node eksperyment/sprawdz-probe.ts A 1 0
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { policzMiary, WIELKOSCI } from '@strzemie/zestaw';
import { metodaZKodu } from '@strzemie/zestaw/node';
import {
  argumentyProby, czytaj, katalogRundy, naJson, nazwyWariantu, poprawekWProbie, przerwij, wczytajPlan, wczytajSkroty, wczytajZbior, zapisz, plik, type WynikProby,
} from './wspolne.ts';

const { plan, sha256, blok } = wczytajPlan();
const skroty = wczytajSkroty(sha256);
const { wariant, proba, runda } = argumentyProby(plan);
const katalog = katalogRundy(wariant, proba, runda);
const sciezka = join(katalog, 'odpowiedz.md');
if (!existsSync(sciezka)) przerwij(`Nie ma odpowiedzi ${sciezka}.`);

const kod = wyjmijKod(czytaj(sciezka));
const wynik: WynikProby = kod === null ? { ok: false, bledy: ['Odpowiedź nie ma bloku kodu z `export function oblicz(b)`.'] } : ocenKod(kod);
if (kod !== null) zapisz(join(katalog, 'kod.js'), kod);
zapisz(join(katalog, 'wynik.json'), naJson(wynik));
const opis = opisDlaAutora(wynik, wariant);
console.log(`${wariant}-${proba}, runda ${runda}\n${opis}`);

if (runda < poprawekWProbie(plan, wariant, proba)) {
  const nastepne = join(katalogRundy(wariant, proba, runda + 1), 'polecenie.md');
  zapisz(nastepne, blok('poprawka')
    .replace('{{polecenie}}\n', () => czytaj(plik('wejscie', wariant, 'polecenie.md')))
    .replace('{{kod}}', () => (kod ?? '// brak kodu').trimEnd())
    .replace('{{wynik}}', () => opis));
  console.log(`\nPoprawka: node eksperyment/uruchom-probe.ts ${wariant} ${proba} ${runda + 1}`);
}

/** Pierwszy blok kodu z funkcją `oblicz`. Człowiek niczego w nim nie poprawia. */
function wyjmijKod(odpowiedz: string): string | null {
  const bloki = [...odpowiedz.matchAll(/^```[^\n]*\n([\s\S]*?)^```/gm)].map((m) => m[1]!);
  return bloki.find((b) => b.includes('function oblicz')) ?? null;
}

function ocenKod(zrodlo: string): WynikProby {
  const { rekordy, ...meta } = wczytajZbior('sprawdzajacy', skroty);
  const przygotowana = metodaZKodu({
    id: wariant, nazwa: `LLM ${wariant}`, rodzaj: 'llm', zrodlo, nazwy: nazwyWariantu(wariant), wielkosci: WIELKOSCI, zasady: 'zPolecenia',
  }, null);
  if (!przygotowana.ok) return przygotowana;
  const szacunki = przygotowana.metoda.szacuj({ ...meta, rekordy });
  const wielkosci = Object.fromEntries(WIELKOSCI.map((w, i) => {
    const { kara, mape, p95, niebezpieczneOPonad5, najgorszy } = policzMiary(rekordy, w, szacunki.map((s) => s[i]!));
    return [w, { kara, mape, p95, niebezpieczneOPonad5, najgorszeQ: 1 + (najgorszy?.odchylka ?? 0) / 100 }];
  })) as Extract<WynikProby, { ok: true }>['wielkosci'];
  return {
    ok: true, zlozonosc: przygotowana.metoda.opis.zlozonosc!, wielkosci,
    kara: WIELKOSCI.reduce((s, w) => s + wielkosci[w].kara, 0) / WIELKOSCI.length,
  };
}

/** Nazwy wyników takie, jakie zna autor kodu, więc w wariancie A nadal y1 do y5. */
function opisDlaAutora(w: WynikProby, dla: string): string {
  if (!w.ok) return `Kod nie przeszedł sprawdzenia:\n${w.bledy.map((b) => `- ${b}`).join('\n')}`;
  const { wyjscia } = nazwyWariantu(dla);
  return [
    'wynik | kara | MAPE % | p95 % | niebezpieczne o ponad 5% (% przypadków) | najgorsze niebezpieczne q',
    ...WIELKOSCI.map((k, i) => {
      const m = w.wielkosci[k];
      return [wyjscia[i], m.kara.toFixed(2), m.mape.toFixed(2), m.p95.toFixed(2), m.niebezpieczneOPonad5.toFixed(1), m.najgorszeQ.toFixed(3)].join(' | ');
    }),
    `Średnia kara: ${w.kara.toFixed(2)}. Kod ma ${w.zlozonosc.dzialania} działań, ${w.zlozonosc.stale} stałych i ${w.zlozonosc.linie} linii.`,
  ].join('\n');
}
