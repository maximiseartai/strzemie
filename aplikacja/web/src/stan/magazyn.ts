import { createStore, useStore, type StateCreator, type StoreApi, type UseBoundStore } from 'zustand';

export function create<T>(poczatek: StateCreator<T>): UseBoundStore<StoreApi<T>> {
  const api = createStore<T>(poczatek);
  const takiSamPozaPrzegladarka = { ...api, getInitialState: api.getState };

  function uzyj(): T;
  function uzyj<U>(wybierz: (stan: T) => U): U;

  function uzyj<U>(wybierz: (stan: T) => T | U = (stan) => stan): T | U {
    return useStore(takiSamPozaPrzegladarka, wybierz);
  }

  return Object.assign(uzyj, takiSamPozaPrzegladarka);
}
