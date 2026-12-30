/**
 * Osobny proces dla cudzego kodu. Uruchamia go `wykonaj.ts` z włączonym modelem uprawnień Node i pustym środowiskiem.
 *
 * Kod działa w osobnym kontekście, do którego nie trafia żaden obiekt tego procesu: dane wchodzą jako tekst i wychodzą jako tekst.
 * Kontekst nie ma `require`, `process`, `fetch` ani timerów, a tworzenie kodu z tekstu (eval, Function) jest wyłączone.
 */
import { constants, createContext, Script } from 'node:vm';

// Zwykły kontekst przechwytuje każde sięgnięcie po `Math`, co kosztuje około 70 ns i zafałszowałoby pomiar.
const KONTEKST = createContext(constants.DONT_CONTEXTIFY, { codeGeneration: { strings: false, wasm: false }, microtaskMode: 'afterEvaluate' });
const wejscie = JSON.parse(await tekst(process.stdin));
const { kod, nazwy, wiersze, powtorzenia, limitMs } = wejscie;
const uruchom = (zrodlo, opcje = { timeout: limitMs }) => new Script(zrodlo).runInContext(KONTEKST, opcje);

const obiekt = `({ ${nazwy.wejscia.map((n, i) => `${n}: w[${i}]`).join(', ')} })`;
const wynik = `[${nazwy.wyjscia.map((n) => `r.${n}`).join(', ')}]`;
const suma = nazwy.wyjscia.map((n) => `r.${n}`).join(' + ');

uruchom(`'use strict';
const JSON_ = JSON; const dane = JSON.parse(${JSON.stringify(JSON.stringify(wiersze))}).map((w) => ${obiekt});
delete globalThis.WebAssembly; delete globalThis.SharedArrayBuffer; delete globalThis.Atomics;`);
uruchom(`const oblicz = (${kod});`);
const wyniki = uruchom(`JSON_.stringify(dane.map((b) => { const r = oblicz(b); return ${wynik}.map((v) => typeof v === 'number' && v === v && v !== 1 / 0 && v !== -1 / 0 ? v : String(v)); }))`);
if (typeof wyniki !== 'string') throw new Error('Kod zwrócił coś innego niż liczby.');

let czas = null;
if (powtorzenia > 0) {
  uruchom(`function petla(n) { let s = 0; for (let k = 0; k < n; k++) for (let i = 0; i < dane.length; i++) { const r = oblicz(dane[i]); s += ${suma}; } return s; }
function pusta(n) { let s = 0; for (let k = 0; k < n; k++) for (let i = 0; i < dane.length; i++) { const b = dane[i]; s += ${nazwy.wejscia.slice(0, 1).map((n) => `b.${n}`)}; } return s; }`);
  czas = { oblicz: zmierz('petla'), narzut: zmierz('pusta') };
}
process.stdout.write(JSON.stringify({ wyniki: JSON.parse(wyniki), czas }));

/**
 * Nanosekundy na przypadek w każdym powtórzeniu. Każde trwa co najmniej 2 ms, bo zegar i start pętli też kosztują.
 * Limitu czasu tu nie ma, bo jego wątek zakłóca pomiar, a ten sam kod na tych samych danych już się w nim zmieścił.
 */
function zmierz(nazwa) {
  const przebieg = (n) => {
    const od = process.hrtime.bigint();
    const s = uruchom(`${nazwa}(${n})`, {});
    const ns = Number(process.hrtime.bigint() - od);
    // Suma wychodzi na zewnątrz, więc kompilator nie może pominąć obliczeń.
    if (typeof s !== 'number') throw new Error('Pomiar nie zwrócił liczby.');
    return ns;
  };
  let n = 1;
  while (Math.min(przebieg(n), przebieg(n), przebieg(n)) < 2e6) n *= 2;
  return Array.from({ length: powtorzenia }, () => przebieg(n) / (n * wiersze.length));
}

async function tekst(strumien) {
  let s = '';
  for await (const kawalek of strumien) s += kawalek;
  return s;
}
