import { dokument } from '../src/stan/dokument.ts';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { DROGI_POLECEN, DROGI_PRZENOSZENIA, OPOWIESCI, OPOWIESCI_PRZENOSZENIA, rozdziel, skrotModelu, skrotZapisany, type Droga } from './agent-model/drogi.ts';
import { Program, przejdz } from './agent-model/program.ts';
import { przenies, Przenoszenie } from './agent-model/przenoszenie.ts';

beforeAll(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }); });

afterAll(() => { vi.useRealTimers(); });

afterEach(() => { vi.unstubAllGlobals(); });

const polecenieDrogi = ({ kroki }: Droga): string => rozdziel(kroki.find((k) => k.startsWith('AgentZleca')) ?? '').dopisek || 'bez polecenia';

async function roznice({ start, kroki }: Droga): Promise<string | null> {
  const program = new Program();

  try {
    const przebieg = await przejdz(program, start, kroki);
    const ostatni = przebieg.at(-1);

    return ostatni === undefined || ostatni.model === ostatni.program ? null : `${przebieg.map((p) => p.krok).join(', ')} (${JSON.stringify(start)})\n  model:   ${ostatni.model}\n  program: ${ostatni.program}`;
  } finally {
    await program.zamknij();
  }
}

it('drogi pochodzą z tego modelu, który jest w repo', () => expect(skrotZapisany, 'Uruchom: node .agents/skills/verify-agent/model/drogi.mjs').toBe(skrotModelu()));

describe('program robi krok w krok to, co model', () => {
  it.each(Object.entries(Object.groupBy(DROGI_POLECEN, polecenieDrogi)))('%s', async (_, drogi = []) => {
    const zle: string[] = [];

    for (const droga of drogi) {
      const roznica = await roznice(droga);

      if (roznica !== null) zle.push(roznica);
    }

    expect(zle.slice(0, 6), `${zle.length} z ${drogi.length} dróg`).toEqual([]);
  });
});

interface Skutek {
  readonly obietnica: string;
  readonly agentSlyszy: RegExp;
  readonly aNaprawde: (p: Program) => boolean | Promise<boolean>;
}

const naEkranie = (nazwa: string): boolean => dokument().tresc.nazwa === nazwa;

interface Skutki {
  readonly [opowiesc: string]: Skutek;
}

const ZNANE: Skutki = {
  'kopia się zapisała, ale odpowiedź zginęła': { obietnica: 'KopiiNieMa', agentSlyszy: /^Nie zapisano kopii/, aNaprawde: (p) => p.naLiscie().includes('Kopia') },
  'odświeżasz okno, zanim agent doczyta belkę, którą właśnie otworzył': { obietnica: 'PoZmianieNieMowiNic', agentSlyszy: /Nic nie zrobiono/, aNaprawde: () => naEkranie('Od agenta') },
  'program pada, gdy nowy proces agenta otworzył belkę': { obietnica: 'PoUrwaniuNieMowiNic', agentSlyszy: /Nic nie zrobiono/, aNaprawde: () => naEkranie('Od agenta') },
  'otwierasz inną belkę, gdy agent robi kopię': {
    obietnica: 'WersjaMowiOZnanym', agentSlyszy: /^zrobiono$/, aNaprawde: async (p) => {
      await p.nastepnaZmianaAgenta();

      return naEkranie('Inna') && dokument().tresc.agent?.length === 1;
    },
  },
};

describe('opowieści', () => {
  it.each(Object.entries(OPOWIESCI))('%s', async (_, droga) => { expect(await roznice(droga)).toBeNull(); });
  it.each(Object.entries(ZNANE))('znane naruszenie: %s', async (nazwa, { agentSlyszy, aNaprawde }) => {
    const droga = OPOWIESCI[nazwa];
    const program = new Program();

    if (!droga) throw new Error('Model nie zna tej opowieści.');

    try {
      await przejdz(program, droga.start, droga.kroki);
      expect(program.tekst).toMatch(agentSlyszy);
      expect(await aNaprawde(program), 'Program już tego nie robi. Usuń wpis z listy znanych i z opis.json, a obietnicy daj mutację.').toBe(true);
    } finally {
      await program.zamknij();
    }
  });
});

async function roznicePrzenoszenia(kroki: readonly string[]): Promise<string | null> {
  const p = new Przenoszenie();

  try {
    return await przenies(p, kroki);
  } finally {
    p.zamknij();
  }
}

describe('praca bez okna przechodzi do okna tak, jak w modelu', () => {
  it('drogi', async () => {
    const zle: string[] = [];

    for (const { kroki } of DROGI_PRZENOSZENIA) {
      const roznica = await roznicePrzenoszenia(kroki);

      if (roznica !== null) zle.push(roznica);
    }

    expect(zle.slice(0, 6), `${zle.length} z ${DROGI_PRZENOSZENIA.length} dróg`).toEqual([]);
  });
  it.each(Object.entries(OPOWIESCI_PRZENOSZENIA))('%s', async (_, { kroki }) => { expect(await roznicePrzenoszenia(kroki)).toBeNull(); });
});
