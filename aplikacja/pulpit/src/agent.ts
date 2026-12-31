import { dirname, join } from 'node:path';
import type { OpcjeAgenta } from '../../serwer/src/agent/index.ts';

export type AgentPulpitu = Omit<OpcjeAgenta, 'katalogDanych' | 'wersja'>;

export interface GdzieProgram {
  readonly program: string;
  readonly kod: string;
  readonly plikBazy: string;
  readonly env: Readonly<Record<string, string | undefined>>;
}

const ZNIKA_PO_ZAMKNIECIU = /\/AppTranslocation\/|^\/Volumes\/Strzemi/;

export function agentPulpitu({ program, kod, plikBazy, env }: GdzieProgram): AgentPulpitu {
  const chwilowe = env.PORTABLE_EXECUTABLE_DIR !== undefined || env.APPIMAGE !== undefined || ZNIKA_PO_ZAMKNIECIU.test(program);

  return { polecenie: chwilowe ? null : [program, join(kod, 'agent.cjs'), dirname(plikBazy)], srodowisko: { ELECTRON_RUN_AS_NODE: '1' }, strona: 'strzemie://app' };
}
