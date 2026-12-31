import { readFileSync } from 'node:fs';
import { analizuj, sladObliczen, zProjekt } from '@strzemie/silnik';

const TOLERANCJE = { 'długość podwieszenia': 1e-4, 'potrzebne strzemiona': 1e-4, 'strzemiona na tej długości': 1e-4 } as const;

type Wielkosc = keyof typeof TOLERANCJE;

interface Belka { id: string; projekt: unknown; lp: number; potrzeba: number; jest: number }

const { belki } = JSON.parse(readFileSync(new URL('./odniesienie/podwieszenie.json', import.meta.url), 'utf8')) as { belki: Belka[] };

const odchylki: Record<Wielkosc, { gdzie: string; ile: number }[]> = { 'długość podwieszenia': [], 'potrzebne strzemiona': [], 'strzemiona na tej długości': [] };

for (const b of belki) {
  const w = analizuj(zProjekt.parse(b.projekt));

  if (!w.ok) throw new Error(`${b.id}: ${w.uwagi[0]?.tresc}`);
  const s = w.analiza.sprawdzenia.find((q) => q.id === 'podwieszenie')!;
  const lp = sladObliczen(w, 'podwieszenie').find((k) => k.symbol === 'l_p')?.wynik ?? NaN;
  const dodaj = (wielkosc: Wielkosc, silnik: number, odniesienie: number) => odchylki[wielkosc].push({ gdzie: b.id, ile: Number.isFinite(silnik) ? Math.abs(silnik / odniesienie - 1) : Infinity });
  dodaj('długość podwieszenia', lp, b.lp);
  dodaj('potrzebne strzemiona', s.wartosc, b.potrzeba);
  dodaj('strzemiona na tej długości', s.granica, b.jest);
}

let zle = false;

console.log(`\nPodwieszenie żebra: ${belki.length} belek`);

for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
  const lista = odchylki[nazwa].toSorted((p, q) => q.ile - p.ile);
  const poza = lista.filter((q) => q.ile > TOLERANCJE[nazwa]).length;

  if (poza > 0 || lista.length === 0) zle = true;
  console.log([nazwa.padEnd(28), String(lista.length).padStart(4), `${((lista[0]?.ile ?? NaN) * 100).toFixed(5)}%`.padStart(11), `do ${TOLERANCJE[nazwa] * 100}%`.padStart(11), String(poza).padStart(4), lista[0]?.gdzie ?? ''].join('  '));
}

console.log(zle ? '\nNIEZGODNE' : '\nZGODNE');

process.exit(zle ? 1 : 0);
