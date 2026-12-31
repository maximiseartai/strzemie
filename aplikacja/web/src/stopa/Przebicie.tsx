/** Naprężenie i nośność na każdym obwodzie, od lica do 2d. Obie linie maleją, a najgorsze miejsce leży gdzieś między nimi. */
import { useMemo } from 'react';
import { przebicieNaObwodzie } from '@strzemie/silnik';
import { zapis } from '../format.ts';
import type { Obwod } from './obwod.ts';
import { metry, mpa } from './opis.ts';
import type { Obraz } from './przestrzen.ts';
import { n, sciezka, type Px } from './skala.ts';
import { stanStopy, ustaw } from './stan.ts';
import { Uchwyt } from './Uchwyt.tsx';
import css from './rysunek.module.css';
import cssPlaski from './plaski.module.css';
import { wymagane } from '@strzemie/silnik/krotki';
import { policzonaZ } from './podstawa.ts';

const PUNKTY = 48;
const M = { lewo: 40, prawo: 24, gora: 16, dol: 32 } as const;

export function WykresPrzebicia({ o, przebicie, szer, wys }: { o: Obraz; przebicie: Obwod; szer: number; wys: number }) {
  const { najdalej, d, podparcie, najgorszy } = przebicie;
  const { dane, wynik } = policzonaZ(o);
  const sprawdzone = wymagane(wynik.przebicie, 'sprawdzenie przebicia');

  const linie = useMemo(() => {
    const p = sprawdzone;
    const k = wymagane(wynik.kombinacje[p.kombinacja], 'kombinacja');
    // Przy samym słupie nośność rośnie bez granic, więc wykres zaczyna się tam, gdzie zrówna się z nośnością ściskanego betonu.
    const od = Math.min((p.vRdc * 2 * d) / p.vRdMax, najdalej / 2);
    return Array.from({ length: PUNKTY + 1 }, (_, i) => od + ((najdalej - od) * i) / PUNKTY).flatMap((a) => przebicieNaObwodzie(dane, wynik.ciezar, k, a, podparcie) ?? []).filter((q) => q.u > 0);
  }, [dane, wynik, sprawdzone, najdalej, d, podparcie]);
  const { o: w } = przebicie;
  const najwiecej = 1.1 * Math.max(...linie.map((q) => Math.min(q.vRd, 3 * (sprawdzone.krytyczny?.vRd ?? q.vRd))), ...linie.map((q) => q.vEd), 0.01);
  const X = (a: number): number => M.lewo + ((szer - M.lewo - M.prawo) * a) / najdalej;
  const Y = (v: number): number => Math.max(wys - M.dol - ((wys - M.gora - M.dol) * v) / najwiecej, M.gora);
  const krok = [0.1, 0.2, 0.5, 1, 2].find((q) => najwiecej / q <= 5) ?? 5;
  const zle = w.wytezenie > 1;
  const ed = linie.map((q): Px => [X(q.a), Y(q.vEd)]);
  // Czerwony jest tylko ten kawałek, na którym beton nie wystarcza.
  const przekroczone = linie.flatMap((q, i) => { const r = linie[i + 1]; return r && (q.wytezenie > 1 || r.wytezenie > 1) ? [sciezka([wymagane(ed[i], 'siła obliczeniowa'), wymagane(ed[i + 1], 'siła obliczeniowa')], false)] : []; }).join('');
  const x = X(w.a);
  const naLewo = x > szer * 0.62;
  const ustawObwod = (a: number) => ustaw({ obwod: Math.min(Math.max(a, 0.01), najdalej) });
  const naMetr = (szer - M.lewo - M.prawo) / najdalej;
  const wielokrotnosci = [0.5, 1, 1.5, 2].filter((q) => q * d <= najdalej + 1e-9);
  return (
    <svg className={css.plaski} width={szer} height={wys} role="group" aria-label={`Przebicie, beton wykorzystany w ${zapis(100 * w.wytezenie, 0)}% na obwodzie ${metry(w.a)} m od słupa`}>
      {Array.from({ length: Math.floor(najwiecej / krok) + 1 }, (_, i) => i * krok).map((v) => <g key={v}><path className={cssPlaski.siatka} d={`M${M.lewo} ${n(Y(v))}H${szer - M.prawo}`} /><text className={css.opis} x={M.lewo - 6} y={n(Y(v) + 4)} textAnchor="end">{zapis(v, krok < 1 ? 1 : 0)}</text></g>)}
      <text className={css.opis} x={M.lewo + 6} y={M.gora - 4}>MPa</text>
      <text className={css.opis} x={M.lewo} y={wys - 10} textAnchor="middle">lico</text>
      {wielokrotnosci.map((q) => <text key={q} className={css.opis} x={n(X(q * d))} y={wys - 10} textAnchor="middle">{q === 1 ? 'd' : `${zapis(q, Number.isInteger(q) ? 0 : 1)}d`}</text>)}
      <path className={cssPlaski.rd} d={sciezka(linie.map((q): Px => [X(q.a), Y(q.vRd)]), false)} />
      <path className={cssPlaski.ed} d={sciezka(ed, false)} />
      {przekroczone ? <path className={cssPlaski.edZle} d={przekroczone} /> : null}
      <Uchwyt
        co="obwod" nazwa="Obwód przebicia" suwak={{ teraz: w.a, od: 0, do: najdalej, tekst: `${metry(w.a)} m od słupa, beton wykorzystany w ${Math.round(100 * w.wytezenie)}%` }} onDwuklik={() => ustaw({ obwod: null })}
        ruch={(przed, dx) => { const start = przed.obwod ?? najgorszy ?? w.a; const v = start + dx / naMetr; ustawObwod(najgorszy !== null && Math.abs(v - najgorszy) * naMetr < 7 ? najgorszy : v); return null; }}
        klawisz={(_, prawo, gora) => { ustawObwod((stanStopy().obwod ?? w.a) + ((prawo || gora) * d) / 20); return null; }}
      >
        <path className={css.poleLinii} d={`M${n(x)} ${M.gora}V${wys - M.dol}`} /><path className={cssPlaski.kursor} d={`M${n(x)} ${M.gora}V${wys - M.dol}`} />
        <circle className={css.pole} cx={n(x)} cy={wys - M.dol} r={18} /><circle className={css.kolko} cx={n(x)} cy={wys - M.dol} r={6} />
      </Uchwyt>
      <circle className={cssPlaski.kropkaEd} cx={n(x)} cy={n(Y(w.vEd))} r={4} /><circle className={cssPlaski.kropkaRd} cx={n(x)} cy={n(Y(w.vRd))} r={4} />
      <g transform={`translate(${n(x + (naLewo ? -12 : 12))} ${M.gora + 10})`} textAnchor={naLewo ? 'end' : 'start'}>
        <text className={css.liczbaNacisku} data-zle={zle || undefined}>beton wykorzystany w {zapis(100 * w.wytezenie, 0)}%</text>
        <text className={css.opis} y={18}>nośność v<tspan dy={3}>Rd</tspan><tspan dy={-3}> {mpa(w.vRd)}</tspan></text>
        <text className={css.liczbaNacisku} data-zle={zle || undefined} y={36}>naprężenie v<tspan dy={3}>Ed</tspan><tspan dy={-3}> {mpa(w.vEd)}</tspan></text>
      </g>
    </svg>
  );
}
