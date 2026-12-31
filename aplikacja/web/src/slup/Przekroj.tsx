/**
 * Przekrój słupa widziany z góry, tak jak stoi: prawa strona rysunku to prawa strona słupa. Pokazuje chwilę, w której nośność się kończy: oś obojętną,
 * ściskany beton i to, które pręty są rozciągane. Pręt chwyta się i ciągnie: wzdłuż boku zmienia się ich liczba, w poprzek średnica.
 */
import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import type { PretySlupa } from '@strzemie/silnik';
import { liczba, zapis } from '../format.ts';
import { bezPrzewijania } from '../przekroj/dotyk.ts';
import { odwolajGest, zakonczGestUkladu, zmienUklad } from '../stan/uklad.ts';
import { zmienZbrojenie, zPretami } from '@strzemie/edycja/slup';
import { poRuchu, zKlawisza, type Ruch } from './prety.ts';
import { ustawStan, useStanSlupa } from './stan.ts';
import { krzywa, naGranicy, naWykresie, type Kierunek, type PoliczonySlup, type StanNaGranicy } from './wynik.ts';
import css from './przekroj.module.css';
import { zKropka } from '@strzemie/silnik/zapis';

interface Props {
  w: PoliczonySlup;
  idPreta: string;
  nr: number;
  kierunek: Kierunek;
  szer: number;
  wys: number;
}

/** Stan przekroju dla punktu, na który ktoś patrzy: wskazanego na krzywej albo tego na końcu poziomej kreski. */
export function useStanPrzekroju(w: PoliczonySlup, nr: number, kierunek: Kierunek): StanNaGranicy | null {
  const wskazany = useStanSlupa((s) => s.naKrzywej);
  const z = w.s.wynik.zestawy[nr]!;
  const p = naWykresie(z, kierunek);
  return naGranicy(w, z, kierunek, wskazany?.N ?? p.N, wskazany?.znak ?? (p.MEd >= 0 ? 1 : -1));
}

const MARGINES = { x: 34, gora: 14, dol: 30 };

export function RysunekPrzekroju({ w, idPreta, nr, kierunek, szer, wys }: Props) {
  const stan = useStanPrzekroju(w, nr, kierunek);
  const { geometria: g } = w.s.wynik;
  const { przekroj, stal } = w.s.dane;
  const { zbrojenie } = w.e;
  const skala = Math.min((szer - 2 * MARGINES.x) / g.h, (wys - MARGINES.gora - MARGINES.dol) / g.b);
  const [cx, cy] = [szer / 2, MARGINES.gora + (wys - MARGINES.gora - MARGINES.dol) / 2];
  /** Miejsce przekroju na rysunku. `y` i `z` od środka, mm: `dol` przekroju leży po prawej stronie słupa, a `przod` bliżej patrzącego. */
  const P = (y: number, z: number): [number, number] => [cx - y * skala, cy + z * skala];
  const kolo = przekroj.ksztalt === 'kolo';
  const obrys: [number, number][] = kolo ? Array.from({ length: 72 }, (_, i) => [(g.h / 2) * Math.cos((Math.PI * i) / 36), (g.h / 2) * Math.sin((Math.PI * i) / 36)])
    : [[-g.h / 2, -g.b / 2], [g.h / 2, -g.b / 2], [g.h / 2, g.b / 2], [-g.h / 2, g.b / 2]];
  const sciezka = (l: readonly (readonly [number, number])[]) => (l.length < 3 ? '' : `${l.map(([y, z], i) => { const [a, b] = P(y, z); return `${i ? 'L' : 'M'}${zKropka(a)} ${zKropka(b)}`; }).join('')}Z`);
  const q = stan?.opis.odksztalcenia;
  const eps = (y: number, z: number): number => (q ? q.e0 + q.ky * y + q.kz * z : 0);
  const sciskana = q ? przytnij(obrys, (y, z) => -eps(y, z)) : [];
  const os = q ? przeciecia(obrys, eps) : [];
  const fi = zbrojenie.strzemiona.srednica;
  const odKrawedzi = zbrojenie.otulina + fi / 2;
  const [hs, bs] = [g.h / 2 - odKrawedzi, g.b / 2 - odKrawedzi];
  const promien = kolo ? 0 : Math.min((fi / 2 + 2 * fi) * skala, 10);
  const fyd = stal.fyk / w.e.parametry.gammaS;

  const [gest, ustawGest] = useState<{ nr: number; x: number; y: number; ruch: Ruch; klucz: string } | null>(null);
  const zmien = (po: PretySlupa, klucz: string) => zmienUklad((u) => zmienZbrojenie(u, idPreta, (z) => (JSON.stringify(z.prety) === JSON.stringify(po) ? z : zPretami(przekroj, z, po))), klucz);
  const chwyc = (e: PointerEvent<SVGSVGElement>) => {
    const wezel = e.target instanceof Element ? e.target.closest('[data-pret]') : null;
    if (e.button !== 0 || !wezel) return;
    e.preventDefault();
    // Chwyta cały rysunek, bo pręt, od którego zaczął się gest, może zniknąć, gdy ich liczba maleje.
    e.currentTarget.setPointerCapture(e.pointerId);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const nrPreta = Number(wezel.getAttribute('data-pret'));
    ustawStan({ naKrzywej: null, bylaKrzywa: JSON.stringify(krzywa(w, w.s.wynik.zestawy[nr]!, kierunek)) });
    ustawGest({ nr: nrPreta, x: e.clientX, y: e.clientY, ruch: { prety: zbrojenie.prety, geometria: g, pret: g.prety[nrPreta]!, os: null }, klucz: `prety:${e.timeStamp}` });
  };
  const ciagnij = (e: PointerEvent) => {
    if (!gest) return;
    // Rysunek jest odwrócony: w prawo maleje y, a w dół rośnie z.
    const po = poRuchu(gest.ruch, -(e.clientX - gest.x) / skala, (e.clientY - gest.y) / skala, 1 / skala);
    if (po) flushSync(() => zmien(po, gest.klucz));
  };
  const koniec = (przerwany: boolean) => (e: PointerEvent) => {
    if (!gest) return;
    if (przerwany) odwolajGest(gest.klucz);
    else ciagnij(e);
    zakonczGestUkladu();
    ustawGest(null);
    ustawStan({ bylaKrzywa: null });
  };
  const klawisz = (i: number) => (e: KeyboardEvent) => {
    const po = zKlawisza(zbrojenie.prety, g.prety[i]!, e.key, e.shiftKey);
    if (!po) return;
    e.preventDefault();
    e.stopPropagation();
    zmien(po, 'prety:klawisz');
    zakonczGestUkladu();
  };
  return (
    <svg
      className={css.przekroj} width={szer} height={wys} role="group" aria-label={`Przekrój słupa ${kolo ? `średnica ${liczba(g.h, 'wymiar')}` : `${liczba(g.b, 'wymiar')} na ${liczba(g.h, 'wymiar')}`} mm, pręty ${g.prety.length}`} data-skala={skala} data-chwycony={gest ? '' : undefined}
      onPointerDown={chwyc} onPointerMove={ciagnij} onPointerUp={koniec(false)} onPointerCancel={koniec(true)}
    >
      <path className={css.beton} d={sciezka(obrys)} />
      {sciskana.length > 2 ? <path className={css.sciskana} d={sciezka(sciskana)} /> : null}
      <path className={css.obrys} d={sciezka(obrys)} />
      {kolo ? <circle className={css.strzemie} strokeWidth={Math.max(fi * skala, 1.5)} cx={cx} cy={cy} r={hs * skala} />
        : <rect className={css.strzemie} strokeWidth={Math.max(fi * skala, 1.5)} x={cx - hs * skala} y={cy - bs * skala} width={2 * hs * skala} height={2 * bs * skala} rx={promien} />}
      {os.length === 2 ? <OsObojetna os={os} P={P} szer={szer} cx={cx} cy={cy} /> : null}
      <Wymiary g={g} kolo={kolo} cx={cx} cy={cy} skala={skala} />
      {g.prety.map((p, i) => {
        const [x, y] = P(p.y - g.h / 2, p.z);
        const e = eps(p.y - g.h / 2, p.z);
        const moc = Math.min(Math.abs(e * stal.Es) / fyd, 1);
        return (
          <g
            key={i} ref={bezPrzewijania} className={css.pret} data-pret={i} data-w-reku={gest?.nr === i || undefined} transform={`translate(${zKropka(x, 2)} ${zKropka(y, 2)})`} tabIndex={i === 0 ? 0 : -1} role="button"
            aria-label={`${g.prety.length} prętów, średnica ${p.srednica} mm. Strzałki w bok zmieniają liczbę, w górę i w dół średnicę.`}
            onKeyDown={klawisz(i)}
          >
            <circle className={css.trafienie} r={Math.max((p.srednica / 2) * skala + 8, 15)} />
            <circle className={css.pretTlo} r={Math.max((p.srednica / 2) * skala, 3.5)} />
            {q ? <circle className={e > 0 ? css.rozciagany : css.sciskany} fillOpacity={0.15 + 0.75 * moc} r={Math.max((p.srednica / 2) * skala, 3.5)} /> : null}
          </g>
        );
      })}
    </svg>
  );
}

type Punkt = readonly [number, number];
/** Część obrysu, na której funkcja jest dodatnia. */
function przytnij(obrys: readonly Punkt[], f: (y: number, z: number) => number): Punkt[] {
  return obrys.flatMap((a, i): Punkt[] => {
    const b = obrys[(i + 1) % obrys.length]!;
    const [fa, fb] = [f(...a), f(...b)];
    const t = fa / (fa - fb);
    return [...(fa >= 0 ? [a] : []), ...(fa * fb < 0 ? [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] as const] : [])];
  });
}
const przeciecia = (obrys: readonly Punkt[], f: (y: number, z: number) => number): Punkt[] => obrys.flatMap((a, i): Punkt[] => {
  const b = obrys[(i + 1) % obrys.length]!;
  const [fa, fb] = [f(...a), f(...b)];
  if (fa * fb >= 0) return [];
  const t = fa / (fa - fb);
  return [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]];
});

/** Tyle od środka zajmuje pod przekrojem jego wymiar razem z połową podpisu osi, px. */
const OBOK_WYMIARU = 66;
function OsObojetna({ os, P, szer, cx, cy }: { os: readonly Punkt[]; P: (y: number, z: number) => [number, number]; szer: number; cx: number; cy: number }) {
  const [a, b] = [P(...os[0]!), P(...os[1]!)];
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [ux, uy] = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  const [p, q] = [[a[0] - ux * 14, a[1] - uy * 14], [b[0] + ux * 14, b[1] + uy * 14]] as const;
  // Podpis stoi przy końcu, który wychodzi z przekroju górą albo dołem, bo po bokach jest wymiar i pręty.
  const [naGorze, naDole] = p[1] < q[1] ? [p, q] : [q, p];
  const gora = Math.abs(naGorze[1] - cy) >= Math.abs(naDole[1] - cy) - 1;
  const koniec = gora ? naGorze : naDole;
  const odSrodka = koniec[0] - cx;
  const x = gora ? koniec[0] : cx + (odSrodka < 0 ? -1 : 1) * Math.max(Math.abs(odSrodka), OBOK_WYMIARU);
  return (
    <g className={css.os}>
      <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} />
      <text x={Math.min(Math.max(x, 36), szer - 36)} y={gora ? Math.max(koniec[1] - 4, 11) : koniec[1] + 12} textAnchor="middle">oś obojętna</text>
    </g>
  );
}

function Wymiary({ g, kolo, cx, cy, skala }: { g: { h: number; b: number }; kolo: boolean; cx: number; cy: number; skala: number }) {
  const [h, b] = [(g.h / 2) * skala, (g.b / 2) * skala];
  const y = cy + b + 12;
  const x = cx - h - 12;
  return (
    <g className={css.wymiary}>
      <path d={`M${cx - h} ${y}H${cx + h}M${cx - h - 3} ${y + 3}l6 -6M${cx + h - 3} ${y + 3}l6 -6`} />
      <text x={cx} y={y + 14} textAnchor="middle">{kolo ? 'D' : 'h'} {zapis(g.h, 0)}</text>
      {kolo ? null : <><path d={`M${x} ${cy - b}V${cy + b}M${x - 3} ${cy - b + 3}l6 -6M${x - 3} ${cy + b + 3}l6 -6`} /><text x={x - 5} y={cy} textAnchor="middle" transform={`rotate(-90 ${x - 5} ${cy})`}>b {zapis(g.b, 0)}</text></>}
    </g>
  );
}
