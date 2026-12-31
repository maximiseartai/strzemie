/** Czyja to historia: na stronie z dowolnym przekrojem cofa się przekrój, w zadaniach z mechaniki najpierw zadanie, a wszędzie indziej belka albo konstrukcja z prętów. Przycisk i skrót pytają tu, więc zawsze robią to samo. */
import { useSyncExternalStore } from 'react';
import * as przekroj from '../klocki/stan.ts';
import { cofnijNaEkranie, ponowNaEkranie, useMoznaCofnac, useMoznaPonowic } from '../stan/dokument.ts';
import { useHistoriaZadania } from '../stan/historia-zadania.ts';
import type { Kierunek } from '../stan/kroki.ts';
import { useWidok } from '../stan/widok.ts';

type Historia = Readonly<Record<Kierunek, () => void>>;

const dokument: Historia = { cofnij: cofnijNaEkranie, ponow: ponowNaEkranie };

const najpierwZadanie = (kierunek: Kierunek) => (): void => {
  if (!useHistoriaZadania.getState().krok(kierunek)) dokument[kierunek]();
};

const zadanie: Historia = { cofnij: najpierwZadanie('cofnij'), ponow: najpierwZadanie('ponow') };

export function historia(): Historia {
  const { strona } = useWidok.getState();

  return strona === 'klocki' ? przekroj : strona === 'przemieszczenia' ? zadanie : dokument;
}

function useMoznaWZadaniu(kierunek: Kierunek): boolean {
  const { mozna, naZmiane } = useHistoriaZadania();
  const czytaj = () => mozna(kierunek);

  return useSyncExternalStore(naZmiane, czytaj, czytaj);
}

export function useHistoria(): Readonly<Record<Kierunek, boolean>> {
  const strona = useWidok((s) => s.strona);
  const zKlockow = { cofnij: przekroj.useKlocki((s) => s.przeszlosc.length > 0), ponow: przekroj.useKlocki((s) => s.przyszlosc.length > 0) };
  const zDokumentu = { cofnij: useMoznaCofnac(), ponow: useMoznaPonowic() };
  const zZadania = { cofnij: useMoznaWZadaniu('cofnij'), ponow: useMoznaWZadaniu('ponow') };

  if (strona === 'klocki') return zKlockow;

  return strona === 'przemieszczenia' ? { cofnij: zZadania.cofnij || zDokumentu.cofnij, ponow: zZadania.ponow || zDokumentu.ponow } : zDokumentu;
}
