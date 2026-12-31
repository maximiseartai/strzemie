/** Liczby i podpisy na stronie „Sprawdzenie”. */
import { zapis } from '../format.ts';
import type { BelkaZbadana, DaneSprawdzenia } from './typy.ts';
import { doCyfr } from '@strzemie/silnik/zapis';
import { wymagane } from '@strzemie/silnik/krotki';

/** Różnica ze znakiem. Mała ma dwa miejsca, bo 0,4% i 0,04% to inna jakość, a duża żadnego, bo tak dokładna nie jest. */
export function roznica(r: number, zeZnakiem = true): string {
  const p = Math.abs(r) * 100;
  const tekst = `${zapis(p, p < 1 ? 2 : p < 10 ? 1 : 0)}%`;
  if (!zeZnakiem || /^[0,]+%$/.test(tekst)) return tekst;
  return `${r > 0 ? '+' : '\u2212'}${tekst}`;
}

/** Badania rozrzucają się o kilkanaście procent, więc ułamek procenta nic tu nie znaczy. */
export const roznicaBadania = (r: number): string => (Math.abs(r) < 0.005 ? '0%' : `${r > 0 ? '+' : '\u2212'}${zapis(Math.abs(r) * 100, 0)}%`);

const miejsca = (v: number): number => (String(doCyfr(v, 4)).split('.')[1] ?? '').length;

/** Obie liczby z tyloma miejscami, ile potrzebuje dokładniejsza, najwyżej czterema cyframi, żeby dało się je porównać cyfra po cyfrze. */
export function para(zrodlo: number, program: number): [string, string] {
  const cztery = Math.max(0, 3 - Math.floor(Math.log10(Math.max(Math.abs(zrodlo), Math.abs(program)))));
  const ile = Math.min(Math.max(miejsca(zrodlo), miejsca(program)), cztery);
  return [zapis(zrodlo, ile), zapis(program, ile)];
}

export const zakres = (od: number, do_: number): string => `${roznicaBadania(od)}\u00a0do\u00a0${roznicaBadania(do_)}`;

/** „2%” albo „2 do 3%”. */
export function tolerancja([od, do_]: readonly [number, number]): string {
  const p = (v: number) => zapis(v * 100, miejsca(v * 100));
  return od === do_ ? `${p(od)}%` : `${p(od)} do ${p(do_)}%`;
}

/** Autor, rok i oznaczenie belki. Część zbiorów podaje tylko numer badania, wtedy podpisujemy autorów zbioru. */
export function podpis({ autor, rok, nazwa, seria, zbior }: BelkaZbadana, zbiory: DaneSprawdzenia['laboratoria']['zbiory']): string {
  const { autorzy, rok: rokZbioru } = wymagane(zbiory[zbior], 'zbiór');
  const kto = autor ? [autor, rok].filter((v) => v !== null).join(' ') : `${autorzy} ${rokZbioru}, ${seria.replace(' w kompilacji', '')}`;
  return nazwa ? `${kto}, ${nazwa}` : kto;
}

export const jednostka = ({ wielkosc }: BelkaZbadana): string => (wielkosc === 'V' ? 'kN' : 'kNm');
