/** Kreska przez ścianę albo płytę, a na niej wykres: jak naprawdę rozkłada się naprężenie na wysokości ściany i moment na szerokości płyty. */
import { useMemo, useRef, type KeyboardEvent } from 'react';
import { przecietaPlyta, przecietaTarcza, type Powierzchnia, type Przeciecie, type Punkt } from '@strzemie/powierzchnie';
import { zapis, zJednostka } from '../format.ts';
import { usePowierzchnia } from '../stan/powierzchnia.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { Pusto } from '../ui/index.tsx';
import { gest } from '../ui/gest.ts';
import type { Px } from '../kamera/rzut.ts';
import { poPorazce } from '../stan/porazka.ts';
import { jestPoliczone, type Policzone } from '@strzemie/edycja/powierzchnia-wynik';
import { doCm, obszar } from '@strzemie/edycja/powierzchnia';
import { ekran, ustaw, useEkran } from './stan.ts';
import { useWynik, znajdz } from './wynik.ts';
import { useRozmiar } from '../ui/rozmiar.ts';
import { Chwytany } from '../gest/Chwytany.tsx';
import type { Ruchy } from '../gest/useCiagniecie.ts';
import css from './wykresy.module.css';
import cssRysunku from '../uklad/rysunek.module.css';
import { wPare, wymagane } from '@strzemie/silnik/krotki';
import { petleZ } from './czesci.ts';

/** Największa rzędna wykresu, część większego boku rysunku. */
const RZEDNA = 0.2;
const ZAPAS = { x: 64, y: 40 } as const;

function przetnij(w: Policzone, a: Punkt, b: Punkt): Przeciecie {
  return w.praca === 'tarcza' ? przecietaTarcza(w, w, a, b) : przecietaPlyta({ siatka: w.siatka, znajdz: znajdz(w) }, w, a, b);
}

const KROKI_STRZALEK = new Map<string, Punkt>([['ArrowLeft', { x: -1, y: 0 }], ['ArrowRight', { x: 1, y: 0 }], ['ArrowUp', { x: 0, y: 1 }], ['ArrowDown', { x: 0, y: -1 }]]);

export function WykresPowierzchni() {
  const p = wymagane(usePowierzchnia((s) => s.powierzchnia), 'otwarta tarcza albo płyta');
  const { wynik, dobry, nieudany } = useWynik();
  if (p.obrys.length === 0) return <Pusto>Najpierw narysuj {p.praca === 'tarcza' ? 'ścianę' : 'płytę'}.</Pusto>;
  if (p.podpory.length === 0) return <Pusto>Najpierw dodaj podpory.</Pusto>;
  if (wynik && !jestPoliczone(wynik)) return <Pusto>{wynik.uwagi[0]?.tresc ?? 'Nie da się policzyć.'}</Pusto>;

  if (nieudany && !wynik) return <Pusto>Nie udało się tego policzyć. {poPorazce(nieudany, 'Każda zmiana liczy wszystko od nowa.', 'Uprość kształt albo zmniejsz liczbę przypadków obciążenia.')}</Pusto>;

  if (dobry?.praca !== p.praca) return null;
  return <Kreska p={p} w={dobry} />;
}

const pusc = () => ustaw({ ciagnie: null });

function Kreska({ p, w }: { p: Powierzchnia; w: Policzone }) {
  const [podlacz, { szer, wys }, ref] = useRozmiar();
  const kreska = useEkran((s) => s.kreska);
  const chwyt = useRef<{ od: Punkt; start: readonly [Punkt, Punkt] }>({ od: { x: 0, y: 0 }, start: kreska });
  const c = obszar(p.obrys);
  const [L, H] = [c.x1 - c.x0, c.y1 - c.y0];
  const s = Math.max(Math.min((szer - 2 * (ZAPAS.x)) / L, (wys - 2 * (ZAPAS.y)) / H), 1);
  const E = (q: Punkt): Px => [szer / 2 + s * (q.x - (c.x0 + c.x1) / 2), wys / 2 - s * (q.y - (c.y0 + c.y1) / 2)];
  const zPx = (x: number, y: number): Punkt => ({ x: (x - szer / 2) / s + (c.x0 + c.x1) / 2, y: (wys / 2 - y) / s + (c.y0 + c.y1) / 2 });
  const [a, b] = wPare(kreska, (q): Punkt => ({ x: c.x0 + q.x * L, y: c.y0 + q.y * H }));
  const wynik = useMemo(() => przetnij(w, a, b), [w, a.x, a.y, b.x, b.y]);
  const rysunek = useMemo(() => (szer > 0 ? wykres(wynik, E(a), E(b), RZEDNA * Math.min(L, H) * s * 1.6) : null), [wynik, szer, wys, s]);

  const przesun = (ktory: 0 | 1 | 'cala', start: readonly [Punkt, Punkt], d: Punkt, bezMagnesu: boolean) => {
    const w0 = (v: number) => Math.min(Math.max(v, 0), 1);
    const [u, v] = [d.x / L, d.y / H];
    if (ktory === 'cala') {
      const [ux, uy] = [Math.min(Math.max(u, -Math.min(start[0].x, start[1].x)), 1 - Math.max(start[0].x, start[1].x)), Math.min(Math.max(v, -Math.min(start[0].y, start[1].y)), 1 - Math.max(start[0].y, start[1].y))];
      return ustaw({ kreska: [{ x: start[0].x + ux, y: start[0].y + uy }, { x: start[1].x + ux, y: start[1].y + uy }] });
    }
    const drugi = start[ktory === 0 ? 1 : 0];
    let nowy = { x: w0(start[ktory].x + u), y: w0(start[ktory].y + v) };
    // Kreska pionowa i pozioma łapie się sama, bo taki przekrój rysuje się na kartce.
    if (!bezMagnesu) nowy = { x: Math.abs(nowy.x - drugi.x) * L * s < 8 ? drugi.x : nowy.x, y: Math.abs(nowy.y - drugi.y) * H * s < 8 ? drugi.y : nowy.y };
    if (Math.hypot((nowy.x - drugi.x) * L, (nowy.y - drugi.y) * H) < 0.2) return;
    ustaw({ kreska: ktory === 0 ? [nowy, drugi] : [drugi, nowy] });
  };
  const gdzie = (e: { readonly clientX: number; readonly clientY: number }): Punkt => { const r = wymagane(ref.current, 'element strony').getBoundingClientRect(); return zPx(e.clientX - r.left, e.clientY - r.top); };
  const ruchy = (ktory: 0 | 1 | 'cala'): Ruchy<SVGGElement> => ({
    zacznij: (e) => {
      const { kreska: start } = ekran();
      chwyt.current = { od: gdzie(e), start };
      ustaw({ ciagnie: 'kreska' });

      return () => ustaw({ kreska: start, ciagnie: null });
    },
    rusz: (e) => {
      const { od, start } = chwyt.current;
      const m = gdzie(e);
      przesun(ktory, start, { x: m.x - od.x, y: m.y - od.y }, e.altKey);
    },
    pusc,
  });
  const klawisz = (ktory: 0 | 1 | 'cala') => (e: KeyboardEvent) => {
    const r = KROKI_STRZALEK.get(e.key);

    if (!r) return;
    e.preventDefault();
    e.stopPropagation();
    const o = e.shiftKey ? 0.5 : e.altKey ? 0.01 : 0.1;
    przesun(ktory, ekran().kreska, { x: r.x * o, y: r.y * o }, true);
  };
  const uchwyt = (ktory: 0 | 1 | 'cala', nazwa: string) => ({ ruchy: ruchy(ktory), onKeyDown: klawisz(ktory), tabIndex: 0, role: 'slider', 'aria-label': nazwa, 'aria-valuenow': doCm(ktory === 'cala' ? (a.x + b.x) / 2 : (ktory === 0 ? a : b).x), 'aria-valuetext': miejsceSlownie(ktory === 'cala' ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : (ktory === 0 ? a : b)) });
  const petle = petleZ(p);
  const sciezka = petle.map((n) => `M${n.map((q) => E(q).map((v) => Math.round(v * 10) / 10).join(' ')).join('L')}Z`).join('');
  const [A, B] = [E(a), E(b)];
  const jednostka = p.praca === 'tarcza' ? 'MPa' : 'kNm/m';
  // Pół procenta całej reakcji to już tylko zaokrąglenia całkowania, a nie siła.
  const razem = w.praca === 'tarcza' ? w.reakcje.reduce((q, r) => q + Math.abs(r.x) + Math.abs(r.y), 0) : 0;
  const bezSzumu = (v: number) => (Math.abs(v) < 0.005 * razem ? 0 : v);
  return (
    <figure className={css.wykres}>
      <figcaption>{p.praca === 'tarcza' ? 'Naprężenie w poprzek kreski, MPa' : 'Moment w poprzek kreski, kNm na metr'}</figcaption>
      <div ref={podlacz} className={css.pole}>
        {szer > 0 && rysunek ? (
          <svg ref={gest} className={css.rysunek} width={szer} height={wys} role="group" aria-label={`Przecięcie, najwięcej ${zapis(rysunek.naj, 1)} ${jednostka}`}>
            <path className={css.ksztalt} d={sciezka} fillRule="evenodd" />
            <path className={rysunek.dodatnie ? (p.praca === 'tarcza' ? css.rozciaganie : css.moment) : ''} d={rysunek.dodatnie} />
            <path className={p.praca === 'tarcza' ? css.sciskanie : css.moment} d={rysunek.ujemne} />
            <line className={css.kreska} x1={A[0]} y1={A[1]} x2={B[0]} y2={B[1]} />
            <Chwytany className={css.chwytKreski} {...uchwyt('cala', 'Kreska')}><line x1={A[0]} y1={A[1]} x2={B[0]} y2={B[1]} /></Chwytany>
            {([{ i: 0, koniec: A }, { i: 1, koniec: B }] as const).map(({ i, koniec: [x, y] }) => <Chwytany key={i} className={css.uchwyt} {...uchwyt(i, `Koniec kreski ${i + 1}`)}><circle className={css.pole2} cx={x} cy={y} r={20} /><circle className={cssRysunku.wezel} cx={x} cy={y} r={6} /></Chwytany>)}
            {rysunek.podpisy.map((q) => <text key={q.tekst + q.x} className={css.wartosc} x={Math.min(Math.max(q.x, 30), szer - 30)} y={q.y} textAnchor="middle">{q.tekst}</text>)}
          </svg>
        ) : null}
      </div>
      <dl className={css.sily}>
        {p.praca === 'tarcza' ? (
          <><div><dt>Moment</dt><dd>{zJednostka(Math.abs(wynik.M), 'moment')}</dd></div><div><dt>Siła poprzeczna</dt><dd>{zJednostka(Math.abs(bezSzumu(wynik.V)), 'sila')}</dd></div><div><dt>Siła podłużna</dt><dd>{zJednostka(bezSzumu(wynik.N), 'sila')}</dd></div></>
        ) : <div><dt>Moment na całej kresce</dt><dd>{zJednostka(wynik.M, 'moment')}</dd></div>}
      </dl>
    </figure>
  );
}
const miejsceSlownie = (q: Punkt): string => `${zapis(q.x, 2)} m w prawo, ${zapis(q.y, 2)} m w górę`;

/** Wykres odłożony w poprzek kreski, po obu jej stronach. W otworze się przerywa. */
function wykres({ s, wPoprzek: v }: Przeciecie, A: Px, B: Px, rzedna: number): { dodatnie: string; ujemne: string; naj: number; podpisy: { x: number; y: number; tekst: string }[] } {
  const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
  const [ux, uy] = [(B[0] - A[0]) / l, (B[1] - A[1]) / l];
  const dlugosc = wymagane(s[s.length - 1], 'odcinek') + wymagane(s[0], 'odcinek');
  let naj = 0;
  let [max, min] = [-1, -1];
  v.forEach((q, i) => { if (Number.isNaN(q)) return; naj = Math.max(naj, Math.abs(q)); if (max < 0 || q > wymagane(v[max], 'wartość')) max = i; if (min < 0 || q < wymagane(v[min], 'wartość')) min = i; });
  const f = (q: number) => Math.round(q * 10) / 10;
  const na = (i: number): Px => { const t = (wymagane(s[i], 'odcinek') / dlugosc) * l; return [A[0] + ux * t, A[1] + uy * t]; };
  const wierzch = (i: number, q: number): Px => { const [x, y] = na(i); const h = (q / (naj || 1)) * rzedna; return [x - uy * h, y + ux * h]; };
  const strona = (znak: 1 | -1): string => {
    let [d, trwa] = ['', false];
    const zamknij = (i: number) => { const [x, y] = na(i); d += `L${f(x)} ${f(y)}Z`; trwa = false; };
    v.forEach((q, i) => {
      const w = Number.isNaN(q) || q * znak <= 0 ? null : q;
      if (w === null) { if (trwa) zamknij(i - 1); return; }
      if (!trwa) { const [x, y] = na(i); d += `M${f(x)} ${f(y)}`; trwa = true; }
      const [x, y] = wierzch(i, w);
      d += `L${f(x)} ${f(y)}`;
    });
    if (trwa) zamknij(v.length - 1);
    return d;
  };
  const podpisy = [max, min].filter((i, j, t) => i >= 0 && Math.abs(wymagane(v[i], 'wartość')) > 0.05 * naj && t.indexOf(i) === j && (j === 0 ? wymagane(v[i], 'wartość') > 0 : wymagane(v[i], 'wartość') < 0)).map((i) => {
    const tekst = zapis(Math.abs(wymagane(v[i], 'wartość')), 1);
    const [x, y] = wierzch(i, wymagane(v[i], 'wartość'));
    const odsun = szerokoscTekstu(tekst, PISMO) / 2 + 8;
    const z = Math.sign(wymagane(v[i], 'wartość'));
    return { tekst, x: x - uy * z * odsun, y: y + ux * z * 14 + 4 };
  });
  return { dodatnie: strona(1), ujemne: strona(-1), naj, podpisy };
}
