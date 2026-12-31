import { useEffect, useMemo, useRef } from 'react';
import { zKropka } from '@strzemie/silnik/zapis';
import type { Uklad } from '@strzemie/uklady';
import { useKamera } from '../kamera/ekran.ts';
import { rzut, type Kamera, type Px } from '../kamera/rzut.ts';
import { useKolysanie } from '../stan/kolysanie.ts';
import { useRozmiar } from '../ui/rozmiar.ts';
import { konce, miedzy } from './model.ts';
import { nazwyWezlow } from './nazwy.ts';
import { wymiar } from './podpory.ts';
import { kadruj, rozmiesc } from './rozmieszczenie.ts';
import css from './ruch.module.css';
import cssRysunku from './rysunek.module.css';
import cssWykresow from './wykresy.module.css';

export const CZESCI_RUCHU = 24;

const WYCHYLENIE = 0.08;

const MIEJSCE_NA_RUCH_PX = 48;

const KOLYSAN_NA_SEKUNDE = 0.45;

const lamana = (punkty: readonly Px[]): string => punkty.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${zKropka(x)} ${zKropka(y)}`).join('');

export function sciezkaRuchu(u: Uklad, k: Kamera, ksztalt: readonly Float32Array[], metrow: number): string {
  const E = rzut(k);

  return u.prety.map((p, nr) => {
    const [a, b] = konce(u, p);
    const d = ksztalt[nr]!;

    return lamana(Array.from({ length: CZESCI_RUCHU + 1 }, (_, i) => {
      const { x, y, z } = miedzy(a, b, i / CZESCI_RUCHU);

      return E({ x: x + metrow * d[3 * i]!, y: y + metrow * d[3 * i + 1]!, z: z + metrow * d[3 * i + 2]! });
    }));
  }).join('');
}

interface PropsRuchu {
  u: Uklad;
  ksztalt: readonly Float32Array[];
  opis: string;
  wObieStrony: boolean;
}

function Ruch({ u, k, ksztalt, wObieStrony }: Omit<PropsRuchu, 'opis'> & { k: Kamera }) {
  const gra = useKolysanie((s) => s.gra);
  const linia = useRef<SVGPathElement>(null);
  const druga = useRef<SVGPathElement>(null);
  const faza = useRef(0);

  useEffect(() => {
    const najdalej = WYCHYLENIE * wymiar(u);

    const rysuj = (ile: number, naDrugiej: number | null) => {
      linia.current?.setAttribute('d', sciezkaRuchu(u, k, ksztalt, ile * najdalej));
      druga.current?.setAttribute('d', naDrugiej === null ? '' : sciezkaRuchu(u, k, ksztalt, naDrugiej * najdalej));
    };

    if (!gra) {
      rysuj(1, wObieStrony ? -1 : null);

      return;
    }

    let poprzednia = performance.now();
    let id = 0;

    const klatka = (teraz: number) => {
      faza.current += (2 * Math.PI * KOLYSAN_NA_SEKUNDE * Math.max(teraz - poprzednia, 0)) / 1000;
      poprzednia = teraz;
      const c = Math.cos(faza.current);
      rysuj(wObieStrony ? c : (1 - c) / 2, null);
      id = requestAnimationFrame(klatka);
    };

    id = requestAnimationFrame(klatka);

    return () => cancelAnimationFrame(id);
  }, [u, k, ksztalt, gra, wObieStrony]);

  return (
    <g pointerEvents="none">
      <path ref={druga} className={css.drugi} />
      <path ref={linia} className={css.ruch} data-ruch="" />
    </g>
  );
}

export function RysunekRuchu({ u, ksztalt, opis, wObieStrony }: PropsRuchu) {
  const [podlacz, { szer, wys }] = useRozmiar();
  const bez = useMemo((): Uklad => ({ ...u, obciazenia: [] }), [u]);
  const [az, el] = [useKamera((s) => s.az), useKamera((s) => s.el)];
  const k = useMemo(() => (szer > 0 ? kadruj(bez, { szer, wys }, { az, el }, { telefon: true, nalozone: MIEJSCE_NA_RUCH_PX, zWymiarami: false }) : null), [bez, szer, wys, az, el]);
  const r = k && rozmiesc(bez, k, true);
  const nazwy = k && r ? nazwyWezlow(bez, k, { ...r, podpisy: [] }, new Set(), []) : [];

  return (
    <div ref={podlacz} className={css.rysunek}>
      {k && r ? (
        <svg width={szer} height={wys} role="img" aria-label={opis} className={cssRysunku.nakladka}>
          <path className={css.cien} d={u.prety.map((p) => lamana([r.wezly.get(p.od)!, r.wezly.get(p.do)!])).join('')} />
          {r.podpory.map((p) => <g key={p.wezel} className={cssWykresow.podpora} transform={p.transform}><path className={cssWykresow.podloze} d={p.znak.podloze} /><path d={p.znak.kreski + p.znak.naBelce} /></g>)}
          <Ruch u={u} k={k} ksztalt={ksztalt} wObieStrony={wObieStrony} />
          {nazwy.map(({ wezel, x, y }) => <text key={wezel} className={cssRysunku.litera} data-nazwa={wezel} x={x} y={y}>{wezel}</text>)}
        </svg>
      ) : null}
    </div>
  );
}
