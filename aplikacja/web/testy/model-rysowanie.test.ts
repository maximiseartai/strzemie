import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { konce, odleglosc } from '@strzemie/edycja/uklad';
import { odczytajJson } from '@strzemie/silnik/granica';
import { createElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { zabierzBledy, znajdz } from './rysowanie/atrapa-dom.ts';
import { dokument } from '../src/stan/dokument.ts';
import { suwak } from '../src/gest/bez-ruchu.ts';
import { trzymaCos } from '../src/gest/w-reku.ts';
import { rysowanie, ustaw } from '../src/uklad/stan.ts';
import { useUklad } from '../src/stan/uklad.ts';
import { ciagnijDrugiUchwyt, ekranBelki, ekranPanelu, ekranStropu, ekranUchwytu } from './rysowanie/bez-narzedzi.ts';
import type { Ekran } from './rysowanie/ekran.ts';
import { ekranRamy } from './rysowanie/rama.ts';
import { ekranKlockow, ekranPrzemieszczen, ekranSlupa, ekranStopy } from './rysowanie/z-uchwytami.ts';
import { cofnij, cyfraZAltem, klawisz, mysz } from './rysowanie/mysz.ts';
import { chwycPodpore, ekranSciany } from './rysowanie/sciana.ts';
import { Czlowiek, type Widac, zamontuj } from './rysowanie/sterownik.ts';

const MODEL = new URL('../../../.agents/skills/verify-rysowanie/model/', import.meta.url);

const EKRANY = { rama: ekranRamy, sciana: ekranSciany, strop: ekranStropu, belka: ekranBelki, uchwyt: ekranUchwytu, panel: ekranPanelu } as const;

const zZmiana = z.strictObject({
  rysunek: z.boolean(), narzedzie: z.string(), pioro: z.boolean(), domkniety: z.boolean(), wybrane: z.string(), krok: z.boolean(), pole: z.string(), prety: z.boolean(),
  stanelo: z.string(), agent: z.boolean(), tresc: z.number(), zmienia: z.boolean(), trzyma: z.boolean(), usunieta: z.boolean(), kopia: z.boolean(), powielone: z.boolean(),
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

const WLASNE_COFANIE = 'CofaszWTrakcieGestu';

const JAK_UCHWYT = { slup: ekranSlupa, stopa: ekranStopy, klocki: ekranKlockow, przemieszczenia: ekranPrzemieszczen } as const;

const uchwytem = drogi.filter((d) => d.ekran === 'uchwyt');

const DROGI_EKRANU = [
  ...Object.entries(EKRANY).map(([nazwa, ekran]) => ({ nazwa, ekran, swoje: drogi.filter((d) => d.ekran === nazwa) })),
  ...Object.entries(JAK_UCHWYT).map(([nazwa, ekran]) => ({ nazwa, ekran, swoje: ekran.coSieRusza ? uchwytem.filter((d) => d.kroki.every(([zdarzenie]) => zdarzenie !== WLASNE_COFANIE)) : uchwytem })),
];

const PRZEJSCIA = DROGI_EKRANU.flatMap(({ nazwa, ekran, swoje }) => {
  return Array.from({ length: Math.ceil(swoje.length / DROG_W_TESCIE) }, (_, i) => ({ nazwa, ekran, czesc: i + 1, czescDrog: swoje.slice(i * DROG_W_TESCIE, (i + 1) * DROG_W_TESCIE) }));
});

it.each(PRZEJSCIA)('$nazwa $czesc: po każdym kroku program jest tam, gdzie model', async ({ ekran, czescDrog }) => {
  for (const { kroki } of czescDrog) {
    const czlowiek = usiadz(ekran);
    let spodziewane = czlowiek.widac();
    let slad = '';

    for (const [zdarzenie, co, { zmienia = false, ...zmiana }] of kroki) {
      slad += ` ${zdarzenie}${co}`;
      spodziewane = Object.assign({ ...spodziewane, zmienia }, zmiana);
      await czlowiek.zrob(zdarzenie, co);
      expect(czlowiek.widac(), slad).toEqual(spodziewane);
      expect(zabierzBledy(), slad).toEqual([]);
    }
  }
});

const CHWYTA: Kroki = [['Wciskasz', 'rzecz'], ['Ruszasz']];

const BEZ_NARZEDZIA: Kroki = [['WybieraszNarzedzie', 'brak']];

const NARYSUJ_SCIANE: Kroki = [['Wciskasz', 'rzecz'], ['Ruszasz'], ['Puszczasz']];

const Z_RZECZA_W_REKU = [
  ['rama', ekranRamy, BEZ_NARZEDZIA],
  ['ściana', ekranSciany, NARYSUJ_SCIANE],
  ['strop', ekranStropu, []],
  ['belka', ekranBelki, []],
  ['uchwyt', ekranUchwytu, []],
  ['słup', ekranSlupa, []],
  ['stopa', ekranStopy, []],
  ['klocki', ekranKlockow, []],
  ['przemieszczenia', ekranPrzemieszczen, []],
] satisfies [string, Ekran, Kroki][];

const dlugosciNowychPretow = (ile: number): number[] => {
  const { uklad } = useUklad.getState();

  return uklad ? uklad.prety.slice(ile).map((p) => Number(odleglosc(...konce(uklad, p)).toFixed(2))) : [];
};

const naRysunku = ({ coSieRusza }: Ekran) => (coSieRusza ? coSieRusza() : dokument().tresc);

const historia = (ekran: Ekran = ekranRamy) => ({ tresc: naRysunku(ekran), mozna: dokument().mozna });

describe('każde przerwanie oddaje rysunek sprzed chwytu', () => {
  const PRZERWANIA = [
    ['Esc', 'WciskaszEsc'],
    ['przejście do innego okna', 'WychodziszZOkna'],
    ['system zabiera wskaźnik', 'SystemPrzerywaGest'],
    ['rysunek znika z ekranu', 'RysunekZnika'],
  ] as const;

  it.each(Z_RZECZA_W_REKU.flatMap(([nazwa, ekran, przedtem]) => PRZERWANIA.map(([powod, zdarzenie]) => ({ nazwa, ekran, przedtem, powod, zdarzenie }))))('$nazwa: $powod', async ({ ekran, przedtem, zdarzenie }) => {
    const czlowiek = usiadz(ekran);
    await zrobKolejno(czlowiek, ...przedtem);
    const przed = historia(ekran);
    expect(await zrobKolejno(czlowiek, ...CHWYTA)).toMatchObject({ zmienia: true, trzyma: true, krok: true });
    await zrobKolejno(czlowiek, [zdarzenie]);
    expect(czlowiek.widac()).toMatchObject({ trzyma: false, krok: false });
    expect(historia(ekran)).toEqual(przed);
    expect(zabierzBledy()).toEqual([]);
  });

  it.each(Z_RZECZA_W_REKU)('%s: puszczasz przycisk poza programem, a zdarzenie nie przychodzi: rzecz zostaje, dokąd dojechała, i sama dalej nie jedzie', async (_, ekran, przedtem) => {
    const czlowiek = usiadz(ekran);
    await zrobKolejno(czlowiek, ...przedtem, ...CHWYTA);
    const tresc = naRysunku(ekran);
    expect(await zrobKolejno(czlowiek, ['PuszczenieGinie'])).toMatchObject({ trzyma: false, krok: false });
    await zrobKolejno(czlowiek, ['Ruszasz']);
    expect(naRysunku(ekran)).toEqual(tresc);
  });

  it('suwak puszczony poza oknem kończy się przy pierwszym ruchu myszy bez wciśniętego przycisku', () => {
    let puszczony = 0;
    const zdejmij = zamontuj(createElement('input', { type: 'range', onPointerDown: suwak(() => undefined, () => { puszczony++; }) }));
    mysz.wcisnij(znajdz('input'), [10, 10]);
    mysz.najedz(znajdz('input'), [20, 10]);
    expect([trzymaCos(), puszczony]).toEqual([true, 0]);
    mysz.zapomnij();
    mysz.najedz(znajdz('input'), [40, 10]);
    expect([trzymaCos(), puszczony]).toEqual([false, 1]);
    zdejmij();
  });

  it('po przerwanym gescie następny uchwyt działa od razu', async () => {
    await zrobKolejno(usiadz(ekranUchwytu), ...CHWYTA, ['WychodziszZOkna']);
    const { uklad } = useUklad.getState();
    ciagnijDrugiUchwyt();
    expect(useUklad.getState().uklad).not.toBe(uklad);
  });

  it('system przerywa przeciąganie podpory po węzłach: nie zostaje ani podpora, ani zaznaczenie', async () => {
    const po = await zrobKolejno(usiadz(ekranRamy), ['WybieraszNarzedzie', 'podpora'], ['Wciskasz', 'rzecz'], ['Ruszasz'], ['SystemPrzerywaGest']);
    expect(ekranRamy.ile().podpory).toBe(0);
    expect(po).toMatchObject({ wybrane: 'nic', narzedzie: 'podpora' });
  });

  it('wciskasz przycisk z siłą, Esc, puszczasz: siły nie ma, a narzędzie zostaje', async () => {
    const zSila: Kroki = [['WybieraszNarzedzie', 'sila'], ['Wciskasz', 'rzecz'], ['WciskaszEsc'], ['Puszczasz']];
    expect(await zrobKolejno(usiadz(ekranRamy), ...zSila)).toMatchObject({ narzedzie: 'sila', stanelo: 'nic' });
    expect(await zrobKolejno(usiadz(ekranSciany), ...NARYSUJ_SCIANE, ...zSila)).toMatchObject({ narzedzie: 'sila', stanelo: 'nic' });
  });

  it('ciągniesz pręt, Esc, ruszasz dalej i puszczasz: pręta nie ma', async () => {
    expect(await zrobKolejno(usiadz(ekranRamy), ...CHWYTA, ['WciskaszEsc'], ['Ruszasz'], ['Puszczasz'])).toMatchObject({ prety: false, pioro: false, narzedzie: 'pret' });
  });
});

describe('klawisz w trakcie ciągnięcia działa tak, jakby przycisk puszczono chwilę wcześniej', () => {
  it.each(Z_RZECZA_W_REKU)('%s: zmieniasz zakładkę: rzecz zostaje tam, dokąd dojechała, i nie jedzie sama po powrocie', async (_, ekran, przedtem) => {
    const czlowiek = usiadz(ekran);
    await zrobKolejno(czlowiek, ...przedtem, ...CHWYTA);
    const tresc = naRysunku(ekran);
    expect(await zrobKolejno(czlowiek, ['ZmieniaszZakladke'], ['Puszczasz'])).toMatchObject({ rysunek: false, krok: false });
    await zrobKolejno(czlowiek, ['WracaszNaRysunek'], ['Ruszasz']);
    expect(naRysunku(ekran)).toEqual(tresc);
  });

  it.each(Z_RZECZA_W_REKU)('%s: litera, która otwiera grupę danych: rzecz zostaje tam, dokąd dojechała, i dalej nie jedzie', async (_, ekran, przedtem) => {
    const czlowiek = usiadz(ekran);
    await zrobKolejno(czlowiek, ...przedtem, ...CHWYTA);
    const tresc = naRysunku(ekran);
    klawisz('k');
    expect(czlowiek.widac()).toMatchObject({ trzyma: false, krok: false });
    await zrobKolejno(czlowiek, ['Ruszasz'], ['Puszczasz']);
    expect(naRysunku(ekran)).toEqual(tresc);
  });

  it('przeciągasz podporę po węzłach, naciskasz S i jedziesz dalej: następny węzeł nie dostaje przegubu', async () => {
    const czlowiek = usiadz(ekranRamy);
    expect(await zrobKolejno(czlowiek, ['WybieraszNarzedzie', 'podpora'], ['Wciskasz', 'rzecz'], ['WybieraszNarzedzie', 'sila'], ['Ruszasz'], ['Puszczasz'])).toMatchObject({ stanelo: 'podpora', narzedzie: 'sila' });
    expect(ekranRamy.ile()).toMatchObject({ podpory: 1, przeguby: 0 });
  });

  it('ciągniesz pręt i naciskasz Alt z cyfrą: to skrót, a nie długość', async () => {
    const czlowiek = usiadz(ekranRamy);
    await zrobKolejno(czlowiek, ...CHWYTA);
    cyfraZAltem('2');
    expect(czlowiek.widac()).toMatchObject({ pole: 'brak', trzyma: false, prety: true });
  });
});

describe('długość wpisana przy pręcie', () => {
  const nowe = async (ekran: Ekran, ...kroki: Kroki): Promise<number[]> => {
    const czlowiek = usiadz(ekran);
    const ile = dlugosciNowychPretow(0).length;
    await zrobKolejno(czlowiek, ...kroki);

    return dlugosciNowychPretow(ile);
  };

  it.each([
    ['ciągniesz, piszesz, Enter, puszczasz', [...CHWYTA, ['WpisujeszLiczbe'], ['WciskaszEnter'], ['Puszczasz']]],
    ['ciągniesz, piszesz, puszczasz, Enter', [...CHWYTA, ['WpisujeszLiczbe'], ['Puszczasz'], ['WciskaszEnter']]],
    ['klikasz początek, piszesz i zamiast Enter klikasz', [['Wciskasz', 'rzecz'], ['Puszczasz'], ['WpisujeszLiczbe'], ['Wciskasz', 'rzecz'], ['Puszczasz']]],
  ] satisfies [string, Kroki][])('%s: stoi jeden pręt o tej długości', async (_, kroki) => {
    expect(await nowe(ekranRamy, ...kroki)).toEqual([0.4]);
  });

  it('klik zatwierdza długość w stronę kursora, a nie tam, gdzie był kursor przy pierwszej cyfrze', async () => {
    const czlowiek = usiadz(ekranRamy);
    await zrobKolejno(czlowiek, ['Wciskasz', 'rzecz'], ['Puszczasz'], ['WpisujeszLiczbe']);
    const od = rysowanie().od ?? { x: Number.NaN, y: Number.NaN };
    const [x, y] = mysz.gdzie();
    mysz.wcisnij(znajdz('[data-rysunek]'), [x, y - 300]);
    mysz.pusc(znajdz('[data-rysunek]'));
    const koniec = rysowanie().od ?? { x: Number.NaN, y: Number.NaN };
    expect(koniec.y - od.y).toBeGreaterThan(0.2);
  });

  it('poprawiasz długość pręta, który właśnie stanął: następny zaczyna się od jego nowego końca', async () => {
    const czlowiek = usiadz(ekranRamy);
    await zrobKolejno(czlowiek, ['Wciskasz', 'rzecz'], ['Puszczasz'], ['Wciskasz', 'rzecz'], ['Puszczasz']);
    ustaw({ cel: null });
    await zrobKolejno(czlowiek, ['WpisujeszDlugosc'], ['WciskaszEnter']);
    const { od } = rysowanie();
    const wezel = useUklad.getState().uklad?.wezly.find((w) => w.id === od?.wezel);
    expect(wezel).toMatchObject({ x: od?.x, y: od?.y });
  });

  it('ciągniesz obrys ściany, piszesz wymiary i Enter: stoi jedna ściana, a program nie zgłasza błędu', async () => {
    const po = await zrobKolejno(usiadz(ekranSciany), ...CHWYTA, ['WpisujeszLiczbe'], ['Puszczasz'], ['WciskaszEnter']);
    expect(po).toMatchObject({ pole: 'brak', prety: true, krok: false });
    expect(zabierzBledy()).toEqual([]);
  });
});

function usunCiagnieta(coStoi: () => string): void {
  const przed = coStoi();
  klawisz('Delete');
  expect(trzymaCos()).toBe(false);
  expect(coStoi()).not.toBe(przed);
  cofnij();
  expect(zabierzBledy()).toEqual([]);
}

describe('Delete na rzeczy, którą ktoś ciągnie, to jeden krok cofania', () => {
  it.each([
    ['rama', ekranRamy, BEZ_NARZEDZIA],
    ['belka', ekranBelki, []],
    ['uchwyt', ekranUchwytu, []],
  ] satisfies [string, Ekran, Kroki][])('%s', async (_, ekran, przedtem) => {
    const czlowiek = usiadz(ekran);
    await zrobKolejno(czlowiek, ...przedtem);
    const przed = historia();
    await zrobKolejno(czlowiek, ...CHWYTA);
    usunCiagnieta(() => JSON.stringify(dokument().tresc));
    expect(dokument().tresc).toEqual(przed.tresc);
    expect(dokument().mozna.cofnij).toBe(przed.mozna.cofnij);
  });

  it('ściana', async () => {
    await zrobKolejno(usiadz(ekranSciany), ...NARYSUJ_SCIANE, ['WybieraszNarzedzie', 'podpora'], ['Wciskasz', 'rzecz'], ['Puszczasz'], ...BEZ_NARZEDZIA);
    const przed = historia();
    chwycPodpore();
    expect(dokument().tresc).not.toEqual(przed.tresc);
    usunCiagnieta(() => JSON.stringify(ekranSciany.ile()));
    expect(dokument().tresc).toEqual(przed.tresc);
  });
});

describe('agent czeka, aż człowiek skończy', () => {
  it.each(Z_RZECZA_W_REKU.filter(([, ekran]) => ekran.coSieRusza === undefined))('%s: chwytasz rzecz, agent chce zapisać zmianę, przesuwasz i puszczasz: agent dowiaduje się o Twojej zmianie i dokłada swoją', async (_, ekran, przedtem) => {
    const czlowiek = usiadz(ekran);
    await zrobKolejno(czlowiek, ...przedtem, ['Wciskasz', 'rzecz']);
    const przed = dokument().tresc;
    const agent = czlowiek.zrob('AgentZmienia', '');
    await new Promise(setImmediate);
    expect(dokument().tresc).toBe(przed);
    await zrobKolejno(czlowiek, ['Ruszasz'], ['Puszczasz']);
    const poRuchu = dokument().tresc;
    expect(poRuchu).not.toEqual(przed);
    expect(await agent).toBe('konflikt');
    expect(dokument().tresc).toBe(poRuchu);
    expect(await czlowiek.zrob('AgentZmienia', '')).toBe('zrobiono');
    expect(dokument().tresc).toMatchObject({ ...poRuchu, nazwa: `${poRuchu.nazwa}, po agencie` });
  });

  it('puszczasz rzecz bez ruchu: agent robi swoje od razu', async () => {
    const czlowiek = usiadz(ekranUchwytu);
    await zrobKolejno(czlowiek, ['Wciskasz', 'rzecz']);
    const agent = czlowiek.zrob('AgentZmienia', '');
    await zrobKolejno(czlowiek, ['Puszczasz']);
    expect(await agent).toBe('zrobiono');
  });

  it.each([
    ['rama', ekranRamy, [['Wciskasz', 'rzecz'], ['Puszczasz'], ['WpisujeszLiczbe']], []],
    ['belka', ekranBelki, [['OtwieraszPole']], [['WpisujeszLiczbe']]],
  ] satisfies [string, Ekran, Kroki, Kroki][])('%s: agent chce otworzyć inny dokument, gdy pole czeka na liczbę: liczba trafia do konstrukcji', async (_, ekran, przedtem, potem) => {
    const czlowiek = usiadz(ekran);
    await zrobKolejno(czlowiek, ...przedtem);
    const przed = dokument().tresc;
    const agent = czlowiek.zrob('AgentOtwieraInny', '');
    await new Promise(setImmediate);
    expect(dokument().tresc).toBe(przed);
    await zrobKolejno(czlowiek, ...potem, ['WciskaszEnter']);
    const poLiczbie = dokument().tresc;
    expect(poLiczbie).not.toEqual(przed);
    expect(await agent).toBe('konflikt');
    expect(dokument().tresc).toBe(poLiczbie);
  });
});
