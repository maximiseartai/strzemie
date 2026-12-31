import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Projekt } from '@strzemie/silnik';
import { jestRuchem, zbadaj, type Badanie } from '../stan/liczydlo.ts';
import type { MozliwaPomylka } from './licz.ts';
import { utworzWspolnyPokaz, type BadanaBelka, type BadanyOdcinek, type WspolnyPokaz } from './wspolny-pokaz.ts';
import { wymagane } from '@strzemie/silnik/krotki';

interface DoZbadania {
  kto: string;
  projekt: Projekt;
  doMnoznika: number | null;
  nosnoscScinaniaRazy: number;
}

export type StanPokazu = { co: 'liczy' } | { co: 'gotowy'; pokaz: WspolnyPokaz } | { co: 'bezRuchu'; powod: string };

const LICZY: StanPokazu = { co: 'liczy' };

const NAJDLUZSZA_KLATKA_S = 0.1;

function doZbadania(projekt: Projekt, { droga, nosnoscScinaniaRazy }: MozliwaPomylka): DoZbadania[] {
  return [
    { kto: 'pomylka-projekt', projekt, doMnoznika: null, nosnoscScinaniaRazy: 1 },
    ...droga.map((o, i): DoZbadania => ({ kto: `pomylka-${i}`, projekt: o.projekt, doMnoznika: i < droga.length - 1 ? o.doMnoznika : null, nosnoscScinaniaRazy })),
  ];
}

function odcinek({ projekt, doMnoznika }: DoZbadania, { proba, powod, ruch }: Badanie): BadanyOdcinek | null {
  if (!proba || !jestRuchem(ruch)) return null;

  return { projekt, proba, ...ruch, podWlasnymCiezarem: powod !== null, doMnoznika: doMnoznika ?? (powod === null ? proba.mnoznikGraniczny : 0) };
}

const zlozone = ([pierwszy, ...reszta]: readonly BadanyOdcinek[]): BadanaBelka => [wymagane(pierwszy, 'pierwszy odcinek belki'), ...reszta];

export function useWspolnyPokaz(projekt: Projekt, czynna: MozliwaPomylka | null): StanPokazu {
  const [policzony, ustaw] = useState<{ dla: MozliwaPomylka; stan: StanPokazu } | null>(null);

  useEffect(() => {
    if (!czynna) return undefined;

    let aktualne = true;
    const zlecenia = doZbadania(projekt, czynna);
    const gotowe = new Map<string, BadanyOdcinek>();

    for (const z of zlecenia) {
      zbadaj(z.kto, z.projekt, 'srednie', 'zawsze', (badanie) => {
        if (!aktualne) return;

        if (!badanie.proba || badanie.ruch === 'przerwany' || badanie.ruch === 'awaria') {
          ustaw({ dla: czynna, stan: { co: 'bezRuchu', powod: badanie.ruch === 'awaria' ? 'Nie udało się policzyć, jak ta belka pęka.' : 'Ta belka jest za cienka, żeby pokazać, jak pęka.' } });

          return;
        }

        const o = odcinek(z, badanie);

        if (!o) return;

        gotowe.set(z.kto, o);

        const [pierwszy, ...zPomylka] = zlecenia.flatMap((q) => gotowe.get(q.kto) ?? []);

        if (pierwszy && zPomylka.length === zlecenia.length - 1) ustaw({ dla: czynna, stan: { co: 'gotowy', pokaz: utworzWspolnyPokaz([pierwszy], zlozone(zPomylka)) } });
      }, z.nosnoscScinaniaRazy);
    }

    return () => { aktualne = false; };
  }, [projekt, czynna]);

  const stan = policzony !== null && policzony.dla === czynna ? policzony.stan : LICZY;
  const pokaz = stan.co === 'gotowy' ? stan.pokaz : null;

  useZegar(pokaz);

  return stan;
}

const bezSluchania = (): (() => void) => () => undefined;

export function useZPokazu<T>(pokaz: WspolnyPokaz | null, odczyt: (p: WspolnyPokaz) => T, bezPokazu: T): T {
  return useSyncExternalStore(pokaz?.sluchaj ?? bezSluchania, () => (pokaz ? odczyt(pokaz) : bezPokazu));
}

function useZegar(pokaz: WspolnyPokaz | null): void {
  const gra = useZPokazu(pokaz, (p) => p.stan === 'gra', false);

  useEffect(() => {
    if (!gra || !pokaz) return undefined;

    let poprzednia = performance.now();

    const klatka = (teraz: number): void => {
      pokaz.krok(Math.min(Math.max((teraz - poprzednia) / 1000, 0), NAJDLUZSZA_KLATKA_S));
      poprzednia = teraz;
      id = requestAnimationFrame(klatka);
    };

    let id = requestAnimationFrame(klatka);

    return () => cancelAnimationFrame(id);
  }, [gra, pokaz]);
}
