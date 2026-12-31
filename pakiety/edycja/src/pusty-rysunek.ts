import type { Tresc } from '@strzemie/dokumenty';

export function nicNieNarysowano(t: Tresc): boolean {
  if (!('rodzaj' in t)) return false;

  switch (t.rodzaj) {
    case 'uklad': return t.prety.length === 0;
    case 'teczka': return t.elementy.length === 0;
    case 'powierzchnia': return t.obrys.length === 0;
    default: return t satisfies never;
  }
}
