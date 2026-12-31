interface ZapisPoCiszy<T> {
  readonly zaplanuj: (wartosc: T) => void;
  readonly domknij: () => void;
}

export function zapisPoCiszy<T>(zapisz: (wartosc: T) => void, ciszaMs: number): ZapisPoCiszy<T> {
  let czeka: { readonly wartosc: T; readonly zegar: ReturnType<typeof setTimeout> } | null = null;

  const domknij = (): void => {
    if (czeka === null) return;
    const { wartosc, zegar } = czeka;
    clearTimeout(zegar);
    czeka = null;
    zapisz(wartosc);
  };

  if ('window' in globalThis) window.addEventListener('pagehide', domknij);

  return {
    domknij,
    zaplanuj: (wartosc) => {
      if (czeka !== null) clearTimeout(czeka.zegar);
      czeka = { wartosc, zegar: setTimeout(domknij, ciszaMs) };
    },
  };
}
