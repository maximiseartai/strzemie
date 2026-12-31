/** Rzut hali: osie słupów i podciągów z kółkami jak na rysunku budowlanym, żebra i łańcuchy wymiarów. Różowe da się przesunąć. */
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { rzutTeczki, zRzutem, type RzutTeczki, type Rzut } from '@strzemie/strop';
import { liczba, zJednostka } from '../format.ts';
import { zakonczGestTeczki, zmienTeczke } from '../stan/teczka.ts';
import { PISMO, szerokoscTekstu } from '../ui/etykiety.ts';
import { rzut as rzutKamery, type Kamera, type Px } from '../uklad/kamera.ts';
import type { Bryly } from './geometria.ts';
import { BOK_HALI_M, kluczLinii, miejsceLinii, przesunLinie, przeslaLinii, ustawPrzeslo, wymiarHali, type Linia, type Rodzaj } from '@strzemie/edycja/linie';
import { ustaw, useStrop } from './stan.ts';
import css from './strop.module.css';

const n = (v: number): string => (Math.round(v * 10) / 10).toString();
const KROK: Record<string, number> = { ArrowRight: 0.05, ArrowUp: 0.05, ArrowLeft: -0.05, ArrowDown: -0.05 };

/** Zmiana rzutu z zachowaniem tego, co w stropie ustawiono. */
export function zmienRzut(zmien: (r: Rzut) => Rzut, gest: string | null = null): void {
  zmienTeczke((t) => { const r = rzutTeczki(t); if (!r) return t; const nowy = zmien(r.rzut); return nowy === r.rzut ? t : zRzutem(t, nowy, r.zalozenia); }, gest);
}

interface Props {
  r: RzutTeczki;
  b: Bryly;
  k: Kamera;
  telefon: boolean;
}

/** Odległości od hali, px: łańcuch bliższy, dalszy i kółko osi. Z boku liczby stoją obok kreski, więc potrzebują więcej miejsca. */
const ODSUNIECIE = { komputer: { gora: { blisko: 22, daleko: 46, kolko: 76 }, bok: { blisko: 22, daleko: 64, kolko: 118 } }, telefon: { gora: { blisko: 12, daleko: 32, kolko: 58 }, bok: { blisko: 10, daleko: 42, kolko: 88 } } } as const;
const PROMIEN = 13;

export function NakladkaRzutu({ r: { rzut }, b, k, telefon }: Props) {
  const E = rzutKamery(k);
  const { x0, x1, z0, z1 } = b.rzut;
  const P = (x: number, z: number): Px => E({ x, y: 0, z });
  const jednostkowy = (a: Px, c: Px): Px => { const d = Math.hypot(a[0] - c[0], a[1] - c[1]) || 1; return [(a[0] - c[0]) / d, (a[1] - c[1]) / d]; };
  // Osie i wymiary stoją zawsze nad halą i z jej lewej strony, także gdy podciągi biegną w poprzek.
  const wzdluz = rzut.podciagi === 'dlugosc';
  const [zGora, xLewo] = [z0, wzdluz ? x0 : x1];
  const nadX = jednostkowy(P(x0, z0), P(x0, z1));
  const nadZ = wzdluz ? jednostkowy(P(x0, z0), P(x1, z0)) : jednostkowy(P(x1, z0), P(x0, z0));
  const { gora, bok } = ODSUNIECIE[telefon ? 'telefon' : 'komputer'];
  const [oX, oZ] = wzdluz ? [gora, bok] : [bok, gora];
  const obok = (p: Px, w: Px, d: number): Px => [p[0] + w[0] * d, p[1] + w[1] * d];
  const linieX = (co: 'slupy' | 'zebra') => rzut[co === 'slupy' ? 'osieSlupow' : 'osieZeber'].map((x, nr) => ({ co, nr, x }));

  return (
    <>
      <path className={css.obrys} d={`M${[P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)].map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}z`} />
      <Lancuch rzut={rzut} co="zebra" punkt={(v) => obok(P(v, zGora), nadX, oX.blisko)} w={nadX} />
      {rzut.osieSlupow.length > 0 ? <Lancuch rzut={rzut} co="slupy" punkt={(v) => obok(P(v, zGora), nadX, oX.daleko)} w={nadX} /> : null}
      <Lancuch rzut={rzut} co="podciagi" punkt={(v) => obok(P(xLewo, v), nadZ, oZ.blisko)} w={nadZ} />
      {linieX('zebra').map(({ co, nr, x }) => (
        <LiniaRzutu key={`z${nr}`} rzut={rzut} linia={{ co, nr }} od={P(x, z0)} do={P(x, z1)} uchwyt={obok(P(x, z1), nadX, -16)} nazwa={`Żebro ${nr + 1}`} />
      ))}
      {rzut.osiePodciagow.map((z, nr) => (
        <LiniaRzutu key={`p${nr}`} rzut={rzut} linia={{ co: 'podciagi', nr }} od={P(x0, z)} do={P(x1, z)} uchwyt={obok(P(xLewo, z), nadZ, wzdluz ? oZ.daleko + 8 : oZ.daleko + 4)} litera={String.fromCharCode(65 + nr)} nazwa={`Podciąg ${String.fromCharCode(65 + nr)}`} />
      ))}
      {linieX('slupy').map(({ co, nr, x }) => (
        <LiniaRzutu key={`s${nr}`} rzut={rzut} linia={{ co, nr }} od={P(x, z0)} do={P(x, z1)} uchwyt={obok(P(x, zGora), nadX, oX.kolko)} litera={String(nr + 1)} nazwa={`Oś słupów ${nr + 1}`} />
      ))}
      {/* W środku pola, tuż przy krawędzi, którą przesuwają, więc nie zasłania ich żadna linia. Na telefonie jest na to za ciasno i zostają pola pod rzutem. */}
      {telefon ? null : (
        <>
          <Krawedz rzut={rzut} os="x" punkt={obok(P(x1, srodekOstatniego(rzut.osiePodciagow, z1)), wzdluz ? nadZ : [-nadZ[0], -nadZ[1]], 24)} kierunek={jednostkowy(P(x1, z0), P(x0, z0))} />
          <Krawedz rzut={rzut} os="z" punkt={obok(P(srodekOstatniego(rzut.osieZeber, x1), z1), nadX, 24)} kierunek={jednostkowy(P(x0, z1), P(x0, z0))} />
        </>
      )}
    </>
  );
}

const srodekOstatniego = (osie: readonly number[], koniec: number): number => ((osie.at(-1) ?? 0) + koniec) / 2;

// ---------------------------------------------------------------- linie

function ruchKlawiszem(e: KeyboardEvent, rzut: Rzut, linia: Linia): void {
  const d = KROK[e.key];
  if (d === undefined) return;
  e.preventDefault();
  e.stopPropagation();
  zmienRzut((q) => przesunLinie(q, linia, miejsceLinii(rzut, linia) + d * (e.shiftKey ? 10 : 1), true));
  zakonczGestTeczki();
}

function chwytLinii(rzut: Rzut, linia: Linia, nazwa: string) {
  const v = miejsceLinii(rzut, linia);
  const L = linia.co === 'krawedz' ? BOK_HALI_M.max : wymiarHali(rzut, linia.co === 'podciagi' ? 'z' : 'x');
  return {
    'data-chwyt': 'linia', 'data-linia': JSON.stringify(linia), role: 'slider', tabIndex: 0, 'aria-label': `${nazwa}, m`, 'aria-valuenow': v, 'aria-valuemin': 0, 'aria-valuemax': L, 'aria-valuetext': zJednostka(v, 'polozenie'),
    onKeyDown: (e: KeyboardEvent) => ruchKlawiszem(e, rzut, linia), onFocus: () => ustaw({ linia: kluczLinii(linia) }), onBlur: () => ustaw({ linia: null }),
  } as const;
}

function LiniaRzutu({ rzut, linia, od, do: d, uchwyt, litera, nazwa }: { rzut: Rzut; linia: Linia; od: Px; do: Px; uchwyt: Px; litera?: string; nazwa: string }) {
  const czynna = useStrop((s) => s.linia === kluczLinii(linia));
  const poziomo = Math.abs(d[0] - od[0]) > Math.abs(d[1] - od[1]);
  // Oś słupów sięga aż do swojego kółka. Żebro ma uchwyt z drugiej strony, więc jego linia tam się kończy.
  const blizej = Math.hypot(uchwyt[0] - od[0], uchwyt[1] - od[1]) < Math.hypot(uchwyt[0] - d[0], uchwyt[1] - d[1]) ? d : od;
  const os = `M${n(uchwyt[0])} ${n(uchwyt[1])}L${n(blizej[0])} ${n(blizej[1])}`;
  return (
    <g className={css.chwyt} data-os={poziomo ? 'pion' : 'poziom'} data-czynna={czynna || undefined} {...chwytLinii(rzut, linia, nazwa)}>
      <path className={css.poleLinii} d={os} />
      <path className={css.osLinii} data-zebro={linia.co === 'zebra' || undefined} d={os} />
      {litera ? (
        <><circle className={css.kolko} cx={n(uchwyt[0])} cy={n(uchwyt[1])} r={PROMIEN} /><text className={css.litera} x={n(uchwyt[0])} y={n(uchwyt[1] + 5)} textAnchor="middle">{litera}</text></>
      ) : <circle className={css.uchwyt} cx={n(uchwyt[0])} cy={n(uchwyt[1])} r={6} />}
    </g>
  );
}

/** Krawędź hali. Razem z nią rozsuwają się wszystkie linie w środku. */
function Krawedz({ rzut, os, punkt: [x, y], kierunek: [dx, dy] }: { rzut: Rzut; os: 'x' | 'z'; punkt: Px; kierunek: Px }) {
  const linia: Linia = { co: 'krawedz', os };
  const L = wymiarHali(rzut, os);
  const pion = Math.abs(dy) > Math.abs(dx);
  // Wymiar hali stoi w polu obok, więc przy uchwycie go nie powtarzamy.
  return (
    <g className={css.chwyt} data-os={pion ? 'pion' : 'poziom'} {...chwytLinii(rzut, linia, L === rzut.dlugosc ? 'Długość hali' : 'Szerokość hali')}>
      <circle className={css.cel} cx={n(x)} cy={n(y)} r={20} />
      <path className={css.strzalka} d={`M${n(x - dx * 11)} ${n(y - dy * 11)}L${n(x + dx * 11)} ${n(y + dy * 11)}`} />
      <path className={css.grotChwytu} d={[1, -1].map((s) => `M${n(x + s * dx * 16)} ${n(y + s * dy * 16)}L${n(x + s * dx * 9 - dy * 4)} ${n(y + s * dy * 9 + dx * 4)}L${n(x + s * dx * 9 + dy * 4)} ${n(y + s * dy * 9 - dx * 4)}z`).join('')} />
    </g>
  );
}

// ---------------------------------------------------------------- wymiary

function Lancuch({ rzut, co, punkt, w }: { rzut: Rzut; co: Rodzaj; punkt: (v: number) => Px; w: Px }) {
  const otwarty = useStrop((s) => s.wymiar);
  const przesla = przeslaLinii(rzut, co);
  const [a, c] = [punkt(przesla[0]!.od), punkt(przesla.at(-1)!.do)];
  const poziomo = Math.abs(c[0] - a[0]) > Math.abs(c[1] - a[1]);
  const kreska = (v: number) => { const [x, y] = punkt(v); return `M${n(x - 4)} ${n(y + 4)}L${n(x + 4)} ${n(y - 4)}`; };
  // Równe przęsła, które nie mieszczą liczby każde z osobna, mają jeden wspólny podpis.
  const dl = przesla.map((p) => { const [q, s] = [punkt(p.od), punkt(p.do)]; return Math.hypot(s[0] - q[0], s[1] - q[1]); });
  const szer = (p: { od: number; do: number }) => (poziomo ? szerokoscTekstu(liczba(p.do - p.od, 'polozenie'), PISMO) + 6 : PISMO + 2);
  const wszystkie = przesla.every((p, i) => szer(p) < dl[i]!);
  const rowne = przesla.every((p) => Math.abs(p.do - p.od - (przesla[0]!.do - przesla[0]!.od)) < 0.006);
  const wspolny = !wszystkie && rowne && przesla.length > 1;
  const podpis = (v: number, tekst: string) => {
    const [x, y] = punkt(v);
    const [tx, ty] = [x + w[0] * 9, y + w[1] * 9];
    return { x: n(tx), y: n(poziomo ? ty + 3 : ty + 4), textAnchor: poziomo ? 'middle' : 'end', children: tekst } as const;
  };
  return (
    <g className={css.wymiary}>
      <path d={`M${n(a[0])} ${n(a[1])}L${n(c[0])} ${n(c[1])}${[przesla[0]!.od, ...przesla.map((p) => p.do)].map(kreska).join('')}`} />
      {wspolny ? <text className={css.wymiar} {...podpis((przesla[0]!.od + przesla.at(-1)!.do) / 2, `${przesla.length} × ${liczba(przesla[0]!.do - przesla[0]!.od, 'polozenie')}`)} />
        : przesla.map((p, nr) => (szer(p) >= dl[nr]! || (otwarty?.linie === co && otwarty.nr === nr) ? null
          : <text key={nr} className={css.wymiar} data-wymiar={JSON.stringify({ linie: co, nr })} {...podpis((p.od + p.do) / 2, liczba(p.do - p.od, 'polozenie'))} />))}
    </g>
  );
}

/** Pole z wymiarem stoi tam, gdzie stała liczba. Wpisany wymiar przesuwa linię na końcu przęsła. */
export function PoleWymiaru({ rzut }: { rzut: Rzut }) {
  const wymiar = useStrop((s) => s.wymiar);
  const pole = useRef<HTMLInputElement>(null);
  useEffect(() => { pole.current?.focus({ preventScroll: true }); pole.current?.select(); }, [wymiar]);
  const p = wymiar && przeslaLinii(rzut, wymiar.linie)[wymiar.nr];
  if (!wymiar || !p) return null;
  const zatwierdz = () => {
    const v = Number(pole.current!.value.trim().replace(',', '.'));
    ustaw({ wymiar: null });
    if (!Number.isFinite(v) || v <= 0 || Math.abs(v - (p.do - p.od)) < 5e-3) return;
    zmienRzut((q) => ustawPrzeslo(q, wymiar.linie, wymiar.nr, v));
    zakonczGestTeczki();
  };
  return (
    <div className={css.wpis} style={{ left: wymiar.x, top: wymiar.y }}>
      <input
        ref={pole} aria-label="Przęsło, m" inputMode="decimal" autoComplete="off" defaultValue={liczba(p.do - p.od, 'polozenie')} onBlur={() => { if (useStrop.getState().wymiar === wymiar) zatwierdz(); }}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') zatwierdz(); else if (e.key === 'Escape') ustaw({ wymiar: null }); }}
      />
      <span>m</span>
    </div>
  );
}
