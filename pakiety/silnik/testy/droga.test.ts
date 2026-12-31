import { describe, expect, it } from 'vitest';
import { GATUNKI_STALI, KLASY_BETONU, nowyProjekt, zbudujModel, type GrupaPretow, type Projekt } from '../src/index.ts';
import { droga, Liczba } from '../src/liczba.ts';
import { pracujacy } from '../src/model.ts';
import { nosnoscZginania } from '../src/sgn/index.ts';
import type { Strona } from '../src/sgn/wspolne.ts';
import type { Krok } from '../src/wyniki.ts';
import { losowe } from './pomoc.ts';
import { sprawdzDroge, wszystkieZDrogi, type InneWybory, type Obraz } from './sprawdz-droge.ts';

function losowaBelka(ziarno: number): Projekt {
  const { miedzy, z } = losowe(ziarno * 7919);
  const wzor = nowyProjekt();
  const L = wzor.belka.dlugosc;
  const [b, h] = [miedzy(250, 450), miedzy(400, 900)];
  const polka = { ksztalt: 'teowy' as const, bw: b, h, bf: b * miedzy(1.3, 1.8), hf: miedzy(90, 160), polka: z(['gora', 'dol'] as const) };

  const prety = (id: string, polozenie: 'dol' | 'gora', warstwa: number): GrupaPretow => ({ id, polozenie, warstwa, liczba: z([2, 3, 4]), srednica: z([12, 16, 20, 25]), odX: 0, doX: L });

  return {
    ...wzor, przekroj: z([{ ksztalt: 'prostokat' as const, b, h }, polka]),
    materialy: { ...wzor.materialy, beton: z(['C20/25', 'C30/37', 'C40/50']), kruszywo: z([8, 16]), cement: z(['S', 'N', 'R']) },
    srodowisko: { ...wzor.srodowisko, wiekObciazenia: z([miedzy(8, 20), miedzy(40, 90)]) },
    zbrojenie: {
      ...wzor.zbrojenie, otulina: miedzy(20, 45), prety: [prety('d1', 'dol', 1), prety('g1', 'gora', 1), ...z([[], [prety('d2', 'dol', 2)]])],
      strzemiona: [{ id: 's1', odX: 0, doX: L, srednica: z([8, 10]), ramiona: 2, rozstaw: z([120, 400]) }],
    },
  };
}

const nosnosc = (strona: Strona) => (projekt: Projekt): Obraz => {
  const model = zbudujModel(projekt);
  const sekcja = model.sekcje[Math.floor(model.sekcje.length / 2)]!;
  const slad: Krok[] = [];
  const { x, postac } = nosnoscZginania(model, sekcja, strona, slad);
  const { epsCu2 } = model.beton;

  const odSciskanej = sekcja.prety.map((p) => (strona === 'dol' ? model.geometria.h - p.y : p.y));
  const skrajny = odSciskanej.indexOf(Math.max(...odSciskanej));

  const praca = odSciskanej.map((t) => {
    const eps = (epsCu2 * (t - x)) / x;

    return [Math.sign(eps), Math.abs(eps) * model.stal.Es >= model.stal.fyk / projekt.parametry.gammaS];
  });

  const pasma = pracujacy(model, sekcja, strona).pasma.map(({ y0, y1 }) => (strona === 'dol' ? model.geometria.h - y1 : y0) < x);

  return { liczby: wszystkieZDrogi(slad.map(Liczba.zKroku)), miejsce: JSON.stringify([postac, skrajny, praca, pasma]) };
};

const WYBORY: readonly InneWybory[] = [
  { sciezka: ['materialy', 'beton'], inne: KLASY_BETONU },
  { sciezka: ['materialy', 'cement'], inne: ['S', 'N', 'R'] },
  { sciezka: ['materialy', 'stalPodluzna'], inne: GATUNKI_STALI },
];

const przezbrojona = (): Projekt => {
  const wzor = losowaBelka(1);

  return {
    ...wzor, przekroj: { ksztalt: 'prostokat', b: 250, h: 400 }, materialy: { ...wzor.materialy, beton: 'C20/25' },
    zbrojenie: {
      ...wzor.zbrojenie, strzemiona: wzor.zbrojenie.strzemiona.map((s) => ({ ...s, rozstaw: 400 })),
      prety: wzor.zbrojenie.prety.slice(0, 2).map((g) => ({ ...g, ...(g.polozenie === 'dol' ? { liczba: 5, srednica: 32 } : { liczba: 2, srednica: 12 }) })),
    },
  };
};

const ZIARNA = Array.from({ length: 12 }, (_, i) => i + 1);

describe('droga nośności na zginanie', () => {
  it.each(ZIARNA.flatMap((ziarno) => (['dol', 'gora'] as const).map((strona) => [ziarno, strona] as const)))('belka %i, %s: zmienia się dokładnie to, co świeci', (ziarno, strona) => {
    const projekt = losowaBelka(ziarno);
    const { par, naGranicy, przerzutow, zapomniane, naDarmo } = sprawdzDroge(projekt, nosnosc(strona), WYBORY);

    expect({ zapomniane, naDarmo }).toEqual({ zapomniane: [], naDarmo: [] });
    expect(par).toBeGreaterThan(300);
    expect(naGranicy / par).toBeLessThan(0.02);
    expect(przerzutow).toBeLessThan(12);
  });

  it('gdy żaden pręt nie płynie, granica plastyczności nie świeci', () => {
    const projekt = przezbrojona();
    const { zapomniane, naDarmo } = sprawdzDroge(projekt, nosnosc('dol'), WYBORY);

    expect({ zapomniane, naDarmo }).toEqual({ zapomniane: [], naDarmo: [] });
    expect(droga(nosnosc('dol')(projekt).liczby.get('M_{Rd}')!).liczby.map((l) => l.krok?.symbol)).not.toContain('f_{yd}');
  });

  it.each(ZIARNA)('belka %i: droga nigdzie się nie urywa', (ziarno) => {
    const { liczby } = nosnosc('dol')(losowaBelka(ziarno));

    expect([...liczby.values()].flatMap((l) => droga(l).urwana)).toEqual([]);
  });
});

describe('test drogi sam łapie błąd', () => {
  const dokument = { a: 3, b: 4, c: 5 };

  const obraz = (zrodla: (d: ReturnType<typeof Liczba.dane<typeof dokument>>) => readonly Liczba[]) => (d: typeof dokument): Obraz => ({
    liczby: new Map([['suma', Liczba.zRachunku('suma', d.a + d.b, '', zrodla(Liczba.dane(d)))]]), miejsce: '',
  });

  it('dobra droga przechodzi, zapomniane źródło i źródło na wyrost nie', () => {
    expect(sprawdzDroge(dokument, obraz((d) => [d.a, d.b]))).toMatchObject({ zapomniane: [], naDarmo: [] });
    expect(sprawdzDroge(dokument, obraz((d) => [d.a]))).toMatchObject({ zapomniane: ['suma ⇐ b'], naDarmo: [] });
    expect(sprawdzDroge(dokument, obraz((d) => [d.a, d.b, d.c]))).toMatchObject({ zapomniane: [], naDarmo: ['suma ⇐ c'] });
  });

  it('liczba z miejsca załamania nie rozstrzyga niczego', () => {
    const obciete = (d: typeof dokument): Obraz => ({ liczby: new Map([['mniejsza', Liczba.zRachunku('mniejsza', Math.min(d.a, 3), '', [Liczba.dane(d).a])]]), miejsce: '' });

    expect(sprawdzDroge(dokument, obciete)).toMatchObject({ naGranicy: 1, zapomniane: [], naDarmo: [] });
  });
});
