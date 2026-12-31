import type { Punkt } from '@strzemie/edycja/uklad';
import { zJednostka } from '../format.ts';
import { rzut, type Kamera, type Px, type Rzut } from '../kamera/rzut.ts';
import { PISMO, szerokoscTekstu, type PodpisWMiejscu } from '../ui/etykiety.ts';
import { PODPORA, type ObrazBelki } from './obraz.ts';

export interface WymiarBelki {
  klucz: 'rozpietosc' | 'rozstaw';
  od: Px;
  dokad: Px;
  podpis: PodpisWMiejscu;
}

const POD_PODPORA_M = 0.2;

const PRZED_STROPEM_M = 0.6;

const ZA_BELKA_M = 0.35;

const OD_LINII_PX = 8;

const LICZBA_POD_LINIA_PX = 18;

const NA_BLIZSZEJ_POLOWIE = 0.75;

type Widziane = Pick<ObrazBelki, 'ksztalt' | 'polowaRozstawu'>;

type Linia = readonly [Punkt, Punkt];

const rozpietosc = ({ ksztalt: { L } }: Widziane, y: number, z: number): Linia => [{ x: 0, y, z }, { x: L, y, z }];

const pod = (o: Widziane): Linia => rozpietosc(o, -o.ksztalt.h / 2 - PODPORA.wysokosc - POD_PODPORA_M, o.ksztalt.b);

const przed = (o: Widziane, polowaRozstawu: number): Linia => rozpietosc(o, o.ksztalt.h / 2, polowaRozstawu + PRZED_STROPEM_M);

const wPoprzek = ({ ksztalt: { L, h } }: Widziane, polowaRozstawu: number): Linia => [{ x: L + ZA_BELKA_M, y: h / 2, z: -polowaRozstawu }, { x: L + ZA_BELKA_M, y: h / 2, z: polowaRozstawu }];

export const miejscaWymiarow = (o: Widziane): readonly Punkt[] => [...pod(o), ...(o.polowaRozstawu === null ? [] : [...przed(o, o.polowaRozstawu), ...wPoprzek(o, o.polowaRozstawu)])];

function ponizejBelki(E: Rzut, { ksztalt: { L } }: Widziane, [p]: Linia): number {
  const [[x0, y0], [x1, y1], [x, y]] = [E({ x: 0, y: 0, z: 0 }), E({ x: L, y: 0, z: 0 }), E(p)];
  const dlugosc = Math.hypot(x1 - x0, y1 - y0);

  return dlugosc < 1 ? 0 : ((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) / dlugosc;
}

export function wymiaryBelki(o: Widziane, k: Kamera): WymiarBelki[] {
  const E = rzut(k);
  const { polowaRozstawu } = o;
  const dalsza = polowaRozstawu === null ? pod(o) : [pod(o), przed(o, polowaRozstawu)].reduce((a, b) => (ponizejBelki(E, o, b) > ponizejBelki(E, o, a) ? b : a));

  const linie: readonly { klucz: WymiarBelki['klucz']; linia: Linia; metry: number }[] = [
    { klucz: 'rozpietosc', linia: dalsza, metry: o.ksztalt.L }, ...(polowaRozstawu === null ? [] : [{ klucz: 'rozstaw' as const, linia: wPoprzek(o, polowaRozstawu), metry: 2 * polowaRozstawu }]),
  ];

  return linie.flatMap(({ klucz, linia: [od, dokad], metry }) => {
    const [a, z] = [E(od), E(dokad)];
    const tekst = zJednostka(metry, 'polozenie');

    if (Math.hypot(z[0] - a[0], z[1] - a[1]) < szerokoscTekstu(tekst, PISMO) + 2 * OD_LINII_PX) return [];
    const gdzie = klucz === 'rozpietosc' ? 0.5 : NA_BLIZSZEJ_POLOWIE;
    const [x, y] = [a[0] + (z[0] - a[0]) * gdzie, a[1] + (z[1] - a[1]) * gdzie];
    const wPoziomie = klucz === 'rozpietosc' || Math.abs(z[1] - a[1]) < PISMO;

    return [{ klucz, od: a, dokad: z, podpis: wPoziomie ? { x, y: y + LICZBA_POD_LINIA_PX, tekst, kotwica: 'middle' } : { x: x + OD_LINII_PX, y, tekst, kotwica: 'start' } }];
  });
}
