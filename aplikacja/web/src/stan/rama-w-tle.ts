import { create } from 'zustand';

export const useRamaWTle = create<{ readonly policzonych: number }>(() => ({ policzonych: 0 }));

export const ramaPoliczona = (): void => useRamaWTle.setState((s) => ({ policzonych: s.policzonych + 1 }));
