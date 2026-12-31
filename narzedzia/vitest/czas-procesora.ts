import { beforeEach } from 'vitest';

const OSTRZEGAJ_OD_CZESCI_GRANICY = 2 / 3;

export function pilnujCzasuProcesora(granicaMs: () => number): void {
  beforeEach(({ task }) => {
    if (task.concurrent) {
      return undefined;
    }

    const start = process.cpuUsage();

    return () => {
      const { user, system } = process.cpuUsage(start);

      const zuzyteMs = (user + system) / 1000;

      if (zuzyteMs <= OSTRZEGAJ_OD_CZESCI_GRANICY * granicaMs()) {
        return;
      }

      const opis = `„${task.name}” zajął procesor na ${(zuzyteMs / 1000).toFixed(1)} s, a granica dla tego komputera to ${(granicaMs() / 1000).toFixed(1)} s. Podziel go na mniejsze testy przez it.each.`;

      if (zuzyteMs > granicaMs()) {
        throw new Error(opis);
      }

      console.warn(`Blisko granicy: ${opis}`);
    };
  });
}
