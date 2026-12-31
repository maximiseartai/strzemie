import { W_PULPICIE } from '../api/pulpit.ts';
import { W_PRZEGLADARCE } from '../api/zapis.ts';

export const MA_AGENTA = !W_PRZEGLADARCE && !W_PULPICIE;

export async function sprawdzAgenta(): Promise<void> {
  if (!MA_AGENTA) return;
  const odp = await fetch('/api/agent').catch(() => null);
  const stan = odp?.ok ? ((await odp.json()) as { wlaczony: boolean }) : null;

  if (stan?.wlaczony) await (await import('./polaczenie.ts')).polacz();
}

const sprawdz = (): void => void sprawdzAgenta();

export function sluchajAgenta(): () => void {
  sprawdz();
  window.addEventListener('focus', sprawdz);

  return () => window.removeEventListener('focus', sprawdz);
}
