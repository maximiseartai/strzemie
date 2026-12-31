import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { PunktRzutu } from '@strzemie/silnik';
import { dana } from '../przemieszczenia/liczby.ts';
import css from './nacisk.module.css';
import { wymagane } from '@strzemie/silnik/krotki';

const KROK_M = 0.05;

const MAGNES_PX = 6;

const naSiatce = (v: number): number => Math.round(v / KROK_M) * KROK_M;

const zaokraglone = (v: number): number => Math.round(v * 1000) / 1000 || 0;

const obciete = (v: number, najdalej: number): number => zaokraglone(Math.min(Math.max(v, -najdalej), najdalej));

interface PropsUchwytu {
  nazwa: string;
  px: readonly [number, number];
  gdzie: PunktRzutu;
  najdalej: PunktRzutu;
  skala: number;
  wPoprzek?: boolean;
  onZmiana: (gdzie: PunktRzutu) => void;
}

export function Uchwyt({ nazwa, px: [x, y], gdzie, najdalej, skala, wPoprzek = false, onZmiana }: PropsUchwytu) {
  const [chwyt, chwyc] = useState<{ x: number; y: number; gdzie: PunktRzutu } | null>(null);
  const ustaw = (L: number, B: number) => onZmiana({ L: obciete(L, najdalej.L), B: wPoprzek ? obciete(B, najdalej.B) : gdzie.B });

  const prowadz = (e: PointerEvent<SVGGElement>) => {
    if (!chwyt) return;

    const przyciagnij = (v: number): number => (Math.abs(naSiatce(v) - v) * skala < MAGNES_PX ? naSiatce(v) : v);
    ustaw(przyciagnij(chwyt.gdzie.L + (e.clientX - chwyt.x) / skala), przyciagnij(chwyt.gdzie.B - (e.clientY - chwyt.y) / skala));
  };

  const klawisz = (e: KeyboardEvent) => {
    const krok = e.shiftKey ? 10 * KROK_M : KROK_M;
    const ruch = { ArrowRight: [krok, 0], ArrowLeft: [-krok, 0], ArrowUp: wPoprzek ? [0, krok] : [krok, 0], ArrowDown: wPoprzek ? [0, -krok] : [-krok, 0] }[e.key];

    if (!ruch) return;

    e.preventDefault();
    ustaw(gdzie.L + wymagane(ruch[0], 'ruch'), gdzie.B + wymagane(ruch[1], 'ruch'));
  };

  const odSrodka = `${dana(gdzie.L, 'm')} od środka${wPoprzek ? `, w poprzek ${dana(gdzie.B, 'm')}` : ''}`;

  return (
    <g
      role="slider"
      tabIndex={0}
      aria-label={nazwa}
      aria-valuemin={-najdalej.L}
      aria-valuemax={najdalej.L}
      aria-valuenow={gdzie.L}
      aria-valuetext={odSrodka}
      className={css.chwytany}
      data-trzymany={chwyt !== null || undefined}
      onKeyDown={klawisz}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;

        e.currentTarget.setPointerCapture(e.pointerId);
        chwyc({ x: e.clientX, y: e.clientY, gdzie });
      }}
      onPointerMove={prowadz}
      onPointerUp={() => chwyc(null)}
      onPointerCancel={() => chwyc(null)}
    >
      <circle className={css.poleChwytu} cx={x} cy={y} r={22} />
      <circle className={css.uchwyt} cx={x} cy={y} r={7} />
    </g>
  );
}
