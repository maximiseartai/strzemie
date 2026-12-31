const WSPOLCZYNNIK_WEWNATRZ = 'c_pi';

export function NazwaUkladu({ children }: { children: string }) {
  const [przed, po] = children.split(WSPOLCZYNNIK_WEWNATRZ);

  return po === undefined ? children : <>{przed}c<sub>pi</sub>{po}</>;
}
