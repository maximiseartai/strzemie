/**
 * Krzywa nośności i dwa punkty: siła i moment z obciążeń oraz ten sam słup po dodaniu imperfekcji i drugiego rzędu. Póki drugi punkt leży
 * w środku, przekrój wytrzymuje, a pozioma kreska pokazuje, ile momentu jeszcze się zmieści.
 */
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { flushSync } from 'react-dom';
import { PUNKTY_KRZYWEJ } from '@strzemie/silnik';
import { liczba, wykorzystanie, zJednostka } from '../format.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { gest } from '../ui/gest.ts';
import { ustawStan, useStanSlupa } from './stan.ts';
import { krzywa, naWykresie, type Kierunek, type PoliczonySlup } from './wynik.ts';
import css from './wykres.module.css';
import { zKropka } from '@strzemie/silnik/zapis';

/** Punkt w ręku: nowy moment i nowa siła, kNm i kN. */
export type NaPrzesuniecie = (M: number, N: number, dokladnie: boolean) => void;

interface Props {
  w: Pick<PoliczonySlup, 's'>;
  nr: number;
  kierunek: Kierunek;
  szer: number;
  wys: number;
  waski: boolean;
  /** null = siły są z ramy, więc punktu nie da się przesunąć. */
  onPrzesun: { rusz: NaPrzesuniecie; koniec: () => void } | null;
  /** Droga punktu przy rosnącym obciążeniu: z samych sił i razem z drugim rzędem. Punkty stoją wtedy tam, dokąd obciążenie doszło. */
  droga?: { bezDrugiego: readonly PunktDrogi[]; zDrugim: readonly PunktDrogi[]; teraz: { M0: number; MEd: number; N: number; zle: boolean; /** Punkt wyszedł daleko poza rysunek. */ poza: boolean } } | undefined;
}
interface PunktDrogi { M: number; N: number }

/** Okrągła podziałka z szeregu 1, 2, 5. */
function podzialka(zakres: number, ile: number): number {
  const surowa = zakres / ile;
  const rzad = 10 ** Math.floor(Math.log10(surowa));
  return [1, 2, 5, 10].map((k) => k * rzad).find((k) => k >= surowa)!;
}
interface Zakres { M0: number; M1: number; N0: number; N1: number }

export function WykresMN({ w, nr, kierunek, szer, wys, waski, onPrzesun, droga }: Props) {
  const z = w.s.wynik.zestawy[nr]!;
  const punkty = useMemo(() => krzywa(w, z, kierunek), [w, z, kierunek]);
  const p = droga ? { ...naWykresie(z, kierunek), ...droga.teraz } : naWykresie(z, kierunek);
  const zle = droga ? droga.teraz.zle : p.wytezenie > 1;
  const najechany = useStanSlupa((s) => s.naKrzywej);
  const byla = useStanSlupa((s) => s.bylaKrzywa);
  const [chwyt, ustawChwyt] = useState<{ dx: number; dy: number } | null>(null);

  /** Ukośny moment każdego zestawu ma inny kierunek, więc i inną krzywą. Punkt stoi wtedy tak blisko granicy, jak jest naprawdę. */
  const naTejKrzywej = (q: typeof z): number => { const v = naWykresie(q, kierunek); return kierunek === 'ukosnie' ? v.wytezenie * przyN(punkty, v.N, 1) : v.MEd; };
  // W trakcie ciągnięcia skala stoi, inaczej punkt uciekałby spod palca. Rośnie tylko wtedy, gdy coś przestało się mieścić.
  const stala = useRef<Zakres | null>(null);
  const chce = zakres(punkty, droga ? [...droga.zDrugim, ...droga.bezDrugiego] : w.s.wynik.zestawy.map((q, i) => ({ M: i === nr ? p.MEd : naTejKrzywej(q), N: q.zestaw.N })), droga?.teraz.poza ? [] : [p.M0, p.MEd], droga?.teraz.poza ? 0 : p.N);
  const wReku = chwyt !== null || byla !== null;
  const Z = wReku && stala.current ? { M0: Math.min(stala.current.M0, chce.M0), M1: Math.max(stala.current.M1, chce.M1), N0: Math.min(stala.current.N0, chce.N0), N1: Math.max(stala.current.N1, chce.N1) } : chce;
  stala.current = Z;

  const M = { lewo: waski ? 38 : 48, prawo: waski ? 12 : 24, gora: 24, dol: 28 };
  const [sx, sy] = [(szer - M.lewo - M.prawo) / (Z.M1 - Z.M0), (wys - M.gora - M.dol) / (Z.N1 - Z.N0)];
  const X = (m: number) => M.lewo + (m - Z.M0) * sx;
  const Y = (n: number) => M.gora + (Z.N1 - n) * sy;
  const linia = (l: readonly PunktDrogi[]) => l.map((q, i) => `${i ? 'L' : 'M'}${zKropka(X(q.M))} ${zKropka(Y(q.N))}`).join('');
  const d = `${linia(punkty)}Z`;
  const [krokM, krokN] = [podzialka(Z.M1 - Z.M0, waski ? 5 : 7), podzialka(Z.N1 - Z.N0, 6)];
  const kreski = (od: number, dokad: number, krok: number) => Array.from({ length: Math.floor(dokad / krok) - Math.ceil(od / krok) + 1 }, (_, i) => (Math.ceil(od / krok) + i) * krok);

  const chwyc = (e: PointerEvent<SVGGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    ustawChwyt({ dx: X(p.M0) - e.clientX, dy: Y(p.N) - e.clientY });
  };
  const ciagnij = (e: PointerEvent<SVGGElement>) => {
    if (!chwyt || !onPrzesun) return;
    const [m, n] = [Z.M0 + (e.clientX + chwyt.dx - M.lewo) / sx, Z.N1 - (e.clientY + chwyt.dy - M.gora) / sy];
    // Przeglądarka podaje ruch tuż przed narysowaniem klatki, a React domyślnie rysuje dopiero po niej.
    flushSync(() => onPrzesun.rusz(Math.abs(m * sx) < 6 && !e.altKey ? 0 : m, n, e.altKey));
  };
  const pusc = (e: PointerEvent<SVGGElement>) => {
    ciagnij(e);
    ustawChwyt(null);
    onPrzesun?.koniec();
  };
  const klawisz = (e: KeyboardEvent) => {
    const krok = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
    const ruch = ({ ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 50], ArrowDown: [0, -50] } as Partial<Record<string, readonly [number, number]>>)[e.key];
    if (!ruch || !onPrzesun) return;
    e.preventDefault();
    e.stopPropagation();
    onPrzesun.rusz(p.M0 + ruch[0] * krok, p.N + ruch[1] * krok, true);
    onPrzesun.koniec();
  };

  /** Najbliższy punkt krzywej pod kursorem. */
  const szukaj = (e: PointerEvent<SVGSVGElement>) => {
    if (chwyt || byla !== null || e.pointerType === 'touch') return;
    const r = e.currentTarget.getBoundingClientRect();
    const [mx, my] = [e.clientX - r.left, e.clientY - r.top];
    let naj: { q: PunktDrogi; ile: number } | null = null;
    punkty.forEach((a, i) => {
      const b = punkty[(i + 1) % punkty.length]!;
      const [ax, ay, bx, by] = [X(a.M), Y(a.N), X(b.M), Y(b.N)];
      const t = Math.min(Math.max(((mx - ax) * (bx - ax) + (my - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1), 0), 1);
      const ile = Math.hypot(mx - ax - (bx - ax) * t, my - ay - (by - ay) * t);
      if (!naj || ile < naj.ile) naj = { q: { M: a.M + (b.M - a.M) * t, N: a.N + (b.N - a.N) * t }, ile };
    });
    const { q, ile } = naj! as { q: PunktDrogi; ile: number };
    const nowy = ile < 14 && Math.abs(q.M) > 1e-6 ? { N: q.N, znak: q.M > 0 ? 1 as const : -1 as const } : null;
    if (nowy?.N !== najechany?.N || nowy?.znak !== najechany?.znak) ustawStan({ naKrzywej: nowy });
  };

  const [x0, x1, xR, y] = [X(p.M0), X(p.MEd), X(p.MRd), Y(p.N)];
  const strona = p.MEd >= 0 ? 1 : -1;
  const strzalka = Math.abs(x1 - x0) > 16 && !droga;
  const podpisy = droga ? [] : rozmiescPodpisy({ x0, x1, xR, y, strona, szer, waski, gora: M.gora, dol: wys - M.dol, slowa: { M0: `z obciążeń ${liczba(Math.abs(p.M0), 'moment')}`, MEd: `${slowoDrugiego(z.kierunki, kierunek, waski)} ${Number.isFinite(p.MEd) ? liczba(Math.abs(p.MEd), 'moment') : '∞'}`, MRd: liczba(Math.abs(p.MRd), 'moment') } });
  const nazwaPunktu = najechany ? nazwijPunkt(w, kierunek, najechany, (q) => Math.hypot(X(q.M) - X(na(najechany.N)), Y(q.N) - Y(najechany.N))) : null;
  function na(N: number): number { return najechany!.znak * przyN(punkty, N, najechany!.znak); }

  return (
    <svg
      className={css.wykres} width={szer} height={wys} role="group" onPointerMove={szukaj} onPointerLeave={() => { if (najechany) ustawStan({ naKrzywej: null }); }}
      data-tytul="Krzywa nośności"
      aria-label={`Krzywa nośności. Siła ${zJednostka(p.N, 'sila')}, moment z obciążeń ${zJednostka(Math.abs(p.M0), 'moment')}, razem z drugim rzędem ${zJednostka(Math.abs(p.MEd), 'moment')}, nośność przy tej sile ${zJednostka(Math.abs(p.MRd), 'moment')}`}
      data-zakres={JSON.stringify({ ...Z, ...M, sx, sy })}
    >
      <g className={css.siatka}>
        {kreski(Z.N0, Z.N1, krokN).map((n) => <line key={n} x1={M.lewo} x2={szer - M.prawo} y1={Y(n)} y2={Y(n)} data-zero={n === 0 || undefined} />)}
        <line x1={X(0)} x2={X(0)} y1={M.gora - 4} y2={wys - M.dol} data-zero="" />
      </g>
      <g className={css.osie} aria-hidden>
        {kreski(Z.N0, Z.N1, krokN).map((n) => <text key={n} x={M.lewo - 6} y={Y(n) + 4} textAnchor="end">{liczba(n, 'wymiar')}</text>)}
        {kreski(Z.M0, Z.M1, krokM).map((m) => <text key={m} x={X(m)} y={wys - 8} textAnchor="middle">{liczba(Math.abs(m), 'wymiar')}</text>)}
        <text x={0} y={12}>N, kN</text>
        <text x={szer - 2} y={wys - M.dol - 6} textAnchor="end">M, kNm</text>
      </g>
      {byla ? <path className={css.byla} d={linia(JSON.parse(byla) as PunktDrogi[])} /> : null}
      <path className={css.pole} d={d} />
      <path className={css.krzywa} d={d} data-krzywa="" />

      {droga ? null : w.s.wynik.zestawy.map((q, i) => {
        if (i === nr) return null;
        const v = naWykresie(q, kierunek);
        const m = naTejKrzywej(q);
        return Number.isFinite(m) ? <circle key={q.zestaw.id} className={css.inny} data-zle={v.wytezenie > 1 || undefined} cx={X(m)} cy={Y(v.N)} r={3.5} onClick={() => ustawStan({ zestaw: i })}><title>{`${q.zestaw.nazwa}, ${wykorzystanie(v.wytezenie)}`}</title></circle> : null;
      })}

      {droga ? <><path className={css.drogaBez} d={linia(droga.bezDrugiego)} /><path className={css.drogaZ} d={linia(droga.zDrugim)} /></> : (
        <g className={css.zapas}>
          <line x1={X(0)} x2={x0} y1={y} y2={y} />
          {Number.isFinite(x1) ? <line data-do-granicy="" x1={x1} x2={xR} y1={y} y2={y} /> : null}
          <circle cx={xR} cy={y} r={3} />
        </g>
      )}
      {strzalka && Number.isFinite(x1) ? <path className={css.strzalka} data-zle={zle || undefined} d={`M${x0} ${y}H${x1 - Math.sign(x1 - x0) * 12}`} /> : null}
      {strzalka && Number.isFinite(x1) ? <path className={css.grot} data-zle={zle || undefined} d={`M${x1 - Math.sign(x1 - x0) * 5} ${y}l${-Math.sign(x1 - x0) * 9} -5v10z`} /> : null}
      {Number.isFinite(x1) && !droga?.teraz.poza ? <circle className={css.punkt} data-zle={zle || undefined} data-punkt="razem" cx={Math.min(Math.max(x1, 4), szer - 4)} cy={y} r={6} /> : null}
      {onPrzesun && !droga ? (
        <g
          ref={gest} className={css.uchwyt} data-chwycony={chwyt ? '' : undefined} data-uchwyt="punkt" transform={`translate(${x0} ${y})`} tabIndex={0} role="button"
          aria-label={`Punkt z obciążeń: moment ${zJednostka(p.M0, 'moment')}, siła ${zJednostka(p.N, 'sila')}. Strzałki zmieniają.`}
          onPointerDown={chwyc} onPointerMove={ciagnij} onPointerUp={pusc} onPointerCancel={pusc} onKeyDown={klawisz}
        >
          <circle r="22" className={css.trafienie} /><circle r="8" className={css.galka} />
        </g>
      ) : droga?.teraz.poza ? null : <circle className={css.zObciazen} cx={x0} cy={y} r={5} data-punkt="obciazenia" />}
      {podpisy.map((q) => <text key={q.klucz} className={css.podpis} data-co={q.klucz} data-zle={(q.klucz === 'MEd' && zle) || undefined} x={q.x} y={q.y} textAnchor={q.kotwica}>{q.tekst}</text>)}
      {najechany ? (
        <g className={css.najechany}>
          <circle cx={X(na(najechany.N))} cy={Y(najechany.N)} r={5} />
          <Dymek x={X(na(najechany.N))} y={Y(najechany.N)} szer={szer} wiersze={[...(nazwaPunktu ? [nazwaPunktu] : []), `N ${liczba(najechany.N, 'wymiar')}, M ${zJednostka(Math.abs(na(najechany.N)), 'moment')}`]} />
        </g>
      ) : null}
    </svg>
  );
}

function zakres(krzywa_: readonly PunktDrogi[], inne: readonly PunktDrogi[], M: readonly number[], N: number): Zakres {
  const [mMin, mMax] = [Math.min(...krzywa_.map((p) => p.M)), Math.max(...krzywa_.map((p) => p.M))];
  const [nMin, nMax] = [Math.min(...krzywa_.map((p) => p.N)), Math.max(...krzywa_.map((p) => p.N))];
  // Punkt bardzo daleko poza krzywą ścisnąłby ją do kreski, więc skala rośnie najwyżej dwa razy.
  const wM = (v: number) => Math.min(Math.max(v, 2.2 * mMin), 2.2 * mMax);
  const wN = (v: number) => Math.min(Math.max(v, 2 * nMin), 1.6 * nMax);
  const [ms, ns] = [[...M, ...inne.map((p) => p.M)].filter(Number.isFinite).map(wM), [N, ...inne.map((p) => p.N)].map(wN)];
  const [a, b, c, d] = [Math.min(mMin, ...ms), Math.max(mMax, ...ms), Math.min(nMin, ...ns), Math.max(nMax, ...ns)];
  return { M0: a - 0.04 * (b - a), M1: b + 0.04 * (b - a), N0: c - 0.02 * (d - c), N1: d + 0.02 * (d - c) };
}

/** Moment krzywej przy sile N, po wybranej stronie. */
function przyN(punkty: readonly PunktDrogi[], N: number, znak: 1 | -1): number {
  let naj = 0;
  punkty.forEach((a, i) => {
    const b = punkty[(i + 1) % punkty.length]!;
    if ((a.N - N) * (b.N - N) > 0) return;
    const t = a.N === b.N ? 0 : (N - a.N) / (b.N - a.N);
    naj = Math.max(naj, znak * (a.M + (b.M - a.M) * t));
  });
  return naj;
}

/** Punkty, o które pyta się na zajęciach, mają nazwę, gdy kursor stoi tuż obok. */
function nazwijPunkt({ s: { wynik } }: Pick<PoliczonySlup, 's'>, k: Kierunek, { znak }: { znak: 1 | -1 }, odleglosc: (p: PunktDrogi) => number): string | null {
  if (k === 'ukosnie') return null;
  const blisko = wynik.krzywe[k].charakterystyczne.filter((c) => c.strona === 0 || c.strona === -znak).map((c) => ({ id: c.id, ile: odleglosc({ M: -c.M, N: c.N }) })).sort((a, b) => a.ile - b.ile)[0];
  return blisko && blisko.ile < 16 ? PUNKTY_KRZYWEJ[blisko.id].nazwa : null;
}

function slowoDrugiego(kierunki: PoliczonySlup['s']['wynik']['zestawy'][number]['kierunki'], k: Kierunek, waski: boolean): string {
  const smukly = k === 'ukosnie' ? kierunki.pion.smuklosc.smukly || kierunki.bok.smuklosc.smukly : kierunki[k].smuklosc.smukly;
  if (smukly) return waski ? 'II rząd' : 'z drugim rzędem';
  return waski ? 'krzywo' : 'z imperfekcją';
}

type Kotwica = 'start' | 'middle' | 'end';
interface PodpisPunktu { klucz: 'M0' | 'MEd' | 'MRd'; x: number; y: number; kotwica: Kotwica; tekst: string }
/** Podpis z obciążeń stoi pod kreską, ten po drugim rzędzie nad nią, a nośność przy samej krzywej, więc nigdy na siebie nie wchodzą. */
function rozmiescPodpisy({ x0, x1, xR, y, strona, szer, waski, gora, dol, slowa }: { x0: number; x1: number; xR: number; y: number; strona: 1 | -1; szer: number; waski: boolean; gora: number; dol: number; slowa: Record<'M0' | 'MEd' | 'MRd', string> }): PodpisPunktu[] {
  const szerokosc = (t: string) => szerokoscTekstu(t, PISMO);
  const w = (x: number, t: string) => Math.min(Math.max(x, szerokosc(t) / 2 + 2), szer - szerokosc(t) / 2 - 2);
  const nad = y - 14 < gora ? y + 34 : y - 14;
  const pod = y + 24 > dol ? y - 30 : y + 24;
  const wynik: PodpisPunktu[] = [
    { klucz: 'M0', x: w(x0, slowa.M0), y: pod, kotwica: 'middle', tekst: slowa.M0 },
    { klucz: 'MEd', x: w(Number.isFinite(x1) ? x1 : x0, slowa.MEd), y: nad, kotwica: 'middle', tekst: slowa.MEd },
  ];
  // Gdy krzywa jest tuż za punktem, liczba przy niej weszłaby na podpis punktu. Wtedy staje w następnym wierszu.
  const obok = strona * (xR - x1) > szerokosc(slowa.MEd) / 2 + szerokosc(slowa.MRd) + 12 && !waski;
  const tekst = `nośność ${slowa.MRd}`;
  const [xE, xN] = [wynik[1]!.x, w(xR, tekst)];
  if (!obok && Math.abs(xE - xN) > (szerokosc(slowa.MEd) + szerokosc(tekst)) / 2 + 10) return [...wynik, { klucz: 'MRd', x: xN, y: nad, kotwica: 'middle', tekst }];
  wynik.push(obok ? { klucz: 'MRd', x: xR - strona * 8, y: y - 8, kotwica: strona === 1 ? 'end' : 'start', tekst: slowa.MRd } : { klucz: 'MRd', x: w(xR, tekst), y: nad < y ? nad - 18 : nad + 18, kotwica: 'middle', tekst });
  return wynik;
}

function Dymek({ x, y, szer, wiersze }: { x: number; y: number; szer: number; wiersze: readonly string[] }) {
  const s = Math.max(...wiersze.map((t) => szerokoscTekstu(t, PISMO))) + 16;
  const h = 18 * wiersze.length + 8;
  const lewo = Math.min(Math.max(x + (x > szer / 2 ? -s - 12 : 12), 2), szer - s - 2);
  const gora = Math.max(y - h / 2, 2);
  return <g transform={`translate(${lewo} ${gora})`}><rect width={s} height={h} rx={6} className={css.dymek} />{wiersze.map((t, i) => <text key={t} x={8} y={17 + 18 * i} className={css.dymekTekst}>{t}</text>)}</g>;
}
