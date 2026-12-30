/** Pręty na bokach wysokiej belki, 7.3.3(3). Pręty dolne trzymają rysy wąskie tylko przy sobie, a w połowie wysokości nic ich nie ściąga. */
import type { Krok, Sprawdzenie } from '../wyniki.ts';
import { indeksNajwiekszego, nieDotyczy, pl, polozeniePreta, sprawdzenie, tex, type Strona } from '../sgn/wspolne.ts';
import { odpowiedz } from './odpowiedz.ts';
import { warunkiStanu } from './pola.ts';
import { kWymiaru, zbrojenieMinimalne } from './rysy.ts';
import type { Uzytkowanie } from './uklady.ts';

const OD_WYSOKOSCI = 1000;
/** Współczynnik k dla boków, 7.3.3(3). */
const K_BOKOW = 0.5;

/** Tablica 7.3N: naprężenie, do którego wystarcza rozstaw 300 mm, dla granicznej rysy 0,2, 0,3 i 0,4 mm. Dalej rozstaw maleje o 1,25 mm na MPa. */
const PROG_300 = [[0.2, 80], [0.3, 160], [0.4, 200]] as const;

export function rozstawBokow(wMax: number, sigma: number): number {
  const [[w0, s0], [w1, s1], [w2, s2]] = PROG_300;
  const w = Math.min(Math.max(wMax, w0), w2);
  const prog = w <= w1 ? s0 + ((s1 - s0) * (w - w0)) / (w1 - w0) : s1 + ((s2 - s1) * (w - w1)) / (w2 - w1);
  return Math.min(300, Math.max(50, 300 - 1.25 * (sigma - prog)));
}

export function sprawdzBoki({ model, momenty: { charakterystyczna, quasiStala } }: Uzytkowanie, slad?: Krok[]): Sprawdzenie {
  const { geometria: { h }, projekt: { parametry: { wMax } } } = model;
  const opis = { id: 'sgu-boki', nazwa: 'Pręty na bokach belki', grupa: 'uzytkowalnosc', punkt: '7.3.3(3)', warunek: 'min', jednostka: 'mm²' } as const;
  if (h < OD_WYSOKOSCI) return nieDotyczy({ ...opis, opis: 'Belka jest niższa niż 1000 mm, więc pręty boczne nie są potrzebne na rysy.' });
  let n: { strona: Strona; i: number; As: number; AsMin: number; przerwa: number; rozstaw: number; wytezenie: number; k: number } | undefined;
  for (const strona of ['dol', 'gora'] as const) {
    const M = strona === 'dol' ? charakterystyczna.max : charakterystyczna.min.map((v) => -v);
    const i = indeksNajwiekszego(M);
    if (M[i]! <= 1e-6) continue;
    const sekcja = model.sekcje[model.sekcjaStacji[i]!]!;
    const o = odpowiedz(model, sekcja, strona, warunkiStanu(model, 'quasiStala').prawo);
    if (!o.fazaII) continue;
    const { yOsi } = o.fazaII;
    const odRozciaganej = (y: number) => (strona === 'dol' ? y : h - y);
    const polozenie = (p: (typeof sekcja.prety)[number]) => polozeniePreta(model, p);
    const boczne = sekcja.prety.filter((p) => polozenie(p) === 'bok' && odRozciaganej(p.y) < yOsi);
    const glowne = sekcja.prety.filter((p) => polozenie(p) === strona).map((p) => odRozciaganej(p.y));
    // (7.1) z k = 0,5 zamiast współczynnika całego przekroju.
    const AsMin = (zbrojenieMinimalne(model, sekcja, strona).AsMin * K_BOKOW) / kWymiaru(h);
    const As = boczne.reduce((s, p) => s + p.As, 0);
    const Mq = Math.max(0, strona === 'dol' ? quasiStala.max[i]! : -quasiStala.min[i]!) * 1e6;
    const stan = o.wRysie(Mq);
    const sigma = Math.max(0, stan.eps0 - stan.kappa * Math.min(...glowne, yOsi)) * model.stal.Es;
    const pion = [Math.max(0, ...glowne), ...boczne.map((p) => odRozciaganej(p.y)), yOsi].sort((a, b) => a - b);
    const przerwa = Math.max(...pion.slice(1).map((y, j) => y - pion[j]!));
    const rozstaw = rozstawBokow(wMax, sigma / 2);
    const wytezenie = Math.max(As > 0 ? AsMin / As : Infinity, przerwa / rozstaw);
    if (!n || wytezenie > n.wytezenie) n = { strona, i, As, AsMin, przerwa, rozstaw, wytezenie, k: kWymiaru(h) };
  }
  if (!n) return nieDotyczy({ ...opis, opis: 'Belka nie jest zginana albo nie ma prętów po stronie rozciąganej.' });
  slad?.push({
    symbol: 'A_{s,min}', punkt: '7.3.3(3), 7.3.2 (7.1)', jednostka: 'mm²', wynik: n.AsMin,
    opis: 'Tyle prętów na obu bokach razem, między prętami głównymi a osią obojętną. To zbrojenie na rysy z (7.1), ale z k = 0,5.',
    wzor: String.raw`A_{s,min} = \frac{k_c \cdot k \cdot f_{ct,eff} \cdot A_{ct}}{f_{yk}} \cdot \frac{0{,}5}{k}`, podstawienie: String.raw`${tex((n.AsMin * n.k) / K_BOKOW)} \cdot \frac{0{,}5}{${tex(n.k, 2)}}`,
  }, {
    symbol: 's_{max}', punkt: '7.3.3(3), tabl. 7.3N', jednostka: 'mm', wynik: n.rozstaw,
    opis: 'Największy rozstaw prętów bocznych w pionie. Naprężenie przyjmujemy jako połowę naprężenia w prętach głównych.',
    wzor: String.raw`s_{max} = f(w_{max}; \frac{\sigma_s}{2})`, podstawienie: tex(n.rozstaw),
  });
  const gdzie = n.strona === 'dol' ? 'nad prętami dolnymi' : 'pod prętami górnymi';
  return sprawdzenie({
    ...opis, wartosc: n.As, granica: n.AsMin, x: model.x[n.i]!, wytezenie: n.wytezenie,
    opis: {
      dobrze: 'Pręty boczne nie pozwolą rysom rozszerzyć się w połowie wysokości belki.',
      zle: `Belka jest wysoka, więc w połowie wysokości rysy będą szerokie. Dodaj na bokach, ${gdzie}, razem co najmniej ${pl(Math.ceil(n.AsMin))} mm² prętów, w pionie co najwyżej co ${pl(Math.floor(n.rozstaw / 10) * 10)} mm.`,
    },
  });
}
