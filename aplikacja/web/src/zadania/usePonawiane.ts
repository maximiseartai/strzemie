import { useState } from 'react';
import type { Zlecenie } from './licz.ts';
import { useWarianty, type Liczone } from './useWarianty.ts';

interface Ponowione {
  readonly nieudane: Zlecenie;
  readonly jeszczeRaz: Zlecenie;
}

interface Ponawiane {
  readonly liczone: Liczone | null;
  readonly aktualne: boolean;
  readonly nieudane: boolean;
  readonly ponow: () => void;
}

export function usePonawiane(zlecenie: Zlecenie | null): Ponawiane {
  const [ponowione, ustaw] = useState<Ponowione | null>(null);
  const zlecone = ponowione?.nieudane === zlecenie ? ponowione.jeszczeRaz : zlecenie;
  const liczone = useWarianty(zlecone);
  const aktualne = liczone !== null && liczone.zlecenie === zlecone;

  return { liczone, aktualne, nieudane: aktualne && liczone.postep === null, ponow: () => { if (zlecenie) ustaw({ nieudane: zlecenie, jeszczeRaz: { ...zlecenie } }); } };
}
