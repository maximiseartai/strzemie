import { kluczNazwy } from '@strzemie/silnik/wspolne';
import { ciagPreta, type ElementStopa, type Pret, type Uklad, type Wezel } from '@strzemie/uklady';
import { razNaDokument } from './policzony-raz.ts';
import { nazwaPreta, nazwaRygla, nazwaStopy, oznaczenieCiagu, podSlupem, pret, wPrecie } from './uklad.ts';

const PRZED_NAZWA_W_ZDANIU = 'w ';

const nazwanePrety = razNaDokument((u: Uklad): ReadonlyMap<string, readonly string[]> => {
  const nazwy = new Map<string, readonly string[]>();

  const dopisz = (nazwa: string, prety: readonly string[]): void => {
    const klucz = kluczNazwy(nazwa);

    if (!nazwy.has(klucz)) nazwy.set(klucz, prety);
  };

  for (const p of u.prety) for (const nazwa of [p.id, nazwaPreta(u, p)]) dopisz(nazwa, [p.id]);

  for (const p of u.prety) for (const nazwa of [oznaczenieCiagu(u, p), nazwaRygla(u, p), wPrecie(u, p).slice(PRZED_NAZWA_W_ZDANIU.length)]) dopisz(nazwa, ciagPreta(u, p.id));

  return nazwy;
});

export const pretyPoNazwie = (u: Uklad, nazwa: string): readonly Pret[] => (nazwanePrety(u).get(kluczNazwy(nazwa)) ?? []).map((id) => pret(u, id));

export const oznaczeniaPretow = (u: Uklad): readonly string[] => [...new Set([...u.prety.map((p) => oznaczenieCiagu(u, p)), ...u.prety.map((p) => p.id)])];

const jestNazwa = (nazwa: string, ...nazwy: readonly string[]): boolean => nazwy.some((n) => kluczNazwy(n) === kluczNazwy(nazwa));

export const wezelPoNazwie = ({ wezly }: Pick<Uklad, 'wezly'>, nazwa: string): Wezel | undefined => wezly.find(({ id }) => jestNazwa(nazwa, id, `węzeł ${id}`, podSlupem(id)));

export const idStopy = (wezel: string): string => `stopa-${wezel}`;

export const stopaPoNazwie = ({ elementy = [] }: Pick<Uklad, 'elementy'>, nazwa: string): ElementStopa | undefined => elementy.filter((e) => e.rodzaj === 'stopa').find((e) => jestNazwa(nazwa, idStopy(e.wezel), nazwaStopy(e.wezel), podSlupem(e.wezel)));
