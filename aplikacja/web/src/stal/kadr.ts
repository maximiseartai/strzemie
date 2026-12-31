import { wynikBelkiStalowej } from '@strzemie/edycja/belka-stalowa';
import type { Uklad } from '@strzemie/uklady';
import { obrazUstawionyRecznie, patrzZ, stanObraz, ustawNoweMiejsce, ustawObraz, useKamera } from '../kamera/ekran.ts';
import type { Okno } from '../kamera/prawo.ts';
import { rownolegle, trojkatyPudla, type Czesc, type OgladaneRownolegle } from '../kamera/rownolegla.ts';
import { katyKamery, KIERUNKI_KAMERY } from '../kamera/rzut.ts';
import type { IdWidoku } from '../scena/kadr.ts';
import { useUklad } from '../stan/uklad.ts';
import { poleTekstu } from '../ui/etykiety.ts';
import { wierzchPasa, wPrzekroju } from './ksztalt.ts';
import { obrazBelki, PODPORA, STROP_BEZ_WARSTW, type ObrazBelki } from './obraz.ts';
import { stanStali, ustaw } from './stan.ts';
import { miejscaWymiarow, wymiaryBelki } from './wymiary.ts';

let okno: Okno = { szer: 800, wys: 600, lewo: 0, prawo: 0, dol: 0 };

const MARGINESY = { lewo: 40, prawo: 64, gora: 56, dol: 32 } as const;

function narysowane({ ksztalt: k, polowaRozstawu, gruboscStropu }: ObrazBelki): Czesc[] {
  const spod = -k.h / 2;
  const rogi = k.przekroje.flatMap((p) => [-1, 1].flatMap((bok) => [-1, 1].map((gora) => wPrzekroju(p, (bok * k.b) / 2, (gora * k.h) / 2))));
  const [ys, zs] = [rogi.map((p) => p.y), rogi.map((p) => p.z)];
  const belka = trojkatyPudla({ x: 0, y: Math.min(...ys), z: Math.min(...zs) }, { x: k.L, y: Math.max(...ys), z: Math.max(...zs) });
  const podpory = [0, k.L].flatMap((x) => trojkatyPudla({ x: x - PODPORA.dlugosc / 2, y: spod - PODPORA.wysokosc, z: -k.b }, { x: x + PODPORA.dlugosc / 2, y: spod, z: k.b }));

  if (polowaRozstawu === null) return [...belka, ...podpory];
  const wierzch = Math.max(...k.przekroje.map((p) => wierzchPasa(k, p))) + (gruboscStropu ?? STROP_BEZ_WARSTW);

  return [...belka, ...podpory, ...trojkatyPudla({ x: 0, y: k.h / 2, z: -polowaRozstawu }, { x: k.L, y: wierzch, z: polowaRozstawu })];
}

export function ogladanaBelka(o: ObrazBelki): OgladaneRownolegle {
  const czesci = narysowane(o);

  return rownolegle({
    punkty: [...czesci.flat(), ...miejscaWymiarow(o)], czesci, marginesy: MARGINESY,
    znacznik: { telefon: false, nadDolemRysunku: 0, napisy: (k) => wymiaryBelki(o, k).map(({ podpis }) => poleTekstu(podpis)) },
    naciagniecie: 20, najwiecejPxNaMetr: 1600, najmniejszyWycinek: 0.1,
  });
}

function rzeczNaEkranie(u: Uklad | null = useUklad.getState().uklad): OgladaneRownolegle | null {
  const w = u && wynikBelkiStalowej(u);

  return u && w?.ok ? ogladanaBelka(obrazBelki(u, w, stanStali().zeStropem)) : null;
}

const strona = () => {
  const { widok } = stanStali();

  return katyKamery(widok ? KIERUNKI_KAMERY[widok] : useKamera.getState());
};

export function ustawMiejsce(nowe: Okno, { pierwszyRaz, krawedzWReku }: { pierwszyRaz: boolean; krawedzWReku: boolean }): void {
  okno = nowe;
  const rzecz = rzeczNaEkranie();

  if (!rzecz) return;
  ustawNoweMiejsce(okno, rzecz, { krawedzWReku: krawedzWReku || pierwszyRaz });

  if (pierwszyRaz) stanObraz(strona());
}

export function pokazCalosc(): void {
  const rzecz = rzeczNaEkranie();

  if (!rzecz) return;
  ustawObraz(okno, rzecz, { obrazStoi: true });
  patrzZ(strona());
}

export function patrz(widok: IdWidoku): void {
  ustaw({ widok });
  pokazCalosc();
}

export function podjedzGdyTrzeba(): void {
  const rzecz = rzeczNaEkranie();

  if (!rzecz) return;
  ustawObraz(okno, rzecz, { obrazStoi: true });

  if (useKamera.getState().czesc && !obrazUstawionyRecznie()) pokazCalosc();
}
