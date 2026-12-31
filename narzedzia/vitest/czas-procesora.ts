import { beforeEach } from 'vitest';

export function pilnujCzasuProcesora(granicaMs: () => number): void {
  beforeEach(({ task }) => {
    if (task.concurrent) {
      return undefined;
    }

    const start = process.cpuUsage();

    return () => {
      const { user, system } = process.cpuUsage(start);

      const zuzyteMs = (user + system) / 1000;

      if (zuzyteMs > granicaMs()) {
        throw new Error(
          `Ten test zajął procesor na ${(zuzyteMs / 1000).toFixed(1)} s, a granica dla tego komputera to ${(granicaMs() / 1000).toFixed(1)} s. Podziel go na mniejsze testy przez it.each.`,
        );
      }
    };
  });
}
