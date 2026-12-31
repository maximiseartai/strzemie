/** To, co leży na bryle stopy: siła, uchwyty krawędzi, rdzeń, obręcz przebicia i liczby. Wszystko stoi w tych samych punktach co bryła. */
import { liniaObwodu, wysokoscStopy, type KierunekStopy } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { zapis, zJednostka } from '../format.ts';
import { useZeStropu } from '../stan/uklad.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { useKamera } from '../kamera/ekran.ts';
import { naPlaszczyznie, osieKamery, rzut, rzutKierunku, type Kamera, type Px } from '../kamera/rzut.ts';
import type { Punkt } from '@strzemie/edycja/uklad';
import { NAJNIZSZY_RYSUNEK, strzalka } from './kadr.ts';
import { zakresBoku, zakresPrzesuniecia, zakresWysokosci } from './model.ts';
import { metry, mpa, opisMimosrodu } from './opis.ts';
import { odSlupa, type Obwod } from './obwod.ts';
import { glebokoscNacisku, naciskWPunkcie, nadStopa, type Obraz } from './przestrzen.ts';
import { KROK, podnies, przesunSile, przesunSlup, rozciagnij } from './ruchy.ts';
import { ustaw, useStopa } from './stan.ts';
import { Kolko, Uchwyt } from './Uchwyt.tsx';
import css from './rysunek.module.css';

interface Props {
  u: Uklad;
  o: Obraz;
  P: (p: Punkt) => Punkt;
  k: Kamera;
  przebicie: Obwod | null;
  szer: number;
  wys: number;
  /** Niżej leży już podpis i legenda, px. */
  dol: number;
  telefon: boolean;
}

const n = (v: number): number => Math.round(v * 10) / 10;
const sciezka = (p: readonly Px[], zamknij = true): string => `M${p.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}${zamknij ? 'Z' : ''}`;
/** Z tylu pikseli siła i słup przeskakują na oś. */
const MAGNES = 9;
/** Krótsza na ekranie oś jest widziana prawie na wprost i ręka nie mogłaby po niej ciągnąć, część skali. */
const Z_CZOLA = 0.2;

/** Ruch ręki jako przesunięcie po osi, m. */
const poOsi = (os: Px, dx: number, dy: number): number => (dx * os[0] + dy * os[1]) / (os[0] ** 2 + os[1] ** 2);
/** Ruch ręki jako przesunięcie po poziomej płaszczyźnie, m. Gdy widać ją z krawędzi, porusza się tylko to, co widać. */
function poPlaszczyznie(k: Kamera, dx: number, dy: number): { L: number; B: number } {
  const [l, b] = [rzutKierunku(k, { x: 1, y: 0, z: 0 }), rzutKierunku(k, { x: 0, y: 0, z: 1 })];
  const w = l[0] * b[1] - l[1] * b[0];
  if (Math.abs(w) < 0.08 * k.s ** 2) {
    const [dl, db] = [Math.hypot(...l), Math.hypot(...b)];
    return dl >= db ? { L: poOsi(l, dx, dy), B: 0 } : { L: 0, B: poOsi(b, dx, dy) };
  }
  return { L: (dx * b[1] - dy * b[0]) / w, B: (l[0] * dy - l[1] * dx) / w };
}

export function Nakladka({ u, o, P, k, przebicie, szer, wys, dol, telefon }: Props) {
  const { ciagnie, pokaz, skala } = useStopa();
  const E = (x: number, y: number, z: number): Px => rzut(k)(P({ x, y, z }));
  const wspolne = { u, o, k, E, telefon };
  if (wys < NAJNIZSZY_RYSUNEK) return null;
  return (
    <svg className={css.nakladka} width={szer} height={wys}>
      <Nacisk {...wspolne} skala={skala} najnizej={dol - 8} />
      {ciagnie === 'sila' || ciagnie === 'slup' ? <Rdzen {...wspolne} /> : null}
      {pokaz === 'zginanie' ? <Wspornik {...wspolne} /> : null}
      <Krawedzie {...wspolne} />
      {/* Słup stoi przed tylną częścią obręczy, więc ją zasłania i pierwszy bierze palec. */}
      {przebicie && pokaz !== 'zginanie' ? <Obrecz {...wspolne} przebicie={przebicie} /> : null}
      <Slup {...wspolne} />
      <Sila {...wspolne} P={P} />
    </svg>
  );
}

type Wspolne = Pick<Props, 'u' | 'o' | 'k' | 'telefon'> & { E: (x: number, y: number, z: number) => Px };

const Grot = ({ x, y, gora = false }: { x: number; y: number; gora?: boolean }) => <path className={css.grot} d={gora ? `M${n(x)} ${n(y)}l-3.5 8h7z` : `M${n(x)} ${n(y)}l-6 -13h12z`} />;

/** Strzałki gruntu na widocznych krawędziach, liczby w narożach i granica, którą podano. */
function Nacisk({ o, k, E, telefon, skala, najnizej }: Wspolne & { skala: number; najnizej: number }) {
  const { odpor, granica, stopa: { stopnie } } = o;
  const [p] = stopnie as [(typeof stopnie)[number]];
  if (!odpor) return null;
  const glebokosc = glebokoscNacisku(o, skala);
  const { oko } = osieKamery(k);
  const [sx, sz] = [oko.x >= 0 ? 1 : -1, oko.z >= 0 ? 1 : -1];
  const [a, b] = [(sx * p.L) / 2, (sz * p.B) / 2];
  const dol = (L: number, B: number, sigma: number): Px => { const [x, y] = E(L, 0, B); return [x, y + k.s * Math.cos(k.el) * glebokosc(sigma)]; };
  const NA_BOK = telefon ? 4 : 7;
  const strzalki = [...Array.from({ length: NA_BOK }, (_, i) => ({ L: a * (1 - (2 * i) / (NA_BOK - 1)), B: b })), ...Array.from({ length: NA_BOK - 1 }, (_, i) => ({ L: a, B: b * (1 - (2 * (i + 1)) / (NA_BOK - 1)) }))]
    .map((q) => ({ ...q, sigma: naciskWPunkcie(odpor, q) })).filter((q) => k.s * Math.cos(k.el) * glebokosc(q.sigma) > 10);
  const widoczne = [{ L: a, B: b }, { L: -a, B: b }, { L: a, B: -b }].map((q) => ({ ...q, sigma: naciskWPunkcie(odpor, q) }));
  const najwiekszy = widoczne.reduce((x, y) => (y.sigma > x.sigma ? y : x));
  const najmniejszy = widoczne.reduce((x, y) => (y.sigma < x.sigma ? y : x));
  const liczby = najwiekszy.sigma - najmniejszy.sigma < 1 ? [widoczne[0]!] : [najwiekszy, ...(najmniejszy.sigma > 1 ? [najmniejszy] : [])];
  const zGory = Math.cos(k.el) < 0.15;

  const podpisy = liczby.map((q) => {
    const [x, y] = dol(q.L, q.B, q.sigma);

    return { klucz: `${q.L}/${q.B}`, x, y: Math.min(y + (zGory ? -6 : 18), najnizej), tekst: zJednostka(q.sigma, 'nacisk'), zle: granica !== null && q.sigma > granica };
  });

  return (
    <g>
      {zGory ? null : strzalki.map((q) => { const [x, y0] = E(q.L, 0, q.B); const [, y1] = dol(q.L, q.B, q.sigma); return <g key={`${q.L}/${q.B}`} className={css.strzalkaGruntu}><path d={`M${n(x)} ${n(y1)}V${n(y0 + 6)}`} /><Grot x={x} y={y0} gora /></g>; })}
      {granica !== null && !zGory ? <Granica punkty={[dol(-a, b, granica), dol(a, b, granica), dol(a, -b, granica)]} zle={odpor.max > granica} tekst={telefon ? '' : `opór ${zJednostka(granica, 'nacisk')}`} stoja={podpisy} /> : null}
      {podpisy.map((q) => <text key={q.klucz} className={css.liczbaNacisku} data-zle={q.zle || undefined} x={n(q.x)} y={n(q.y)} textAnchor="middle">{q.tekst}</text>)}
    </g>
  );
}
interface NapisNaRysunku {
  x: number;
  y: number;
  tekst: string;
}

const lezaNaSobie = (a: NapisNaRysunku, b: NapisNaRysunku): boolean => Math.abs(a.y - b.y) < PISMO && Math.abs(a.x - b.x) < (szerokoscTekstu(a.tekst, PISMO) + szerokoscTekstu(b.tekst, PISMO)) / 2 + 4;

function Granica({ punkty, zle, tekst, stoja }: { punkty: Px[]; zle: boolean; tekst: string; stoja: readonly NapisNaRysunku[] }) {
  const [a, b, c] = punkty as [Px, Px, Px];
  const odKrotszego = ([[a, b], [b, c]] as const).toSorted(([p, q], [r, s]) => Math.hypot(q[0] - p[0], q[1] - p[1]) - Math.hypot(s[0] - r[0], s[1] - r[1]));
  const napis = odKrotszego.map(([d, e]): NapisNaRysunku => ({ x: (d[0] + e[0]) / 2, y: (d[1] + e[1]) / 2 + 18, tekst })).find((q) => !stoja.some((r) => lezaNaSobie(q, r)));

  return <g><path className={css.granica} data-zle={zle || undefined} d={sciezka(punkty, false)} />{napis ? <text className={css.opis} x={n(napis.x)} y={n(napis.y)} textAnchor="middle">{tekst}</text> : null}</g>;
}

/** W rombie siła dociska całą podstawę. W elipsie odrywa się najwyżej połowa. */
function Rdzen({ o, E }: Wspolne) {
  const [p] = o.stopa.stopnie as [Obraz['stopa']['stopnie'][number]];
  const lawa = o.stopa.rodzaj === 'lawa';
  const romb = lawa ? [[-p.L / 2, -p.B / 6], [p.L / 2, -p.B / 6], [p.L / 2, p.B / 6], [-p.L / 2, p.B / 6]] : [[p.L / 6, 0], [0, p.B / 6], [-p.L / 6, 0], [0, -p.B / 6]];
  const elipsa = Array.from({ length: 48 }, (_, i) => E((p.L / 3) * Math.cos((i * Math.PI) / 24), o.h, (p.B / 3) * Math.sin((i * Math.PI) / 24)));
  return <g><path className={css.rdzen} d={sciezka(romb.map(([L, B]) => E(L!, o.h, B!)))} />{lawa ? null : <path className={css.elipsa} d={sciezka(elipsa)} />}</g>;
}

/** Część stopy, która zgina się jak wspornik, i jej moment. */
function Wspornik({ o, E }: Wspolne) {
  const kierunek = useStopa((s) => s.kierunek);
  const z = o.policzone?.wynik.zginanie[o.stopa.rodzaj === 'lawa' ? 'B' : kierunek];
  if (!z) return null;
  const { obszar } = z.wspornik;
  const srodek = { L: obszar.reduce((s, q) => s + q.L, 0) / obszar.length, B: obszar.reduce((s, q) => s + q.B, 0) / obszar.length };
  const [x, y] = E(srodek.L, o.stopa.stopnie[0]!.h, srodek.B);
  return <g><path className={css.wspornik} d={sciezka(obszar.map((q) => E(q.L, o.stopa.stopnie[0]!.h, q.B)))} /><text className={css.wartosc} x={n(x)} y={n(y)} textAnchor="middle">M = {zJednostka(z.M, 'moment')}</text></g>;
}

/** Boki ciągnie się za widoczną ścianę, a wysokość za skrajny górny róg. */
function Krawedzie({ u, o, k, E, telefon }: Wspolne) {
  const ciagnie = useStopa((s) => s.ciagnie);
  const { oko } = osieKamery(k);
  const { stopnie, rodzaj } = o.stopa;
  const [p] = stopnie as [(typeof stopnie)[number]];
  const strona = { L: oko.x >= 0 ? 1 : -1, B: oko.z >= 0 ? 1 : -1 };
  const bok = (q: KierunekStopy) => {
    const s = strona[q];
    const os = rzutKierunku(k, q === 'L' ? { x: s, y: 0, z: 0 } : { x: 0, y: 0, z: s });
    if ((rodzaj === 'lawa' && q === 'L') || Math.hypot(...os) < Z_CZOLA * k.s) return null;
    // Na środku ściany, w połowie jej wysokości.
    const [x, y] = q === 'L' ? E((s * p.L) / 2, p.h / 2, 0) : E(0, p.h / 2, (s * p.B) / 2);
    const [od, dokad] = zakresBoku(u, q);
    return (
      <Uchwyt
        key={q} co={q === 'L' ? 'bokL' : 'bokB'} nazwa={`Bok ${q}`} suwak={{ teraz: p[q], od, do: dokad, tekst: `${metry(p[q])} m` }}
        ruch={(przed, dx, dy, drobno) => rozciagnij(przed, q, poOsi(os, dx, dy), drobno)}
        klawisz={(przed, prawo, gora, drobno) => rozciagnij(przed, q, ((prawo || gora) * (drobno ? KROK.drobno : KROK.bok)) / 2, drobno)}
      ><Kolko x={x} y={y} /></Uchwyt>
    );
  };
  // Wymiar boku stoi przy krawędzi, wzdłuż której się go mierzy, więc na drugiej z widocznych ścian.
  const wymiar = (q: KierunekStopy) => {
    // Na telefonie wymiary stoją w wierszu pod rysunkiem, a na nim pojawia się ten, który ktoś właśnie zmienia.
    if ((rodzaj === 'lawa' && q === 'L') || (telefon && ciagnie !== (q === 'L' ? 'bokL' : 'bokB'))) return null;
    const os = rzutKierunku(k, q === 'L' ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 });
    if (Math.hypot(...os) < Z_CZOLA * k.s) return null;
    const [x, y] = q === 'L' ? E(p.L / 4, 0, (strona.B * p.B) / 2) : E((strona.L * p.L) / 2, 0, p.B / 4);
    return <text key={q} className={css.wymiar} data-czynny={ciagnie === (q === 'L' ? 'bokL' : 'bokB') || undefined} x={n(x)} y={n(y - 6)} textAnchor="middle">{q} = {metry(p[q])} m</text>;
  };
  const pion = rzutKierunku(k, { x: 0, y: 1, z: 0 });
  const gora = stopnie.at(-1)!;
  const s = stopnie.length > 1 ? o.stopa.przesuniecie : { L: 0, B: 0 };
  const [gx, gy] = E(s.L - (strona.L * gora.L) / 2, o.h, s.B + (strona.B * gora.B) / 2);
  const [od, dokad] = zakresWysokosci(u);
  return (
    <>
      {(['L', 'B'] as const).map(wymiar)}
      {(['L', 'B'] as const).map(bok)}
      {Math.hypot(...pion) < Z_CZOLA * k.s ? null : (
        <Uchwyt
          co="wysokosc" nazwa="Wysokość stopy" suwak={{ teraz: gora.h, od, do: dokad, tekst: `${metry(wysokoscStopy(o.stopa))} m` }}
          ruch={(przed, dx, dy, drobno) => podnies(przed, poOsi(pion, dx, dy), drobno)} klawisz={(przed, prawo, wGore, drobno) => podnies(przed, (prawo || wGore) * (drobno ? KROK.drobno : KROK.bok), drobno)}
        ><Kolko x={gx} y={gy} />{telefon && ciagnie !== 'wysokosc' ? null : <text className={css.wymiar} data-czynny={ciagnie === 'wysokosc' || undefined} x={n(gx + 12)} y={n(gy + 4)}>h = {metry(wysokoscStopy(o.stopa))} m</text>}</Uchwyt>
      )}
    </>
  );
}

/** Słup chwyta się w całości. */
function Slup({ u, o, k, E }: Wspolne) {
  const { przesuniecie: s, rodzaj } = o.stopa;
  if (Math.max(zakresPrzesuniecia(u, 'L'), zakresPrzesuniecia(u, 'B')) < 0.01) return null;
  const [x, y] = E(s.L, o.h + 0.55 * nadStopa(o), s.B);
  const nr = o.policzone?.nr ?? 0;
  const opis = s.L === 0 && s.B === 0 ? 'na środku' : `przesunięty o ${metry(s.L)} i ${metry(s.B)} m`;
  return (
    <Uchwyt
      co="slup" nazwa={`Słup, ${opis}`} onStart={() => ustaw({ kombinacja: nr })}
      ruch={(przed, dx, dy, drobno) => { const d = poPlaszczyznie(k, dx, dy); return przesunSlup(przed, nr, rodzaj === 'lawa' ? { L: 0, B: d.B } : d, drobno ? 0 : MAGNES / k.s, drobno); }}
      klawisz={(przed, prawo, wGore, drobno) => { const m = drobno ? KROK.drobno : KROK.bok; return przesunSlup(przed, nr, { L: prawo * m, B: -wGore * m }, 0, drobno); }}
    ><path className={css.pole} d={sylwetka(o, E)} /><path className={css.przesuw} d={`M${n(x - 11)} ${n(y)}h22m-4.5 -4.5l4.5 4.5l-4.5 4.5M${n(x - 6.5)} ${n(y - 4.5)}l-4.5 4.5l4.5 4.5`} /></Uchwyt>
  );
}

/** Obrys słupa na ekranie. */
function sylwetka(o: Obraz, E: Wspolne['E']): string {
  const { c, h, stopa: { przesuniecie: s } } = o;
  const gora = h + nadStopa(o);
  return sciezka(otoczka([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, z]) => [h, gora].map((y) => E(s.L + (x! * c.L) / 2, y, s.B + (z! * c.B) / 2)))));
}

/** Obwód wypukły punktów na ekranie. */
function otoczka(p: readonly Px[]): Px[] {
  const s = p.toSorted((a, b) => a[0] - b[0] || a[1] - b[1]);
  const pol = (lista: readonly Px[]) => lista.reduce<Px[]>((w, q) => {
    while (w.length > 1) {
      const [a, b] = [w.at(-2)!, w.at(-1)!];
      if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
      w.pop();
    }
    return [...w, q];
  }, []);
  return [...pol(s).slice(0, -1), ...pol(s.toReversed()).slice(0, -1)];
}

/** Obręcz wokół słupa: tyle betonu wyrwałby słup. Ciągnie się ją od lica na zewnątrz. */
function Obrecz({ o, E, przebicie }: Omit<Wspolne, 'k'> & { przebicie: Obwod }) {
  const { ciagnie, pokaz } = useStopa();
  const { o: { a, vEd, vRd, wytezenie }, podparcie, najdalej, d } = przebicie;
  const y = podparcie.h / 1000;
  const { przesuniecie: s } = o.stopa;
  const kawalki = liniaObwodu(o.policzone!.dane, a, podparcie).map((q) => q.map((p) => E(p.L, y, p.B)));
  const linia = kawalki.map((q) => sciezka(q, false)).join('');
  const zle = wytezenie > 1;
  const widac = pokaz === 'przebicie' || ciagnie === 'obwod' || zle;
  // Przed słupem, na wierzchu stopy, nic innego nie stoi.
  const przod = kawalki.flat().reduce<Px | null>((naj, q) => (!naj || q[1] > naj[1] ? q : naj), null);
  const naBetonie = (x: number, wys: number) => { const p = naPlaszczyznie(useKamera.getState(), [x, wys], 'y', y); return p && { L: p.x, B: p.z }; };
  const ustawObwod = (v: number) => ustaw({ obwod: Math.min(Math.max(v, 0.01), najdalej) });
  return (
    <Uchwyt
      co="obwod" nazwa="Obwód przebicia" suwak={{ teraz: a, od: 0, do: najdalej, tekst: `${metry(a)} m od słupa, beton wykorzystany w ${Math.round(100 * wytezenie)}%` }}
      onStart={() => ustaw({ pokaz: 'przebicie' })} onDwuklik={() => ustaw({ obwod: null })}
      ruch={(_, dx, dy) => {
        // Obręcz rośnie o tyle, o ile ręka oddaliła się od słupa, niezależnie od tego, z której strony ktoś ją złapał.
        const r = chwycony.current;
        const [p, q] = [r && naBetonie(r.x, r.y), r && naBetonie(r.x + dx, r.y + dy)];
        if (r && p && q) ustawObwod(r.a + odSlupa(podparcie, s, q) - odSlupa(podparcie, s, p));
        return null;
      }}
      klawisz={(_, prawo, gora) => { ustawObwod(a + ((prawo || gora) * d) / 20); return null; }}
    >
      <mask id="za-slupem" maskUnits="userSpaceOnUse" x="-9999" y="-9999" width="19998" height="19998"><rect className={css.widac} x="-9999" y="-9999" width="19998" height="19998" /><path className={css.nieWidac} d={sylwetka(o, E)} /></mask>
      <path className={css.poleLinii} d={linia} onPointerDown={(e) => { const r = e.currentTarget.ownerSVGElement!.getBoundingClientRect(); chwycony.current = { x: e.clientX - r.left, y: e.clientY - r.top, a }; }} />
      <path className={css.obrecz} mask="url(#za-slupem)" d={linia} />
      {widac && przod ? (
        <text className={css.wartosc} data-zle={zle || undefined} x={n(przod[0])} y={n(przod[1] + 18)} textAnchor="middle">
          v<tspan className={css.indeks} dy={3}>Ed</tspan><tspan dy={-3}> {zapis(vEd, 2)} {zle ? '>' : '≤'} v</tspan><tspan className={css.indeks} dy={3}>Rd</tspan><tspan dy={-3}> {mpa(vRd)}</tspan>
        </text>
      ) : null}
    </Uchwyt>
  );
}
/** Gdzie na ekranie złapano obręcz i jaka wtedy była. */
const chwycony: { current: { x: number; y: number; a: number } | null } = { current: null };

/** Wypadkowa w spodzie stopy. Stoi tam, gdzie naprawdę działa, więc odległość od środka to mimośród. */
function Sila({ o, k, P, telefon }: Omit<Wspolne, 'E'> & Pick<Props, 'P'>) {
  const STRZALKA = strzalka(telefon);
  const ciagnie = useStopa((s) => s.ciagnie === 'sila');
  const zeStropu = useZeStropu();
  if (!o.sila || !o.policzone) return null;
  const { sila: { V, e }, policzone: { nr } } = o;
  const [p] = o.stopa.stopnie as [Obraz['stopa']['stopnie'][number]];
  // Siła, która wypadła daleko poza stopę, zostaje na rysunku tuż za krawędzią.
  const w = (q: KierunekStopy) => Math.min(Math.max(e[q], -0.62 * p[q]), 0.62 * p[q]);
  // Siła jest pionowa i nie przechyla się razem ze stopą, więc jej strzałka idzie dokładnie za ręką.
  const [x, y] = rzut(k)({ x: w('L'), y: o.h + nadStopa(o), z: w('B') });
  const [px, py] = rzut(k)({ x: w('L'), y: P({ x: w('L'), y: o.h, z: w('B') }).y, z: w('B') });
  const lawa = o.stopa.rodzaj === 'lawa';
  const opis = opisMimosrodu(e, lawa);
  const zGory = Math.cos(k.el) < 0.15;
  return (
    <>
      <Uchwyt
        co="sila" nazwa={`Siła ${zJednostka(V, 'sila')}, ${opis}`} onStart={() => ustaw({ kombinacja: nr, pokaz: 'nacisk' })}
        ruch={(przed, dx, dy, drobno) => przesunSile(przed, nr, poPlaszczyznie(k, dx, dy), drobno ? 0 : MAGNES / k.s)}
        klawisz={(przed, prawo, gora, drobno) => { const m = drobno ? KROK.sila / 5 : KROK.sila; return przesunSile(przed, nr, { L: lawa ? 0 : prawo * m, B: lawa ? (prawo || gora) * m : -gora * m }, 0); }}
      >
        <path className={css.pole} d={zGory ? `M${n(x - 22)} ${n(y - 22)}h44v44h-44z` : `M${n(x - 20)} ${n(y - STRZALKA)}h40V${n(y + 8)}h-40z`} />
        <path className={css.spad} d={`M${n(x)} ${n(y)}L${n(px)} ${n(py)}`} />
        <circle className={css.punktSily} cx={n(px)} cy={n(py)} r={4} />
        {zGory ? <circle className={css.kolko} cx={n(x)} cy={n(y)} r={8} /> : <><path className={css.sila} d={`M${n(x)} ${n(y - STRZALKA)}V${n(y - 10)}`} /><Grot x={x} y={y} /></>}
      </Uchwyt>
      <g className={zeStropu ? css.podana : css.przyUchwycie} aria-hidden>
        <text className={css.wartosc} x={n(x)} y={n(y - (zGory ? 16 : STRZALKA + 8))} textAnchor="middle">{zJednostka(V, 'sila')}</text>
        {ciagnie ? <text className={css.mimosrod} x={n(x + 14)} y={n(y - STRZALKA / 2)}>{opis}</text> : null}
      </g>
    </>
  );
}
