/**
 * Zamyka eksperyment: wybiera próbę o najmniejszej karze w każdym wariancie, liczy współczynniki k i zapisuje skrót.
 * Z tego skrótu powstaje ziarno zbiorów testowych, więc po tym kroku niczego nie da się już dopasować.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { WIELKOSCI, wspolczynnikK } from '@strzemie/zestaw';
import { metodaZKodu } from '@strzemie/zestaw/node';
import {
  czytaj, katalogRundy, naJson, nazwyWariantu, plik, poprawekWProbie, przerwij, sha256, wczytajPlan, wczytajSkroty, wczytajZbior, zapisz, zAutor, zWynikProby,
} from './wspolne.ts';
import type { Zamrozenie } from './zamrozenie.ts';

if (existsSync(plik('zamrozenie.json'))) przerwij('Algorytmy są już zamrożone. Nowa wersja to nowy eksperyment z nowym testem.');
const { plan, sha256: planSha } = wczytajPlan();
const skroty = wczytajSkroty(planSha);

const warianty = Object.keys(plan.poprawek);
const proby = warianty.flatMap((wariant) => Array.from({ length: plan.prob }, (_, i) => i + 1).flatMap((proba) =>
  Array.from({ length: poprawekWProbie(plan, wariant, proba) + 1 }, (_, runda) => ({ wariant, proba, runda, katalog: katalogRundy(wariant, proba, runda) }))));
const brak = proby.filter((p) => (p.runda === 0 || existsSync(join(p.katalog, 'odpowiedz.md'))) && !existsSync(join(p.katalog, 'wynik.json')));
if (brak.length > 0) przerwij(`Nie zamrażam, bo brakuje sprawdzonych prób: ${brak.map((p) => `${p.wariant}-${p.proba}/${p.runda}`).join(', ')}.`);

const sprawdzone = proby.filter((p) => existsSync(join(p.katalog, 'wynik.json'))).map(({ katalog, ...p }) => ({
  ...p, katalog,
  wynik: zWynikProby.parse(JSON.parse(czytaj(join(katalog, 'wynik.json')))),
  autor: zAutor.parse(JSON.parse(czytaj(join(katalog, 'autor.json')))),
}));

const kalibracyjny = wczytajZbior('kalibracyjny', skroty);
const zamrozenie: Zamrozenie = {
  data: new Date().toISOString(), silnik: kalibracyjny.silnik, skroty,
  algorytmy: warianty.flatMap(zamrozWariant),
  proby: sprawdzone.map(({ wariant, proba, runda, autor, wynik }) => ({ wariant, proba, runda, autor, kara: wynik.ok ? wynik.kara : null, wynik })),
};
const tekst = naJson(zamrozenie);
zapisz(plik('zamrozenie.json'), tekst);
zapisz(plik('zamrozenie.sha256'), `${sha256(tekst)}\n`);
for (const a of zamrozenie.algorytmy) console.log(`${a.wariant}: próba ${a.proba}, runda ${a.runda}, kara ${a.kara.toFixed(2)}, k ${WIELKOSCI.map((w) => a.k[w].toFixed(3)).join(' ')}`);
for (const w of warianty) if (!zamrozenie.algorytmy.some((a) => a.wariant === w)) console.log(`${w}: żadna próba nie dała działającego kodu`);
console.log(`Skrót ${sha256(tekst)}. Zrób commit, a potem: node eksperyment/test-koncowy.ts`);

function zamrozWariant(wariant: string): Zamrozenie['algorytmy'] {
  const dzialajace = sprawdzone.flatMap((p) => (p.wariant === wariant && p.wynik.ok ? [{ ...p, kara: p.wynik.kara }] : []));
  if (dzialajace.length === 0) return [];
  // Przy równej karze wygrywa wcześniejsza próba i wcześniejsza runda, bo taka jest kolejność listy.
  const { proba, runda, katalog, kara, autor } = dzialajace.reduce((a, b) => (b.kara < a.kara ? b : a));
  const kod = czytaj(join(katalog, 'kod.js'));
  const m = metodaZKodu({
    id: wariant, nazwa: wariant, rodzaj: 'llm', zrodlo: kod, nazwy: nazwyWariantu(wariant), wielkosci: WIELKOSCI, zasady: 'zPolecenia',
  }, null);
  if (!m.ok) przerwij(`Kod ${wariant}-${proba} przeszedł sprawdzenie, a teraz nie przechodzi: ${m.bledy.join(' ')}`);
  const szacunki = m.metoda.szacuj(kalibracyjny);
  const k = Object.fromEntries(WIELKOSCI.map((w, i) => [w, wspolczynnikK(kalibracyjny.rekordy, w, szacunki.map((s) => s[i]!))])) as Zamrozenie['algorytmy'][number]['k'];
  return [{ wariant, proba, runda, kara, autor, kod, kodSha256: sha256(kod), k }];
}
