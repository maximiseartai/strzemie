/** Skrypty dla atrapy Soldisa. Polecenia są zmyślone razem z nią, więc to wzór dialektu, a nie dialekt prawdziwego programu. */
import { sztywnosc } from '@strzemie/silnik';
import { osiePreta, wiersz as os, zbudujModel, type Uklad } from '@strzemie/uklady';
import type { Dialekt } from '../src/index.ts';
import { rozlozNaPrety } from '../src/skladowe.ts';

const PUNKTY = 10;
const DALEJ = '\n[Dalej: get-next-output-page]';
const tekst = (v: string) => JSON.stringify(v);

export const dialektAtrapy: Dialekt = {
  budowa(u, uwagi) {
    const wezel = new Map(u.wezly.map((w) => [w.id, w]));
    const wiersze = ['nowy()'];
    for (const w of u.wezly) {
      const wiez = (r: 'x' | 'y' | 'wokolZ') => { const s = w.podpora ? sztywnosc(w.podpora.wiezy[r]) : 0; return s === Infinity ? 'True' : String(s * 1000); };
      wiersze.push(`wezel(${tekst(w.id)}, ${w.x}, ${w.y}${w.podpora ? `, (${wiez('x')}, ${wiez('y')}, ${wiez('wokolZ')})` : ''})`);
    }
    for (const { dane: p, cechy: c } of zbudujModel(u).prety) {
      for (const k of [p.koniecOd, p.koniecDo]) if (k && Object.entries(k).some(([r, w]) => r !== 'obrot' || w !== 'wolny')) uwagi.dodaj('blad', 'Atrapa zna tylko zwykły przegub.', p.id);
      const przegub = (k: typeof p.koniecOd) => (p.praca || k?.obrot ? 'True' : '0');
      wiersze.push(`pret(${tekst(p.id)}, ${tekst(p.od)}, ${tekst(p.do)}, ${c.E * 1000}, ${c.A}, ${c.I}, ${przegub(p.koniecOd)}, ${przegub(p.koniecDo)})`);
    }
    for (const c of u.przypadki) wiersze.push(`grupa(${tekst(c.id)})`);
    const r = rozlozNaPrety(u);
    if (!r.ok) { uwagi.dodaj('blad', 'Układ nie stoi.'); return ''; }
    for (const { obciazenie: o, pret, x1, x2, s1, s2 } of r.obciazenia) {
      const p = u.prety.find((q) => q.id === pret)!;
      const { osie } = osiePreta(wezel.get(p.od)!, wezel.get(p.do)!, p.obrot);
      const F = (s: readonly number[]) => `(${[0, 1].map((k) => 1000 * (os(osie, 0)[k as 0]! * s[0]! - os(osie, 1)[k as 0]! * s[1]!)).join(', ')})`;
      wiersze.push(x1 === x2 ? `sila(${tekst(pret)}, ${tekst(o.przypadek)}, ${x1}, ${F(s1)})` : `liniowe(${tekst(pret)}, ${tekst(o.przypadek)}, ${x1}, ${x2}, ${F(s1)}, ${F(s2)})`);
    }
    return [...wiersze, 'policz()'].join('\n');
  },
  sily: (u: Uklad) => zbudujModel(u).prety.map(({ dane: { id }, L }) => [
    `for g in ${JSON.stringify(u.przypadki.map((c) => c.id))}:`, `    for i in range(${PUNKTY + 1}):`, `        wypisz(${tekst(id)}, g, ${L} * i / ${PUNKTY}, sily_w_punkcie(${tekst(id)}, g, i / ${PUNKTY}))`,
  ].join('\n')).join('\n'),
  czytajSily: (t) => t.split('\n').map((w) => {
    const [pret, przypadek, x, f] = JSON.parse(w) as [string, string, number, { N: number; Vz: number; My: number }];
    return { pret, przypadek, x, N: f.N / 1000, V: f.Vz / 1000, M: -f.My / 1000 };
  }),
  strona: (t) => (t.endsWith(DALEJ) ? { tresc: t.slice(0, -DALEJ.length), dalej: true } : { tresc: t, dalej: false }),
};
