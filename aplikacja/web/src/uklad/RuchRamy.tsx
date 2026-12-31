import { useEffect, useMemo, useRef } from 'react';
import { zKropka } from '@strzemie/silnik/zapis';
import type { Uklad } from '@strzemie/uklady';
import { useKamera } from '../kamera/ekran.ts';
import { rzut, type Kamera, type Px } from '../kamera/rzut.ts';
import { useKolysanie } from '../stan/kolysanie.ts';
import { useRozmiar } from '../ui/rozmiar.ts';
import { konce, miedzy } from '@strzemie/edycja/uklad';
import { nazwyWezlow } from './nazwy.ts';
import { wymiar } from '@strzemie/edycja/podpory';
import { kadruj, rozmiesc } from './rozmieszczenie.ts';
import css from './ruch.module.css';
import cssRysunku from './rysunek.module.css';
import cssWykresow from './wykresy.module.css';

export const CZESCI_RUCHU = 24;

const WYCHYLENIE = 0.08;

const MIEJSCE_NA_RUCH_PX = 48;

const KOLYSAN_NA_SEKUNDE = 0.45;

const lamana = (punkty: readonly Px[]): string => punkty.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${zKropka(x)} ${zKropka(y)}`).join('');

export interface KsztaltPreta {
  t: readonly number[];
  d: ArrayLike<number>;
}

export interface PrzegubNaRysunku {
  nr: number;
  t: number;
}

const ROWNO = Array.from({ length: CZESCI_RUCHU + 1 }, (_, i) => i / CZESCI_RUCHU);

export const rownomiernie = (d: ArrayLike<number>): KsztaltPreta => ({ t: ROWNO, d });

const PROMIEN_PRZEGUBU_PX = 5;

const OD_KONCA = 0.03;

export function kolkaPrzegubow(u: Uklad, k: Kamera, ksztalt: readonly KsztaltPreta[], przeguby: readonly PrzegubNaRysunku[], metrow: number): string {
  const E = rzut(k);
  const r = PROMIEN_PRZEGUBU_PX;

  return przeguby.map(({ nr, t: gdzie }) => {
    const p = u.prety[nr]!;
    const [a, b] = konce(u, p);
    const { t, d } = ksztalt[nr]!;
    const przy = Math.min(Math.max(gdzie, OD_KONCA), 1 - OD_KONCA);
    const i = Math.max(0, t.findLastIndex((v, j) => j < t.length - 1 && v <= przy));
    const czesc = (przy - t[i]!) / (t[i + 1]! - t[i]!);
    const ruch = (os: number): number => metrow * (d[3 * i + os]! + (d[3 * (i + 1) + os]! - d[3 * i + os]!) * czesc);
    const { x, y, z } = miedzy(a, b, przy);
    const [ex, ey] = E({ x: x + ruch(0), y: y + ruch(1), z: z + ruch(2) });

    return `M${zKropka(ex - r)} ${zKropka(ey)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  }).join('');
}

export function sciezkaRuchu(u: Uklad, k: Kamera, ksztalt: readonly KsztaltPreta[], metrow: number): string {
  const E = rzut(k);

  return u.prety.map((p, nr) => {
    const [a, b] = konce(u, p);
    const { t, d } = ksztalt[nr]!;

    return lamana(t.map((gdzie, i) => {
      const { x, y, z } = miedzy(a, b, gdzie);

      return E({ x: x + metrow * d[3 * i]!, y: y + metrow * d[3 * i + 1]!, z: z + metrow * d[3 * i + 2]! });
    }));
  }).join('');
}

interface PropsRuchu {
  u: Uklad;
  ksztalt: readonly KsztaltPreta[];
  opis: string;
  wObieStrony: boolean;
  przeguby?: readonly PrzegubNaRysunku[];
}

const BEZ_PRZEGUBOW: readonly PrzegubNaRysunku[] = [];

function Ruch({ u, k, ksztalt, wObieStrony, przeguby = BEZ_PRZEGUBOW }: Omit<PropsRuchu, 'opis'> & { k: Kamera }) {
  const gra = useKolysanie((s) => s.gra);
  const linia = useRef<SVGPathElement>(null);
  const druga = useRef<SVGPathElement>(null);
  const kolka = useRef<SVGPathElement>(null);
  const faza = useRef(0);

  useEffect(() => {
    const najdalej = WYCHYLENIE * wymiar(u);

    const rysuj = (ile: number, naDrugiej: number | null) => {
      linia.current?.setAttribute('d', sciezkaRuchu(u, k, ksztalt, ile * najdalej));
      kolka.current?.setAttribute('d', kolkaPrzegubow(u, k, ksztalt, przeguby, ile * najdalej));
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
  }, [u, k, ksztalt, gra, wObieStrony, przeguby]);

  return (
    <g pointerEvents="none">
      <path ref={druga} className={css.drugi} />
      <path ref={linia} className={css.ruch} data-ruch="" />
      <path ref={kolka} className={css.przegub} data-przeguby="" />
    </g>
  );
}

export function RysunekRuchu({ u, ksztalt, opis, wObieStrony, przeguby }: PropsRuchu) {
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
          <Ruch u={u} k={k} ksztalt={ksztalt} wObieStrony={wObieStrony} {...(przeguby && { przeguby })} />
          {nazwy.map(({ wezel, x, y }) => <text key={wezel} className={cssRysunku.litera} data-nazwa={wezel} x={x} y={y}>{wezel}</text>)}
        </svg>
      ) : null}
    </div>
  );
}
