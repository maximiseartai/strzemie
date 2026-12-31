interface Miejsce {
  readonly x: number;
  readonly y: number;
}

let ostatnio: Miejsce | null = null;

if ('window' in globalThis) {
  for (const typ of ['pointermove', 'pointerdown'] as const) window.addEventListener(typ, ({ clientX, clientY }) => { ostatnio = { x: clientX, y: clientY }; }, { passive: true, capture: true });
}

export const gdzieWskaznik = (): Miejsce | null => ostatnio;
