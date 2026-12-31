const NAJDALEJ_ZA_MS = 4000;

const BEZ_PODPOWIEDZI_MS = 1500;

export function wWolnejChwili(praca: () => void): () => void {
  if ('requestIdleCallback' in globalThis) {
    const id = requestIdleCallback(praca, { timeout: NAJDALEJ_ZA_MS });

    return () => cancelIdleCallback(id);
  }

  const id = setTimeout(praca, BEZ_PODPOWIEDZI_MS);

  return () => clearTimeout(id);
}
