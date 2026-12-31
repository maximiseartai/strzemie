/** Słup w całej wysokości: trzy drogi do długości wyboczeniowej obok siebie, a na tej samej osi siły. Wszystko dzieli jedną skalę pionową. */
import { useMemo, type KeyboardEvent } from 'react';
import type { Plaszczyzna } from '@strzemie/silnik';
import { wykresPreta, zlozStany, type DlugoscWyboczeniowa } from '@strzemie/uklady';
import { liczba, zapis, zJednostka } from '../format.ts';
import { Segmenty } from '../ui/index.tsx';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { ustawDroge } from './Dane.tsx';
import { podparcie } from './model.ts';
import { useRozmiar } from './rozmiar.ts';
import { ksztaltWyboczenia } from './Schemat.tsx';
import { useSlup, type PropsWidoku } from './useSlup.ts';
import { ustawStan, useStanSlupa } from './stan.ts';
import { miedzyTrzema, momentyNaWysokosci, najgorszyKierunek, type PoliczonySlup } from './wynik.ts';
import { ksztalt, CZESCI } from './ksztalt.ts';
import css from './wykresy.module.css';
import { zKropka } from '@strzemie/silnik/zapis';

const MARGINES = { gora: 62, dol: 58 } as const;

const NAJWEZSZE_OBOK_PX = 600;

export default function Wykresy() {
  const widok = useSlup()?.widok;
  return widok ? <Rysunki {...widok} /> : null;
}

function Rysunki({ w, idPreta, nr, sam, telefon }: PropsWidoku) {
  const wybrany = useStanSlupa((s) => s.kierunek);
  const z = w.s.wynik.zestawy[nr]!;
  const najgorszy = najgorszyKierunek(z);
  const q: Plaszczyzna = wybrany === 'pion' || wybrany === 'bok' ? wybrany : najgorszy === 'bok' ? 'bok' : 'pion';
  const d = w.s.dlugosci[q];
  const { smuklosc: s } = z.kierunki[q];
  const { kierunki } = w.s.dane;
  const [ref, { szer, wys }] = useRozmiar<HTMLDivElement>();
  const slupki = useMemo(() => drogi(d), [d]);
  const L = w.s.dane.l;
  const [od, dokad] = [Math.min(0, ...slupki.map((p) => p.od)), Math.max(L, ...slupki.map((p) => p.od + p.do))];
  const pietrami = telefon || szer < NAJWEZSZE_OBOK_PX;
  const wysokosc = pietrami ? 380 : Math.max(wys, 320);
  const skala = (wysokosc - MARGINES.gora - MARGINES.dol) / (dokad - od);
  const Y = (y: number) => MARGINES.gora + (dokad - y) * skala;
  return (
    <div className={css.wykresy} data-pietrami={pietrami || undefined}>
      <div className={css.naglowek}>
        <p>{d.stezony ? 'Górę słupa coś trzyma, więc słup jest stężony.' : 'Góry słupa nic nie trzyma, więc słup jest przechyłowy.'} Smukłość {zapis(s.lambda, 1)}{s.granica < Infinity ? `, granica ${zapis(s.granica, 1)}` : ''}: {s.smukly ? 'drugi rząd trzeba policzyć.' : 'drugi rząd wolno pominąć.'}</p>
        <Segmenty nazwa="Kierunek zginania" wartosc={q} opcje={[{ wartosc: 'pion', etykieta: 'Oś y', dymek: `Zginanie na wysokości h, ${kierunki.pion.nazwa}` }, { wartosc: 'bok', etykieta: 'Oś z', dymek: `Zginanie na szerokości b, ${kierunki.bok.nazwa}` }]} onZmiana={(k) => ustawStan({ kierunek: k })} />
      </div>
      <div ref={ref} className={css.pole}>
        {szer > 0 ? (
          <>
            <figure>
              <figcaption>Długość wyboczeniowa l₀</figcaption>
              <Dlugosci w={w} idPreta={idPreta} nr={nr} q={q} d={d} sam={sam} slupki={slupki} szer={pietrami ? szer : Math.min(szer * 0.44, 520)} wys={wysokosc} Y={Y} L={L} />
            </figure>
            <figure>
              <figcaption>Siły w zestawie {z.zestaw.nazwa}</figcaption>
              <SilySlupa w={w} nr={nr} q={q} szer={pietrami ? szer : szer - Math.min(szer * 0.44, 520) - 24} wys={wysokosc} Y={Y} L={L} />
            </figure>
          </>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- trzy długości wyboczeniowe

type Droga = 'tablica' | 'wezly' | 'silaKrytyczna' | 'podana';
interface Slupek {
  droga: Droga;
  nazwa: [string, string];
  /** Początek od podstawy i długość, m. */
  od: number;
  do: number;
  /** Rysunek podaje dla podatnych węzłów tylko zakres. */
  zakres: string | null;
  l0: number | null;
}
function drogi(d: DlugoscWyboczeniowa): Slupek[] {
  const { l } = d;
  // Odcinek między punktami, w których słup przestaje się wyginać: przy sztywnych węzłach leży w środku, a przy swobodnej górze zaczyna się na niej.
  const wSrodku = d.stezony && d.tablica.schemat !== 'c' && d.tablica.schemat !== 'a';
  const slupek = (droga: Droga, nazwa: [string, string], l0: number, zakres: string | null = null): Slupek => ({ droga, nazwa, od: wSrodku ? (l - l0) / 2 : l - l0, do: l0, zakres, l0: zakres ? null : l0 });
  const t = d.tablica;
  return [
    slupek('tablica', ['Rysunek', '5.7'], t.l0 ?? (t.do ?? 1.5 * t.od) * l, t.l0 === null ? `${zapis(t.od, 2)} l ${t.do === null ? 'i więcej' : `do ${zapis(t.do, 2)} l`}` : null),
    ...(d.wezly ? [slupek('wezly', ['Podatność', 'węzłów'], d.wezly.l0)] : []), ...(d.silaKrytyczna ? [slupek('silaKrytyczna', ['Siła', 'krytyczna'], d.silaKrytyczna.l0)] : []),
    ...(d.droga === 'podana' || d.droga === 'przyjeta' ? [slupek('podana', d.droga === 'podana' ? ['Podana', ''] : ['Przyjęta', ''], d.l0)] : []),
  ];
}

function Dlugosci({ w, idPreta, nr, q, d, sam, slupki, szer, wys, Y, L }: { w: PoliczonySlup; idPreta: string; nr: number; q: Plaszczyzna; d: DlugoscWyboczeniowa; sam: boolean; slupki: readonly Slupek[]; szer: number; wys: number; Y: (y: number) => number; L: number }) {
  const xSlupa = Math.min(64, szer * 0.16);
  const kolumna = (szer - 2 * xSlupa) / slupki.length;
  const wybrana = d.droga === 'przyjeta' ? 'podana' : d.droga;
  const wybierz = (p: Slupek) => { if (p.droga !== 'podana' && p.l0 !== null) ustawDroge(idPreta, q, p.droga, d.l0, d.stezony); };
  return (
    <svg width={szer} height={wys} className={css.rysunek} role="group" aria-label="Trzy drogi do długości wyboczeniowej">
      <Os w={w} nr={nr} q={q} sam={sam} x={xSlupa} Y={Y} L={L} />
      {[0, L].map((y) => <line key={y} className={css.poziom} x1={xSlupa - 14} x2={szer} y1={Y(y)} y2={Y(y)} />)}
      {slupki.map((p, i) => {
        const x = 2 * xSlupa + kolumna * (i + 0.5);
        const [a, b] = [Y(p.od + p.do), Y(p.od)];
        const jest = p.droga === wybrana;
        const mozna = p.l0 !== null && p.droga !== 'podana';
        const nazwa = p.nazwa.filter(Boolean).join(' ');
        return (
          <g key={p.droga} className={css.slupek} data-wybrany={jest || undefined} data-mozna={mozna || undefined}>
            <g
              className={css.wybor}
              {...(mozna ? { role: 'button', tabIndex: 0, 'aria-pressed': jest, 'aria-label': `${nazwa}, l₀ ${zJednostka(p.l0!, 'polozenie')}`, onClick: () => wybierz(p), onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wybierz(p); } } } : {})}
            >
              <rect className={css.trafienie} x={x - kolumna / 2 + 2} y={0} width={kolumna - 4} height={wys} rx={6} />
              <path d={`M${x} ${a}V${b}M${x - 7} ${a}h14M${x - 7} ${b}h14`} strokeDasharray={p.zakres ? '5 5' : undefined} />
            </g>
            <g className={css.napisy} aria-hidden={mozna || undefined}>
              <text x={x} y={16} textAnchor="middle">{p.nazwa[0]}</text><text x={x} y={32} textAnchor="middle">{p.nazwa[1]}</text>
              <text className={css.wartosc} x={x} y={wys - 22} textAnchor="middle">{p.zakres ?? zJednostka(p.l0!, 'polozenie')}</text>
              {p.zakres ? null : <text x={x} y={wys - 6} textAnchor="middle">{zapis(p.l0! / d.l, 2)} l</text>}
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/** Oś słupa i kształt, w jakim by się wyboczył: ze skryptu, a w ramie z rachunku siły krytycznej. */
function Os({ w, nr, q, sam, x, Y, L }: { w: PoliczonySlup; nr: number; q: Plaszczyzna; sam: boolean; x: number; Y: (y: number) => number; L: number }) {
  const zRamy = useMemo(() => {
    if (sam) return null;
    const k = ksztalt(w.s, nr);
    if (k.krytyczny === null) return null;
    const p = k.przy(0.98 * k.krytyczny);
    const os = q === 'pion' ? 0 : 2;
    const v = Array.from({ length: CZESCI + 1 }, (_, i) => p[3 * i + os]!);
    const naj = Math.max(...v.map(Math.abs));
    return naj < 1e-9 ? null : v.map((u) => u / naj);
  }, [w.s, nr, q, sam]);
  const [dol, gora] = [Y(0), Y(L)];
  const krzywa = sam ? ksztaltWyboczenia(podparcie(w.u), dol, gora, x, 20) : zRamy?.map((v, i) => `${i ? 'L' : 'M'}${zKropka(x + 20 * v)} ${zKropka(dol + ((gora - dol) * i) / CZESCI)}`).join('');
  return <g><path className={css.os} d={`M${x} ${dol}V${gora}`} />{krzywa ? <path className={css.wygiety} d={krzywa} /> : null}<text x={x} y={16} textAnchor="middle">Słup</text><text className={css.wartosc} x={x} y={dol + 20} textAnchor="middle">{zJednostka(L, 'polozenie')}</text></g>;
}

// ---------------------------------------------------------------- siły na wysokości słupa

const GESTO = 24;
function SilySlupa({ w, nr, q, szer, wys, Y, L }: { w: PoliczonySlup; nr: number; q: Plaszczyzna; szer: number; wys: number; Y: (y: number) => number; L: number }) {
  const z = w.s.wynik.zestawy[nr]!;
  const dane = useMemo(() => {
    const { rama, prety, mnozniki } = w.s;
    const stan = zlozStany(rama.stany, mnozniki[nr]!);
    let od = 0;
    const wynik: { y: number; N: number; M: number; V: number }[] = [];
    for (const id of prety) {
      const numer = rama.model.numerPreta.get(id)!;
      const { x, sily } = wykresPreta(rama, stan, numer, GESTO);
      x.forEach((v, i) => wynik.push({ y: od + v, N: -sily.N[i]!, M: -(q === 'pion' ? sily.M : sily.bok.M)[i]!, V: -(q === 'pion' ? sily.V : sily.bok.V)[i]! }));
      od += rama.model.prety[numer]!.L;
    }
    return wynik;
  }, [w.s, nr, q]);
  const k = z.kierunki[q];
  const strona = -k.strona;
  const trzy = momentyNaWysokosci(z, q, w.s.dlugosci[q]);
  const zDrugim = Array.from({ length: GESTO + 1 }, (_, i) => ({ y: (L * i) / GESTO, v: strona * Math.max(miedzyTrzema(trzy, i / GESTO), 0) }));
  const VRd = z.scinanie[q].VRd;
  const najV = Math.max(...dane.map((p) => Math.abs(p.V)));
  const pas = szer / 3;
  const wspolne = { pas, wys, Y, L };
  return (
    <svg width={szer} height={wys} className={css.rysunek} role="img" aria-label={`Siła podłużna ${zJednostka(z.zestaw.N, 'sila')}, moment na dole ${zJednostka(-z.zestaw[q].poczatek, 'moment')}, na górze ${zJednostka(-z.zestaw[q].koniec, 'moment')}, nośność ${zJednostka(Math.abs(k.MRd), 'moment')}`}>
      {[0, L].map((y) => <line key={y} className={css.poziom} x1={0} x2={szer} y1={Y(y)} y2={Y(y)} />)}
      <Pas {...wspolne} nr={0} nazwa="N, kN" linie={[{ p: dane.map((p) => ({ y: p.y, v: p.N })), pole: true }]} granice={[]} />
      <Pas {...wspolne} nr={1} nazwa="M, kNm" linie={[{ p: dane.map((p) => ({ y: p.y, v: p.M })), pole: true }, { p: zDrugim, pole: false, podpis: k.smuklosc.smukly ? 'z drugim rzędem' : 'z imperfekcją' }]} granice={Number.isFinite(k.MRd) ? [{ v: strona * Math.abs(k.MRd), podpis: liczba(Math.abs(k.MRd), 'moment') }] : []} />
      <Pas {...wspolne} nr={2} nazwa="V, kN" linie={[{ p: dane.map((p) => ({ y: p.y, v: p.V })), pole: true }]} granice={najV > 0.2 * VRd ? [{ v: VRd * Math.sign(dane[0]!.V || 1), podpis: liczba(VRd, 'sila') }] : []} />
    </svg>
  );
}

interface Punkt { y: number; v: number }
function Pas({ nr, nazwa, linie, granice, pas, wys, Y, L }: { nr: number; nazwa: string; linie: readonly { p: readonly Punkt[]; pole: boolean; podpis?: string }[]; granice: readonly { v: number; podpis: string }[]; pas: number; wys: number; Y: (y: number) => number; L: number }) {
  const wartosci = [0, ...linie.flatMap((l) => l.p.map((p) => p.v)), ...granice.map((g) => g.v)].filter(Number.isFinite);
  const [min, max] = [Math.min(...wartosci), Math.max(...wartosci)];
  const rozpietosc = Math.max(max - min, 1e-6);
  const brzeg = Math.min(26, pas * 0.14);
  const X = (v: number) => pas * nr + brzeg + ((v - min) / rozpietosc) * (pas - 2 * brzeg);
  const zero = X(0);
  const [glowna] = linie;
  const [dolna, gorna] = [glowna!.p[0]!, glowna!.p.at(-1)!];
  const stala = Math.abs(dolna.v - gorna.v) < 1e-6 * rozpietosc;
  const naj = linie[1]?.p.reduce((a, b) => (Math.abs(b.v) > Math.abs(a.v) ? b : a));
  const w = (x: number, t: string) => { const p = szerokoscTekstu(t, PISMO) / 2 + 3; return Math.min(Math.max(x, pas * nr + p), pas * (nr + 1) - p); };
  const napis = (x: number, y: number, t: string, klasa?: string) => <text key={`${t}${y}`} className={klasa} x={w(x, t)} y={y} textAnchor="middle">{t}</text>;
  const d = (p: readonly Punkt[]) => p.map((q, i) => `${i ? 'L' : 'M'}${zKropka(X(q.v))} ${zKropka(Y(q.y))}`).join('');
  if (max - min < 1e-6) return <g>{napis(pas * (nr + 0.5), 16, nazwa)}<line className={css.zero} x1={pas * (nr + 0.5)} x2={pas * (nr + 0.5)} y1={Y(0)} y2={Y(L)} />{napis(pas * (nr + 0.5), Y(L / 2), '0')}</g>;
  return (
    <g>
      {napis(pas * (nr + 0.5), 16, nazwa)}
      <path className={css.pole_} d={`${d(glowna!.p)}L${zero} ${Y(gorna.y)}L${zero} ${Y(dolna.y)}Z`} />
      <line className={css.zero} x1={zero} x2={zero} y1={Y(0)} y2={Y(L)} />
      {granice.map((g) => <line key={g.podpis} className={css.granica} x1={X(g.v)} x2={X(g.v)} y1={Y(0)} y2={Y(L)} />)}
      {linie.slice(1).map((l) => <path key={l.podpis} className={css.drugi} d={d(l.p)} />)}
      <path className={css.linia} d={d(glowna!.p)} />
      {stala ? napis((zero + X(dolna.v)) / 2, Y(L / 2), liczba(dolna.v, 'sila'), css.wartosc) : <>{napis(X(gorna.v), Y(L) - 8, liczba(gorna.v, 'moment'), css.wartosc)}{napis(X(dolna.v), Y(0) + 16, liczba(dolna.v, 'moment'), css.wartosc)}</>}
      {naj && linie[1]!.podpis ? <text className={css.wartosc} x={X(naj.v) + (naj.v >= 0 ? 8 : -8)} y={Y(Math.min(Math.max(naj.y, 0.1 * L), 0.9 * L)) + 4} textAnchor={naj.v >= 0 ? 'start' : 'end'}>{liczba(naj.v, 'moment')}</text> : null}
      {granice.map((g) => <g key={g.podpis}>{napis(X(g.v), wys - 22, 'nośność')}{napis(X(g.v), wys - 6, g.podpis)}</g>)}
      {linie[1]?.podpis ? <><path className={css.drugi} d={`M${pas * (nr + 0.5) - szerokoscTekstu(linie[1].podpis, PISMO) / 2 - 22} 28h16`} />{napis(pas * (nr + 0.5), 32, linie[1].podpis)}</> : null}
    </g>
  );
}
