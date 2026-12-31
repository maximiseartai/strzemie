import { ciezarWarstwy, type Plyta, type Strop, type Warstwa } from '@strzemie/silnik';

export type ObciazeniePodlogi = Extract<Plyta['obciazenia'][number], { rodzaj: 'liniowe' }>;

const NAZWA_PODLOGI = 'Warstwy podłogi';

const PASMO_PLYTY: Omit<Strop, 'warstwy'> = { id: 'podloga', nazwa: 'Podłoga', uzytkowanie: 'A-stropy', q: 0, scianki: 0, rozklad: { rodzaj: 'pasmo', szerokosc: 1 } };

const TYLE_SAMO = 1e-6;

const nazwaObciazenia = (o: Pick<ObciazeniePodlogi, 'nazwa'>): string => o.nazwa.trim() || NAZWA_PODLOGI;

export const jednaLiczba = (g: number): readonly Warstwa[] => [{ nazwa: NAZWA_PODLOGI, g }];

export const ciezarPodlogi = (warstwy: readonly Warstwa[]): number => warstwy.reduce((suma, w) => suma + ciezarWarstwy(w), 0);

export function opisaneWarstwy({ zeStropu, q1, q2 }: ObciazeniePodlogi): readonly Warstwa[] | null {
  const warstwy = zeStropu?.strop.warstwy;

  return warstwy && q1 === q2 && Math.abs(ciezarPodlogi(warstwy) - q1) < TYLE_SAMO ? warstwy : null;
}

export const warstwyObciazenia = (o: ObciazeniePodlogi): readonly Warstwa[] => opisaneWarstwy(o) ?? [{ nazwa: nazwaObciazenia(o), g: Math.max(o.q1, o.q2) }];

export function zWarstwami(o: ObciazeniePodlogi, warstwy: readonly Warstwa[]): ObciazeniePodlogi {
  const q = ciezarPodlogi(warstwy);
  const nowe: ObciazeniePodlogi = { ...o, q1: q, q2: q };
  const samaLiczba = warstwy.length < 2 && warstwy.every((w) => 'g' in w && w.nazwa === nazwaObciazenia(o));

  if (samaLiczba) delete nowe.zeStropu;
  else nowe.zeStropu = { czesc: 'stale', strop: { ...PASMO_PLYTY, warstwy: [...warstwy] } };

  return nowe;
}

export const nowaPodloga = (dlugosc: number, warstwy: readonly Warstwa[]): ObciazeniePodlogi =>
  zWarstwami({ id: 'g', nazwa: NAZWA_PODLOGI, dzialanie: 'G', rodzaj: 'liniowe', x1: 0, x2: dlugosc, q1: 0, q2: 0, mimosrod: 0 }, warstwy);

export function jedyneObciazenie({ obciazenia }: Pick<Plyta, 'obciazenia'>, ktore: 'stale' | 'zmienne'): ObciazeniePodlogi | null {
  const [o, ...inne] = obciazenia.filter(({ dzialanie }) => (dzialanie === 'G') === (ktore === 'stale'));

  return o?.rodzaj === 'liniowe' && o.q1 === o.q2 && inne.length === 0 ? o : null;
}
