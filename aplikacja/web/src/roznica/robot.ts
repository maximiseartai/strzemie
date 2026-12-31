/** Plik z Robota w trakcie wczytywania: co w nim jest, który ciąg prętów ma być belką i czym jest każdy przypadek obciążenia. */
import { create } from 'zustand';
import {
  belkaZRobota, ciagiPretow, czytajStr, dekoduj, dzialanieZNazwy, type CiagPretow, type IdOddzialywania, type ModelStr, type Projekt, type Wczytane,
} from '@strzemie/silnik';
import { otworzPlik } from '../api/zapis.ts';
import { useWidok } from '../stan/widok.ts';
import { ramaZPliku, type RamaZPliku } from './rama.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export type WyborDzialania = IdOddzialywania | 'pomin' | 'nieWiem';

interface StanRobota {
  plik: { nazwa: string; model: ModelStr; ciagi: CiagPretow[] } | null;
  rama: RamaZPliku | null;
  problem: string | null;
  ciag: number;
  dzialania: Record<number, WyborDzialania>;
}

const PUSTY: StanRobota = { plik: null, rama: null, problem: null, ciag: 0, dzialania: {} };
export const useRobot = create<StanRobota>(() => PUSTY);

export async function wczytajPlik(plik: File): Promise<void> {
  useWidok.setState({ strona: 'robot' });
  if (/\.rtd$/i.test(plik.name)) {
    useRobot.setState({ ...PUSTY, problem: 'To plik .rtd, a jego nikt poza Robotem nie przeczyta. Zapisz w Robocie ten sam model jako .str.' });
    return;
  }

  const odczyt = await ramaZPliku(plik);
  const rama = odczyt.ok ? odczyt.rama : null;

  if (/\.xlsx$/i.test(plik.name)) {
    useRobot.setState({ ...PUSTY, rama, problem: odczyt.ok ? null : odczyt.powod });
    return;
  }

  const model = czytajStr(dekoduj(new Uint8Array(await plik.arrayBuffer())));
  if (!model) {
    useRobot.setState({ ...PUSTY, problem: `Plik „${plik.name}” nie jest plikiem tekstowym z Robota.` });
    return;
  }

  const ciagi = ciagiPretow(model);
  useRobot.setState({
    ciag: 0, rama, problem: odczyt.ok ? null : odczyt.powod,
    plik: ciagi.length === 0 ? null : { nazwa: plik.name, model, ciagi },
    dzialania: Object.fromEntries(model.przypadki.map((c) => [c.nr, dzialanieZNazwy(c.nazwa) ?? 'nieWiem'])),
  });
}

export function belka({ plik, ciag, dzialania }: StanRobota): Wczytane<Projekt> | null {
  if (!plik) return null;
  const wybrane = new Map(Object.entries(dzialania).flatMap(([nr, d]) => (d === 'pomin' || d === 'nieWiem' ? [] : [[Number(nr), d] as const])));
  return belkaZRobota(plik.model, wymagane(plik.ciagi[ciag], 'wybrany ciąg prętów'), wybrane, plik.nazwa.replace(/\.str$/i, ''));
}

/** Ta sama droga co przy otwieraniu pliku projektu: poprzednia belka zapisuje się, a nowa ma własną historię. */
export async function otworzBelke(projekt: Projekt): Promise<void> {
  await otworzPlik(new File([JSON.stringify(projekt)], `${projekt.nazwa}.json`));
  useRobot.setState(PUSTY);
}
