/** Szkic wypadkowego przemieszczenia: składowe, strzałka w tę stronę, w którą punkt naprawdę poszedł, i kąt do poziomu. */
import { tex4, texNazwy } from '@strzemie/metody';
import { grot } from '../schemat/ksztalty.ts';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { W4, zJednostka } from './liczby.ts';
import css from './przemieszczenia.module.css';
import { doCyfr } from '@strzemie/silnik/zapis';

export interface Kierunkowa { dlugosc: number; kat: number; strona: string }

/** @param u, v m, w prawo i w dół. null = ruch jest tylko poziomy albo tylko pionowy, więc wypadkowa niczego nie dodaje */
export function wypadkowa(u: number, v: number): Kierunkowa | null {
  const dlugosc = Math.hypot(u, v);
  if (Math.min(Math.abs(u), Math.abs(v)) < 1e-4 * dlugosc || dlugosc < 1e-9) return null;
  return { dlugosc, kat: (Math.atan2(Math.abs(v), Math.abs(u)) * 180) / Math.PI, strona: `w ${u > 0 ? 'prawo' : 'lewo'} i ${v > 0 ? 'w dół' : 'w górę'}` };
}
export const stopnie = (kat: number): string => `${W4(doCyfr(kat, 3))}°`;

const [SZER, WYS] = [220, 170];

export function Wypadkowa({ u, v, wezel }: { u: number; v: number; wezel: string }) {
  const w = wypadkowa(u, v);
  if (!w) return null;
  // Krótsza składowa ma co najmniej tyle, żeby było ją widać. Kąt i tak jest podany liczbą.
  const skala = Math.min(110 / Math.abs(u), 90 / Math.abs(v));
  const [dx, dy] = [Math.sign(u) * Math.max(Math.abs(u) * skala, 26), Math.sign(v) * Math.max(Math.abs(v) * skala, 26)];
  const [x0, y0] = [(SZER - dx) / 2, (WYS - dy) / 2];
  const [x1, y1] = [x0 + dx, y0 + dy];
  const d = Math.hypot(dx, dy);
  const [ux, uy] = [dx / d, dy / d];
  const promien = Math.min(30, 0.45 * d);
  const n = `{${texNazwy(wezel)}}`;
  // Łuk idzie od poziomu do strzałki, a jego liczba stoi w środku kąta.
  const [sx, polowa] = [Math.sign(dx), Math.atan2(uy, Math.abs(ux)) / 2];
  // W ostrym kącie litera mieści się dopiero dalej od wierzchołka.
  const doLitery = Math.min(promien + 8 + 3 / Math.abs(Math.sin(polowa)), 58);
  return (
    <figure className={css.wypadkowa}>
      <svg width={SZER} height={WYS} role="img" aria-label={`Punkt ${wezel} przesuwa się o ${zJednostka(1000 * w.dlugosc, 'mm')} ${w.strona}, ${stopnie(w.kat)} od poziomu`}>
        <path className={css.skladowa} d={`M${x0} ${y0}H${x1}V${y1}`} />
        <path className={css.lukKata} d={`M${x0 + sx * promien} ${y0}A${promien} ${promien} 0 0 ${dx * dy > 0 ? 1 : 0} ${x0 + ux * promien} ${y0 + uy * promien}`} />
        <path className={css.strzalkaWypadkowa} d={`M${x0} ${y0}L${x1 - ux * 9} ${y1 - uy * 9}`} /><path className={css.grotWypadkowej} d={grot(x1, y1, dx, dy, 13)} />
        <circle className={css.poczatekWypadkowej} cx={x0} cy={y0} r={4} />
        <text className={css.kat} x={(x0 + x1) / 2} y={y0 - Math.sign(dy) * 10 + 4} textAnchor="middle">u</text>
        <text className={css.kat} x={x1 + sx * 10} y={(y0 + y1) / 2 + 4} textAnchor="middle">v</text>
        <text className={css.literaKata} x={x0 + sx * doLitery * Math.cos(polowa)} y={y0 + doLitery * Math.sin(polowa) + 3} textAnchor="middle">α</text>
      </svg>
      <figcaption>
        <Wzor tex={`\\delta_${n} = \\sqrt{u_${n}^2 + v_${n}^2} = \\sqrt{${tex4(1000 * Math.abs(u))}^2 + ${tex4(1000 * Math.abs(v))}^2} = ${tex4(1000 * w.dlugosc)}\\;\\text{mm}`} />
        <Wzor tex={`\\tan\\alpha = \\frac{|v_${n}|}{|u_${n}|} = \\frac{${tex4(1000 * Math.abs(v))}}{${tex4(1000 * Math.abs(u))}} \\;\\Rightarrow\\; \\alpha = ${stopnie(w.kat).replace(',', '{,}').replace('°', '^\\circ')}`} />
        <p>Punkt idzie {w.strona}, pod kątem {stopnie(w.kat)} do poziomu.</p>
      </figcaption>
    </figure>
  );
}
