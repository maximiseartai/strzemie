import { zbudujModel, type Model } from '../model.ts';
import { przegubNadPodpora, type Podpora, type PrzegubBelki } from '../podpory.ts';
import type { Projekt } from '../schemat.ts';
import { nosnosciOsobno, type NosnosciOsobno, type NosnoscZginania } from './osobno.ts';

export interface FazaBelki {
  projekt: Projekt;
  model: Model;
  osobno: NosnosciOsobno;
  pekaNad: Podpora | null;
}

export type WynikFaz = { ok: true; fazy: [FazaBelki, ...FazaBelki[]] } | { ok: false; powod: string };

const OBROT: PrzegubBelki['zwalnia'] = { pion: false, wzdluz: false, obrot: true };

const NAJWIECEJ_PRZEGUBOW = 8;

const TUZ_PRZY = 1e-3;

const lezyNad = ({ x, szerokosc }: Podpora, miejsce: number): boolean => Math.abs(x - miejsce) <= szerokosc / 2000 + TUZ_PRZY;

function peknietaPodpora({ belka: { podpory, dlugosc, przeguby = [] } }: Projekt, { strona, x }: NosnoscZginania): Podpora | null {
  if (strona === 'dol' || przeguby.length >= NAJWIECEJ_PRZEGUBOW) return null;

  const wsrodku = podpory.filter((p) => podpory.some((q) => q.x < p.x) && podpory.some((q) => q.x > p.x) && p.x > 0 && p.x < dlugosc);

  return wsrodku.find((p) => lezyNad(p, x) && przegubNadPodpora({ zwalnia: OBROT }, p) && !przeguby.some((g) => lezyNad(p, g.x))) ?? null;
}

const rozcieta = ({ belka, ...reszta }: Projekt, { id, x }: Podpora): Projekt => ({
  ...reszta, belka: { ...belka, przeguby: [...(belka.przeguby ?? []), { id: `rysa-${id}`, x, zwalnia: OBROT }] },
});

export function fazyBelki(projekt: Projekt): WynikFaz {
  const model = zbudujModel(projekt);
  const wynik = nosnosciOsobno(model);

  if (!wynik.ok) return wynik;

  const pekaNad = peknietaPodpora(projekt, wynik.osobno.zginanie);
  const faza: FazaBelki = { projekt, model, osobno: wynik.osobno, pekaNad };
  const dalej = pekaNad && fazyBelki(rozcieta(projekt, pekaNad));

  return { ok: true, fazy: dalej?.ok ? [faza, ...dalej.fazy] : [{ ...faza, pekaNad: null }] };
}

export function mnoznikZawalenia(fazy: readonly FazaBelki[]): number {
  let nosi = 0;

  for (const { osobno: { zginanie, scinanie } } of fazy) {
    nosi = Math.max(nosi, Math.min(zginanie.mnoznik, scinanie.mnoznik));

    if (scinanie.mnoznik < zginanie.mnoznik) break;
  }

  return nosi;
}
