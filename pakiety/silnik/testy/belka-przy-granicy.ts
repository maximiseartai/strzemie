import { projektStartowy, type Projekt } from '../src/index.ts';
import { liniowe, losowe } from './pomoc.ts';

interface Belka {
  readonly przesla: readonly number[];
  readonly b: number;
  readonly h: number;
  readonly srednica: number;
  readonly stale: number;
  readonly zmienne: number;
  readonly stezona: boolean;
}

export function belkaCiagla({ przesla, b, h, srednica, stale, zmienne, stezona }: Belka): Projekt {
  const p = projektStartowy();
  const L = przesla.reduce((s, l) => s + l, 0);
  const osie = [0, ...przesla.map((_, i) => przesla.slice(0, i + 1).reduce((s, l) => s + l, 0))];

  return {
    ...p,
    belka: { ...p.belka, dlugosc: L, stezonaZBoku: stezona, podpory: osie.flatMap((x, i) => p.belka.podpory.slice(i === 0 ? 0 : 1, i === 0 ? 1 : 2).map((q) => ({ ...q, id: `P${i}`, x }))) },
    przekroj: { ksztalt: 'prostokat', b, h },
    obciazenia: [liniowe('g', 'G', stale, 0, L), ...(zmienne > 0 ? [liniowe('q', 'A', zmienne, 0, L)] : [])],
    zbrojenie: { ...p.zbrojenie, prety: p.zbrojenie.prety.map((g) => ({ ...g, liczba: b < 200 ? 2 : 3, srednica, doX: L })), strzemiona: p.zbrojenie.strzemiona.slice(0, 1).map((s) => ({ ...s, odX: 0, doX: L, rozstaw: 100 })) },
  };
}

export function belkaPrzyGranicy(ziarno: number): Projekt {
  const r = losowe(ziarno);

  return belkaCiagla({
    przesla: [r.miedzy(1, 3), r.miedzy(2.5, 6)], b: 10 * Math.round(r.miedzy(20, 35)), h: 10 * Math.round(r.miedzy(30, 70)), srednica: 20, stale: r.miedzy(4, 30), zmienne: r.miedzy(2, 30), stezona: r.los() < 0.5,
  });
}
