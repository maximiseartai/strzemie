/** Belka żelbetowa w rachunku nośności granicznej: rolę W_pl·f_y gra moment, przy którym kończy się krzywa moment-krzywizna. */
import { krzywaMK, nosnoscProby, zbudujModel, type Projekt } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';
import type { NosnoscPreta } from './nosnosc.ts';

/** „Z zapasem normy”, czyli tak jak na zajęciach: jedna wytrzymałość obliczeniowa, bez średnich. */
const MATERIALY = 'obliczeniowe';

/** Nośność każdego pręta układu, który powstał z tej belki. Zmienia się tam, gdzie kończą się pręty zbrojenia. */
export function nosnosciZelbetu(projekt: Projekt, uklad: Uklad): NosnoscPreta[] {
  const model = zbudujModel(projekt);
  const sekcje = model.sekcje.map((s) => ({ od: s.odX, do: s.doX, dol: krzywaMK(model, s, 'dol', MATERIALY).Mu, gora: krzywaMK(model, s, 'gora', MATERIALY).Mu }));
  return uklad.prety.map((p) => {
    const x0 = uklad.wezly.find((w) => w.id === p.od)!.x;
    return {
      w: (x) => { const s = sekcje.find((q) => x0 + x <= q.do + 1e-12) ?? sekcje.at(-1)!; return { dol: s.dol, gora: s.gora }; },
      zmiany: sekcje.slice(1).map((s) => s.od - x0),
    };
  });
}

export type WynikProbyBelki = { ok: true; mnoznik: number; zgina: boolean } | { ok: false; powod: string };

/** Ta sama belka w Próbie, bez ciężaru własnego, bo zadanie go nie ma. @returns ile razy urosło obciążenie i czy decydowało zginanie */
export function probaBezCiezaru(projekt: Projekt): WynikProbyBelki {
  const w = nosnoscProby(zbudujModel({ ...projekt, ciezarWlasny: false }), { materialy: MATERIALY });
  return w.ok ? { ok: true, mnoznik: w.mnoznik, zgina: ['zmiazdzenie', 'zerwaniePreta', 'uplastycznienie', 'uplastycznienieGora'].includes(w.postac) } : w;
}
