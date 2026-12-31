export interface Instalacja {
  readonly system: NodeJS.Platform;
  readonly przenosna: boolean;
  readonly zeSklepu: boolean;
  readonly ustawieniaAktualizacji: string;
}

export function mozeSieAktualizowac({ system, przenosna, zeSklepu, ustawieniaAktualizacji }: Instalacja): boolean {
  if (przenosna || zeSklepu) {
    return false;
  }

  return system === 'darwin' || (system === 'win32' && /^publisherName:/mu.test(ustawieniaAktualizacji));
}
