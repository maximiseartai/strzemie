import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';

import { SPOZA_LISTY, ZAPISY, ZNANE, type Wynik, type Zapis, type Zestaw } from './proba.ts';
import { GRUPY, ZESTAWY, zestawZadania, type Grupa, type Zadanie } from './szukaj.ts';

export interface Pomiar {
  readonly grupa: Grupa;
  readonly zestaw: Zestaw;
  readonly zapis: Zapis;
  readonly wynik: Wynik;
}

interface Skutecznosc {
  readonly belek: number;
  readonly pierwszy: number;
  readonly wTrzech: number;
  readonly pewny: number;
  readonly mylnyZPrzekonaniem: number;
  readonly mylnyRaczej: number;
  readonly zaden: number;
}

const NAJWYZEJ_MYLNYCH_Z_PRZEKONANIEM = 0.03;

const NAJMNIEJ_PIERWSZYCH = { 'pełny zapis': 0.8, 'trzy cyfry': 0.7 } as const satisfies Record<Zapis, number>;

const NAJMNIEJ_W_TRZECH = 0.85;

const SZEROKOSC_NAZWY = 38;

export async function zmierz(zadania: readonly Zadanie[], najwyzejWatkow: number): Promise<Pomiar[]> {
  const kolejka = [...zadania];

  const pomiary: Pomiar[] = [];

  await Promise.all(
    Array.from({ length: Math.min(najwyzejWatkow, availableParallelism()) }, async () => {
      const watek = new Worker(new URL('./watek.ts', import.meta.url), { execArgv: ['--import', 'tsx'] });

      for (let zadanie = kolejka.shift(); zadanie !== undefined; zadanie = kolejka.shift()) {
        const { grupa } = zadanie;

        const zestaw = zestawZadania(zadanie);

        const wyniki = await new Promise<Record<Zapis, Wynik>>((gotowe, blad) => {
          watek.once('message', gotowe).once('error', blad);
          watek.postMessage(zadanie);
        });

        watek.removeAllListeners('error');
        pomiary.push(...ZAPISY.map((zapis) => ({ grupa, zestaw, zapis, wynik: wyniki[zapis] })));
      }

      await watek.terminate();
    }),
  );

  return pomiary;
}

function skutecznosc(wyniki: readonly Wynik[]): Skutecznosc {
  const udzial = (warunek: (wynik: Wynik) => boolean): number => wyniki.filter(warunek).length / wyniki.length;

  return {
    belek: wyniki.length,
    pierwszy: udzial(({ miejsce }) => miejsce === 0),
    wTrzech: udzial(({ miejsce }) => miejsce >= 0 && miejsce < 3),
    pewny: udzial(({ wniosek }) => wniosek === 'jeden'),
    mylnyZPrzekonaniem: udzial(({ wniosek, obcy }) => wniosek === 'jeden' && obcy),
    mylnyRaczej: udzial(({ wniosek, obcy }) => wniosek === 'raczej' && obcy),
    zaden: udzial(({ wniosek }) => wniosek === 'zaden'),
  };
}

const procent = (udzial: number): string => `${(100 * udzial).toFixed(1)}%`.padStart(7);

function wypiszWiersz(nazwa: string, pomiary: readonly Pomiar[]): void {
  if (pomiary.length === 0) {
    return;
  }

  const { belek, ...udzialy } = skutecznosc(pomiary.map(({ wynik }) => wynik));

  console.log([nazwa.padEnd(SZEROKOSC_NAZWY), String(belek).padStart(4), ...Object.values(udzialy).map(procent)].join(' '));
}

export function wypisz(pomiary: readonly Pomiar[]): void {
  const zJednymPowodem = pomiary.filter(({ grupa }) => grupa === 'jeden powód');

  const spozaListy = pomiary.filter(({ grupa }) => grupa === 'powód spoza listy');

  console.log(`${'grupa'.padEnd(SZEROKOSC_NAZWY)}    n pierwszy w trzech  pewny  mylny p. mylny r. żaden\n(mylny = wskazał powód, którego nie było: p. „prawie na pewno”, r. „najpewniej”)`);

  for (const grupa of GRUPY) {
    for (const zapis of ZAPISY) {
      wypiszWiersz(`${grupa}, ${zapis}`, pomiary.filter((p) => p.grupa === grupa && p.zapis === zapis));
    }
  }

  if (zJednymPowodem.length > 0) {
    console.log('\nJeden powód, według tego, ile liczb wpisano');

    for (const zestaw of ZESTAWY) {
      for (const zapis of ZAPISY) {
        wypiszWiersz(`${zestaw}, ${zapis}`, zJednymPowodem.filter((p) => p.zestaw === zestaw && p.zapis === zapis));
      }
    }

    console.log('\nJeden powód, każdy z osobna');

    for (const powod of Object.keys(ZNANE)) {
      wypiszWiersz(powod, zJednymPowodem.filter(({ wynik }) => wynik.prawdziwe[0] === powod));
    }
  }

  if (spozaListy.length > 0) {
    console.log('\nSpoza listy');

    for (const powod of Object.keys(SPOZA_LISTY)) {
      wypiszWiersz(powod, spozaListy.filter(({ wynik }) => wynik.prawdziwe[0] === powod));
    }
  }
}

export function pozaProgiem(pomiary: readonly Pomiar[]): string[] {
  return GRUPY.flatMap((grupa) => ZAPISY.map((zapis) => ({ grupa, zapis, wyniki: pomiary.flatMap((p) => (p.grupa === grupa && p.zapis === zapis ? [p.wynik] : [])) }))).flatMap(({ grupa, zapis, wyniki }) => {
    if (wyniki.length === 0) {
      return [];
    }

    const { pierwszy, wTrzech, mylnyZPrzekonaniem } = skutecznosc(wyniki);

    const zaRzadkoTrafia = grupa === 'jeden powód' && (pierwszy < NAJMNIEJ_PIERWSZYCH[zapis] || wTrzech < NAJMNIEJ_W_TRZECH);

    return mylnyZPrzekonaniem > NAJWYZEJ_MYLNYCH_Z_PRZEKONANIEM || zaRzadkoTrafia ? [`POZA PROGIEM: ${grupa}, ${zapis}`] : [];
  });
}
