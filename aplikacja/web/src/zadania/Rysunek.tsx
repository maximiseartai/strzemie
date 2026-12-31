/** Belka z podporami, obciążeniami i wymiarami. Ten sam rysunek układa wykładowca, widzi student i idzie na kartkę. */
import { useMemo, type ReactNode } from 'react';
import type { Projekt } from '@strzemie/silnik';
import type { Pole } from '@strzemie/zadania';
import schemat from '../przyklady/schemat.module.css';
import { stronaPodpory, znakPodpory, znakPrzegubu } from '../schemat/symbole.ts';
import { miary, ulozRysunek, type Rozmiar } from './uklad.ts';
import css from './rysunek.module.css';

interface Props {
  projekt: Projekt;
  szerokosc: number;
  rozmiar: Rozmiar;
  /** Wysokość przycisku, px. Potrzebna tylko na dużym rysunku. */
  cel?: number;
  opis: string;
  szerokoscPodpisu: (pole: Pole | null, nazwa: string) => number;
  podpis: (pole: Pole | null, nazwa: string) => ReactNode;
}

const n = (v: number): string => String(Math.round(v * 10) / 10);

export function Rysunek({ projekt, szerokosc, rozmiar, cel = 32, opis, szerokoscPodpisu, podpis }: Props) {
  const u = useMemo(() => ulozRysunek({ projekt, szerokosc, rozmiar, cel, szerokoscPodpisu }), [projekt, szerokosc, rozmiar, cel, szerokoscPodpisu]);
  const { belka: { dlugosc: L, podpory, przeguby = [] } } = projekt;
  const { yGora, yDol, doPx } = u;
  const { grot } = miary(rozmiar, cel);
  const skala = rozmiar === 'maly' ? 0.8 : 1;
  return (
    <div className={css.rysunek} data-rozmiar={rozmiar} style={{ width: szerokosc, height: u.wysokosc }}>
      <svg className={schemat.schemat} width={szerokosc} height={u.wysokosc} role="img" aria-label={opis}>
        {u.pasma.map(({ o, x1, x2, y, h1, h2, podpis: bez }) => (
          <g key={o.id}>
            <path className={schemat.pasmo} d={`M${n(x1)} ${n(y)}V${n(y - Math.abs(h1))}L${n(x2)} ${n(y - Math.abs(h2))}V${n(y)}Z`} />
            {o.rodzaj === 'liniowe' ? <path className={schemat.znaki} d={strzalkiPasma({ x1, x2, y, h1, h2 }, bez)} /> : null}
          </g>
        ))}
        <rect className={schemat.belka} x={doPx(0)} y={yGora} width={doPx(L) - doPx(0)} height={yDol - yGora} />
        {u.strzalki.map(({ o, x, od }, i) => {
          if (o.rodzaj === 'moment' || o.rodzaj === 'skrecajacy') return <path key={i} className={schemat.sila} d={petla({ x, y: (yGora + yDol) / 2 }, o.rodzaj === 'moment' ? 15 : 7, Math.sign(o.rodzaj === 'moment' ? o.M : o.T))} />;
          const wGore = o.rodzaj === 'sila' && o.P < 0;
          return <path key={i} className={schemat.sila} d={wGore ? strzalka({ x, od: yGora - 2, do: od }, grot) : strzalka({ x, od, do: yGora - 2 }, grot)} />;
        })}
        {podpory.map((p) => {
          const z = znakPodpory(p, { x: doPx(p.x), yGora, yDol, strona: stronaPodpory(p.x, L), skala });
          return <g key={p.id}><path className={schemat.znaki} d={z.podloze} /><path className={schemat.sciana} d={z.kreski + z.naBelce} /><path className={schemat.podpora} d={z.bryly} /></g>;
        })}
        {przeguby.map((g) => {
          const z = znakPrzegubu(g, { x: doPx(g.x), yGora, yDol, skala });
          return <g key={g.id}><path className={schemat.przerwa} d={z.przerwa} /><path className={schemat.znaki} d={z.krawedzie} /><path className={schemat.sciana} d={z.kreski} /><path className={schemat.podpora} d={z.bryly} /></g>;
        })}
        <path className={schemat.wymiar} d={u.wymiary.map((w) => `M${n(w.x1)} ${n(w.y)}H${n(w.x2)}M${n(w.x1 - 3)} ${n(w.y + 3)}l6 -6M${n(w.x2 - 3)} ${n(w.y + 3)}l6 -6`).join('')} />
        {rozmiar === 'maly' ? null : podpory.map((p) => (
          // Litera stoi obok znaku, bo pod nim biegnie linia wymiaru.
          <text key={p.id} className={schemat.litera} x={doPx(p.x) + (p.x >= L ? -17 : 17)} y={yDol + 17}>{p.id}</text>
        ))}
      </svg>
      {u.podpisy.map((p) => <span key={p.id} className={css.miejsce} style={{ left: p.x, top: p.y }}>{podpis(p.pole, p.nazwa)}</span>)}
    </div>
  );
}

type WysokosciPasma = Pick<ReturnType<typeof ulozRysunek>['pasma'][number], 'x1' | 'x2' | 'y' | 'h1' | 'h2'>;

function strzalkiPasma({ x1, x2, y, h1, h2 }: WysokosciPasma, [od, dokad]: readonly [number, number]): string {
  const ile = Math.max(Math.round((x2 - x1) / 24), 1);
  return Array.from({ length: ile + 1 }, (_, i) => {
    const [x, h] = [x1 + ((x2 - x1) * i) / ile, h1 + ((h2 - h1) * i) / ile];
    if (Math.abs(h) < 6 || (x > od && x < dokad)) return '';
    return h > 0 ? strzalka({ x, od: y - h, do: y }, 2.5) : strzalka({ x, od: y, do: y + h }, 2.5);
  }).join('');
}

/** Pionowa strzałka z grotem w `dokad`. */
function strzalka({ x, od, do: dokad }: { x: number; od: number; do: number }, grot: number): string {
  const k = Math.sign(od - dokad) * grot * 1.4;
  return `M${n(x)} ${n(od)}V${n(dokad)}M${n(x - grot)} ${n(dokad + k)}L${n(x)} ${n(dokad)}L${n(x + grot)} ${n(dokad + k)}`;
}

/** Trzy czwarte okręgu z grotem. Dodatni znak obraca zgodnie z ruchem wskazówek zegara. */
function petla({ x, y }: { x: number; y: number }, r: number, znak: number): string {
  const k = znak < 0 ? -1 : 1;
  return `M${n(x - k * r)} ${n(y)}A${r} ${r} 0 1 ${k > 0 ? 1 : 0} ${n(x)} ${n(y + r)}M${n(x + k * 4)} ${n(y + r - 4)}L${n(x)} ${n(y + r)}L${n(x + k * 4)} ${n(y + r + 4)}`;
}
