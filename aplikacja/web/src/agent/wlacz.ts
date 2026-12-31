import { z } from 'zod';
import { W_PRZEGLADARCE } from '../api/zapis.ts';

const zWlacznik = z.object({ wlaczony: z.boolean() });

export const MA_AGENTA = !W_PRZEGLADARCE;

export async function sprawdzAgenta(): Promise<void> {
  if (!MA_AGENTA) return;
  const odp = await fetch('/api/agent').catch(() => null);
  const stan = odp?.ok ? zWlacznik.safeParse(await odp.json()).data : undefined;

  if (stan?.wlaczony) await (await import('./polaczenie.ts')).polacz();
}

const sprawdz = (): void => void sprawdzAgenta();

export function sluchajAgenta(): () => void {
  sprawdz();
  window.addEventListener('focus', sprawdz);

  return () => window.removeEventListener('focus', sprawdz);
}
