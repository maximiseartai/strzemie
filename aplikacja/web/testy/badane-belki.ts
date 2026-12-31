import { probaModelu, PRZYKLADY, ruchZniszczenia, zbudujModel, type IdPomylki, type Projekt } from '@strzemie/silnik';
import { policzPomylki } from '../src/pomylka/licz.ts';
import type { BadanaBelka, BadanyOdcinek } from '../src/pomylka/wspolny-pokaz.ts';
import { siatkiRozpadu } from '../src/scena/rozpad-siatki.ts';
import { probaPodCiezarem } from '../src/stan/wlasny-ciezar.ts';

export const PODCIAG = PRZYKLADY.find((p) => p.id === 'B1')!.projekt;

export function odcinek(projekt: Projekt, nosnoscScinaniaRazy = 1): BadanyOdcinek {
  const model = zbudujModel(projekt);
  const w = probaModelu(model, { materialy: 'srednie', nosnoscScinaniaRazy });

  if (w.ok) {
    const przebieg = ruchZniszczenia(model, w.proba);

    return { projekt, proba: w.proba, przebieg, siatki: siatkiRozpadu(model, przebieg), doMnoznika: w.proba.mnoznikGraniczny, podWlasnymCiezarem: false };
  }

  const c = probaPodCiezarem(model, 'srednie')!;
  const przebieg = ruchZniszczenia(c.model, c.proba);

  return { projekt, proba: c.proba, przebieg, siatki: siatkiRozpadu(c.model, przebieg), doMnoznika: 0, podWlasnymCiezarem: true };
}

export function zPomylka(projekt: Projekt, id: IdPomylki): BadanaBelka {
  const p = policzPomylki(projekt).find((q) => q.id === id)!;

  if (!p.ok) throw new Error(p.powod);

  return [odcinek(p.projekt, p.nosnoscScinaniaRazy)];
}
