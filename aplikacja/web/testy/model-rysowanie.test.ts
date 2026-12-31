import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { konce, odleglosc } from '@strzemie/edycja/uklad';
import { odczytajJson } from '@strzemie/silnik/granica';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { zabierzBledy } from './rysowanie/atrapa-dom.ts';
import { dokument } from '../src/stan/dokument.ts';
import { useProjekt } from '../src/stan/projekt.ts';
import { useUklad } from '../src/stan/uklad.ts';
import { ciagnijDrugiUchwyt, ekranBelki, ekranPanelu, ekranStropu, ekranUchwytu } from './rysowanie/bez-narzedzi.ts';
import type { Ekran } from './rysowanie/ekran.ts';
import { ekranRamy } from './rysowanie/rama.ts';
import { klawisz } from './rysowanie/mysz.ts';
import { ekranSciany } from './rysowanie/sciana.ts';
import { Czlowiek, type Widac } from './rysowanie/sterownik.ts';

const MODEL = new URL('../../../.agents/skills/verify-rysowanie/model/', import.meta.url);

const EKRANY = { rama: ekranRamy, sciana: ekranSciany, strop: ekranStropu, belka: ekranBelki, uchwyt: ekranUchwytu, panel: ekranPanelu } as const;

const zZmiana = z.strictObject({
  rysunek: z.boolean(), narzedzie: z.string(), pioro: z.boolean(), domkniety: z.boolean(), wybrane: z.string(), krok: z.boolean(), pole: z.string(), prety: z.boolean(),
  stanelo: z.string(), agent: z.boolean(), tresc: z.number(), zmienia: z.boolean(), szkoda: z.string(),
}).partial();

const zDrogi = z.strictObject({
  model: z.string(),
  drogi: z.array(z.strictObject({ ekran: z.enum(['rama', 'sciana', 'strop', 'belka', 'uchwyt', 'panel']), kroki: z.array(z.tuple([z.string(), z.string(), zZmiana])) })),
});

function wczytajDrogi(): z.infer<typeof zDrogi> {
  const wynik = odczytajJson(zDrogi, readFileSync(process.env.DROGI ?? new URL('drogi.json', MODEL), 'utf8'));

  if (!wynik.ok) throw new Error(wynik.powod);

  return wynik.dane;
}

const { model, drogi } = wczytajDrogi();

type Kroki = readonly (readonly [zdarzenie: string, co?: string])[];

let obecny: Czlowiek | null = null;

function usiadz(ekran: Ekran): Czlowiek {
  obecny?.odejdz();
  obecny = new Czlowiek(ekran);

  return obecny;
}

afterEach(() => {
  obecny?.odejdz();
  obecny = null;
});

async function zrobKolejno(czlowiek: Czlowiek, ...kroki: Kroki): Promise<Widac> {
  for (const [zdarzenie, co = ''] of kroki) await czlowiek.zrob(zdarzenie, co);

  return czlowiek.widac();
}

it('drogi pochodzą z tego modelu, który jest w repo', () => {
  expect(model).toBe(createHash('sha256').update(readFileSync(new URL('Rysowanie.tla', MODEL))).digest('hex').slice(0, 16));
});

const DROG_W_TESCIE = 250;

const PRZEJSCIA = Object.entries(EKRANY).flatMap(([nazwa, ekran]) => {
  const swoje = drogi.filter((d) => d.ekran === nazwa);

  return Array.from({ length: Math.ceil(swoje.length / DROG_W_TESCIE) }, (_, i) => ({ nazwa, ekran, czesc: i + 1, czescDrog: swoje.slice(i * DROG_W_TESCIE, (i + 1) * DROG_W_TESCIE) }));
});

it.each(PRZEJSCIA)('$nazwa $czesc: po każdym kroku program jest tam, gdzie model', async ({ ekran, czescDrog }) => {
  for (const { kroki } of czescDrog) {
    const czlowiek = usiadz(ekran);
    let spodziewane = czlowiek.widac();
    let slad = '';

    for (const [zdarzenie, co, { szkoda = '', zmienia = false, ...zmiana }] of kroki) {
      slad += ` ${zdarzenie}${co}`;
      spodziewane = Object.assign({ ...spodziewane, zmienia }, zmiana);
      await czlowiek.zrob(zdarzenie, co);
      expect(czlowiek.widac(), slad).toEqual(spodziewane);
      expect(zabierzBledy().length > 0, slad).toBe(szkoda === 'liczba' && zdarzenie !== 'AgentOtwieraInny');
    }
  }
});

const CHWYTA: Kroki = [['Wciskasz', 'rzecz'], ['Ruszasz']];

const BEZ_NARZEDZIA: Kroki = [['WybieraszNarzedzie', 'brak']];

const dlugosciNowychPretow = (ile: number): number[] => {
  const { uklad } = useUklad.getState();

  return uklad ? uklad.prety.slice(ile).map((p) => Number(odleglosc(...konce(uklad, p)).toFixed(2))) : [];
};

describe('naruszenia, które model znajduje w dzisiejszym programie', () => {
  it.each([
    ['rama', ekranRamy, BEZ_NARZEDZIA],
    ['ściana', ekranSciany, [['Wciskasz', 'rzecz'], ['Ruszasz'], ['Puszczasz']]],
    ['strop', ekranStropu, []],
    ['belka', ekranBelki, []],
    ['uchwyt', ekranUchwytu, []],
  ] satisfies [string, Ekran, Kroki][])('%s: puszczasz przycisk w innym oknie, a rzecz dalej jedzie za kursorem i agent czeka', async (_, ekran, przedtem) => {
    const po = await zrobKolejno(usiadz(ekran), ...przedtem, ...CHWYTA, ['PuszczaszWInnymOknie'], ['Ruszasz']);
    expect(po).toMatchObject({ zmienia: true, krok: true });
  });

  it.each([
    ['rama', ekranRamy, BEZ_NARZEDZIA],
    ['strop', ekranStropu, []],
    ['uchwyt', ekranUchwytu, []],
  ] satisfies [string, Ekran, Kroki][])('%s: zmieniasz zakładkę klawiszem w połowie ciągnięcia, a po powrocie rzecz jedzie za kursorem sama', async (_, ekran, przedtem) => {
    const czlowiek = usiadz(ekran);
    expect(await zrobKolejno(czlowiek, ...przedtem, ...CHWYTA, ['ZmieniaszZakladke'], ['Puszczasz'])).toMatchObject({ rysunek: false, krok: true });
    expect(await zrobKolejno(czlowiek, ['WracaszNaRysunek'], ['Ruszasz'])).toMatchObject({ zmienia: true });
  });

  it('po zgubionym puszczeniu inne uchwyty nie reagują, dopóki nie naciśniesz Esc', async () => {
    const czlowiek = usiadz(ekranUchwytu);
    await zrobKolejno(czlowiek, ...CHWYTA, ['PuszczaszWInnymOknie']);
    const { uklad } = useUklad.getState();
    ciagnijDrugiUchwyt();
    expect(useUklad.getState().uklad).toBe(uklad);
    await zrobKolejno(czlowiek, ['WciskaszEsc']);
    ciagnijDrugiUchwyt();
    expect(useUklad.getState().uklad).not.toBe(uklad);
  });

  it('wciskasz przycisk z siłą, Esc, puszczasz: w ramie siła i tak staje, a na ścianie staje obciążenie rozłożone', async () => {
    const zSila: Kroki = [['WybieraszNarzedzie', 'sila'], ['Wciskasz', 'rzecz'], ['WciskaszEsc'], ['Puszczasz']];
    expect(await zrobKolejno(usiadz(ekranRamy), ...zSila)).toMatchObject({ narzedzie: 'brak', stanelo: 'sila' });
    expect(await zrobKolejno(usiadz(ekranSciany), ...CHWYTA, ['Puszczasz'], ...zSila)).toMatchObject({ narzedzie: 'brak', stanelo: 'rozlozone' });
  });

  it('ciągniesz pręt, Esc, ruszasz dalej i puszczasz: pręt i tak staje', async () => {
    expect(await zrobKolejno(usiadz(ekranRamy), ...CHWYTA, ['WciskaszEsc'], ['Ruszasz'], ['Puszczasz'])).toMatchObject({ prety: true });
  });

  it('przeciągasz podporę po węzłach, naciskasz S i jedziesz dalej: następny węzeł dostaje przegub', async () => {
    const czlowiek = usiadz(ekranRamy);
    expect(await zrobKolejno(czlowiek, ['WybieraszNarzedzie', 'podpora'], ['Wciskasz', 'rzecz'])).toMatchObject({ stanelo: 'podpora' });
    expect(await zrobKolejno(czlowiek, ['WybieraszNarzedzie', 'sila'], ['Ruszasz'])).toMatchObject({ stanelo: 'przegub' });
  });

  it('ciągniesz pręt, piszesz jego długość, puszczasz i Enter: stoją dwa pręty', async () => {
    const czlowiek = usiadz(ekranRamy);
    const ile = dlugosciNowychPretow(0).length;
    await zrobKolejno(czlowiek, ...CHWYTA, ['WpisujeszLiczbe'], ['Puszczasz']);
    expect(dlugosciNowychPretow(ile)).toHaveLength(1);
    await zrobKolejno(czlowiek, ['WciskaszEnter']);
    expect(dlugosciNowychPretow(ile)).toHaveLength(2);
    expect(dlugosciNowychPretow(ile)).toContain(0.4);
  });

  it('ciągniesz obrys ściany, piszesz wymiary, puszczasz i Enter: liczba ginie, a program zgłasza błąd', async () => {
    const po = await zrobKolejno(usiadz(ekranSciany), ...CHWYTA, ['WpisujeszLiczbe'], ['Puszczasz'], ['WciskaszEnter']);
    expect(po).toMatchObject({ pole: 'brak', prety: true });
    expect(zabierzBledy()).toEqual([expect.stringContaining("reading 'x'")]);
  });

  it('piszesz długość pręta, a agent otwiera w tym czasie inny dokument: liczba ginie', async () => {
    const po = await zrobKolejno(usiadz(ekranRamy), ['Wciskasz', 'rzecz'], ['Puszczasz'], ['WpisujeszLiczbe'], ['AgentOtwieraInny']);
    expect(po).toMatchObject({ tresc: 2, pole: 'brak', pioro: false });
  });

  it.each([['belka', ekranBelki], ['uchwyt', ekranUchwytu]] as const)('%s: chwytasz rzecz, agent zapisuje zmianę, przesuwasz: zmiana agenta znika', async (_, ekran) => {
    const czlowiek = usiadz(ekran);
    expect(await zrobKolejno(czlowiek, ['Wciskasz', 'rzecz'], ['AgentZmienia'])).toMatchObject({ agent: true });
    expect(await zrobKolejno(czlowiek, ['Ruszasz'], ['Puszczasz'])).toMatchObject({ agent: false });
  });

  it('otwierasz pole z wartością siły, agent zapisuje zmianę, Esc: zmiany agenta nie ma ani w belce, ani w historii', async () => {
    const czlowiek = usiadz(ekranBelki);
    expect(await zrobKolejno(czlowiek, ['OtwieraszPole'], ['AgentZmienia'])).toMatchObject({ agent: true });
    expect(await zrobKolejno(czlowiek, ['EscWPolu'])).toMatchObject({ agent: false });
    expect(useProjekt.getState()).toMatchObject({ przeszlosc: [], przyszlosc: [] });
  });

  it.each([['belka', ekranBelki], ['uchwyt', ekranUchwytu]] as const)('%s: chwytasz rzecz, agent otwiera inny dokument, przesuwasz: w nowym dokumencie jest treść poprzedniego', async (_, ekran) => {
    const czlowiek = usiadz(ekran);
    expect(await zrobKolejno(czlowiek, ['Wciskasz', 'rzecz'], ['AgentOtwieraInny'])).toMatchObject({ tresc: 2 });
    const { sesja } = dokument();
    expect(await zrobKolejno(czlowiek, ['Ruszasz'], ['Puszczasz'])).toMatchObject({ tresc: 1 });
    expect(dokument().sesja).toBe(sesja);
  });

  it('system przerywa przeciąganie podpory, a podpora zostaje', async () => {
    await zrobKolejno(usiadz(ekranRamy), ['WybieraszNarzedzie', 'podpora'], ['Wciskasz', 'rzecz'], ['SystemPrzerywaGest']);
    expect(ekranRamy.ile().podpory).toBe(1);
  });
});

describe('poza modelem', () => {
  it('ciągniesz zaznaczony węzeł, naciskasz Delete i puszczasz: program zgłasza błąd', async () => {
    const czlowiek = usiadz(ekranRamy);
    await zrobKolejno(czlowiek, ...BEZ_NARZEDZIA, ['Wciskasz', 'rzecz'], ['Puszczasz'], ...CHWYTA);
    klawisz('Delete');
    await zrobKolejno(czlowiek, ['Puszczasz']);
    expect(zabierzBledy()).toEqual([expect.stringContaining('undefined')]);
  });

  it('piszesz długość i zamiast Enter klikasz: staje pręt z liczbą i drugi, do miejsca kliknięcia', async () => {
    const czlowiek = usiadz(ekranRamy);
    const ile = dlugosciNowychPretow(0).length;
    await zrobKolejno(czlowiek, ['Wciskasz', 'rzecz'], ['Puszczasz'], ['WpisujeszLiczbe'], ['Wciskasz', 'rzecz'], ['Puszczasz', 'puste']);
    expect(dlugosciNowychPretow(ile)).toHaveLength(2);
  });
});
