/**
 * Mechanizm do złożenia ręką. Różowe kółka to miejsca, w których przekrój może się uplastycznić: klik stawia przegub, a pod obciążeniem ciągłym
 * da się go przesuwać. Gdy przegubów jest dość, konstrukcja rusza, a pod nią stoi wykres momentów, który z tego mechanizmu wynika.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import type { Uklad } from '@strzemie/uklady';
import { kandydaci, przyczynaObciazenia, ustawPrzeguby, wPunkcie, type Kandydat, type Mechanizm, type Miejsce, type NosnoscPreta, type Rozklad, type ZadanieGraniczne } from '@strzemie/metody';
import { KOLYSANIE_MS, useKolysanie, wychylenie } from '../stan/kolysanie.ts';
import { dana, W4 } from './liczby.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import {
  lamana, naWykresie, najblizszyPunkt, Nazwy, Obciazenia, Podpis, Podpory, pretNaEkranie, Przeguby, punktPreta, Schemat, skalaWykresu, Wykres, wysokoscPieter, type Punkt, type Rzut,
} from './rysunek/index.ts';
import { ustaw, usePrzemieszczenia } from './stan.ts';
import css from './przemieszczenia.module.css';
import { doCyfr } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';
import { ramkaRysunku } from '../ui/ramka-rysunku.ts';

const WYCHYLENIE = 40;
const ZAPADKA = 4;
/** Ruch mniejszy od tego to klik, który zabiera przegub, px. */
const KLIK = 4;

const toSamo = (a: Miejsce, b: Miejsce): boolean => a.pret === b.pret && Math.abs(a.x - b.x) < 1e-6;
/**
 * Miejsca na rysunku. W obciążonym przęśle jest jeden przegub, który jeździ po całym pręcie, a siła na tym pręcie jest dla niego zapadką.
 * Drugi przegub w tym samym przęśle ma tylko mechanizm wybrany z listy.
 */
function miejscaNaRysunku(z: ZadanieGraniczne, przeguby: readonly Miejsce[]): (Kandydat & { stoi: Miejsce | undefined })[] {
  const wszystkie = kandydaci(z);
  const jezdzi = new Set(wszystkie.flatMap((k) => (k.ruchome ? [k.pret] : [])));
  const L = (nr: number) => wymagane(z.wynik.model.prety[nr], 'pręt').L;
  const wSrodku = (q: Miejsce) => q.x > 1e-6 && q.x < L(q.pret) - 1e-6;
  return [
    ...wszystkie.filter((k) => k.ruchome || !jezdzi.has(k.pret) || !wSrodku(k)).map((k) => (k.ruchome ? { ...k, ruchome: { od: 0, do: L(k.pret) }, stoi: przeguby.find((q) => q.pret === k.pret && wSrodku(q)) } : { ...k, stoi: przeguby.find((q) => toSamo(q, k)) })),
    ...[...jezdzi].flatMap((nr) => przeguby.filter((q) => q.pret === nr && wSrodku(q)).slice(1).map((q) => ({ ...q, ruchome: null, stoi: q }))),
  ];
}

export function nazwaMiejsca(uklad: Uklad, q: Miejsce, L: number): string {
  const p = wymagane(uklad.prety[q.pret], 'pręt');
  return q.x < 1e-6 ? `w ${p.od}` : q.x > L - 1e-6 ? `w ${p.do}` : `na ${p.id}, ${dana(Math.round(q.x * 1000) / 1000)} m od ${p.od}`;
}

interface Props { zadanie: ZadanieGraniczne; m: Mechanizm; rozklad: Rozklad | null; przeguby: readonly Miejsce[]; najwyzej: number; obciazenia: Uklad }

export function RysunekNosnosci({ zadanie: z, m, rozklad, przeguby, najwyzej, obciazenia }: Props) {
  const { uklad } = z;
  const belka = jestBelka(uklad);
  const miejsca = useMemo(() => miejscaNaRysunku(z, przeguby), [z, przeguby]);
  const sily = useMemo(() => kandydaci(z).filter((k) => !k.ruchome), [z]);
  const margines = { gora: 78 + wysokoscPieter(uklad), prawo: belka ? 60 : 90, dol: belka ? 74 : 60, lewo: belka ? 60 : 90 };
  return (
    <div className={css.dwaRysunki} data-belka={belka || undefined} data-jeden={rozklad ? undefined : ''}>
      <Plotno uklad={uklad} margines={margines} najwyzej={najwyzej} opis="Konstrukcja z przegubami plastycznymi" poczatkowa={900}>
        {(rzut) => (
          <>
            <Schemat uklad={uklad} rzut={rzut} cien={m.ruchy === 1} /><Podpory uklad={uklad} rzut={rzut} />
            <Obciazenia uklad={obciazenia} rzut={rzut} zapis={dana} pokaz={(o) => przyczynaObciazenia(o) === 'sily'} />
            {m.ruchy === 1 ? <RuchMechanizmu m={m} uklad={uklad} rzut={rzut} /> : <Przeguby uklad={uklad} rzut={rzut} />}
            <Nazwy uklad={uklad} rzut={rzut} />
            {miejsca.map((k) => <Przegub key={k.ruchome ? `jezdzi-${k.pret}` : `${k.pret}-${k.x}`} z={z} k={k} stoi={k.stoi} przeguby={przeguby} zapadki={sily.filter((q) => q.pret === k.pret).map((q) => q.x)} rzut={rzut} />)}
          </>
        )}
      </Plotno>
      {rozklad ? (
        <figure className={css.podMechanizmem}>
          <figcaption><b>Momenty z tym mechanizmem</b></figcaption>
          <Plotno uklad={uklad} margines={belka ? { ...margines, gora: 78, dol: 86 } : margines} najwyzej={belka ? 230 : najwyzej} opis="Wykres momentów przy tym mechanizmie i linie M pl" poczatkowa={900}>
            {(rzut) => <WykresZGranica z={z} rozklad={rozklad} rzut={rzut} belka={belka} />}
          </Plotno>
        </figure>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- przeguby

function Przegub({ z, k, stoi, przeguby, zapadki, rzut }: { z: ZadanieGraniczne; k: Kandydat; stoi: Miejsce | undefined; przeguby: readonly Miejsce[]; zapadki: readonly number[]; rzut: Rzut }) {
  const { uklad, wynik: { model } } = z;
  const [trzymany, ustawTrzymany] = useState(false);
  const start = useRef<{ x: number; y: number; ruszony: boolean } | null>(null);
  const L = wymagane(model.prety[k.pret], 'pręt').L;
  const x = stoi?.x ?? k.x;
  const p = pretNaEkranie(uklad, k.pret, rzut);
  // Przegub na końcu pręta stoi obok węzła, bo należy do tego pręta, a nie do sąsiada.
  const odsun = k.x < 1e-6 ? 11 : k.x > L - 1e-6 ? -11 : 0;
  const t = punktPreta(p, x);
  const srodek: Punkt = [t[0] + p.wzdluz[0] * odsun, t[1] + p.wzdluz[1] * odsun];
  const zabierz = () => ustaw({ przeguby: przeguby.filter((q) => q !== stoi) });
  const przelacz = () => (stoi ? zabierz() : ustaw({ przeguby: [...przeguby, { pret: k.pret, x: k.x }] }));
  /** Miejsce, w którym ten mechanizm daje najmniej, gdy pozostałe przeguby stoją. */
  const najlepsze = useMemo(() => {
    if (!stoi || !k.ruchome) return null;
    const m = ustawPrzeguby(z, przeguby.map((q) => ({ ...q, ruchome: q === stoi ? k.ruchome : null })));
    return m.mnoznik === null ? null : wymagane(m.przeguby[przeguby.indexOf(stoi)], 'przegub').x;
  }, [z, k, przeguby, stoi]);
  const postaw = (nowe: number, zapadka: boolean) => {
    const { od, do: dokad } = wymagane(k.ruchome, 'odcinek przegubu');
    const w = Math.min(Math.max(nowe, od + 0.02), dokad - 0.02);
    const v = (zapadka && [najlepsze ?? NaN, ...zapadki].find((q) => Math.abs(w - q) * rzut.skala < ZAPADKA)) || w;
    flushSync(() => ustaw((s) => ({ przeguby: s.przeguby.map((q) => (q.pret === k.pret && stoi && Math.abs(q.x - stoi.x) < 1e-9 ? { pret: k.pret, x: v } : q)) })));
  };
  const chwyc = (e: PointerEvent<SVGGElement>) => {
    if (!k.ruchome || !stoi || e.button !== 0 || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, ruszony: false };
    ustawTrzymany(true);
  };
  const prowadz = (e: PointerEvent<SVGGElement>) => {
    const s = start.current;
    if (!s) return;
    if (!s.ruszony && Math.hypot(e.clientX - s.x, e.clientY - s.y) < KLIK) return;
    s.ruszony = true;
    const r = ramkaRysunku(e);
    postaw(najblizszyPunkt({ ...uklad, prety: [wymagane(uklad.prety[k.pret], 'pręt')] }, rzut, [e.clientX - r.left, e.clientY - r.top]).x, true);
  };
  const pusc = (e: PointerEvent<SVGGElement>) => { const klik = start.current && !start.current.ruszony && e.type === 'pointerup'; start.current = null; ustawTrzymany(false); if (klik) zabierz(); };
  const klawisz = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ' || (stoi && (e.key === 'Delete' || e.key === 'Backspace'))) { e.preventDefault(); przelacz(); return; }
    if (!k.ruchome || !stoi) return;
    const krok = e.shiftKey ? 0.5 : e.altKey ? 0.01 : 0.1;
    const nowe = { ArrowRight: x + krok, ArrowUp: x + krok, ArrowLeft: x - krok, ArrowDown: x - krok, End: najlepsze ?? x }[e.key];
    if (nowe === undefined) return;
    e.preventDefault();
    postaw(nowe, false);
  };
  const nazwa = `Przegub plastyczny ${nazwaMiejsca(uklad, { pret: k.pret, x }, L)}`;
  const suwak = Boolean(k.ruchome && stoi);
  return (
    <g
      role={suwak ? 'slider' : 'button'} tabIndex={0} aria-label={suwak ? `Przegub plastyczny na ${wymagane(uklad.prety[k.pret], 'pręt').id}` : nazwa} className={suwak ? css.silaX : css.wiez} data-przegub="" data-stoi={stoi ? '' : undefined} data-trzymany={trzymany || undefined}
      {...(suwak ? { 'aria-valuemin': 0, 'aria-valuemax': L, 'aria-valuenow': Math.round(x * 1000) / 1000, 'aria-valuetext': nazwaMiejsca(uklad, { pret: k.pret, x }, L) } : { 'aria-pressed': stoi !== undefined, onClick: przelacz })}
      onPointerDown={chwyc} onPointerMove={prowadz} onPointerUp={pusc} onPointerCancel={pusc} onKeyDown={klawisz}
    >
      <circle className={css.poleChwytu} cx={srodek[0]} cy={srodek[1]} r={k.ruchome ? 22 : 15} />
      {suwak ? <path className={css.strzalkiRuchu} d={[-1, 1].map((s) => lamana([[srodek[0] + p.wzdluz[0] * s * 14 - p.dol[0] * 4, srodek[1] + p.wzdluz[1] * s * 14 - p.dol[1] * 4], [srodek[0] + p.wzdluz[0] * s * 18, srodek[1] + p.wzdluz[1] * s * 18], [srodek[0] + p.wzdluz[0] * s * 14 + p.dol[0] * 4, srodek[1] + p.wzdluz[1] * s * 14 + p.dol[1] * 4]])).join('')} /> : null}
      <circle className={stoi ? css.uchwyt : css.kolkoWiezi} cx={srodek[0]} cy={srodek[1]} r={stoi ? 8 : 6} />
    </g>
  );
}

/** Mechanizm wychyla się w stronę, w którą pchają go obciążenia, i wraca. Bez ruchu stoi wychylony. */
function RuchMechanizmu({ m, uklad, rzut }: { m: Mechanizm; uklad: Uklad; rzut: Rzut }) {
  const gra = useKolysanie((s) => s.gra);
  const sciezka = useRef<SVGPathElement>(null);
  const kolka = useRef<SVGPathElement>(null);
  const [poczatek] = useState(() => performance.now());
  useEffect(() => {
    const naj = Math.max(...m.kawalki.flatMap((k) => [Math.hypot(...k.uOd), Math.hypot(...k.uDo)]), 1e-9);
    const punkt = (k: Mechanizm['kawalki'][number], koniec: 'od' | 'do', c: number): Punkt => { const [x, y] = punktPreta(pretNaEkranie(uklad, k.pret, rzut), k[koniec]); const u = koniec === 'od' ? k.uOd : k.uDo; return [x + c * u[0], y + c * u[1]]; };
    const narysuj = (ile: number) => {
      const c = (ile * WYCHYLENIE) / naj;
      sciezka.current?.setAttribute('d', m.kawalki.map((k) => lamana([punkt(k, 'od', c), punkt(k, 'do', c)])).join(''));
      kolka.current?.setAttribute('d', m.przeguby.map((q) => {
        const k = wymagane(m.kawalki.find((s) => s.pret === q.pret && q.x > s.od - 1e-6 && q.x < s.do + 1e-6), 'odcinek pręta');
        const [x, y] = punkt(k, Math.abs(q.x - k.od) < 1e-6 ? 'od' : 'do', c);
        return `M${x - 4} ${y}a4 4 0 1 0 8 0a4 4 0 1 0 -8 0`;
      }).join(''));
    };
    if (!gra) { narysuj(1); return; }
    let id = 0;
    const klatka = (t: number) => { narysuj(wychylenie((t - poczatek) % KOLYSANIE_MS)); id = requestAnimationFrame(klatka); };
    id = requestAnimationFrame(klatka);
    return () => cancelAnimationFrame(id);
  }, [gra, m, rzut, uklad, poczatek]);
  return <g pointerEvents="none"><path ref={sciezka} className={css.mechanizm} data-mechanizm="" /><path ref={kolka} className={css.przegub} /></g>;
}

// ---------------------------------------------------------------- momenty i M_pl

function WykresZGranica({ z, rozklad: { rachunek, wykorzystanie, najgorzej }, rzut, belka }: { z: ZadanieGraniczne; rozklad: Rozklad; rzut: Rzut; belka: boolean }) {
  const { uklad } = z;
  const skala = Math.min(skalaWykresu(rachunek.wynik, rachunek.stan, 'M', 46), 34 / Math.min(...z.nosnosci.map((n) => { const v = n.w(0); return Math.min(v.dol, v.gora); })));
  const p = pretNaEkranie(uklad, najgorzej.pret, rzut);
  const zaDuzo = wykorzystanie > 1 + 1e-4;
  const v = zaDuzo ? wPunkcie(rachunek, najgorzej.pret, 'M', najgorzej.x) : 0;
  const [x, y] = naWykresie(p, najgorzej.x, v, 'M', skala);
  return (
    <>
      <Schemat uklad={uklad} rzut={rzut} cien /><Podpory uklad={uklad} rzut={rzut} /><Przeguby uklad={uklad} rzut={rzut} />
      <Wykres wynik={rachunek.wynik} stan={rachunek.stan} wielkosc="M" rzut={rzut} skala={skala} zapis={W4} />
      {z.nosnosci.map((n, nr) => <path key={nr} className={css.graniczna} pointerEvents="none" d={liniaGraniczna(n, nr, uklad, rzut, skala)} />)}
      {belka ? <Podpis x={rzut.px(wymagane(uklad.wezly[0], 'węzeł').x, 0)[0] - 8} y={punktPreta(pretNaEkranie(uklad, 0, rzut), 0, wymagane(z.nosnosci[0], 'nośność pręta').w(0).dol * skala)[1] + 4} tekst="M pl" kotwica="end" /> : null}
      {zaDuzo ? <g pointerEvents="none"><circle className={css.zaDuzo} cx={x} cy={y} r={7} /><text className={css.zaDuzoTekst} x={x} y={y + (v > 0 ? 34 : -26)} textAnchor="middle">{W4(doCyfr(wykorzystanie, 3))} razy M pl</text></g> : null}
    </>
  );
}

/** Dwie przerywane linie: ile przekrój przeniesie dołem i górą. */
function liniaGraniczna(n: NosnoscPreta, nr: number, uklad: Uklad, rzut: Rzut, skala: number): string {
  const p = pretNaEkranie(uklad, nr, rzut);
  const xs = [0, ...n.zmiany.filter((x) => x > 1e-6 && x < p.L - 1e-6).flatMap((x) => [x - 1e-6, x + 1e-6]), p.L];
  return [1, -1].map((s) => lamana(xs.map((x) => naWykresie(p, x, s > 0 ? n.w(x).dol : -n.w(x).gora, 'M', skala)))).join('');
}

/** Ustawia przeguby najmniejszego mechanizmu albo ten, który ktoś wskazał na liście. */
export const ustawMechanizm = (m: Pick<Mechanizm, 'przeguby'>): void => ustaw({ przeguby: m.przeguby.map(({ pret, x }) => ({ pret, x })) });
/** Przeguby z rysunku, o ile pasują jeszcze do tego układu. */
export const useStojace = (z: ZadanieGraniczne): readonly Miejsce[] => {
  const przeguby = usePrzemieszczenia((s) => s.przeguby);
  return useMemo(() => przeguby.filter((q) => { const p = z.wynik.model.prety[q.pret]; return p !== undefined && q.x < p.L + 1e-6; }), [z, przeguby]);
};
