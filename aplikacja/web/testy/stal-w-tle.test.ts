import { niepoliczoneStalowe, skrotPretaStalowego, stalowe, ustawStalPreta, type SkrotPreta } from '@strzemie/edycja/belka-stalowa';
import { ustawProfil } from '@strzemie/edycja/uklad';
import { ramaWielopietrowa, type Uklad } from '@strzemie/uklady';
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { otworzUklad, useUklad } from '../src/stan/uklad.ts';
import { ocenPorcjami, useOceny, type OcenaRygla } from '../src/uklad/oceny.ts';
import type { UmowaStali } from '../src/uklad/stal-w-tle.ts';
import { pracownikWTescie, reczneWatki } from './reczny-watek.ts';
import { naEkranie, strona } from './strona-w-pamieci.ts';

const watki = reczneWatki<UmowaStali['pytanie'], UmowaStali['kawalek']>();

function zeStali(przesla: 1 | 2, uzytkowe: number): Uklad {
  const u = ramaWielopietrowa({ przesla, rozpietosc: 6, pietra: przesla, wysokosc: 3.5, ramy: 1, rozstaw: 5, uzytkowe, wiatr: 6 });

  return ustawProfil(u, new Set(u.prety.map((p) => p.id)), 'HEB 240');
}

const wWatku = (u: Uklad, ids: readonly string[]): SkrotPreta[] => {
  const kopia = structuredClone(u);

  return structuredClone(ids.map((id): SkrotPreta => [id, skrotPretaStalowego(kopia, id)]));
};

const naMiejscu = (u: Uklad): Promise<OcenaRygla[]> => new Promise((gotowe) => { ocenPorcjami(structuredClone(u), gotowe); });

const Oceny = ({ u }: { u: Uklad }) => {
  const { oceny, postepStali } = useOceny(u);

  return createElement('p', null, postepStali ? `${postepStali.policzono} z ${postepStali.wszystkich}` : oceny.map((o) => o.zdanie).join('; '));
};

const otwarte: (() => void)[] = [];

function pokaz(u: Uklad) {
  otworzUklad(u);
  const ekran = strona(Oceny);
  otwarte.push(ekran.zamknij);

  ekran.pokaz({ u });

  return ekran;
}

const zdania = (oceny: readonly OcenaRygla[]): string => oceny.map((o) => o.zdanie).join('; ');

beforeEach(watki.podstaw);

afterEach(() => {
  for (const zamknij of otwarte.splice(0)) zamknij();

  while (watki.czekaja().length > 0) naEkranie(() => watki.liczacy().wywrocSie());
  useUklad.setState({ uklad: null });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ocena prętów stalowych w tle', () => {
  it('mała rama liczy się od razu i nie budzi wątku', async () => {
    const przed = watki.wszystkie.length;
    const u = zeStali(1, 21);
    const ekran = pokaz(u);
    const oczekiwane = zdania(await naMiejscu(u));

    await vi.waitFor(() => { expect(ekran.tekst()).toBe(oczekiwane); });
    expect(watki.wszystkie).toHaveLength(przed);
  });

  it('duża rama pokazuje, ile prętów już policzono, a zdania z wątku są takie jak liczone na miejscu', async () => {
    const u = zeStali(2, 22);
    const wszystkich = stalowe(u).length;
    const ekran = pokaz(u);
    const watek = watki.liczacy();

    expect(ekran.tekst()).toBe(`0 z ${wszystkich}`);
    naEkranie(() => watek.oddajKawalek(({ u: rama, brakuje }) => wWatku(rama, brakuje.slice(0, 4))));
    expect(ekran.tekst()).toBe(`4 z ${wszystkich}`);
    naEkranie(() => watek.oddaj(({ u: rama, brakuje }) => wWatku(rama, brakuje.slice(4))));
    expect(niepoliczoneStalowe(u)).toEqual([]);

    const oczekiwane = zdania(await naMiejscu(u));
    await vi.waitFor(() => { expect(ekran.tekst()).toBe(oczekiwane); });
  });

  it('po zmianie gatunku jednego pręta liczy się tylko ten pręt, bez wątku', async () => {
    const u = zeStali(2, 23);
    const ekran = pokaz(u);
    naEkranie(() => watki.liczacy().oddaj(({ u: rama, brakuje }) => wWatku(rama, brakuje)));
    const po = ustawStalPreta(u, stalowe(u).slice(0, 1).flatMap((e) => e.prety), { gatunek: 'S460' });

    expect(niepoliczoneStalowe(po)).toHaveLength(1);
    naEkranie(() => otworzUklad(po));
    ekran.pokaz({ u: po });
    expect(watki.czekaja()).toEqual([]);

    const oczekiwane = zdania(await naMiejscu(po));
    await vi.waitFor(() => { expect(ekran.tekst()).toBe(oczekiwane); });
  });

  it('zmiana w trakcie liczenia nie wyrzuca prętów, które wątek już oddał', () => {
    const u = zeStali(2, 24);
    const ekran = pokaz(u);
    const watek = watki.liczacy();
    naEkranie(() => watek.oddajKawalek(({ u: rama, brakuje }) => wWatku(rama, brakuje.slice(0, 1))));
    const po = { ...u, elementy: [...(u.elementy ?? [])], nazwa: 'Inna nazwa' };
    ekran.pokaz({ u: po });
    naEkranie(() => watek.skonczPoKawalku());

    expect(watki.liczacy().dostarczone.at(-1)?.brakuje).toHaveLength(stalowe(u).length - 1);
  });

  it('wątek oddaje pręty porcjami, każdy raz, i z tymi samymi liczbami co na miejscu', async () => {
    const u = zeStali(2, 26);
    const ids = stalowe(u).map((e) => e.id);
    let teraz = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (teraz += 200));
    const { zlec, wyslane } = pracownikWTescie<UmowaStali['pytanie'], UmowaStali['kawalek']>();
    await import('../src/uklad/stal-w-tle.worker.ts');
    zlec({ co: 'policz', pytanie: { u, brakuje: ids } });
    await vi.waitFor(() => { expect(wyslane.at(-1)?.co).toBe('calosc'); }, 15_000);
    const oddane = wyslane.flatMap((w) => ('wynik' in w ? w.wynik : []));

    expect(wyslane.filter((w) => w.co === 'kawalek').length).toBeGreaterThan(2);
    expect(oddane).toEqual(wWatku(u, ids));
  });

  it('gdy wątek pada dwa razy, pręty i tak są ocenione', async () => {
    const u = zeStali(2, 25);
    const ekran = pokaz(u);
    naEkranie(() => watki.liczacy().wywrocSie());
    naEkranie(() => watki.liczacy().wywrocSie());
    const oczekiwane = zdania(await naMiejscu(u));

    await vi.waitFor(() => { expect(ekran.tekst()).toBe(oczekiwane); }, 15_000);
  });
});
