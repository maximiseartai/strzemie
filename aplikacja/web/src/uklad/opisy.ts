/** Części konstrukcji do porównania dwóch wersji zapisanych w różnych oknach. */
import type { Uklad } from '@strzemie/uklady';
import type { Cecha } from '../api/Konflikt.tsx';

const ile = (n: number, jeden: string, kilka: string, wiele: string): string => `${n} ${n === 1 ? jeden : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? kilka : wiele}`;

const elementy = ({ elementy: e = [] }: Uklad): string => {
  const ileRodzaju = (r: (typeof e)[number]['rodzaj']) => e.filter((q) => q.rodzaj === r).length;
  const [rygle, slupy, stopy] = [ileRodzaju('belka'), ileRodzaju('slup'), ileRodzaju('stopa')];
  return [...(rygle ? [ile(rygle, 'rygiel', 'rygle', 'rygli')] : []), ...(slupy ? [ile(slupy, 'słup', 'słupy', 'słupów')] : []), ...(stopy ? [ile(stopy, 'stopa', 'stopy', 'stóp')] : [])].join(', ') || 'brak';
};

export const CZESCI_KONSTRUKCJI: readonly Cecha<Uklad>[] = [
  { nazwa: 'Nazwa', wartosc: (u) => u.nazwa, opis: (u) => u.nazwa },
  { nazwa: 'Pręty', wartosc: (u) => [u.prety, u.laczniki, u.przekroje, u.materialy], opis: (u) => ile(u.prety.length, 'pręt', 'pręty', 'prętów') },
  { nazwa: 'Węzły i podpory', wartosc: (u) => u.wezly, opis: (u) => `${ile(u.wezly.length, 'węzeł', 'węzły', 'węzłów')}, ${ile(u.wezly.filter((w) => w.podpora).length, 'podpora', 'podpory', 'podpór')}` },
  { nazwa: 'Obciążenia', wartosc: (u) => [u.obciazenia, u.przypadki], opis: (u) => String(u.obciazenia.length) },
  { nazwa: 'Zbrojenie', wartosc: (u) => u.elementy, opis: elementy },
];
