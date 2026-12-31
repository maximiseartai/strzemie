/** Schematy, które się wykluczają, i siły ramy, które kiedyś ginęły po drodze do sprawdzeń. */
import { describe, expect, expectTypeOf, it } from 'vitest';
import { analizuj, nowyProjekt, obwiedniaSgn, PARAMETRY_PL, zbudujModel } from '@strzemie/silnik';
import { przegubowe } from '../../silnik/testy/pomoc.ts';
import {
  belkaZUkladu, policzSlupUkladu, ramaWKombinacjach, skladKombinacji, skrajnaNaPrecie, stanTeraz, policzUklad, reakcjaWezla, wczytajDokument, zbudujGotowy, zRelacja, zUklad, type ElementBelka, type ElementSlup, type ObciazenieUkladu, type Relacja, type Uklad,
} from '../src/index.ts';
import { silyBezOdmowy } from './pomoc.ts';

const { srodowisko: { wiekObciazenia: _, ...srodowisko }, zbrojenie } = nowyProjekt();

const wspolne = { stalPodluzna: 'B500SP', stalStrzemion: 'B500SP', srodowisko, parametry: PARAMETRY_PL } as const;

const prety = (liczba: number) => ({ liczba, srednica: 20 });

const slup = (id: string): ElementSlup => ({
  id: 'S', rodzaj: 'slup', prety: [id], ...wspolne,
  zbrojenie: { otulina: 30, strzemiona: { srednica: 8, rozstaw: 300, rozstawPrzyKoncach: 180, spinki: false }, prety: { uklad: 'boki', dol: prety(3), gora: prety(3), przod: prety(0), tyl: prety(0) } },
});

const rygiel = (id: string, L: number): ElementBelka => ({ id: 'R', rodzaj: 'belka', prety: [id], ...wspolne, zbrojenie: { ...zbrojenie, prety: zbrojenie.prety.map((p) => ({ ...p, odX: 0, doX: L })) } });

const zElementem = (u: Uklad, e: ElementSlup | ElementBelka): Uklad => zUklad.parse({ ...u, elementy: [e] });

/** Rama portalowa z daszkiem, a na nim śnieg równy i dwa nierówne: więcej z lewej i więcej z prawej. */
const rama = zbudujGotowy('ramaPortalowa', { kalenica: 1, snieg: 6, wiatr: 0 });

function zTrzemaSniegami(grupa?: string): Uklad {
  const o = rama.obciazenia.find((q) => q.przypadek === 'snieg')!;

  if (o.rodzaj !== 'liniowe') throw new Error();
  const L = (o.x2 - o.x1) / 2;
  const nierowny = (id: string, q: readonly [number, number]): ObciazenieUkladu[] => o.prety.map((p, i) => ({ ...o, id: `${id}-${i}`, przypadek: id, prety: [p], x1: 0, x2: L, q1: q[i]!, q2: q[i]! }));
  const relacja: Relacja = grupa === undefined ? { dowolnie: true } : { grupa };

  return zUklad.parse({
    ...rama, przypadki: [...rama.przypadki.map((p) => (p.id === 'snieg' ? zRelacja(p, 'snieg', relacja) : p)), ...['snieg2', 'snieg3'].map((id) => zRelacja({ id, nazwa: id }, 'snieg', relacja))],
    obciazenia: [...rama.obciazenia, ...nierowny('snieg2', [6, 3]), ...nierowny('snieg3', [3, 6])],
  });
}

const N = (u: Uklad): number => {
  const s = policzSlupUkladu(zElementem(u, slup('Słup A')), 'S');

  if (!s.ok) throw new Error(s.uwagi[0]!.tresc);

  return Math.max(...s.dane.zestawy.map((z) => z.N));
};

const policzona = (u: Uklad) => {
  const r = ramaWKombinacjach(u);

  if (!r.ok) throw new Error(r.uwagi[0]!.tresc);

  return r;
};

describe('trzy układy śniegu', () => {
  it('w jednej grupie to trzy możliwości, a nie trzy śniegi naraz', () => {
    expect(N(zTrzemaSniegami('snieg'))).toBeCloseTo(N(rama), 6);
  });
  it('dowolnie znaczy, że się dodają', () => {
    expect(N(zTrzemaSniegami())).toBeGreaterThan(1.5 * N(rama));
  });
  it('w kombinacji jest najwyżej jeden, a śnieg równy i nierówny wygrywają w różnych miejscach', () => {
    const r = policzona(zTrzemaSniegami('snieg'));
    const wygrane = new Set<string>();

    for (const { nr } of r.rama.model.prety) {
      for (const sila of ['M', 'V', 'N'] as const) {
        for (const znak of [1, -1] as const) {
          const sniegi = skladKombinacji(r, skrajnaNaPrecie(r, 'sgn', sila, nr, znak).kombinacja).filter((s) => s.przypadek.startsWith('snieg'));
          expect(sniegi.length).toBeLessThanOrEqual(1);

          for (const s of sniegi) { expect(s.prety).toBeNull(); wygrane.add(s.przypadek); }
        }
      }
    }

    expect(wygrane.size).toBeGreaterThan(1);
  });
  it('obciążenia tak, jak je położono, to jeden śnieg z grupy', () => {
    const V = (u: Uklad) => {
      const w = policzUklad(u);

      if (!w.ok) throw new Error();
      const s = stanTeraz(w);

      return reakcjaWezla(s, 0).sila[1] + reakcjaWezla(s, 1).sila[1];
    };

    expect(V(zTrzemaSniegami('snieg'))).toBeCloseTo(V(rama), 6);
    expect(V(zTrzemaSniegami())).toBeGreaterThan(V(rama) + 10);
  });
});

it('wiatr z grupy działa w całości: parcie na słup nie występuje bez ssania na drugim', () => {
  const zWiatrem = (grupa?: string): Uklad => zUklad.parse({
    ...rama, przypadki: [rama.przypadki[0]!, zRelacja({ id: 'W', nazwa: 'Wiatr' }, 'wiatr', grupa === undefined ? { dowolnie: true } : { grupa })],
    obciazenia: (['Słup A', 'Słup B'] as const).map((id, i) => ({ id: `w${i}`, przypadek: 'W', rodzaj: 'liniowe', prety: [id], x1: 0, x2: 4, q1: i ? 2 : 5, q2: i ? 2 : 5, pochylenie: 90 })),
  });

  expect(policzona(zWiatrem()).opis.filter((o) => o.zrodlo.id === 'W')).toHaveLength(2);
  const r = policzona(zWiatrem('wiatr'));
  expect(r.opis.filter((o) => o.zrodlo.id === 'W')).toHaveLength(1);
  const zWiatru = [0, 1].flatMap((nr) => ([1, -1] as const).flatMap((znak) => skladKombinacji(r, skrajnaNaPrecie(r, 'sgn', 'M', nr, znak).kombinacja).filter((s) => s.przypadek === 'W')));
  expect(zWiatru.length).toBeGreaterThan(0);
  expect(zWiatru.every((s) => s.prety === null)).toBe(true);
});

it('stałe nie mogą się wykluczać, a jedna grupa ma jedno pochodzenie', () => {
  const zle = (przypadki: Uklad['przypadki']) => zUklad.safeParse({ ...rama, przypadki }).error?.issues.map((i) => i.message).join(' ');
  const [ciezar, snieg, wiatr] = rama.przypadki as [Uklad['przypadki'][number], Uklad['przypadki'][number], Uklad['przypadki'][number]];
  expect(zle([{ ...ciezar, grupa: 'a' }, snieg, wiatr])).toContain('działa zawsze');
  expect(zle([ciezar, zRelacja(snieg, 'snieg', { grupa: 'a' }), zRelacja(wiatr, 'wiatr', { grupa: 'a' })])).toContain('to samo pochodzenie');
});

interface SurowyPrzypadek {
  id: string;
  nazwa: string;
  dzialanie: string;
  grupa?: string;
}

const bledy = (przypadki: readonly SurowyPrzypadek[]) => zUklad.safeParse({ ...rama, przypadki }).error?.issues.map((i) => i.message).join(' ');

describe('śnieg i wiatr bez relacji nie wchodzą do dokumentu', () => {
  const ciezar = { id: 'ciezar', nazwa: '', dzialanie: 'G', ciezarWlasny: true };

  it('schemat danych odrzuca układ, który nie mówi, czy działa zamiast innych', () => {
    for (const dzialanie of ['snieg', 'sniegGory', 'wiatr']) {
      expect(bledy([ciezar, { id: 'K', nazwa: 'Układ', dzialanie }])).toContain('Układ nie mówi, czy wyklucza się z innymi');
    }

    expect(bledy([ciezar, { id: 'Q', nazwa: 'Użytkowe', dzialanie: 'B' }])).not.toContain('nie mówi');
  });

  it('typ odrzuca to samo, zanim cokolwiek się uruchomi', () => {
    interface Snieg { id: string; nazwa: string; dzialanie: 'snieg' }

    expectTypeOf<Snieg>().not.toExtend<Uklad['przypadki'][number]>();
    expectTypeOf<Snieg & { grupa: string }>().toExtend<Uklad['przypadki'][number]>();
    expectTypeOf<Snieg & { dowolnie: true }>().toExtend<Uklad['przypadki'][number]>();
  });

  it('dwa śniegi w różnych grupach działałyby naraz, więc dokument jest zły', () => {
    expect(bledy([ciezar, ...['a', 'b'].map((grupa) => ({ id: grupa, nazwa: '', dzialanie: 'snieg', grupa }))])).toContain('dwa śniegi działałyby naraz');
    expect(bledy([ciezar, { id: 'a', nazwa: '', dzialanie: 'snieg', grupa: 'snieg' }, { id: 'b', nazwa: '', dzialanie: 'wiatr', grupa: 'wiatr' }])).not.toContain('naraz');
  });

  it('dokument z wersji 1 otwiera się i ma ten sam wynik', () => {
    const dzisiejszy = zTrzemaSniegami();
    const stary = { ...dzisiejszy, wersja: 1, przypadki: dzisiejszy.przypadki.map((p) => ({ id: p.id, nazwa: p.nazwa, dzialanie: p.dzialanie, ...(p.ciezarWlasny && { ciezarWlasny: true }), ...(p.obustronny && { obustronny: true }) })) };
    const d = wczytajDokument(JSON.parse(JSON.stringify(stary)));

    if (d.rodzaj !== 'uklad') throw new Error();
    expect(d.uklad).toEqual(dzisiejszy);
    expect(N(d.uklad)).toBeCloseTo(N(dzisiejszy), 9);
  });
});

it('siła podłużna rygla dochodzi z ramy do sprawdzeń, choć na ryglu nic nie leży wzdłuż osi', () => {
  const goly = zbudujGotowy('ramaPortalowa', { podstawa: 'utwierdzona', kalenica: 0 });
  const L = goly.wezly.find((w) => w.id === 'B1')!.x;
  const u = zElementem(goly, rygiel('Rygiel', L));
  // Na słupach rygiel opiera się tak, jak ustawia go ekran.
  const zUkladu = belkaZUkladu(u, 'R');
  const projekt = { ...zUkladu, belka: { ...zUkladu.belka, podpory: przegubowe([0, L], { szerokosc: 500 }, (i) => (i ? 'B1' : 'A1')) } };
  const model = zbudujModel(projekt);
  expect(model.przestrzen).toBeNull();
  const sily = silyBezOdmowy(u, 'R', model);
  const r = policzona(u);
  const nr = r.rama.model.numerPreta.get('Rygiel')!;
  const zRamy = skrajnaNaPrecie(r, 'sgn', 'N', nr, -1).wartosc;
  expect(zRamy).toBeLessThan(-5);
  expect(Math.min(...obwiedniaSgn(model, sily).N!.min)).toBeCloseTo(zRamy, 6);
  const [zN, bez] = [analizuj(projekt, undefined, sily), analizuj(projekt, undefined, sily.map((p) => ({ ...p, sily: { ...p.sily, N: null } })))];

  if (!zN.ok || !bez.ok) throw new Error();
  const MRd = (w: typeof zN) => Math.max(...w.analiza.nosnosci.MRdDol);
  // Ściskanie podnosi nośność na zginanie.
  expect(zN.model.przestrzen).toMatchObject({ N: true, bok: false });
  expect(MRd(zN)).toBeGreaterThan(MRd(bez));
});
