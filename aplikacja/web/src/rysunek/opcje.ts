import { create } from 'zustand';

export interface OpcjeSlupa {
  readonly wyzej: boolean;
  readonly rygiel: number | null;
}

export const useOpcjeSlupa = create<OpcjeSlupa>(() => ({ wyzej: false, rygiel: null }));
