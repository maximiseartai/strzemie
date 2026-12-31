/** Ugięcie na tej samej osi co droga obciążenia. Linia opada tak jak belka. */
import { useLayoutEffect, useRef } from 'react';
import { useCiagniecie } from '../gest/useCiagniecie.ts';
import { zapis, zJednostka } from '../format.ts';
import type { Pokaz } from '../stan/pokaz.ts';
import { ladnyZakres, podzialki } from '../wykresy/skala.ts';
import { gest } from '../ui/gest.ts';
import { naOsi } from './Droga.tsx';
import type { Prowadzenie } from './prowadzenie.ts';
import { przyMnozniku, type Przystanek } from './zdarzenia.ts';
import css from './ugiecie.module.css';
import { zKropka } from '@strzemie/silnik/zapis';
import { kolejnePary } from '@strzemie/silnik/krotki';

interface Props {
  pokaz: Pokaz;
  przystanki: readonly Przystanek[];
  prowadzenie: Prowadzenie;
  szerokosc: number;
  wysokosc: number;
}

const GORA = 4;
const DOL = 8;

export function Ugiecie({ pokaz, przystanki, prowadzenie, szerokosc, wysokosc }: Props) {
  const { proba } = pokaz;
  const { kroki } = proba;
  const px = naOsi(szerokosc, prowadzenie.koniecOsi);
  const najwieksze = Math.max(...kroki.map((k) => k.ugiecieMax));
  const zakres = ladnyZakres(0, najwieksze, 2);
  const py = (v: number) => GORA + (v / zakres.max) * (wysokosc - GORA - DOL);
  const kropka = useRef<SVGGElement>(null);
  const liczba = useRef<SVGTextElement>(null);
  useLayoutEffect(() => {
    const ustaw = () => {
      const ugiecie = przyMnozniku(proba, pokaz.mnoznik, (k) => k.ugiecieMax);
      const x = px(pokaz.mnoznik);
      kropka.current?.setAttribute('transform', `translate(${zKropka(x)} ${zKropka(py(ugiecie))})`);
      if (!liczba.current) return;
      liczba.current.textContent = zJednostka(ugiecie, 'ugiecie');
      const zLewej = x > 0.5 * szerokosc;
      liczba.current.setAttribute('x', zLewej ? '-12' : '12');
      liczba.current.setAttribute('text-anchor', zLewej ? 'end' : 'start');
    };
    ustaw();
    return pokaz.sluchaj(ustaw);
  });

  /** Najbliższe miejsce na krzywej, liczone na ekranie, bo tam jest palec. */
  const prowadz = (e: { readonly clientX: number; readonly clientY: number; readonly currentTarget: SVGSVGElement }) => {
    const r = e.currentTarget.getBoundingClientRect();
    const [mx, my] = [e.clientX - r.left, e.clientY - r.top];
    let [naj, mnoznik] = [Infinity, 0];

    for (const [a, b] of kolejnePary(kroki)) {
      const [ax, ay, bx, by] = [px(a.mnoznik), py(a.ugiecieMax), px(b.mnoznik), py(b.ugiecieMax)];
      const dl = (bx - ax) ** 2 + (by - ay) ** 2;
      const u = dl > 0 ? Math.min(Math.max(((mx - ax) * (bx - ax) + (my - ay) * (by - ay)) / dl, 0), 1) : 0;
      const d = Math.hypot(mx - ax - u * (bx - ax), my - ay - u * (by - ay));
      if (d < naj) [naj, mnoznik] = [d, a.mnoznik + (b.mnoznik - a.mnoznik) * u];
    }

    prowadzenie.prowadz(mnoznik);
  };

  const { onPointerDown } = useCiagniecie<SVGSVGElement>({
    zacznij: (e) => {
      const { t } = pokaz;
      prowadzenie.chwyc();
      prowadz(e);

      return () => pokaz.ustaw(t);
    },
    rusz: prowadz,
    pusc: () => prowadzenie.pusc(),
  });

  return (
    <svg
      ref={gest} className={css.ugiecie} width={szerokosc} height={wysokosc} role="img" aria-label="Ugięcie belki przy każdym obciążeniu"
      onPointerDown={onPointerDown}
    >
      {podzialki(zakres).map((v) => (
        <g key={v}>
          <line className={v === 0 ? css.zero : css.siatka} x1={px(0)} x2={szerokosc - px(0)} y1={py(v)} y2={py(v)} />
          {v === 0 ? null : <text x={px(0)} y={py(v) - 5}>{`Ugięcie ${zapis(v, v % 1 ? 1 : 0)}\u202fmm`}</text>}
        </g>
      ))}
      {przystanki.map((p) => <line key={p.nazwa} className={css.siatka} x1={px(p.mnoznik)} x2={px(p.mnoznik)} y1={0} y2={py(p.ugiecie)} />)}
      <line className={css.wpisane} x1={px(1)} x2={px(1)} y1={0} y2={wysokosc} />
      <polyline className={css.linia} points={kroki.map((k) => `${zKropka(px(k.mnoznik))},${zKropka(py(k.ugiecieMax))}`).join(' ')} />
      {przystanki.map((p) => <circle key={p.nazwa} className={css.przystanek} cx={px(p.mnoznik)} cy={py(p.ugiecie)} r={4} />)}
      <g ref={kropka} className={css.kropka}>
        <circle r={7} />
        <text ref={liczba} y={16} />
      </g>
    </svg>
  );
}
