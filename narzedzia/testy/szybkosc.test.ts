import { spawnSync } from 'node:child_process';
import { globSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { Pomiar } from '../../pakiety/silnik/testy/szybkosc.ts';
import { zmierzNaPrzemian, ZEGAR_PROCESORA, type Zegar } from '../szybkosc/na-przemian.ts';
import { przekroczenieGranicy } from '../szybkosc/granica.ts';
import { czasyFunkcji, najwiekszePrzyrosty } from '../szybkosc/profil.ts';
import { DOKLADANE_RUNDY, dozwoloneWyjatki, kandydatPierwszy, NAJWIECEJ_RUND, PIERWSZE_RUNDY, rozstrzygnij, type Runda, type Wyrok } from '../szybkosc/rozstrzygnij.ts';
import { PLIKI_POMIAROW } from '../szybkosc/umowa.ts';

const KORZEN = join(import.meta.dirname, '../..');

function losowe(ziarno: number): () => number {
  let stan = ziarno;

  return () => {
    stan = (stan * 48_271) % 2_147_483_647;

    return stan / 2_147_483_647;
  };
}

function wyrokPoRundach(spowolnienie: (nr: number) => number): Wyrok {
  const runda = (nr: number): Runda => ({ nr, spowolnienie: spowolnienie(nr) });

  const rundy = Array.from({ length: PIERWSZE_RUNDY }, (_, nr) => runda(nr));

  while (rozstrzygnij(rundy) === 'za duży szum' && rundy.length < NAJWIECEJ_RUND) {
    const od = rundy.length;

    rundy.push(...Array.from({ length: DOKLADANE_RUNDY }, (_, i) => runda(od + i)));
  }

  return rozstrzygnij(rundy);
}

interface Maszyna {
  readonly szum: number;
  readonly wolniejGdyPierwszy?: number;
}

function wyroki(spowolnienie: number, { szum, wolniejGdyPierwszy = 0 }: Maszyna, ile = 2000): Map<Wyrok, number> {
  const los = losowe(20_261_231);

  const zSzumem = (nr: number) => {
    const normalny = Math.sqrt(-2 * Math.log(los())) * Math.cos(2 * Math.PI * los());

    const odstaje = los() < 0.05 ? 0.4 * (los() - 0.5) : 0;

    const kolejnosc = kandydatPierwszy(nr) ? wolniejGdyPierwszy : -wolniejGdyPierwszy;

    return (1 + spowolnienie) * (1 + kolejnosc + szum * normalny + odstaje) - 1;
  };

  const licznik = new Map<Wyrok, number>();

  for (let i = 0; i < ile; i++) {
    const wyrok = wyrokPoRundach(zSzumem);

    licznik.set(wyrok, (licznik.get(wyrok) ?? 0) + 1);
  }

  return licznik;
}

function podstawionyZegar(): Zegar {
  let minelo = 0;

  return {
    teraz: () => minelo,
    zajmij: (ms) => {
      minelo += ms;
    },
  };
}

function zmierzPrace(zwyklyMs: number, przypadki: number) {
  const zegar = podstawionyZegar();

  const slad: string[] = [];

  const wersja = (nazwa: string) => {
    const znane = new Set<number>();

    return {
      sztucznieWolniejszaOCzesc: 0,
      praca: {
        praca: (nr: number) => {
          slad.push(`${nazwa} ${nr}`);
          zegar.zajmij(znane.has(nr % przypadki) ? zwyklyMs : 30);
          znane.add(nr % przypadki);
        },
      },
    };
  };

  return { slad, ...zmierzNaPrzemian(wersja('main'), wersja('kandydat'), przypadki, false, zegar) };
}

describe('ostrzeżenie o granicy w ms', () => {
  it.each([
    ['maszyna trzy razy wolniejsza, nic się nie zmieniło', 116, 117, false, undefined],
    ['maszyna trzy razy wolniejsza, kandydat przekroczył granicę', 58, 63, false, 'w której main się mieści: tu 58,0 → 63,0 ms'],
    ['Mac, na którym ustalono granice: przekroczone już na main', 70, 71, true, 'trwa 71,0 ms, a granica to 60 ms'],
    ['Mac, na którym ustalono granice: w normie', 40, 41, true, undefined],
    ['kandydat szybszy, mieści się', 70, 50, true, undefined],
  ])('%s', (_, dawnaMs, kandydatMs, graniceUstalonoNaTakimKomputerze, tresc) => {
    const ostrzezenie = przekroczenieGranicy({ dawnaMs, kandydatMs, granicaMs: 60, granicaTegoKomputeraMs: 60, graniceUstalonoNaTakimKomputerze });

    expect(ostrzezenie).toEqual(tresc === undefined ? undefined : expect.stringContaining(tresc));
  });
});

describe('wyrok z rund', () => {
  it.each([
    [11, -1],
    [12, 0],
    [16, 1],
    [40, 8],
    [100, 32],
  ])('przy %i rundach wolno mieć %i wyjątków', (rund, wyjatkow) => {
    expect(dozwoloneWyjatki(rund)).toBe(wyjatkow);
  });

  it('ta sama wersja przechodzi zawsze, także gdy co dwudziesta runda odstaje', () => {
    expect(wyroki(0, { szum: 0.06 })).toEqual(new Map([['w normie', 2000]]));
  });

  it('ta sama wersja przechodzi zawsze także na bardzo zajętym komputerze, gdy odstaje co dziesiąta runda', () => {
    expect(wyroki(0, { szum: 0.08 })).toEqual(new Map([['w normie', 2000]]));
  });

  it('dokładane rundy zajmują po równo trzy rdzenie maszyny GitHuba i obie kolejności, a kończą się równo na największej liczbie', () => {
    expect([DOKLADANE_RUNDY % 3, DOKLADANE_RUNDY % 2, (NAJWIECEJ_RUND - PIERWSZE_RUNDY) % DOKLADANE_RUNDY]).toEqual([0, 0, 0]);
  });

  it('spowolnienie o 20% wychodzi zawsze', () => {
    expect(wyroki(0.2, { szum: 0.06 })).toEqual(new Map([['wolniejszy', 2000]]));
  });

  it('wersja uruchomiona jako pierwsza bywa o 9% wolniejsza, a wyrok od tego nie zależy', () => {
    const maszyna = { szum: 0.06, wolniejGdyPierwszy: 0.09 };

    expect(wyroki(0, maszyna)).toEqual(new Map([['w normie', 2000]]));
    expect(wyroki(0.2, maszyna)).toEqual(new Map([['wolniejszy', 2000]]));
  });

  it('gdy szum jest większy od różnicy, wynikiem jest szum, a nie zgoda', () => {
    expect(wyroki(0.1, { szum: 0.3 }).get('za duży szum')).toBeGreaterThan(1640);
  });

  it('na bardzo nierównej maszynie ta sama wersja przechodzi dzięki medianie, a spowolnienie o 20% nie', () => {
    const taSama = wyroki(0, { szum: 0.3 });

    expect((taSama.get('w normie') ?? 0) + (taSama.get('w normie mimo szumu') ?? 0)).toBeGreaterThan(1700);
    expect(taSama.get('wolniejszy') ?? 0).toBe(0);
    expect(wyroki(0.2, { szum: 0.3 }).get('w normie mimo szumu') ?? 0).toBeLessThan(6);
  });
});

const funkcja = (nazwa: string, ms: number) => ({ funkcja: nazwa, ms });

describe('co urosło', () => {
  it('wymienia funkcje od największego przyrostu, także nowe, a pomija te, które stoją', () => {
    expect(najwiekszePrzyrosty([funkcja('stoi', 5), funkcja('rosnie', 1)], [funkcja('stoi', 5.001), funkcja('rosnie', 1.4), funkcja('nowa', 2)]).map((przyrost) => przyrost.funkcja)).toEqual(['nowa', 'rosnie']);
  });

  it('liczy czas własny z próbek i dzieli go przez liczbę powtórzeń', () => {
    const profil = {
      nodes: [{ id: 1, callFrame: { functionName: 'nosnosc', url: 'file:///repo/pakiety/a.ts', lineNumber: 4 } }, { id: 2, callFrame: { functionName: '', url: '', lineNumber: -1 } }],
      samples: [1, 1, 2],
      timeDeltas: [1000, 3000, 2000],
    };

    expect(czasyFunkcji(JSON.stringify({ razy: 2, profil }), '/repo')).toEqual([funkcja('nosnosc pakiety/a.ts', 2), funkcja('(bez nazwy) Node', 1)]);
  });
});

describe('pomiar na przemian, z podstawionym zegarem', () => {
  it.each([
    ['ciężkie zadanie, jedno na porcję', 3],
    ['lekkie zadanie, pięć na porcję, czyli tyle co przypadków', 0.4],
  ])('%s: pierwsze spotkanie przypadku się nie liczy, a każdy przypadek ma swój czas', (_, zwyklyMs) => {
    const { spowolnienie, najkrotszeKandydata } = zmierzPrace(zwyklyMs, 5);

    expect(spowolnienie).toBeCloseTo(0, 9);
    expect(najkrotszeKandydata.map(([przypadek]) => przypadek).toSorted((a, b) => a - b)).toEqual([0, 1, 2, 3, 4]);

    for (const [, ms] of najkrotszeKandydata) {
      expect(ms).toBeCloseTo(zwyklyMs, 9);
    }
  });

  it('obie wersje dostają te same numery, a kolejność to main, kandydat, kandydat, main', () => {
    const { slad } = zmierzPrace(3, 5);

    const numery = (nazwa: string) => slad.flatMap((wpis) => (wpis.startsWith(`${nazwa} `) ? [wpis.slice(nazwa.length + 1)] : []));

    expect(slad.slice(-4).map((wpis) => wpis.split(' ')[0])).toEqual(['main', 'kandydat', 'kandydat', 'main']);
    expect(numery('main')).toEqual(numery('kandydat'));
  });

  it('zegar, który nie widzi pracy, to błąd, a nie pętla bez końca', () => {
    let minelo = 0;

    const praca = {
      praca: () => {
        minelo += 0.2;
      },
    };

    const wersja = { praca, sztucznieWolniejszaOCzesc: 0 };

    expect(() => zmierzNaPrzemian(wersja, wersja, 1, true, { teraz: () => Math.floor(minelo / 4) * 4, zajmij: () => {} })).toThrow('nie widzi tak krótkiej pracy');
  });

  it('prawdziwy zegar procesora widzi pracę krótszą niż dziesiąta część milisekundy', () => {
    const odczyty = Array.from({ length: 200 }, () => {
      const start = ZEGAR_PROCESORA.teraz();

      const koniec = performance.now() + 0.05;

      while (performance.now() < koniec) {
        Math.cbrt(koniec);
      }

      return ZEGAR_PROCESORA.teraz() - start;
    });

    expect(odczyty.filter((ms) => ms > 0).length).toBeGreaterThan(190);
  });

  it.each([true, false])('sztuczne spowolnienie o połowę to dokładnie połowa, kandydat pierwszy: %s', (pierwszyKandydat) => {
    const zegar = podstawionyZegar();

    const praca = {
      praca: () => {
        zegar.zajmij(2);
      },
    };

    const { spowolnienie } = zmierzNaPrzemian({ praca, sztucznieWolniejszaOCzesc: 0 }, { praca, sztucznieWolniejszaOCzesc: 0.5 }, 1, pierwszyKandydat, zegar);

    expect(spowolnienie).toBeCloseTo(0.5, 9);
  });
});

describe('pomiary pakietów i ekranu', async () => {
  const pomiary = (
    await Promise.all(
      globSync(PLIKI_POMIAROW, { cwd: KORZEN }).map(async (plik) => {
        const { POMIARY }: { readonly POMIARY: readonly Pomiar[] } = await import(join(KORZEN, plik));

        return POMIARY;
      }),
    )
  ).flat();

  it('nie importują Vitesta, bo druga jego kopia obok kodu z main wywraca wczytanie', () => {
    const BEZ_VITESTA = `
      import { registerHooks } from 'node:module';
      registerHooks({ resolve: (nazwa, kontekst, dalej) => {
        if (nazwa === 'vitest' || nazwa.startsWith('vitest/')) throw new Error('Vitest w pomiarach: ' + kontekst.parentURL);
        return dalej(nazwa, kontekst);
      } });`;

    for (const plik of globSync(PLIKI_POMIAROW, { cwd: KORZEN })) {
      const { status, stderr } = spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(BEZ_VITESTA)}`, join(KORZEN, plik)], { encoding: 'utf8' });

      expect(stderr, plik).not.toContain('Vitest w pomiarach');
      expect(status, plik).toBe(0);
    }
  });

  it('mają różne nazwy, bo po nazwie szuka się ich na main', () => {
    expect(new Set(pomiary.map(({ nazwa }) => nazwa)).size).toBe(pomiary.length);
    expect(pomiary.length).toBeGreaterThanOrEqual(29);
  });

  it.each(pomiary)('$nazwa: liczy się bez błędu w każdym przypadku', ({ przygotuj, przypadki = 1, grupy = 1 }) => {
    for (let grupa = 0; grupa < grupy; grupa++) {
      const { przed, praca } = przygotuj(grupa);

      for (let nr = 0; nr <= przypadki; nr++) {
        przed?.(nr);
        praca(nr);
      }
    }
  });
});
