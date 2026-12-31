import { afterAll, beforeEach } from 'vitest';

const OSTRZEGAJ_OD_CZESCI_GRANICY = 2 / 3;

interface Zmierzone {
  readonly co: string;
  readonly ms: number;
  readonly granica: string;
  readonly granicaMs: number;
  readonly rada: string;
}

const sekundy = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;

function ocen({ co, ms, granica, granicaMs, rada }: Zmierzone): void {
  if (ms <= OSTRZEGAJ_OD_CZESCI_GRANICY * granicaMs) {
    return;
  }

  const opis = `${co} ${sekundy(ms)}, a ${granica} to ${sekundy(granicaMs)}. ${rada}`;

  if (ms > granicaMs) {
    throw new Error(opis);
  }

  console.warn(`Blisko granicy: ${opis}`);
}

export function pilnujCzasuProcesora(granicaMs: () => number): void {
  beforeEach(({ task }) => {
    if (task.concurrent) {
      return undefined;
    }

    const start = process.cpuUsage();

    return () => {
      const { user, system } = process.cpuUsage(start);

      ocen({ co: `„${task.name}” zajął procesor na`, ms: (user + system) / 1000, granica: 'granica dla tego komputera', granicaMs: granicaMs(), rada: 'Podziel go na mniejsze testy przez it.each.' });
    };
  });
}

export function pilnujCzasuPliku(granicaMs: number): void {
  const start = performance.now();

  afterAll(() => {
    ocen({ co: 'Ten plik testów trwał', ms: performance.now() - start, granica: 'granica dla pliku na GitHubie', granicaMs, rada: 'Policz wspólny wynik raz, a resztę podziel na pliki według tematu.' });
  });
}
