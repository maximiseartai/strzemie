import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { osOdksztalcona } from '@strzemie/uklady';
import { przyczynaObciazenia, razyWiekszeWychylenie, type Statecznosc } from '@strzemie/metody';
import { doCyfr } from '@strzemie/silnik/zapis';
import { useSzerokosc } from '../przekroj/szerokosc.ts';
import { useKolysanie } from '../stan/kolysanie.ts';
import { dana, W4 } from './liczby.ts';
import type { Podstawa } from './obliczenia.ts';
import { jestBelka, Plotno } from './Plotno.tsx';
import { lamana, Nazwy, Obciazenia, Podpory, pretNaEkranie, Przeguby, punktPreta, Schemat, Wymiary, wysokoscPieter, type Rzut } from './rysunek/index.ts';
import { ustaw, useSymbole } from './stan.ts';
import { gestWBok } from '../ui/gest.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';
import { ramkaRysunku } from '../ui/ramka-rysunku.ts';

const BEZ_SCISKANIA_PX = 6;

const NAJDALEJ_PX = 70;

const KOLYSAN_NA_SEKUNDE = 0.45;

const PUNKTOW_NA_PRECIE = 24;

const krotnoscP = (v: number, jednostka: string): string => `${v === 1 ? '' : dana(v)}P${jednostka.startsWith('kN/') ? '/m' : jednostka === 'kNm' ? '·m' : ''}`;

function wychylenieNaEkranie(razy: number): number {
  const px = BEZ_SCISKANIA_PX * razy;

  return Number.isFinite(px) ? NAJDALEJ_PX * (1 - Math.exp(-px / NAJDALEJ_PX)) : NAJDALEJ_PX;
}

function Ruch({ s, rzut, wychyleniePx }: { s: Statecznosc; rzut: Rzut; wychyleniePx: number }) {
  const gra = useKolysanie((q) => q.gra);
  const linia = useRef<SVGPathElement>(null);
  const druga = useRef<SVGPathElement>(null);
  const faza = useRef(0);
  const { uklad } = s.metoda;
  const osie = useMemo(() => s.metoda.prety.map((p) => osOdksztalcona(s.postac.wynik, s.postac.stan, p.nr, PUNKTOW_NA_PRECIE)), [s]);

  useEffect(() => {
    const sciezka = (px: number): string => osie.map((os, nr) => {
      const pret = pretNaEkranie(uklad, nr, rzut);

      return lamana(Array.from({ length: PUNKTOW_NA_PRECIE + 1 }, (_, i) => {
        const [x, y] = punktPreta(pret, (pret.L * i) / PUNKTOW_NA_PRECIE);

        return [x + (px * wymagane(os[3 * i], 'oś')) / 1000, y - (px * wymagane(os[3 * i + 1], 'oś')) / 1000];
      }));
    }).join('');

    if (!gra) {
      linia.current?.setAttribute('d', sciezka(wychyleniePx));
      druga.current?.setAttribute('d', sciezka(-wychyleniePx));

      return;
    }

    druga.current?.setAttribute('d', '');
    let poprzednia = performance.now();
    let id = 0;

    const klatka = (teraz: number) => {
      faza.current += (2 * Math.PI * KOLYSAN_NA_SEKUNDE * Math.max(teraz - poprzednia, 0)) / 1000;
      poprzednia = teraz;
      linia.current?.setAttribute('d', sciezka(wychyleniePx * Math.cos(faza.current)));
      id = requestAnimationFrame(klatka);
    };

    id = requestAnimationFrame(klatka);

    return () => cancelAnimationFrame(id);
  });

  return (
    <g pointerEvents="none">
      <path ref={druga} className={css.drugieWychylenie} />
      <path ref={linia} className={css.mechanizm} data-wyboczenie="" />
    </g>
  );
}

export function RysunekStatecznosci({ podstawa: { uklad }, s, udzial, najwyzej }: { podstawa: Podstawa; s: Statecznosc; udzial: number; najwyzej: number }) {
  const belka = jestBelka(uklad);
  const boki = belka ? 60 : 110;
  const wychyleniePx = wychylenieNaEkranie(razyWiekszeWychylenie(s, udzial * s.mnoznikKrytyczny));

  return (
    <Plotno uklad={uklad} margines={{ gora: 84 + wysokoscPieter(uklad), prawo: boki, dol: 78, lewo: boki }} najwyzej={najwyzej} opis="Rama wychylona w postaci wyboczenia" poczatkowa={900}>
      {(rzut) => (
        <>
          <Schemat uklad={uklad} rzut={rzut} cien />
          <Podpory uklad={uklad} rzut={rzut} />
          <Obciazenia uklad={uklad} rzut={rzut} zapis={krotnoscP} pokaz={(o) => przyczynaObciazenia(o) === 'sily'} />
          <Ruch s={s} rzut={rzut} wychyleniePx={wychyleniePx} />
          <Przeguby uklad={uklad} rzut={rzut} />
          <Nazwy uklad={uklad} rzut={rzut} />
          <Wymiary uklad={uklad} rzut={rzut} odstep={{ dol: 62, prawo: 70 }} zapis={dana} />
        </>
      )}
    </Plotno>
  );
}

const WYSOKOSC = 156;

const [GORA, DOL, LEWY_MARGINES, PRAWY_MARGINES] = [14, 34, 44, 24];

const NAJWIEKSZE_NA_WYKRESIE = 10;

const KONIEC_OSI = 1.15;

export function KrzywaWychylenia({ s, udzial }: { s: Statecznosc; udzial: number }) {
  const [podlacz, szer, ramka] = useSzerokosc(900);
  const [trzymany, ustawTrzymany] = useState(false);
  const okno = useId();

  useEffect(() => gestWBok(ramka.current), [ramka]);

  const prawy = szer - PRAWY_MARGINES;
  const x = (u: number) => LEWY_MARGINES + ((prawy - LEWY_MARGINES) * u) / KONIEC_OSI;
  const y = (v: number) => WYSOKOSC - DOL - ((WYSOKOSC - DOL - GORA) * Math.min(v, 4 * NAJWIEKSZE_NA_WYKRESIE)) / NAJWIEKSZE_NA_WYKRESIE;

  const { sztywnosc } = useSymbole();

  const krzywa = useMemo(() => Array.from({ length: 161 }, (_, i) => {
    const u = (0.9999 * i) / 160;

    return { u, razy: razyWiekszeWychylenie(s, u * s.mnoznikKrytyczny) };
  }), [s]);

  const teraz = razyWiekszeWychylenie(s, udzial * s.mnoznikKrytyczny);
  const nadaj = (u: number) => ustaw({ udzialKrytycznej: Math.round(Math.min(Math.max(u, 0), KONIEC_OSI) * 1000) / 1000 });

  const klawisz = (e: KeyboardEvent) => {
    const krok = e.shiftKey ? 0.1 : 0.01;
    const nowe = { ArrowRight: udzial + krok, ArrowUp: udzial + krok, ArrowLeft: udzial - krok, ArrowDown: udzial - krok, Home: 0, End: 1 }[e.key];

    if (nowe === undefined) return;

    e.preventDefault();
    nadaj(nowe);
  };

  const prowadz = (e: PointerEvent<SVGGElement>) => {
    if (trzymany) nadaj(((e.clientX - ramkaRysunku(e).left - LEWY_MARGINES) / (prawy - LEWY_MARGINES)) * KONIEC_OSI);
  };

  const obciazenie = `P = ${W4(udzial * s.lambda2Krytyczne)} ${sztywnosc}`;
  const skutek = Number.isFinite(teraz) ? `${W4(doCyfr(teraz, 3))} razy większe wychylenie` : 'rama wyboczona';

  return (
    <figure className={css.rezonans}>
      <figcaption><b>Ile razy większe wychylenie</b> <span>od tej samej małej siły z boku</span></figcaption>
      <div ref={podlacz}>
        <svg width={szer} height={WYSOKOSC} role="group" aria-label="Wychylenie zależnie od obciążenia">
          <rect className={css.strefa} pointerEvents="none" x={x(1)} width={x(KONIEC_OSI) - x(1)} y={GORA} height={WYSOKOSC - DOL - GORA} />
          <path className={css.graniczna} pointerEvents="none" d={lamana([[x(1), GORA], [x(1), WYSOKOSC - DOL]])} />
          <text className={css.kat} pointerEvents="none" x={x(1)} y={11} textAnchor="middle">P kr</text>
          <path className={css.osKrzywej} d={lamana([[LEWY_MARGINES, WYSOKOSC - DOL], [prawy, WYSOKOSC - DOL]])} />
          {[1, 5, 10].map((v) => <text key={v} className={css.nazwaWezla} x={LEWY_MARGINES - 8} y={y(v) + 4} textAnchor="end">{v}</text>)}
          <clipPath id={okno}><rect x={LEWY_MARGINES} y={GORA} width={Math.max(prawy - LEWY_MARGINES, 1)} height={WYSOKOSC - DOL - GORA} /></clipPath>
          <path className={css.krzywaRezonansu} clipPath={`url(#${okno})`} d={lamana(krzywa.map(({ u, razy }) => [x(u), y(razy)]))} />
          <g
            role="slider"
            tabIndex={0}
            aria-label="Obciążenie"
            aria-valuemin={0}
            aria-valuemax={KONIEC_OSI}
            aria-valuenow={udzial}
            aria-valuetext={`${obciazenie}, ${skutek}`}
            className={css.silaX}
            data-trzymany={trzymany || undefined}
            onPointerDown={(e) => {
              if (e.button !== 0 || !e.isPrimary) return;

              e.currentTarget.setPointerCapture(e.pointerId);
              ustawTrzymany(true);
            }}
            onPointerMove={prowadz}
            onPointerUp={() => ustawTrzymany(false)}
            onPointerCancel={() => ustawTrzymany(false)}
            onKeyDown={klawisz}
          >
            <path className={css.trzonX} strokeWidth={2} d={lamana([[x(udzial), GORA], [x(udzial), WYSOKOSC - DOL + 6]])} />
            <circle className={css.poleChwytu} cx={x(udzial)} cy={WYSOKOSC - DOL + 10} r={22} />
            <circle className={css.uchwyt} cx={x(udzial)} cy={WYSOKOSC - DOL + 10} r={8} />
          </g>
          {Number.isFinite(teraz) ? <circle className={css.punktKrzywej} pointerEvents="none" cx={x(udzial)} cy={Math.max(y(teraz), GORA)} r={4} /> : null}
          <g className={css.nazwaX} pointerEvents="none"><text className={css.kat} x={Math.min(Math.max(x(udzial), LEWY_MARGINES + 40), prawy - 50)} y={WYSOKOSC - 2} textAnchor="middle">{obciazenie}</text></g>
        </svg>
      </div>
    </figure>
  );
}
