/**
 * Porównuje wzory N, T i M w przedziałach oraz reakcje z rachunkiem z równowagi odciętej części (`przedzialy.py`).
 *
 *   npx tsx weryfikacja/porownaj-przedzialy.ts
 *   npx tsx weryfikacja/porownaj-przedzialy.ts --uklad M013
 *
 * Wzór jest liczony z tekstu, który widzi student, więc sprawdza się też zaokrąglenie współczynników.
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { wczytajUklad } from '@strzemie/dokumenty';
import { policzUklad, rachunek } from '@strzemie/uklady';
import { najwiekszaSila, naprezeniaGrup, przemieszczenie, przygotujPrzemieszczenie, reakcjePodpor, rownaniaReakcji, ruchPunktu, silyWPretach, silyWPrzekroju, SILY_PRETA, wzorSily } from '@strzemie/metody';

/** Ułamek największej siły tego rodzaju w układzie, a dla wypisanego wzoru kN i kNm. */
const TOLERANCJE = { 'N, T i M w przekroju': 1e-5, 'wypisany wzór, kN i kNm': 0.045, 'największy moment pręta': 1e-5, reakcje: 1e-5, 'naprężenie w grupie prętów': 1e-5, 'obrót pręta przy przegubie': 1e-4, 'ten sam obrót z pracy wirtualnej': 1e-4, 'reakcje z rozpisanych równań': 0 } as const;
type Wielkosc = keyof typeof TOLERANCJE;

interface Zadanie { id: string; stopien: number; uklad: unknown; prety: { L: number; przekroje: [number, number, number, number][]; najwiekszyM: number }[]; reakcje: Record<string, number>; sigma: Record<string, number>; obroty: Record<string, number> }
const dane = JSON.parse(readFileSync(new URL('./odniesienie/przedzialy.json', import.meta.url), 'utf8')) as { numpy: string; grupy: Record<string, [number, number]>; zadania: Zadanie[] };
const wybrany = process.argv.includes('--uklad') ? process.argv[process.argv.indexOf('--uklad') + 1] : undefined;
const wpisy: { wielkosc: Wielkosc; uklad: string; miejsce: string; nasza: number; odniesienie: number; odchylka: number }[] = [];
const dodaj = (wielkosc: Wielkosc, uklad: string, miejsce: string, nasza: number, odniesienie: number, skala = 1) => wpisy.push({ wielkosc, uklad, miejsce, nasza, odniesienie, odchylka: Number.isFinite(nasza) ? Math.abs(nasza - odniesienie) / skala : Infinity });

/** Wartość wzoru zapisanego w LaTeX-u. */
const zWzoru = (tex: string, x: number): number => Number(runInNewContext(tex.replaceAll('{,}', '.').replaceAll(String.raw`\cdot`, '*').replace(/\\frac\{([\d.]+)\}\{(\d)\}/g, '($1/$2)').replaceAll('^', '**'), { x }));

for (const z of dane.zadania.filter((q) => !wybrany || q.id === wybrany)) {
  const wynik = policzUklad(wczytajUklad(z.uklad));
  if (!wynik.ok) { dodaj('N, T i M w przekroju', z.id, wynik.uwagi[0]!.tresc, NaN, 0); continue; }
  const r = rachunek(wynik);
  const prety = silyWPretach(r);
  const sila = Math.max(1e-3, ...z.prety.flatMap((p) => p.przekroje.flatMap(([, N, T]) => [Math.abs(N), Math.abs(T)])), ...Object.entries(z.reakcje).flatMap(([k, v]) => (k.endsWith('wokolZ') ? [] : [Math.abs(v)])));
  const moment = Math.max(sila, ...z.prety.map((p) => p.najwiekszyM));
  z.prety.forEach((p, i) => {
    const w = prety[i]!;
    for (const [x, ...wartosci] of p.przekroje) {
      const s = silyWPrzekroju(w, x);
      SILY_PRETA.forEach((q, k) => {
        dodaj('N, T i M w przekroju', z.id, `pręt ${w.pret}, x ${x.toFixed(2)}, ${q}`, s[q], wartosci[k]!, q === 'M' ? moment : sila);
        dodaj('wypisany wzór, kN i kNm', z.id, `pręt ${w.pret}, x ${x.toFixed(2)}, ${q}`, zWzoru(wzorSily(w.przedzialy[s.przedzial]!, q), s.x), wartosci[k]!);
      });
    }
    dodaj('największy moment pręta', z.id, `pręt ${w.pret}`, Math.abs(najwiekszaSila([w])?.co === 'M' ? najwiekszaSila([w])!.punkt.M : 0), p.najwiekszyM, moment);
  });
  for (const q of reakcjePodpor(r)) dodaj('reakcje', z.id, `${q.wezel}, ${q.ruch}`, q.wartosc, z.reakcje[`${q.wezel}.${q.ruch}`]!, q.ruch === 'wokolZ' ? moment : sila);
  const grupy = Object.entries(dane.grupy).map(([typ, [A, W]]) => ({ profil: { nazwa: typ, rodzina: null, h: 300, A, I: 15 * W, W }, prety: wynik.model.uklad.prety.filter((p) => p.przekroj === typ).map((p) => p.id) }));
  for (const n of naprezeniaGrup(r, { E: 210, sigmaDop: 200, grupy })) if (n.pret >= 0) dodaj('naprężenie w grupie prętów', z.id, `typ ${n.grupa + 1}`, n.sigma, z.sigma[String(n.grupa + 1)]!, Math.max(...Object.values(z.sigma)));
  for (const [klucz, obrot] of Object.entries(z.obroty)) {
    const [wezel, pret] = klucz.split('.') as [string, string];
    const zadanie = przygotujPrzemieszczenie(wynik.model.uklad, { wezel });
    if (!zadanie.ok) { dodaj('obrót pręta przy przegubie', z.id, klucz, NaN, obrot); continue; }
    const skala = Math.max(Math.abs(obrot), 1e-6);
    dodaj('obrót pręta przy przegubie', z.id, klucz, ruchPunktu(zadanie, ['sily'], `obrot:${pret}`), obrot, skala);
    dodaj('ten sam obrót z pracy wirtualnej', z.id, klucz, przemieszczenie(zadanie, ['sily'], `obrot:${pret}`).razem, obrot, skala);
  }
  // Równania są tylko w układzie wyznaczalnym i muszą dać każdą reakcję dokładnie raz.
  if (z.stopien === 0) dodaj('reakcje z rozpisanych równań', z.id, 'liczba reakcji', rownaniaReakcji(r)?.flatMap((q) => q.daje).length ?? NaN, Object.keys(z.reakcje).length);
}

console.log(`\nSiły w przedziałach: ${dane.zadania.length} układów, od wyznaczalnych do ${Math.max(...dane.zadania.map((z) => z.stopien))} razy niewyznaczalnych, numpy ${dane.numpy}`);
let zle = false;
for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
  const w = wpisy.filter((q) => q.wielkosc === nazwa).sort((p, q) => q.odchylka - p.odchylka);
  if (w.length === 0) { zle ||= !wybrany; console.log(`${nazwa.padEnd(34)} BRAK PORÓWNANIA`); continue; }
  const poza = w.filter((q) => q.odchylka > TOLERANCJE[nazwa]);
  if (poza.length > 0) zle = true;
  console.log([nazwa.padEnd(34), String(w.length).padStart(5), w[0]!.odchylka.toPrecision(3).padStart(10), `do ${TOLERANCJE[nazwa]}`.padStart(9), String(poza.length).padStart(4), `${w[0]!.uklad} ${w[0]!.miejsce}: ${w[0]!.nasza.toPrecision(6)} i ${w[0]!.odniesienie.toPrecision(6)}`].join('  '));
}
process.exit(zle ? 1 : 0);
