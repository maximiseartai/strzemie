import { coZmienia, liczbyW } from '../co-zmienia.ts';
import { czlon, Liczba, nieDecyduje, podstaw, wpisz, type Podstawione } from '../liczba.ts';
import { przySciskaniu, przyRozciaganiu, rozpietosciZastepcze, wysiegi, type RozpietosciZastepcze, type ZwezonaPolka } from '../przekroj/wspolpraca.ts';
import type { Projekt } from '../schemat.ts';

const Z_NORMY = { norma: 'EC2-1-1:2008', punkt: '5.3.2.1(3) (5.7a)' } as const;

const DOKLADNIE = 1e-9;

type Rozpietosc = (r: RozpietosciZastepcze) => number | null;

function skadRozpietosc(projekt: Projekt, { strona, l0 }: ZwezonaPolka): readonly Liczba[] {
  const rodzaje: readonly Rozpietosc[] = [(r) => przySciskaniu(strona, r), (r) => przyRozciaganiu(strona, r)];
  const odcinki = rozpietosciZastepcze(projekt);
  const [trafiona] = rodzaje.flatMap((rozpietosc) => odcinki.flatMap((r, nr) => (Math.abs((rozpietosc(r) ?? Number.NaN) - l0) < DOKLADNIE ? [{ rozpietosc, nr }] : [])));

  if (!trafiona) return [];

  return coZmienia(projekt, liczbyW(Liczba.dane(projekt).belka), (p) => {
    const r = rozpietosciZastepcze(p)[trafiona.nr];

    return [r ? trafiona.rozpietosc(r) ?? Number.NaN : Number.NaN];
  }).flat();
}

const zapisz = (decyduje: boolean): typeof wpisz => (decyduje ? wpisz : nieDecyduje);

export function szerokoscPolki(q: ZwezonaPolka, projekt?: Projekt): Podstawione {
  const wymiary = projekt ? liczbyW(Liczba.dane(projekt).przekroj) : [];
  const zPrzekroju = (wymiar: (w: ReturnType<typeof wysiegi>[number]) => number): readonly Liczba[] => (projekt ? coZmienia(projekt, wymiary, (p) => wysiegi(p.przekroj).filter((w) => w.strona === q.strona).map(wymiar)).flat() : []);
  const bw = Liczba.zRachunku('Szerokość środnika', q.bw, 'mm', () => zPrzekroju((w) => w.bw));
  const b = Liczba.zRachunku('Wysięg półki', q.b, 'mm', () => zPrzekroju((w) => w.b));
  const l0 = Liczba.zRachunku('Odległość miejsc zerowego momentu', q.l0, 'm', () => (projekt ? skadRozpietosc(projekt, q) : []));
  const [dwie, setna] = [Liczba.zNormy(0.2, Z_NORMY), Liczba.zNormy(0.1, Z_NORMY)];
  const pierwsza = 0.2 * q.b + 100 * q.l0;
  const druga = 200 * q.l0;
  const decyduje = pierwsza <= Math.min(druga, q.b) ? 'suma' : druga <= q.b ? 'rozpietosc' : 'wysieg';
  const [suma, rozpietosc, wysieg] = [zapisz(decyduje === 'suma'), zapisz(decyduje === 'rozpietosc'), zapisz(decyduje === 'wysieg')];
  const najmniejsza = czlon`\min(${suma(dwie, 1)} \cdot ${suma(b, 0)} + ${suma(setna, 1)} \cdot ${suma(l0, 0, 1000)}; ${rozpietosc(dwie, 1)} \cdot ${rozpietosc(l0, 0, 1000)}; ${wysieg(b, 0)})`;

  return q.ile === 2 ? podstaw`${wpisz(bw, 0)} + 2 \cdot ${najmniejsza}` : podstaw`${wpisz(bw, 0)} + ${najmniejsza}`;
}
