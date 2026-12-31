/// <reference lib="webworker" />
/** Wątek zadań. Między kawałkami sprawdza, czy nie przyszło nowsze zlecenie. */
import { licz, type Postep, type Zlecenie } from './licz.ts';
import { zNaszegoWatku } from '../stan/watek.ts';

declare const self: DedicatedWorkerGlobalScope;

let najnowsze = 0;

self.onmessage = zNaszegoWatku<{ nr: number; zlecenie: Zlecenie }>(async ({ nr, zlecenie }) => {
  najnowsze = nr;
  for (const postep of licz(zlecenie)) {
    self.postMessage({ nr, postep } satisfies { nr: number; postep: Postep });
    await new Promise((dalej) => setTimeout(dalej));
    if (najnowsze !== nr) return;
  }
});
