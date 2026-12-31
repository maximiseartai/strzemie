declare global {
  namespace NodeJS {
    interface Process {
      reallyExit(kod: number): void;
    }
  }
}

export interface StanPrzyKoncu {
  readonly system: NodeJS.Platform;
  readonly programWystartowal: boolean;
  readonly wszystkoWBazie: boolean;
}

export function mozeSkonczycOdRazu({ system, programWystartowal, wszystkoWBazie }: StanPrzyKoncu): boolean {
  const wiszacyProcesBlokujeNastepneUruchomienie = system === 'darwin';

  return wiszacyProcesBlokujeNastepneUruchomienie && programWystartowal && wszystkoWBazie;
}

export function skonczBezPorzadkowElectrona(): void {
  process.reallyExit(0);
}
