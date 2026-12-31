/**
 * Płyta zbrojona w jednym kierunku, liczona na pasmie szerokości 1 m.
 *
 * To projekt belki, w którym inaczej zapisuje się tylko przekrój i pręty: grubość zamiast kształtu i rozstaw zamiast liczby sztuk.
 * Reszta pól znaczy to samo co w `Projekt`. Obciążenia są na metr pasma, więc kN/m to tyle samo co kN/m² płyty, a siła skupiona to kN na metr
 * szerokości, na przykład ściana stojąca w poprzek pasma.
 */
import { wGranicach } from '../dane/granice.ts';
import { z } from 'zod';
import { zPodpora } from '../podpory.ts';
import { KLASY_TABLIC } from '../pozar/tablice.ts';
import { zProjekt } from '../schemat.ts';

export const METODY_PLYTY = ['sprezysta', 'plastyczna'] as const;
export type MetodaPlyty = (typeof METODY_PLYTY)[number];


export const zPretyPlyty = z.object({
  id: z.string().min(1).max(40),
  polozenie: z.enum(['dol', 'gora']),
  srednica: wGranicach('srednica'),
  /** W osiach, mm. */
  rozstaw: wGranicach('rozstawWPlycie'),
  odX: wGranicach('naBelce'),
  doX: wGranicach('naBelce'),
});

/** Najwięcej podpór pasma. Belka ma ich do 8, ale płyta idzie przez wszystkie żebra hali. */
export const NAJWIECEJ_PODPOR_PLYTY = 24;

const { belka, obciazenia, zbrojenie } = zProjekt.shape;

export const zPlyta = zProjekt.omit({ przekroj: true, pozar: true }).extend({
  rodzaj: z.literal('plyta'),
  odpornosc: z.literal(KLASY_TABLIC).optional(),
  metoda: z.enum(METODY_PLYTY).optional(),
  /** mm. */
  grubosc: wGranicach('grubosc'),
  belka: belka.omit({ podpory: true, obrot: true, stezonaZBoku: true }).extend({ podpory: z.array(zPodpora).min(1).max(NAJWIECEJ_PODPOR_PLYTY) }),
  zbrojenie: z.object({
    /** Otulina nominalna prętów głównych, mm. Leżą bliżej krawędzi niż rozdzielcze. */
    otulina: zbrojenie.shape.otulina,
    odchylkaOtuliny: zbrojenie.shape.odchylkaOtuliny,
    prety: z.array(zPretyPlyty).max(48),
    /** Pręty w poprzek głównych, na całej płycie. */
    rozdzielcze: zPretyPlyty.pick({ srednica: true, rozstaw: true }),
  }),
  obciazenia: obciazenia.refine((lista) => lista.every((o) => o.rodzaj !== 'pojazd' && o.rodzaj !== 'skrecajacy' && o.rodzaj !== 'skrecajace_liniowe'), {
    message: 'Płyta liczy pasmo 1 m, więc nie przyjmuje pojazdu ani skręcania.',
  }),
});

export type Plyta = z.infer<typeof zPlyta>;
export type PretyPlyty = z.infer<typeof zPretyPlyty>;
