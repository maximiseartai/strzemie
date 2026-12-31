import { odczytaj } from '@strzemie/silnik/granica';
import { z } from 'zod';
import { W_PRZEGLADARCE } from '../api/zapis.ts';

const zWlacznik = z.object({ wlaczony: z.boolean() });

export const MA_AGENTA = !W_PRZEGLADARCE;

export async function sprawdzAgenta(): Promise<void> {
  if (!MA_AGENTA) return;
  const odp = await fetch('/api/agent').catch(() => null);
  const stan = odp?.ok ? odczytaj(zWlacznik, await odp.json().catch(() => null)) : null;

  if (stan?.ok && stan.dane.wlaczony) await (await import('./polaczenie.ts')).polacz();
}

const sprawdz = (): void => void sprawdzAgenta();

export function sluchajAgenta(): () => void {
  sprawdz();
  window.addEventListener('focus', sprawdz);

  return () => window.removeEventListener('focus', sprawdz);
}
