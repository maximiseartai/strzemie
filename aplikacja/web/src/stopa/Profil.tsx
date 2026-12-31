import { GRUNTY, podlozeStopy, wymiarySlupa, wysokoscStopy, type KierunekStopy, type NosnoscWarstwy, type Podloze, type WynikStopy } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import { useId } from 'react';

import { wykorzystanie, zapis } from '../format.ts';

import { Desenie, idDesenia } from './Desen.tsx';
import { slupZ, stopaZ } from './model.ts';
import { Osiadanie } from './Osiadanie.tsx';
import { metry } from './opis.ts';
import cssPlaski from './plaski.module.css';
import { ustawStrop, ustawWode, zakresStropu } from './profil.ts';
import css from './profil.module.css';
import { KROK, poglebiaj } from './ruchy.ts';
import cssRysunku from './rysunek.module.css';
import { n, sciezka, useStojaca, type Px } from './skala.ts';
import { ustaw, useStopa } from './stan.ts';
import { Kolko, Uchwyt } from './Uchwyt.tsx';
import { wymagane } from '@strzemie/silnik/krotki';
import { podstawaZ } from './podstawa.ts';

const GORA = 46;

const LEWY = 44;

const PRAWY = 132;

const NA_GLEBOKOSC = 34;

const NAD_TERENEM = 22;

const CO = { ruch: 0.05, drobno: 0.01 } as const;

export interface Uklad2D {
  readonly X: (x: number) => number;
  readonly Y: (z: number) => number;
  readonly s: number;
  readonly szer: number;
  readonly dol: number;
}

interface Plaszczyzna {
  readonly id: string;
  readonly z: number;
  readonly bok: number;
  readonly wytezenie: number;
}

const naModul = (v: number, drobno: boolean): number => {
  const modul = drobno ? CO.drobno : CO.ruch;

  return Math.round(v / modul) * modul;
};

function plaszczyzny({ grunt }: WynikStopy, kierunek: KierunekStopy, D: number, bok: number): Plaszczyzna[] {
  const pod = [grunt.zOdplywem, grunt.bezOdplywu].flatMap((w) => (w === null ? [] : [w.wytezenie]));

  return [
    { id: 'spod', z: D, bok, wytezenie: Math.max(...pod) },
    ...grunt.warstwy.map(({ warstwa, zastepczy, wytezenie }) => ({ id: `warstwa-${warstwa}`, z: zastepczy.strop, bok: zastepczy.rzut[kierunek], wytezenie })),
  ];
}

const najgorsza = (lista: readonly Plaszczyzna[]): Plaszczyzna => lista.reduce((a, b) => (b.wytezenie > a.wytezenie ? b : a));

function Pasy({ podloze, uklad: { Y, szer, dol }, przedrostek }: { podloze: Podloze; uklad: Uklad2D; przedrostek: string }) {
  const wybrana = useStopa((s) => s.warstwa);

  return podloze.warstwy.map(({ strop, rodzaj, nazwa, fi, c }, nr) => {
    const [gora, spag] = [Y(strop), Math.min(dol, Y(podloze.warstwy[nr + 1]?.strop ?? Infinity))];
    const wysokosc = spag - gora;

    if (wysokosc <= 0) return null;

    const pas = { x: LEWY, y: n(gora), width: n(szer - LEWY), height: n(wysokosc) };

    return (
      <g key={`${nr}-${nazwa}`} onClick={() => ustaw({ warstwa: nr, otwarte: 'grunt' })}>
        <rect className={css.tlo} data-wybrana={wybrana === nr || undefined} {...pas} />
        <rect fill={`url(#${idDesenia(przedrostek, rodzaj)})`} {...pas} />
        {nr === 0 ? null : <path className={css.granica} d={`M${LEWY} ${n(gora)}H${szer}`} />}
        {wysokosc < 18 ? null : <text className={css.nazwa} x={szer - 8} y={n(gora) + 15} textAnchor="end">{nazwa}</text>}
        {wysokosc < 34 ? null : <text className={css.cechy} x={szer - 8} y={n(gora) + 30} textAnchor="end">{`φ ${zapis(fi, Number.isInteger(fi) ? 0 : 1)}°${c > 0 ? `, c ${zapis(c, 0)}\u202FkPa` : ''}`}</text>}
      </g>
    );
  });
}

function Zastepczy({ warstwa: { zastepczy }, kierunek, bok, D, uklad: { X, Y } }: { warstwa: NosnoscWarstwy; kierunek: KierunekStopy; bok: number; D: number; uklad: Uklad2D }) {
  const [gora, spod] = [bok / 2, zastepczy.rzut[kierunek] / 2];
  const obrys: Px[] = [[X(-gora), Y(D)], [X(gora), Y(D)], [X(spod), Y(zastepczy.strop)], [X(-spod), Y(zastepczy.strop)]];

  return <path className={css.zastepczy} d={sciezka(obrys)} />;
}

function Beton({ u, kierunek, uklad: { X, Y } }: { u: Uklad; kierunek: KierunekStopy; uklad: Uklad2D }) {
  const { stopa } = stopaZ(u);
  const { glebokosc: D, stopnie, przesuniecie } = stopa;
  const slup = wymiarySlupa(slupZ(u))[kierunek];
  const poziomy = [...stopnie.map((stopien) => ({ szerokosc: stopien[kierunek], h: stopien.h })), { szerokosc: slup, h: Infinity }];
  let y = Y(D);

  const prostokaty = poziomy.map(({ szerokosc, h }, i) => {
    const srodek = i === 0 ? 0 : przesuniecie[kierunek];
    const gora = Number.isFinite(h) ? Y(D - stopnie.slice(0, i + 1).reduce((suma, stopien) => suma + stopien.h, 0)) : GORA - NAD_TERENEM;
    const prostokat = { x: n(X(srodek - szerokosc / 2)), y: n(gora), width: n(X(srodek + szerokosc / 2) - X(srodek - szerokosc / 2)), height: n(y - gora) };

    y = gora;

    return prostokat;
  });

  return prostokaty.map((prostokat, i) => <rect key={i} className={cssPlaski.beton} {...prostokat} />);
}

function Woda({ podloze, woda, uklad: { Y, szer, dol } }: { podloze: Podloze; woda: number | undefined; uklad: Uklad2D }) {
  const x = szer - PRAWY + 18;
  const trojkat = (y: number): string => `M${n(x)} ${n(y)}l-6 -10h12z`;

  return (
    <>
      {podloze.warstwy.map(({ strop, wodaUstabilizowana: poziom }, nr) => (poziom === undefined || Y(strop) > dol ? null : (
        <g key={nr}>
          <path className={css.woda} d={`M${n(x)} ${n(Y(strop))}V${n(Math.max(Y(poziom), 12))}`} />
          <path className={css.znakWody} data-nawiercona d={trojkat(Y(strop))} />
          <path className={css.znakWody} d={trojkat(Math.max(Y(poziom), 12))} />
          <text className={`${css.poziom} ${css.liczbaWody}`} x={n(x) - 9} y={n(Math.max(Y(poziom), 12)) - 1} textAnchor="end">{metry(poziom)}</text>
        </g>
      )))}
      {woda === undefined || Y(woda) > dol ? null : (
        <Uchwyt
          co="woda" nazwa="Zwierciadło wody" suwak={{ teraz: woda, od: 0, do: 50, tekst: `${metry(woda)} m pod terenem` }}
          ruch={(przed, _dx, dy, drobno) => ustawWode(przed.u, naModul(woda0(przed.u) + dy / (Y(1) - Y(0)), drobno))} klawisz={(przed, prawo, gora, drobno) => ustawWode(przed.u, woda0(przed.u) - (prawo || gora) * (drobno ? CO.drobno : CO.ruch))}
        >
          <path className={css.woda} strokeDasharray="8 4" d={`M${LEWY} ${n(Y(woda))}H${n(szer)}`} />
          <path className={css.znakWody} d={trojkat(Y(woda))} />
          <text className={`${css.poziom} ${css.liczbaWody}`} x={n(x) - 10} y={n(Y(woda)) - 3} textAnchor="end">{metry(woda)}</text>
          <Kolko x={x + 16} y={Y(woda)} />
        </Uchwyt>
      )}
    </>
  );
}

function woda0(u: Uklad): number {
  const { grunt } = stopaZ(u);

  return grunt.rodzaj === 'opor' ? 0 : (grunt.woda ?? 0);
}

function Granice({ u, uklad: { Y, s, dol } }: { u: Uklad; uklad: Uklad2D }) {
  const { grunt } = stopaZ(u);

  if (grunt.rodzaj !== 'profil') return null;

  return grunt.warstwy.map(({ strop, rodzaj }, nr) => {
    if (nr === 0 || Y(strop) > dol) return null;

    const [od, dokad] = zakresStropu(grunt, nr);

    return (
      <Uchwyt
        key={nr} co={`warstwa-${nr}`} nazwa={`Strop: ${GRUNTY[rodzaj].nazwa}`} suwak={{ teraz: strop, od, do: dokad, tekst: `${metry(strop)} m pod terenem` }}
        ruch={(przed, _dx, dy, drobno) => ustawStrop(przed.u, nr, naModul(strop0(przed.u, nr) + dy / s, drobno))} klawisz={(przed, prawo, gora, drobno) => ustawStrop(przed.u, nr, strop0(przed.u, nr) - (prawo || gora) * (drobno ? CO.drobno : CO.ruch))}
      >
        <Kolko x={LEWY} y={Y(strop)} />
        <text className={css.poziom} x={LEWY - 11} y={n(Y(strop)) + 4} textAnchor="end">{metry(strop)}</text>
      </Uchwyt>
    );
  });
}

function strop0(u: Uklad, nr: number): number {
  const { grunt } = stopaZ(u);

  return grunt.rodzaj === 'profil' ? wymagane(grunt.warstwy[nr], 'warstwa').strop : 0;
}

function opisProfilu(podloze: Podloze, lista: readonly Plaszczyzna[]): string {
  const warstwy = podloze.warstwy.map(({ nazwa, strop }) => `${nazwa} od ${metry(strop)} m`).join(', ');
  const { id, z, wytezenie } = najgorsza(lista);

  return `Profil gruntu: ${warstwy}. Decyduje ${id === 'spod' ? 'spód stopy' : 'strop warstwy'} na ${metry(z)} m, ${wykorzystanie(wytezenie)}`;
}

export function Profil({ u, wynik, kierunek, szer, wys }: { u: Uklad; wynik: WynikStopy; kierunek: KierunekStopy; szer: number; wys: number }) {
  const przedrostek = useId();
  const { stopa, grunt } = stopaZ(u);
  const { glebokosc: D } = stopa;
  const podstawa = podstawaZ(stopa);
  const podloze = wymagane(podlozeStopy({ stopa, grunt }), 'podłoże stopy');
  const bok = podstawa[kierunek];
  const lista = plaszczyzny(wynik, kierunek, D, bok);
  const wezszy = stopa.rodzaj === 'lawa' ? podstawa.B : Math.min(podstawa.L, podstawa.B);
  const najszerszy = Math.max(...lista.map((p) => p.bok));
  const doGlebokosci = Math.max(D + 2.2 * wezszy, Math.min(wymagane(podloze.warstwy.at(-1), 'warstwa').strop + 0.8, D + 4 * wezszy), D + 1.15 * (wynik.osiadanie?.zasieg ?? 0));
  const nowa = Math.max(8, Math.min((wys - GORA) / doGlebokosci, (szer - LEWY - NA_GLEBOKOSC - PRAWY) / najszerszy));
  const { s, x0, y0 } = useStojaca({ s: nowa, x0: LEWY + NA_GLEBOKOSC + (szer - LEWY - NA_GLEBOKOSC - PRAWY) / 2, y0: GORA }, `${szer}x${wys}${kierunek}`);
  const uklad: Uklad2D = { X: (x) => x0 + s * x, Y: (z) => y0 + s * z, s, szer, dol: wys };
  const { X, Y } = uklad;
  const decyduje = najgorsza(lista);
  const osiadanie = useStopa((stan) => stan.wGruncie) === 'osiadanie' ? wynik.osiadanie : null;
  const wybrana = useStopa((stan) => stan.warstwa);
  const doRysunku = wynik.grunt.warstwy.find(({ warstwa }) => warstwa === wybrana) ?? wynik.grunt.slabsza;

  return (
    <svg className={cssRysunku.plaski} width={szer} height={wys} role="group" aria-label={opisProfilu(podloze, lista)}>
      <Desenie przedrostek={przedrostek} />
      <Pasy podloze={podloze} uklad={uklad} przedrostek={przedrostek} />
      <path className={cssPlaski.teren} d={`M${LEWY} ${n(Y(0))}H${szer}`} />
      {doRysunku && !osiadanie ? <Zastepczy warstwa={doRysunku} kierunek={kierunek} bok={bok} D={D} uklad={uklad} /> : null}
      <Beton u={u} kierunek={kierunek} uklad={uklad} />
      <Woda podloze={podloze} woda={grunt.rodzaj === 'opor' ? undefined : grunt.woda} uklad={uklad} />
      {osiadanie ? <Osiadanie wynik={osiadanie} D={D} uklad={uklad} polowa={Math.min(x0 - LEWY, szer - PRAWY - x0) + NA_GLEBOKOSC - 16} /> : lista.map((p) => (
        <g key={p.id} data-plaszczyzna={p.id}>
          <path className={css.plaszczyzna} data-decyduje={p === decyduje || undefined} data-zle={p.wytezenie > 1 || undefined} d={`M${n(X(-p.bok / 2))} ${n(Y(p.z))}H${n(X(p.bok / 2))}`} />
          <text className={css.wykorzystanie} data-zle={p.wytezenie > 1 || undefined} x={n(X(0))} y={n(Y(p.z)) + 17} textAnchor="middle">{wykorzystanie(p.wytezenie)}{p === decyduje ? ', decyduje' : ''}</text>
        </g>
      ))}
      <Granice u={u} uklad={uklad} />
      <Uchwyt
        co="glebokosc" nazwa="Głębokość spodu" suwak={{ teraz: D, od: wysokoscStopy(stopa), do: 10, tekst: `${metry(D)} m` }}
        ruch={(przed, _dx, dy, drobno) => poglebiaj(przed, dy / s, drobno)} klawisz={(przed, prawo, gora, drobno) => poglebiaj(przed, -(prawo || gora) * (drobno ? KROK.drobno : KROK.bok), drobno)}
      >
        <Kolko x={X(-bok / 2)} y={Y(D)} />
        <text className={css.poziom} x={n(X(-bok / 2)) - 11} y={n(Y(D)) + 4} textAnchor="end">{metry(D)}</text>
      </Uchwyt>
    </svg>
  );
}

