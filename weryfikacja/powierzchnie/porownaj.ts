/**
 * Losowe tarcze i płyty silnika wobec scikit-fem. `npx tsx weryfikacja/powierzchnie/porownaj.ts [--zadanie T07] [--gestosc 2]`
 * Kod wyjścia: 0 = zgodne, 1 = przekroczona tolerancja albo wielkość bez porównania, 2 = nie da się porównać.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { policz, stanPlyty, stanTarczy, wPunkciePlyty, wPunkcieTarczy, zPowierzchnia } from '../../pakiety/powierzchnie/src/index.ts';
import { szukacz } from '../../pakiety/powierzchnie/src/siatka/miejsce.ts';

/** % największej wartości w zadaniu. Ustalone przed pierwszym porównaniem. */
const TOLERANCJE = {
  'tarcza: reakcje': 0.5, 'tarcza: przesunięcia': 1, 'tarcza: naprężenia': 3,
  'płyta: reakcje': 2, 'płyta: ugięcia': 1, 'płyta: momenty': 3,
  'tarcza: bilans sił': 1e-6, 'płyta: bilans sił': 1e-6,
} as const;
type Wielkosc = keyof typeof TOLERANCJE;

interface Zadanie {
  id: string;
  dokument: unknown;
  wynik: { reakcje: Record<string, number | { x: number; y: number }>; punkty: { x: number; y: number; ruch?: [number, number]; sigma?: [number, number, number]; ugiecie?: number; M?: [number, number, number] }[] };
}

const { values } = parseArgs({ options: { zadanie: { type: 'string' }, gestosc: { type: 'string' } } });
const gestosc = Number(values.gestosc ?? 1);
const sciezka = fileURLToPath(new URL('./odniesienie.json', import.meta.url));
const zadania = (JSON.parse(readFileSync(sciezka, 'utf8')) as Zadanie[]).filter((z) => !values.zadanie || z.id === values.zadanie);
const roznice = new Map<Wielkosc, { id: string; proc: number }[]>();
const porownaj = (wielkosc: Wielkosc, id: string, nasze: readonly number[], ich: readonly number[]) => {
  const skala = Math.max(...ich.map(Math.abs));
  const proc = (100 * Math.max(...nasze.map((v, i) => Math.abs(v - ich[i]!)))) / skala;
  roznice.set(wielkosc, [...(roznice.get(wielkosc) ?? []), { id, proc }]);
  if (values.zadanie) console.log(wielkosc, nasze.map((v, i) => `${v.toFixed(4)}/${ich[i]!.toFixed(4)}`).join('  '));
};

for (const { id, dokument, wynik } of zadania) {
  const p = zPowierzchnia.parse(dokument);
  if (p.praca === 'tarcza') {
    const w = policz(p, { gestosc });
    if (!w.ok) { console.error(id, w.uwagi[0]!.tresc); process.exit(2); }
    const s = stanTarczy(w, [1]);
    porownaj('tarcza: reakcje', id, s.reakcje.flatMap((r) => [r.x, r.y]), s.reakcje.flatMap((r) => { const v = wynik.reakcje[r.idPodpory] as { x: number; y: number }; return [v.x, v.y]; }));
    const wPkt = wynik.punkty.map((q) => wPunkcieTarczy(w, s, q)!);
    porownaj('tarcza: naprężenia', id, wPkt.flatMap((v) => [v.sigmaX, v.sigmaY, v.tau]), wynik.punkty.flatMap((q) => q.sigma!));
    const znajdz = szukacz(w.siatka);
    porownaj('tarcza: przesunięcia', id, wynik.punkty.flatMap((q) => {
      const m = znajdz(q.x, q.y)!;
      const [a, b, c] = m.l;
      const N = [a * (2 * a - 1), b * (2 * b - 1), c * (2 * c - 1), 4 * a * b, 4 * b * c, 4 * c * a];
      const wezly = [0, 1, 2].map((i) => w.siatka.trojkaty[3 * m.t + i]!).concat([0, 1, 2].map((i) => w.siatka.srodki[3 * m.t + i]!));
      return [0, 1].map((k) => 1000 * wezly.reduce((suma, v, i) => suma + N[i]! * s.ruch[2 * v + k]!, 0));
    }), wynik.punkty.flatMap((q) => q.ruch!));
    porownaj('tarcza: bilans sił', id, [1 + s.niedokladnosc], [1]);
  } else {
    const w = policz(p, { gestosc });
    if (!w.ok) { console.error(id, w.uwagi[0]!.tresc); process.exit(2); }
    const s = stanPlyty(w, [1]);
    // Siła w narożu dwóch podpór należy do obu, więc porównujemy sumy podpór, które się stykają.
    const grupa = new Map(p.podpory.map((v) => [v.id, v.id]));
    const korzen = (v: string): string => (grupa.get(v) === v ? v : korzen(grupa.get(v)!));
    for (const n of s.naroza) for (const v of n.podpory) grupa.set(korzen(v), korzen(n.podpory[0]!));
    const [nasze, ich] = [new Map<string, number>(), new Map<string, number>()];
    const dodaj = (m: Map<string, number>, v: string, R: number) => m.set(korzen(v), (m.get(korzen(v)) ?? 0) + R);
    for (const r of s.reakcje) { dodaj(nasze, r.idPodpory, r.R); dodaj(ich, r.idPodpory, wynik.reakcje[r.idPodpory] as number); }
    for (const n of s.naroza) dodaj(nasze, n.podpory[0]!, n.R);
    porownaj('płyta: reakcje', id, [...nasze.values()], [...nasze.keys()].map((k) => ich.get(k)!));
    const wPkt = wynik.punkty.map((q) => wPunkciePlyty(w, s, q)!);
    porownaj('płyta: ugięcia', id, wPkt.map((v) => v.ugiecie), wynik.punkty.map((q) => q.ugiecie!));
    porownaj('płyta: momenty', id, wPkt.flatMap((v) => [v.Mx, v.My, v.Mxy]), wynik.punkty.flatMap((q) => q.M!));
    porownaj('płyta: bilans sił', id, [1 + s.niedokladnosc], [1]);
  }
}

let kod = 0;
for (const [wielkosc, tolerancja] of Object.entries(TOLERANCJE) as [Wielkosc, number][]) {
  const lista = (roznice.get(wielkosc) ?? []).toSorted((a, b) => b.proc - a.proc);
  if (lista.length === 0) { if (!values.zadanie) kod = 1; continue; }
  const [najgorszy, srodkowy] = [lista[0]!, lista[Math.floor(lista.length / 2)]!];
  const zle = lista.filter((v) => !(v.proc <= tolerancja));
  if (zle.length > 0) kod = 1;
  console.log(`${zle.length > 0 ? 'ŹLE' : 'ok '} ${wielkosc.padEnd(22)} ${String(lista.length).padStart(3)} zadań, zwykle ${srodkowy.proc.toPrecision(2)}%, najgorzej ${najgorszy.proc.toPrecision(3)}% (${najgorszy.id}), tolerancja ${tolerancja}%${zle.length > 0 ? `, poza nią ${zle.map((v) => `${v.id} ${v.proc.toFixed(1)}`).join(', ')}` : ''}`);
}
process.exit(kod);
