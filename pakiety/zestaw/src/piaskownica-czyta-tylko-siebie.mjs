import { constants, createContext, Script } from 'node:vm';

const NAJKROTSZY_PRZEBIEG_NS = 2e6;

const KONTEKST_BEZ_PRZECHWYTYWANIA_MATH = createContext(constants.DONT_CONTEXTIFY, { codeGeneration: { strings: false, wasm: false }, microtaskMode: 'afterEvaluate' });

const { kod, nazwy, wiersze, powtorzenia, limitMs } = JSON.parse(await tekst(process.stdin));

const uruchom = (zrodlo, opcje) => new Script(zrodlo).runInContext(KONTEKST_BEZ_PRZECHWYTYWANIA_MATH, opcje);

const zLimitem = (zrodlo) => uruchom(zrodlo, { timeout: limitMs });

const obiekt = `({ ${nazwy.wejscia.map((n, i) => `${n}: w[${i}]`).join(', ')} })`;

const wynik = `[${nazwy.wyjscia.map((n) => `r.${n}`).join(', ')}]`;

const suma = nazwy.wyjscia.map((n) => `r.${n}`).join(' + ');

zLimitem(`'use strict';
const JSON_ = JSON; const dane = JSON.parse(${JSON.stringify(JSON.stringify(wiersze))}).map((w) => ${obiekt});
delete globalThis.WebAssembly; delete globalThis.SharedArrayBuffer; delete globalThis.Atomics;`);

zLimitem(`const oblicz = (${kod});`);

const wyniki = zLimitem(`JSON_.stringify(dane.map((b) => { const r = oblicz(b); return ${wynik}.map((v) => typeof v === 'number' && v === v && v !== 1 / 0 && v !== -1 / 0 ? v : String(v)); }))`);

if (typeof wyniki !== 'string') throw new Error('Kod zwrócił coś innego niż liczby.');

let czas = null;

if (powtorzenia > 0) {
  zLimitem(`function petla(n) { let s = 0; for (let k = 0; k < n; k++) for (let i = 0; i < dane.length; i++) { const r = oblicz(dane[i]); s += ${suma}; } return s; }
function pusta(n) { let s = 0; for (let k = 0; k < n; k++) for (let i = 0; i < dane.length; i++) { const b = dane[i]; s += ${nazwy.wejscia.slice(0, 1).map((n) => `b.${n}`)}; } return s; }`);
  czas = { oblicz: nsNaPrzypadekBezLimituKtoryZaklocaPomiar('petla'), narzut: nsNaPrzypadekBezLimituKtoryZaklocaPomiar('pusta') };
}

process.stdout.write(JSON.stringify({ wyniki: JSON.parse(wyniki), czas }));

function nsNaPrzypadekBezLimituKtoryZaklocaPomiar(nazwa) {
  const przebieg = (n) => {
    const od = process.hrtime.bigint();
    const sumaZebyKompilatorNicNiePominal = uruchom(`${nazwa}(${n})`, {});
    const ns = Number(process.hrtime.bigint() - od);

    if (typeof sumaZebyKompilatorNicNiePominal !== 'number') throw new Error('Pomiar nie zwrócił liczby.');

    return ns;
  };

  let n = 1;

  while (Math.min(przebieg(n), przebieg(n), przebieg(n)) < NAJKROTSZY_PRZEBIEG_NS) n *= 2;

  return Array.from({ length: powtorzenia }, () => przebieg(n) / (n * wiersze.length));
}

async function tekst(strumien) {
  let s = '';

  for await (const kawalek of strumien) s += kawalek;

  return s;
}
