/** Przekrój przez stopę i grunt: ciężary, siła, wspornik z momentem i nacisk pod spodem. Idzie przez miejsce, w którym działa siła. */
import { type KierunekStopy } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { zJednostka } from '../format.ts';
import { useZeStropu } from '../stan/uklad.ts';
import { zakresBoku, zakresPrzesuniecia, zakresWysokosci } from './model.ts';
import { metry } from './opis.ts';
import { naciskWPunkcie, type Obraz } from './przestrzen.ts';
import { KROK, podnies, poglebiaj, przesunSile, przesunSlup, rozciagnij } from './ruchy.ts';
import { n, sciezka, useStojaca, type Px } from './skala.ts';
import { ustaw, useStopa } from './stan.ts';
import { SilyZeSlupa } from './SilyZeSlupa.tsx';
import { Kolko, Uchwyt } from './Uchwyt.tsx';
import css from './rysunek.module.css';
import cssPlaski from './plaski.module.css';
import { wymagane } from '@strzemie/silnik/krotki';
import { podstawaZ, policzonaZ } from './podstawa.ts';

/** Tyle miejsca zajmuje strzałka siły nad terenem i wykres nacisku pod spodem, px. */
const GORA = 60;
const NACISK = 56;
const DOL = NACISK + 30;
const BOKI = 76;
const MAGNES = 9;

export function Przekroj({ u, o, kierunek: k, szer, wys }: { u: Uklad; o: Obraz; kierunek: KierunekStopy; szer: number; wys: number }) {
  const skalaNacisku = useStopa((s) => s.skala);
  const ciagnie = useStopa((s) => s.ciagnie);
  const zeStropu = useZeStropu();
  const { stopa: { stopnie, przesuniecie, glebokosc: D, zbrojenie: z, naziom }, c, h, policzone, sila, odpor, granica } = o;
  const a = podstawaZ(o.stopa);
  const drugi = k === 'L' ? 'B' : 'L';
  const p = przesuniecie[k];
  const s0 = Math.max(Math.min((szer - 2 * BOKI) / (a[k] * 1.12), (wys - GORA - DOL) / D), 8);
  const { s, x0, y0 } = useStojaca({ s: s0, x0: szer / 2, y0: wys - DOL }, `${szer}x${wys}${k}`);
  const X = (v: number): number => x0 + s * v;
  const Y = (v: number): number => y0 - s * v;
  const nr = policzone?.nr ?? 0;
  const teren = Y(D);
  // Beton jednym obrysem: podstawa, stopnie i słup aż ponad teren.
  const lewa: Px[] = [];
  let y = 0;
  stopnie.forEach((q, i) => {
    const m = i === 0 ? 0 : p;
    lewa.push([m - q[k] / 2, y], [m - q[k] / 2, (y += q.h)]);
  });
  const ponad = D + 14 / s;
  lewa.push([p - c[k] / 2, y], [p - c[k] / 2, ponad]);
  const srodek = (i: number) => (i < 2 ? 0 : p);
  const prawa = lewa.map(([x, w], i): Px => [2 * srodek(i) - x, w]).toReversed();
  const beton = [...lewa, ...prawa].map(([x, w]): Px => [X(x), Y(w)]);
  const zg = policzone?.wynik.zginanie[k];
  const wzdluz = (x: number) => (k === 'L' ? { L: x, B: sila?.e.B ?? 0 } : { L: sila?.e.L ?? 0, B: x });
  const e = sila?.e[k] ?? 0;
  const eRys = Math.min(Math.max(e, -0.6 * a[k]), 0.6 * a[k]);
  const ciezar = policzone?.wynik.ciezar;
  const woda = policzone && policzone.dane.grunt.rodzaj !== 'opor' ? policzone.dane.grunt.woda : undefined;
  const yPreta = (q: KierunekStopy) => (z.otulina + (z.dolem === q ? 0 : z[z.dolem].srednica) + z[q].srednica / 2) / 1000;
  const kropki = Array.from({ length: z[drugi].liczba }, (_, i) => -a[k] / 2 + (z.otulina + z[drugi].srednica / 2) / 1000 + ((a[k] - (2 * z.otulina + z[drugi].srednica) / 1000) * i) / (z[drugi].liczba - 1));
  const [od, dokad] = zakresWysokosci(u);
  const naSlup = zakresPrzesuniecia(u, k) >= 0.01;
  return (
    <svg className={css.plaski} width={szer} height={wys} role="group" aria-label={`Przekrój stopy wzdłuż ${k}, ${metry(a[k])} na ${metry(h)} m, spód ${metry(D)} m pod terenem`}>
      <rect className={cssPlaski.zasypka} x={n(X(-a[k] / 2))} y={n(teren)} width={n(a[k] * s)} height={n(s * D)} />
      <path className={cssPlaski.teren} d={`M${n(X(-a[k] / 2) - 44)} ${n(teren)}H${n(X(a[k] / 2) + 44)}`} />
      <path className={cssPlaski.kreski} d={kreskiTerenu(X(-a[k] / 2) - 44, X(-a[k] / 2) - 4, teren) + kreskiTerenu(X(a[k] / 2) + 4, X(a[k] / 2) + 44, teren)} />
      {woda !== undefined && woda < D ? <path className={cssPlaski.woda} d={`M${n(X(-a[k] / 2) - 44)} ${n(Y(D - woda))}H${n(X(a[k] / 2) + 44)}`} /> : null}
      <Nacisk o={o} X={X} y0={y0} wzdluz={wzdluz} bok={a[k]} skala={skalaNacisku} />
      <Uchwyt
        co="slup" nazwa="Słup" onStart={() => ustaw({ kombinacja: nr })}
        ruch={(przed, dx, _dy, drobno) => (naSlup ? przesunSlup(przed, nr, wKierunku(k, dx / s), drobno ? 0 : MAGNES / s, drobno) : przed.u)} klawisz={(przed, prawo, gora, drobno) => przesunSlup(przed, nr, wKierunku(k, (prawo || gora) * (drobno ? KROK.drobno : KROK.bok)), 0, drobno)}
      ><rect className={css.pole} x={n(X(p - c[k] / 2))} y={n(Y(ponad))} width={n(c[k] * s)} height={n((ponad - h) * s)} /></Uchwyt>
      <path className={cssPlaski.beton} d={sciezka(beton)} pointerEvents="none" />
      <path className={cssPlaski.pret} strokeWidth={Math.max((z[k].srednica / 1000) * s, 2)} d={`M${n(X(-a[k] / 2 + z.otulina / 1000))} ${n(Y(yPreta(k)))}H${n(X(a[k] / 2 - z.otulina / 1000))}`} />
      {kropki.map((x) => <circle key={x} className={cssPlaski.kropka} cx={n(X(x))} cy={n(Y(yPreta(drugi)))} r={Math.max((z[drugi].srednica / 2000) * s, 1.5)} />)}
      {ciezar ? <Ciezary o={o} X={X} Y={Y} lewo={-a[k] / 2} slup={p - (wymagane(stopnie.at(-1), 'stopień swobody')[k] === a[k] ? c[k] : wymagane(stopnie.at(-1), 'stopień swobody')[k]) / 2} s={s} naziom={naziom ?? 0} /> : null}
      {zg ? <Wspornik x={zg.wspornik.x} krawedz={(zg.wspornik.strona * a[k]) / 2} M={zg.M} X={X} y={Y(wymagane(stopnie[0], 'stopień swobody').h)} /> : null}
      <Uchwyt
        co={k === 'L' ? 'bokL' : 'bokB'} nazwa={`Bok ${k}`} suwak={{ teraz: a[k], od: zakresBoku(u, k)[0], do: zakresBoku(u, k)[1], tekst: `${metry(a[k])} m` }}
        ruch={(przed, dx, _dy, drobno) => rozciagnij(przed, k, dx / s, drobno)} klawisz={(przed, prawo, gora, drobno) => rozciagnij(przed, k, ((prawo || gora) * (drobno ? KROK.drobno : KROK.bok)) / 2, drobno)}
      ><path className={css.poleLinii} d={`M${n(X(a[k] / 2))} ${n(Y(0))}V${n(Y(a.h))}`} /><Kolko x={X(a[k] / 2)} y={Y(a.h / 2)} /></Uchwyt>
      <text className={css.wymiar} data-czynny={ciagnie === (k === 'L' ? 'bokL' : 'bokB') || undefined} x={n(X(a[k] / 2) + 14)} y={n(Y(a.h / 2) + 4)}>{k} = {metry(a[k])} m</text>
      <Uchwyt
        co="wysokosc" nazwa="Wysokość stopy" suwak={{ teraz: wymagane(stopnie.at(-1), 'stopień swobody').h, od, do: dokad, tekst: `${metry(h)} m` }}
        ruch={(przed, _dx, dy, drobno) => podnies(przed, -dy / s, drobno)} klawisz={(przed, prawo, gora, drobno) => podnies(przed, (prawo || gora) * (drobno ? KROK.drobno : KROK.bok), drobno)}
      ><Kolko x={X((stopnie.length > 1 ? p : 0) - wymagane(stopnie.at(-1), 'stopień swobody')[k] / 2)} y={Y(h)} /><text className={css.wymiar} data-czynny={ciagnie === 'wysokosc' || undefined} x={n(X((stopnie.length > 1 ? p : 0) - wymagane(stopnie.at(-1), 'stopień swobody')[k] / 2) - 12)} y={n(Y(h) + 4)} textAnchor="end">h = {metry(h)} m</text></Uchwyt>
      <Uchwyt
        co="glebokosc" nazwa="Głębokość spodu" suwak={{ teraz: D, od: h, do: 10, tekst: `${metry(D)} m` }}
        ruch={(przed, _dx, dy, drobno) => poglebiaj(przed, -dy / s, drobno)} klawisz={(przed, prawo, gora, drobno) => poglebiaj(przed, (prawo || gora) * (drobno ? KROK.drobno : KROK.bok), drobno)}
      ><Kolko x={X(a[k] / 2) + 24} y={teren} /><text className={css.wymiar} data-czynny={ciagnie === 'glebokosc' || undefined} x={n(X(a[k] / 2) + 36)} y={n(teren - 8)}>D = {metry(D)} m</text></Uchwyt>
      {sila && policzone ? (
        <Uchwyt
          co="sila" nazwa={`Siła ${zJednostka(sila.V, 'sila')}, mimośród ${metry(e)} m`} onStart={() => ustaw({ kombinacja: nr })}
          ruch={(przed, dx, _dy, drobno) => przesunSile(przed, nr, wKierunku(k, dx / s), drobno ? 0 : MAGNES / s)} klawisz={(przed, prawo, gora, drobno) => przesunSile(przed, nr, wKierunku(k, (prawo || gora) * (drobno ? KROK.sila / 5 : KROK.sila)), 0)}
        >
          <rect className={css.pole} x={n(X(eRys) - 20)} y={n(teren - 60)} width={40} height={52} />
          <path className={css.sila} d={`M${n(X(eRys))} ${n(Y(ponad) - 42)}V${n(Y(ponad) - 8)}`} /><path className={css.grot} d={`M${n(X(eRys))} ${n(Y(ponad))}l-6 -13h12z`} />
          <path className={css.spad} d={`M${n(X(eRys))} ${n(Y(ponad))}V${n(y0)}`} />
        </Uchwyt>
      ) : null}
      {sila ? (
        <g className={zeStropu ? css.podana : css.przyUchwycie} aria-hidden>
          <text className={css.wartosc} x={n(X(eRys) + 10)} y={n(Y(ponad) - 28)}>{zJednostka(sila.V, 'sila')}</text>
          {Math.abs(e) >= 0.005 ? <text className={css.mimosrod} x={n(X(eRys) + 10)} y={n(Y(ponad) - 12)}>e = {metry(e)} m</text> : null}
        </g>
      ) : null}
      {policzone ? <SilyZeSlupa slup={policzone.k.obliczeniowe.slup} kierunek={k} x={X(p - c[k] / 2)} y={Y(ponad) - 4} /> : null}
      {granica !== null && odpor ? <g><path className={css.granica} data-zle={odpor.max > granica || undefined} d={`M${n(X(-a[k] / 2))} ${n(y0 + (NACISK * granica) / skalaNacisku)}H${n(X(a[k] / 2))}`} /><text className={css.opis} x={n(x0)} y={n(y0 + (NACISK * granica) / skalaNacisku + 16)} textAnchor="middle">opór {zJednostka(granica, 'nacisk')}</text></g> : null}
    </svg>
  );
}

const wKierunku = (k: KierunekStopy, v: number) => ({ L: k === 'L' ? v : 0, B: k === 'B' ? v : 0 });
const kreskiTerenu = (od: number, dokad: number, y: number): string => Array.from({ length: Math.max(Math.floor((dokad - od) / 8), 0) }, (_, i) => `M${n(od + 8 * i + 6)} ${n(y)}l-6 7`).join('');

/** Nacisk wzdłuż przekroju. Liczby stoją na obu końcach dociskanej części. */
function Nacisk({ o: { odpor, granica }, X, y0, wzdluz, bok, skala }: { o: Obraz; X: (v: number) => number; y0: number; wzdluz: (x: number) => { L: number; B: number }; bok: number; skala: number }) {
  if (!odpor) return null;
  const sigma = (x: number) => naciskWPunkcie(odpor, wzdluz(x));
  const [lewy, prawy] = [sigma(-bok / 2), sigma(bok / 2)];
  // Miejsce, w którym stopa traci kontakt z gruntem. Między punktami wykres jest prosty.
  const { p0, L, B } = odpor.plaszczyzna;
  const [poczatek, koniec] = [wzdluz(-bok / 2), wzdluz(bok / 2)];
  const w = (q: { L: number; B: number }) => p0 + L * q.L + B * q.B;
  const [a, b] = [w(poczatek), w(koniec)];
  const zero = a * b < 0 ? -bok / 2 + (bok * a) / (a - b) : null;
  const y = (v: number) => y0 + (NACISK * v) / skala;
  const wZerze: Px[] = zero === null ? [] : [[X(zero), y0]];
  const punkty: Px[] = [[X(-bok / 2), y(lewy)], ...wZerze, [X(bok / 2), y(prawy)]];
  const obrys = (gora: number, dol: (v: number) => number): string => sciezka([[X(-bok / 2), gora], ...punkty.map(([x, v]): Px => [x, dol(v)]), [X(bok / 2), gora]]);
  return (
    <g>
      <path className={cssPlaski.nacisk} d={obrys(y0, (v) => v)} />
      {granica !== null && Math.max(lewy, prawy) > granica ? <NadGranica punkty={punkty} y={y(granica)} /> : null}
      {([[-bok / 2, lewy], [bok / 2, prawy]] as const).map(([x, v]) => (v < 0.5 ? null : <text key={x} className={css.liczbaNacisku} data-zle={(granica !== null && v > granica) || undefined} x={n(X(x))} y={n(Math.min(y(v), y0 + 1.25 * NACISK) + 16)} textAnchor="middle">{zJednostka(v, 'nacisk')}</text>))}
    </g>
  );
}
/** Część wykresu, która wychodzi poza podany opór. */
function NadGranica({ punkty, y }: { punkty: readonly Px[]; y: number }) {
  const nad: Px[] = [];
  punkty.forEach(([x, v], i) => {
    const q = punkty[i + 1];
    if (v > y) nad.push([x, v]);
    if (q && v > y !== q[1] > y) nad.push([x + ((q[0] - x) * (y - v)) / (q[1] - v), y]);
  });
  const [pierwszy, ostatni] = [wymagane(nad[0], 'podpis nad belką'), wymagane(nad.at(-1), 'podpis nad belką')];
  return <path className={cssPlaski.nadmiar} d={sciezka([[pierwszy[0], y], ...nad, [ostatni[0], y]])} />;
}

/** Ile waży beton, grunt i posadzka i ile wypycha woda. Każda liczba stoi na tym, co opisuje. */
function Ciezary({ o, X, Y, lewo, slup, s, naziom }: { o: Obraz; X: (v: number) => number; Y: (v: number) => number; lewo: number; slup: number; s: number; naziom: number }) {
  const { stopa, h } = o;
  const c = policzonaZ(o).wynik.ciezar;
  const x = X((lewo + slup) / 2);
  const wolne = (slup - lewo) * s;
  if (wolne < 88) return null;
  const wiersz = (tekst: string, y: number) => <text key={tekst} className={css.opis} x={n(x)} y={n(y + 4)} textAnchor="middle">{tekst}</text>;
  const zasypka = stopa.glebokosc - h;
  return (
    <g>
      {wymagane(stopa.stopnie[0], 'stopień swobody').h * s > 34 ? wiersz(`beton ${zJednostka(c.beton, 'sila')}`, Y(wymagane(stopa.stopnie[0], 'stopień swobody').h * 0.62)) : null}
      {zasypka * s > 20 && c.zasypka > 0 ? wiersz(`zasypka ${zJednostka(c.zasypka, 'sila')}`, Y(h + zasypka / 2)) : null}
      {naziom > 0 ? wiersz(`posadzka ${zJednostka(c.naziom, 'sila')}`, Y(stopa.glebokosc) - 12) : null}
      {c.wypor > 0 && wymagane(stopa.stopnie[0], 'stopień swobody').h * s > 56 ? wiersz(`woda −${zJednostka(c.wypor, 'sila')}`, Y(wymagane(stopa.stopnie[0], 'stopień swobody').h * 0.62) + 16) : null}
    </g>
  );
}

/** Wspornik: od przekroju, w którym liczy się moment, do krawędzi. */
function Wspornik({ x, krawedz, M, X, y }: { x: number; krawedz: number; M: number; X: (v: number) => number; y: number }) {
  const [a, b] = [X(x), X(krawedz)];
  return (
    <g>
      <path className={cssPlaski.klamra} d={`M${n(a)} ${n(y - 14)}V${n(y + 10)}M${n(a)} ${n(y - 8)}H${n(b)}M${n(b)} ${n(y - 14)}V${n(y - 2)}`} />
      <text className={`${css.opis} ${cssPlaski.moment}`} x={n((a + b) / 2)} y={n(y - 14)} textAnchor="middle">M = {zJednostka(M, 'moment')}</text>
    </g>
  );
}
