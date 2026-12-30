/**
 * Porównuje moment nad podporą pośrednią, 5.3.2.2(3) i (4), z rachunkiem w Pythonie (`lico.py`) na 100 losowych belkach.
 *
 *   npx tsx weryfikacja/porownaj-lico.ts
 *
 * Kod wyjścia: 0 = wszystko w tolerancji i nigdzie mniej, niż pozwala norma, 1 = przekroczenie albo wielkość bez porównania.
 */
import { readFileSync } from 'node:fs';
import { analizuj, nowyProjekt, RODZAJE_PODPOR, type Projekt } from '@strzemie/silnik';

/** Ustalone przed pierwszym porównaniem. Moment pełnego utwierdzenia silnik całkuje z wykresu, resztę ma ze statyki. */
const TOLERANCJE = { 'moment w osi': 0.0001, 'moment przyjęty': 0.0001, 'moment w licach': 0.0001, 'moment między licem a osią': 0.0001, '65% pełnego utwierdzenia': 0.0005 } as const;
type Wielkosc = keyof typeof TOLERANCJE;

interface Podpora { x: number; szerokosc: number; zespolona: boolean; obrot: number }
interface Moment { x: number; zasada: string; wOsi: number; przyjety: number; wLicach: [number, number]; wPolowie?: [number, number]; najmniej?: number }
interface Belka { id: string; L: number; podpory: Podpora[]; g: [number, number]; q: number; kategoria: 'A' | 'E'; sila: { x: number; P: number } | null; momenty: Moment[] }
const { belki } = JSON.parse(readFileSync(new URL('./odniesienie/lico.json', import.meta.url), 'utf8')) as { belki: Belka[] };

function projekt(b: Belka): Projekt {
  const p = nowyProjekt();
  const wspolne = { nazwa: '', mimosrod: 0 } as const;
  p.belka = {
    dlugosc: b.L,
    podpory: b.podpory.map(({ x, szerokosc, zespolona, obrot }, i) => ({
      id: 'ABCDEFGH'[i]!, x, szerokosc, osiadanie: 0, blokujeSkrecanie: true, ...(zespolona && { zespolona }),
      wiezy: { ...RODZAJE_PODPOR[i === 0 ? 'przegubowaNieprzesuwna' : 'przegubowaPrzesuwna'].wiezy, ...(obrot > 0 && { obrot: { sztywnosc: obrot } }) },
    })),
  };
  p.zbrojenie.prety = (['dol', 'gora'] as const).map((polozenie) => ({ id: polozenie, polozenie, warstwa: 1, liczba: 4, srednica: 20, odX: 0, doX: b.L }));
  p.zbrojenie.strzemiona = [{ id: 's', odX: 0, doX: b.L, srednica: 8, ramiona: 2, rozstaw: 150 }];
  p.ciezarWlasny = false;
  p.obciazenia = [
    { ...wspolne, id: 'g', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: b.L, q1: b.g[0], q2: b.g[1] },
    { ...wspolne, id: 'q', dzialanie: b.kategoria, rodzaj: 'liniowe', x1: 0, x2: b.L, q1: b.q, q2: b.q },
    ...(b.sila ? [{ ...wspolne, id: 'P', dzialanie: 'G', rodzaj: 'sila', ...b.sila } as const] : []),
  ];
  return p;
}

const wpisy: { wielkosc: Wielkosc; gdzie: string; silnik: number; odniesienie: number; odchylka: number }[] = [];
/** Ile brakuje do momentu, na który pozwala norma, kNm. Dodatnie = silnik przyjął za mało. */
let [najwiekszyBrak, miejscBraku] = [-Infinity, ''];
for (const b of belki) {
  const w = analizuj(projekt(b));
  if (!w.ok) throw new Error(`${b.id}: ${w.uwagi[0]?.tresc}`);
  const { x, sgn } = w.analiza;
  /** Moment rozciągający górę. Zero tam, gdzie w żadnym układzie nie jest rozciągana. */
  const Mgora = (v: number, strona: 'lewa' | 'prawa') => {
    const cel = Math.round(v * 1e6) / 1e6;
    return Math.max(0, -sgn.Mmin[strona === 'lewa' ? x.indexOf(cel) : x.lastIndexOf(cel)]!);
  };
  for (const o of b.momenty) {
    const gdzie = `${b.id} x=${o.x}`;
    const m = sgn.nadPodporami?.podpory.find((p) => p.x === o.x);
    const skala = Math.max(o.wOsi, 1);
    const dodaj = (wielkosc: Wielkosc, silnik: number, odniesienie: number) =>
      wpisy.push({ wielkosc, gdzie, silnik, odniesienie, odchylka: Number.isFinite(silnik) ? Math.abs(silnik - odniesienie) / skala : Infinity });
    if (!m || m.zasada !== o.zasada) { dodaj('moment przyjęty', NaN, o.przyjety); continue; }
    dodaj('moment w osi', m.wOsi, o.wOsi);
    dodaj('moment przyjęty', m.przyjety, o.przyjety);
    const pary: [Wielkosc, number, number][] = [['moment w licach', Mgora(m.od, 'lewa'), o.wLicach[0]], ['moment w licach', Mgora(m.do, 'prawa'), o.wLicach[1]]];
    if (o.wPolowie) pary.push(['moment między licem a osią', Mgora((m.od + m.x) / 2, 'lewa'), o.wPolowie[0]], ['moment między licem a osią', Mgora((m.do + m.x) / 2, 'prawa'), o.wPolowie[1]]);
    for (const p of pary) dodaj(...p);
    if (o.najmniej !== undefined) dodaj('65% pełnego utwierdzenia', m.najmniej ?? NaN, o.najmniej);
    for (const [silnik, norma] of [[m.przyjety, o.przyjety], ...pary.map((p) => [p[1], p[2]])] as [number, number][]) {
      if (norma - silnik > najwiekszyBrak) [najwiekszyBrak, miejscBraku] = [norma - silnik, gdzie];
    }
  }
}

let zle = false;
const lico = belki.flatMap((b) => b.momenty).filter((m) => m.zasada === 'lico');
const zGranica = lico.filter((m) => m.najmniej! >= m.przyjety - 1e-6).length;
console.log(`\nMoment nad podporą: ${belki.length} belek, ${belki.flatMap((b) => b.momenty).length} podpór pośrednich, w licu ${lico.length}, w tym ${zGranica} z granicą 65%. Przegląd wszystkich kombinacji w Pythonie`);
for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
  const w = wpisy.filter((q) => q.wielkosc === nazwa).sort((p, q) => q.odchylka - p.odchylka);
  const poza = w.filter((q) => q.odchylka > TOLERANCJE[nazwa]);
  if (poza.length > 0 || w.length === 0) zle = true;
  const jako = (v: number) => `${(v * 100).toFixed(5)}%`;
  console.log([nazwa.padEnd(28), String(w.length).padStart(5), (w[0] ? jako(w[0].odchylka) : 'BRAK').padStart(10), `do ${jako(TOLERANCJE[nazwa])}`.padStart(12), String(poza.length).padStart(4), w[0]?.gdzie ?? ''].join('  '));
  for (const q of poza.slice(0, 6)) console.log(`      poza: ${q.gdzie}: silnik ${q.silnik.toPrecision(6)}, odniesienie ${q.odniesienie.toPrecision(6)}`);
}
if (najwiekszyBrak > 0.001) zle = true;
console.log(`najwięcej poniżej tego, na co pozwala norma: ${Math.max(0, najwiekszyBrak).toFixed(6)} kNm (${miejscBraku}), wolno 0,001`);
console.log(zle ? '\nNIEZGODNE' : '\nZGODNE');
process.exit(zle ? 1 : 0);
