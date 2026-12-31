/**
 * Porównuje śnieg i wiatr z `klimat.py`. Każdy schemat idzie na prawdziwą ramę, więc wypadkowa to reakcje podpór z pakietu `uklady`.
 *
 *   npx tsx weryfikacja/klimat/porownaj.ts
 *   npx tsx weryfikacja/klimat/porownaj.ts --id H017
 *
 * Kod wyjścia: 0 = wszystko w tolerancji, 1 = przekroczenie, wielkość bez porównania albo schemat, którego jedna strona nie ma.
 */
import { readFileSync } from 'node:fs';
import { naRame, policzKlimat, zDaneHali, type Czesc, type DaneHali, type Schemat } from '../../pakiety/klimat/src/index.ts';
import { policzUklad, ramaPortalowa, zUklad } from '../../pakiety/uklady/src/index.ts';

/** Po obu stronach są wzory zamknięte, tylko śnieg Python sumuje w punktach. Biblioteka zaokrągla c_pe do czterech cyfr, stąd 0,05% przy wietrze. */
const TOLERANCJE = { 'ciśnienie szczytowe': 0.0001, 'wiatr na dachu w 12 miejscach': 0.0005, 'wiatr, wypadkowa': 0.0005, 'śnieg, wypadkowa': 0.001 } as const;
type Wielkosc = keyof typeof TOLERANCJE;
interface Odniesienie { nazwa: string; wypadkowa: [number, number, number]; dach?: number[] }
interface Hala { id: string; dane: DaneHali; probki: number[]; snieg: Odniesienie[]; wiatr?: Odniesienie[]; qp?: number }

const { biblioteki, hale } = JSON.parse(readFileSync(new URL('./odniesienie.json', import.meta.url), 'utf8')) as { biblioteki: Record<string, string>; hale: Hala[] };
const wybrana = process.argv.includes('--id') ? process.argv[process.argv.indexOf('--id') + 1] : undefined;
const wpisy: { wielkosc: Wielkosc; gdzie: string; pakiet: number; odniesienie: number; odchylka: number }[] = [];
const dodaj = (wielkosc: Wielkosc, gdzie: string, pakiet: number, odniesienie: number, skala: number) =>
  wpisy.push({ wielkosc, gdzie, pakiet, odniesienie, odchylka: Math.abs(pakiet - odniesienie) / Math.max(skala, 1e-3) });
const niezgodne: string[] = [];

/** Reakcje jako jedna siła i moment względem podstawy lewego słupa: ile rama oddaje w poziomie, ile niesie w pionie i jaki moment równoważy. */
function wypadkowe(schematy: Schemat[], dane: DaneHali): Map<string, [number, number, number]> {
  const { rozpietosc, okap, dach } = dane.hala;
  const kalenica = dach.rodzaj === 'dwuspadowy' ? (rozpietosc / 2) * Math.tan((dach.spadek * Math.PI) / 180) : 0;
  const rama = ramaPortalowa({ rozpietosc, wysokosc: okap, kalenica, podstawa: 'utwierdzona', snieg: 0, wiatr: 0 });
  const r = naRame(schematy, dane.hala, rama);
  if (!r.ok) throw new Error(r.powod);
  if (r.przypadki.length === 0) return new Map();
  const uklad = zUklad.parse({ ...rama, przypadki: r.przypadki, obciazenia: r.obciazenia });
  const wynik = policzUklad(uklad);
  if (!wynik.ok) throw new Error(wynik.uwagi[0]!.tresc);
  return new Map(wynik.stany.map((s, i) => {
    let [H, V, M] = [0, 0, 0];
    uklad.wezly.forEach((w, n) => {
      const [Rx, Ry, Mz] = [s.reakcje[6 * n]!, s.reakcje[6 * n + 1]!, s.reakcje[6 * n + 5]!];
      H -= Rx;
      V += Ry;
      M -= w.x * Ry - w.y * Rx + Mz;
    });
    return [uklad.przypadki[i]!.nazwa, [H, V, M]];
  }));
}

function porownaj(h: Hala, czesc: Czesc, odniesienie: Odniesienie[], wielkosc: 'wiatr, wypadkowa' | 'śnieg, wypadkowa'): void {
  if (!czesc.ok) { niezgodne.push(`${h.id}: pakiet nie liczy, bo ${czesc.powod}`); return; }
  const sily = wypadkowe(czesc.schematy, h.dane);
  const malaLitera = ({ nazwa }: Schemat) => nazwa.charAt(0).toLowerCase() + nazwa.slice(1);
  const uzyte = new Set<string>();
  for (const o of odniesienie) {
    // Gdy rama ma tak samo od obu szczytów, pakiet podaje ten schemat raz.
    const s = czesc.schematy.find((q) => malaLitera(q) === o.nazwa) ?? czesc.schematy.find((q) => malaLitera(q) === o.nazwa.replace('wzdłuż od dalszego szczytu', 'wzdłuż hali'));
    if (!s) { niezgodne.push(`${h.id}: pakiet nie ma „${o.nazwa}”`); continue; }
    uzyte.add(s.id);
    const [H, V, M] = sily.get(s.nazwa)!;
    const { d, sila } = { d: h.dane.hala.rozpietosc, sila: Math.max(...odniesienie.flatMap((q) => q.wypadkowa.slice(0, 2).map(Math.abs))) };
    const gdzie = `${h.id}, ${o.nazwa}`;
    dodaj(wielkosc, `${gdzie}, poziomo`, H, o.wypadkowa[0], sila);
    dodaj(wielkosc, `${gdzie}, pionowo`, V, o.wypadkowa[1], sila);
    dodaj(wielkosc, `${gdzie}, moment`, M, o.wypadkowa[2], sila * d);
    const q = Math.max(...(o.dach ?? [0]).map(Math.abs));
    o.dach?.forEach((v, i) => {
      const p = s.pasma.find((r) => r.powierzchnia === 'dach' && r.od <= h.probki[i]! && h.probki[i]! <= r.do)!;
      dodaj('wiatr na dachu w 12 miejscach', `${gdzie}, x = ${h.probki[i]}`, p.q1, v, q);
    });
  }
  for (const s of czesc.schematy) if (!uzyte.has(s.id)) niezgodne.push(`${h.id}: tylko pakiet ma „${s.nazwa}”`);
}

for (const h of hale.filter((q) => !wybrana || q.id === wybrana)) {
  const dane = zDaneHali.parse(h.dane);
  const { snieg, wiatr } = policzKlimat(dane);
  porownaj(h, snieg, h.snieg, 'śnieg, wypadkowa');
  if (h.wiatr) {
    porownaj(h, wiatr, h.wiatr, 'wiatr, wypadkowa');
    if (wiatr.ok) dodaj('ciśnienie szczytowe', h.id, wiatr.rozdzialy[0]!.kroki.find((k) => k.symbol === 'q_p(z_e)')!.wynik, h.qp!, h.qp!);
  } else if (wiatr.ok) niezgodne.push(`${h.id}: hala od 15 m, a pakiet ją liczy`);
}

console.log(`Śnieg i wiatr: ${hale.length} hal, ${Object.entries(biblioteki).map(([k, v]) => `${k} ${v}`).join(', ')}`);
let zle = niezgodne.length > 0;
for (const nazwa of Object.keys(TOLERANCJE) as Wielkosc[]) {
  const w = wpisy.filter((q) => q.wielkosc === nazwa).sort((a, b) => b.odchylka - a.odchylka);
  if (w.length === 0) { if (!wybrana) { zle = true; console.log(`${nazwa.padEnd(32)} BRAK PORÓWNANIA`); } continue; }
  const poza = w.filter((q) => !(q.odchylka <= TOLERANCJE[nazwa]));
  if (poza.length > 0) zle = true;
  console.log(`${nazwa.padEnd(32)} ${String(w.length).padStart(6)}  największa ${(w[0]!.odchylka * 100).toFixed(5)}%  tolerancja ${TOLERANCJE[nazwa] * 100}%${poza.length > 0 ? `  POZA: ${poza.length}` : ''}`);
  for (const q of poza.slice(0, 5)) console.log(`   ${q.gdzie}: pakiet ${q.pakiet.toFixed(5)}, odniesienie ${q.odniesienie.toFixed(5)}`);
}
for (const n of niezgodne.slice(0, 20)) console.log(`   ${n}`);
if (niezgodne.length > 20) console.log(`   i ${niezgodne.length - 20} więcej`);
process.exit(zle ? 1 : 0);
