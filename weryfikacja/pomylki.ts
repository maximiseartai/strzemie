import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { nowyProjekt, POMYLKI, RODZAJE_PODPOR, zbudujModel, zPomylka, type GrupaPretow, type IdPomylki, type IdRodzajuPodpory, type Obciazenie, type Projekt } from '@strzemie/silnik';
import { nosnosciOsobno, type NosnosciOsobno } from '../pakiety/silnik/src/nieliniowa/osobno.ts';

const zStan = z.object({ zginanie: z.number(), x: z.number(), strona: z.enum(['dol', 'gora']), zbrojony: z.boolean(), scinanie: z.number().optional() });

const zBelka = z.object({
  id: z.string(), schemat: z.enum(['swobodna', 'wspornik', 'wysiegnik']), L: z.number(), podpora: z.number().optional(), b: z.number(), h: z.number(),
  beton: z.enum(['C12/15', 'C16/20', 'C20/25', 'C25/30', 'C30/37', 'C35/45', 'C40/50']), otulina: z.number(), q: z.number(), P: z.number(),
  prety: z.array(z.object({ id: z.string(), strona: z.enum(['dol', 'gora']), n: z.number(), fi: z.number(), od: z.number(), do: z.number(), warstwa: z.number() })),
  strzemiona: z.array(z.object({ od: z.number(), do: z.number(), fi: z.number(), s: z.number() })),
});

export type BelkaZPythona = z.infer<typeof zBelka>;

const zPlik = z.object({
  belki: z.array(zBelka.extend({ stany: z.record(z.string(), zStan) })),
  dwaPrzesla: z.array(zBelka.extend({ poPeknieciu: z.number(), momentWPrzesle: z.number(), silaPrzyPodporze: z.number() })),
});

export const wczytajPomylki = () => zPlik.parse(JSON.parse(readFileSync(new URL('./odniesienie/pomylki.json', import.meta.url), 'utf8')));

const podpora = (id: string, x: number, rodzaj: IdRodzajuPodpory) => ({ id, x, wiezy: { ...RODZAJE_PODPOR[rodzaj].wiezy }, blokujeSkrecanie: true, szerokosc: 0, osiadanie: 0 });

function podpory({ schemat, L, podpora: srodkowa = L }: BelkaZPythona) {
  if (schemat === 'wspornik') return [podpora('A', 0, 'utwierdzenie')];

  return [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', schemat === 'swobodna' ? L : srodkowa, 'przegubowaPrzesuwna')];
}

export function projektZPythona(b: BelkaZPythona): Projekt {
  const p = nowyProjekt();
  const liniowe: Obciazenie = { id: 'q', nazwa: 'q', dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: b.L, q1: b.q, q2: b.q, mimosrod: 0 };
  const sila: Obciazenie = { id: 'P', nazwa: 'P', dzialanie: 'G', rodzaj: 'sila', x: b.L, P: b.P, mimosrod: 0 };

  return {
    ...p,
    nazwa: b.id,
    belka: { dlugosc: b.L, podpory: podpory(b) },
    przekroj: { ksztalt: 'prostokat', b: b.b, h: b.h },
    materialy: { ...p.materialy, beton: b.beton, kruszywo: 16, ciezar: 25 },
    zbrojenie: {
      otulina: b.otulina, polki: null,
      prety: b.prety.map((g): GrupaPretow => ({ id: g.id, polozenie: g.strona, warstwa: g.warstwa, liczba: g.n, srednica: g.fi, odX: g.od, doX: g.do })),
      strzemiona: b.strzemiona.map((s, i) => ({ id: `s${i}`, odX: s.od, doX: s.do, srednica: s.fi, ramiona: 2, rozstaw: s.s })),
    },
    ciezarWlasny: true,
    obciazenia: b.P === 0 ? [liniowe] : [liniowe, sila],
  };
}

export function dwaPrzeslaZPythona(b: BelkaZPythona): Projekt {
  const jedno = projektZPythona(b);
  const dlugosc = 2 * b.L;

  return {
    ...jedno,
    belka: { dlugosc, podpory: [podpora('A', 0, 'przegubowaNieprzesuwna'), podpora('B', b.L, 'przegubowaPrzesuwna'), podpora('C', dlugosc, 'przegubowaPrzesuwna')] },
    zbrojenie: { ...jedno.zbrojenie, prety: jedno.zbrojenie.prety.map((g) => ({ ...g, doX: dlugosc })), strzemiona: jedno.zbrojenie.strzemiona.map((s) => ({ ...s, doX: dlugosc })) },
    obciazenia: jedno.obciazenia.map((o) => (o.rodzaj === 'liniowe' ? { ...o, x2: dlugosc } : o)),
  };
}

function osobno(projekt: Projekt): NosnosciOsobno {
  const w = nosnosciOsobno(zbudujModel(projekt));

  if (!w.ok) throw new Error(w.powod);

  return w.osobno;
}

export interface Porownanie {
  belka: string;
  stan: 'projekt' | IdPomylki;
  sposob: 'zginanie' | 'scinanie';
  nasza: number;
  odniesienie: number;
}

export function porownajPomylki(): Porownanie[] {
  return wczytajPomylki().belki.flatMap((b) => {
    const projekt = projektZPythona(b);
    const przed = osobno(projekt);

    return (['projekt', ...POMYLKI] as const).flatMap((stan): Porownanie[] => {
      const python = b.stany[stan];
      const belka = stan === 'projekt' ? { ok: true as const, projekt } : zPomylka(projekt, stan, przed.zginanie);

      if (!python || !belka.ok) {
        if (!python && !belka.ok) return [];

        throw new Error(`${b.id}, ${stan}: tylko jeden z rachunków zna tę pomyłkę`);
      }

      const { zginanie, scinanie } = stan === 'projekt' ? przed : osobno(belka.projekt);
      const wspolne = { belka: b.id, stan };

      return [
        { ...wspolne, sposob: 'zginanie', nasza: zginanie.mnoznik, odniesienie: python.zginanie },
        ...(python.scinanie === undefined ? [] : [{ ...wspolne, sposob: 'scinanie' as const, nasza: scinanie.mnoznik, odniesienie: python.scinanie }]),
      ];
    });
  });
}

export const odchylka = ({ nasza, odniesienie }: Porownanie): number => Math.abs(nasza - odniesienie) / Math.max(odniesienie, 0.1);
