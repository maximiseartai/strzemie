import { policzonyPretStalowy, stalowe, wynikPretaStalowego } from '@strzemie/edycja/belka-stalowa';
import type { ElementBelkaStalowa, Uklad } from '@strzemie/uklady';

export const AGENT_CZEKA_NAJDLUZEJ_MS = 4_000;

export interface PoliczoneStalowe {
  readonly gotowe: readonly ElementBelkaStalowa[];
  readonly brakuje: number;
}

let reszta: ReturnType<typeof setTimeout> | null = null;

function policzMiedzyPytaniami(u: Uklad, kolejka: readonly ElementBelkaStalowa[]): void {
  if (reszta) clearTimeout(reszta);
  const [pierwszy, ...dalsze] = kolejka;

  if (!pierwszy) return;
  reszta = setTimeout(() => {
    try {
      wynikPretaStalowego(u, pierwszy.id);
    } catch {
      return;
    }

    policzMiedzyPytaniami(u, dalsze);
  }, 0);
  reszta.unref();
}

export function policzStalowe(u: Uklad, najdluzejMs = AGENT_CZEKA_NAJDLUZEJ_MS): PoliczoneStalowe {
  const koniec = performance.now() + najdluzejMs;
  const [gotowe, czekaja]: [ElementBelkaStalowa[], ElementBelkaStalowa[]] = [[], []];

  for (const e of stalowe(u)) {
    if (!policzonyPretStalowy(u, e.id) && performance.now() > koniec) {
      czekaja.push(e);

      continue;
    }

    wynikPretaStalowego(u, e.id);
    gotowe.push(e);
  }

  policzMiedzyPytaniami(u, czekaja);

  return { gotowe, brakuje: czekaja.length };
}
