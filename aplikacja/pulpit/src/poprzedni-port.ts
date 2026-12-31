import type { Magazyn } from '../../serwer/src/baza.ts';
import { ostatniPort } from '../../serwer/src/agent/plik.ts';
import type { OpcjeAgenta } from '../../serwer/src/agent/index.ts';
import { uruchomSerwer, type OpcjeSerwera, type Serwer } from '../../serwer/src/serwer.ts';

export async function uruchomNaPoprzednimPorcie(magazyn: Magazyn, opcje: OpcjeSerwera & { readonly agent: OpcjeAgenta }): Promise<Serwer> {
  const poprzedni = opcje.port === 0 ? ostatniPort(opcje.agent.katalogDanych) : null;

  return poprzedni === null ? uruchomSerwer(magazyn, opcje) : uruchomSerwer(magazyn, { ...opcje, port: poprzedni }).catch(() => uruchomSerwer(magazyn, opcje));
}
