import { useEffect, useState } from 'react';
import { skrotPretaStalowego, stalowe } from '@strzemie/edycja/belka-stalowa';
import { daSieOtworzyc } from '@strzemie/edycja/rygiel';
import { nazwaPoRoli, nazwaPreta, nazwaRygla, pret } from '@strzemie/edycja/uklad';
import { zapasBelki } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import type { ElementUkladu, Uklad } from '@strzemie/uklady';
import { odpowiedz, oPrecie } from '../powloka/werdykt.ts';
import { wynikSlupa } from '../slup/wynik.ts';
import { odpowiedzZeSkrotu } from '../stal/slowa.ts';
import { useUklad } from '../stan/uklad.ts';
import { otwartyPret } from './otwarty-pret.ts';
import { useCzekaNaPoprawki } from './poprawki.ts';
import { useStalWTle, type PostepStali } from './stal-w-tle.ts';

export interface OcenaRygla {
  pret: string;
  wytrzyma: boolean;
  zdanie: string;
}

type DoOceny = Exclude<ElementUkladu, { rodzaj: 'stopa' }>;

const doOceny = (u: Uklad): DoOceny[] => [...(u.elementy ?? []).flatMap((e) => (e.rodzaj === 'stopa' || e.rodzaj === 'belkaStalowa' ? [] : [e])), ...stalowe(u)];

function policzOcene(u: Uklad, e: DoOceny): OcenaRygla[] {
  const id = wymagane(e.prety[0], `pręt elementu ${e.id}`);
  const p = pret(u, id);

  switch (e.rodzaj) {
    case 'slup': {
      const w = wynikSlupa(u, id);

      if (!w.ok) return [];
      const o = odpowiedz({ sprawdzenia: w.s.wynik.sprawdzenia, zapas: w.zapas, pominiete: w.s.sily.pominiete });

      return [{ pret: id, wytrzyma: o.przekroczony === null, zdanie: oPrecie(o.zdanie, nazwaPreta(u, p)) }];
    }

    case 'belkaStalowa': {
      const skrot = skrotPretaStalowego(u, e.id);

      if (!skrot) return [];
      const o = odpowiedzZeSkrotu(skrot, nazwaPoRoli(u, p));

      return [{ pret: id, wytrzyma: o.przekroczony === null, zdanie: o.zdanie }];
    }

    case 'belka': {
      if (!daSieOtworzyc(u, p)) return [];
      const otwarty = otwartyPret(u, id);
      const w = otwarty.policzDoKonca(otwarty.zUkladu(u));

      if (!w.ok) return [];
      const o = odpowiedz({ sprawdzenia: w.analiza.sprawdzenia, zapas: zapasBelki(w), pominiete: w.pominiete, niePeka: false, bezZapasu: false });

      return [{ pret: id, wytrzyma: o.przekroczony === null, zdanie: oPrecie(o.zdanie, nazwaRygla(u, p)) }];
    }

    default: return e satisfies never;
  }
}

const policzone = new WeakMap<Uklad, Map<string, OcenaRygla[]>>();

function ocenElement(u: Uklad, e: DoOceny): OcenaRygla[] {
  const wUkladzie = policzone.get(u) ?? new Map<string, OcenaRygla[]>();
  const ocena = wUkladzie.get(e.id) ?? policzOcene(u, e);
  policzone.set(u, wUkladzie.set(e.id, ocena));

  return ocena;
}

const PORCJA_KROTSZA_OD_KLATKI_MS = 12;

export function ocenPorcjami(u: Uklad, gotowe: (o: OcenaRygla[]) => void): () => void {
  const kolejka = doOceny(u);
  const zebrane: OcenaRygla[] = [];
  let zegar = setTimeout(porcja, 0);

  function porcja(): void {
    const koniec = performance.now() + PORCJA_KROTSZA_OD_KLATKI_MS;

    for (let e = kolejka.shift(); e; e = kolejka.shift()) {
      zebrane.push(...ocenElement(u, e));

      if (performance.now() > koniec && kolejka.length > 0) {
        zegar = setTimeout(porcja, 0);

        return;
      }
    }

    gotowe(zebrane);
  }

  return () => clearTimeout(zegar);
}

export interface OcenyNaEkranie {
  readonly oceny: readonly OcenaRygla[];
  readonly postepStali: PostepStali | null;
}

export function useOceny(u: Uklad): OcenyNaEkranie {
  const wReku = useUklad((s) => s.gest !== null);
  const czeka = useCzekaNaPoprawki(u, !wReku && Boolean(u.elementy?.length));
  const postepStali = useStalWTle(u, !wReku);
  const gotowe = !wReku && !czeka && postepStali === null;
  const [wynik, ustaw] = useState<{ u: Uklad; oceny: OcenaRygla[] } | null>(null);

  useEffect(() => (gotowe ? ocenPorcjami(u, (oceny) => ustaw({ u, oceny })) : undefined), [u, gotowe]);

  return { oceny: wynik?.u === u ? wynik.oceny : [], postepStali };
}

export const pierwszaZla = (o: readonly OcenaRygla[]): OcenaRygla | undefined => o.find((q) => !q.wytrzyma);
