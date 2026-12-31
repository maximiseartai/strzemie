import type { Uklad } from '@strzemie/uklady';
import { rygielRamy } from '@strzemie/edycja/rygiel';
import { przekrojSlupa, zSlupem } from '@strzemie/edycja/slup';
import { zeStopaRamy } from '@strzemie/edycja/stopa';
import { pret, uporzadkuj } from '@strzemie/edycja/uklad';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';
import { describe, expect, it } from 'vitest';
import { losowaRama } from '../../uklady/testy/losowa-rama.ts';
import { zadajPytania, type Miejsce } from '../src/index.ts';

const RAMY = [zbudujZaczatek('projekt'), ...[1, 2, 5, 8].map((ziarno) => uporzadkuj(losowaRama(ziarno, {})))];

function opis(u: Uklad, { element, idElementu: id }: Miejsce): ReadonlyMap<string, string> {
  const podpory = ['podpory', JSON.stringify(u.wezly.map((w) => w.podpora ?? null))] as const;

  if (element === 'rygiel') {
    const { przekroj, materialy, zbrojenie } = rygielRamy(u, id).poczatek;

    return new Map([podpory, ['przekroj', JSON.stringify(przekroj)], ['materialy', JSON.stringify(materialy)], ['zbrojenie', JSON.stringify(zbrojenie)]]);
  }

  if (element === 'slup') return new Map([podpory, ['przekroj', JSON.stringify(przekrojSlupa(u, pret(u, id)))], ['zbrojenie', JSON.stringify({ ...zSlupem(u, id).e.zbrojenie, odchylkaOtuliny: undefined })]]);
  const stopa = zeStopaRamy(u, id).elementy!.find((e) => e.rodzaj === 'stopa' && e.wezel === id)!;

  if (stopa.rodzaj !== 'stopa') throw new Error(id);
  const { stopnie, ...reszta } = stopa.stopa;

  return new Map([podpory, ['stopnie', JSON.stringify(stopnie)], ['reszta', JSON.stringify(reszta)]]);
}

const bezId = (czesc: { readonly id: string } | undefined) => ({ ...czesc, id: undefined });

const inne = (u: Uklad, id: string): string => JSON.stringify(u.prety.filter((p) => p.id !== id).map((p) => ({ pret: p.id, przekroj: bezId(u.przekroje.find((q) => q.id === p.przekroj)), material: bezId(u.materialy.find((m) => m.id === p.material)) })));

describe('w pytaniu „co się zmieni” zmienia się jedna rzecz', () => {
  it.each(RAMY.map((u, nr) => ({ nr, u })))('rama $nr: przekrój, beton, pręty albo podpory, a reszta ramy zostaje', ({ u }) => {
    for (const { id, zmiana, krok: { miejsce } } of zadajPytania(u)) {
      if (!zmiana) continue;
      const przed = opis(zmiana.przed, miejsce);

      for (const { nazwa, u: nowy } of zmiana.warianty) {
        const po = opis(nowy, miejsce);

        expect([...przed.keys()].filter((k) => przed.get(k) !== po.get(k)), `${id}, ${nazwa.tekst}`).toHaveLength(1);
        expect(inne(nowy, miejsce.idElementu), `${id}, ${nazwa.tekst}`).toBe(inne(zmiana.przed, miejsce.idElementu));
      }
    }
  });
});
