import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Policzony } from '@strzemie/uklady';
import { dana } from './liczby.ts';
import { lamana, najblizszyPunkt, pretNaEkranie, punktPreta, type Rzut } from './rysunek/index.ts';
import css from './przemieszczenia.module.css';
import { wymagane } from '@strzemie/silnik/krotki';
import { ramkaRysunku } from '../ui/ramka-rysunku.ts';

const MAGNES_PX = 11;

const KROK_M = 0.05;

export interface MiejsceNaPrecie {
  pret: string;
  x: number;
}

interface PropsPrzesuwki {
  nazwa: string;
  miejsce: MiejsceNaPrecie;
  prety?: readonly string[];
  onZmiana: (miejsce: MiejsceNaPrecie) => void;
  wynik: Policzony;
  rzut: Rzut;
  odstepPx?: number;
}

export function Przesuwka({ nazwa, miejsce, prety, onZmiana, wynik, rzut, odstepPx = 62 }: PropsPrzesuwki) {
  const [trzymany, ustawTrzymany] = useState(false);
  const { model } = wynik;
  const tor = (prety ?? model.prety.map((p) => p.dane.id)).map((id) => wymagane(model.prety[wymagane(model.numerPreta.get(id), 'numer pręta')], 'pręt'));
  const calosc = tor.reduce((suma, p) => suma + p.L, 0);
  const przed = tor.slice(0, Math.max(tor.findIndex((p) => p.dane.id === miejsce.pret), 0)).reduce((suma, p) => suma + p.L, 0);
  const droga = Math.round((przed + miejsce.x) * 1000) / 1000;
  const pret = pretNaEkranie(model.uklad, wymagane(model.numerPreta.get(miejsce.pret), 'numer pręta'), rzut);
  const [x, y] = punktPreta(pret, miejsce.x);
  const [ox, oy] = [pret.dol[0] * odstepPx, pret.dol[1] * odstepPx];
  const [cx, cy] = [x + ox, y + oy];
  const [ux, uy] = pret.wzdluz;
  const strzalka = (s: 1 | -1) => lamana([[cx + ux * s * 7 - uy * 4, cy + uy * s * 7 + ux * 4], [cx + ux * s * 12, cy + uy * s * 12], [cx + ux * s * 7 + uy * 4, cy + uy * s * 7 - ux * 4]]);

  const ustawNaDrodze = (nowa: number) => {
    let zostalo = Math.min(Math.max(nowa, 0), calosc);

    for (const p of tor) {
      if (zostalo <= p.L + 1e-9) {
        onZmiana({ pret: p.dane.id, x: Math.min(Math.round(zostalo * 1000) / 1000, p.L) });

        return;
      }

      zostalo -= p.L;
    }
  };

  const prowadz = (e: PointerEvent<SVGGElement>) => {
    if (!trzymany) return;

    const r = ramkaRysunku(e);
    const q = najblizszyPunkt({ ...model.uklad, prety: tor.map((p) => p.dane) }, rzut, [e.clientX - r.left - ox, e.clientY - r.top - oy]);
    const p = wymagane(tor[q.pret], 'tor');
    const naSiatce = Math.round(q.x / KROK_M) * KROK_M;
    onZmiana({ pret: p.dane.id, x: q.x * rzut.skala < MAGNES_PX ? 0 : (p.L - q.x) * rzut.skala < MAGNES_PX ? p.L : Math.round(naSiatce * 1000) / 1000 });
  };

  const klawisz = (e: KeyboardEvent) => {
    const krok = e.shiftKey ? 0.5 : 0.1;
    const nowa = { ArrowRight: droga + krok, ArrowUp: droga + krok, ArrowLeft: droga - krok, ArrowDown: droga - krok, Home: 0, End: calosc }[e.key];

    if (nowa === undefined) return;

    e.preventDefault();
    ustawNaDrodze(nowa);
  };

  return (
    <g
      role="slider"
      tabIndex={0}
      aria-label={nazwa}
      aria-valuemin={0}
      aria-valuemax={calosc}
      aria-valuenow={droga}
      aria-valuetext={`${dana(droga)} m wzdłuż prętów`}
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
      <path className={css.nitka} d={lamana([[x + (ox / odstepPx) * 4, y + (oy / odstepPx) * 4], [cx - (ox / odstepPx) * 9, cy - (oy / odstepPx) * 9]])} />
      <circle className={css.poleChwytu} cx={cx} cy={cy} r={20} />
      <circle className={css.kolkoWiezi} cx={cx} cy={cy} r={4} />
      <path className={css.strzalkiRuchu} d={`${strzalka(1)}${strzalka(-1)}`} />
    </g>
  );
}
