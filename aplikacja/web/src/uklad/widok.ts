/** Skąd patrzy kamera na konstrukcję i kiedy podjeżdża. W trakcie rysowania obraz stoi, a rusza się dopiero wtedy, gdy coś przestało się mieścić. */
import { ciagPreta } from '@strzemie/uklady';
import { useUklad } from '../stan/uklad.ts';
import type { IdWidoku } from '../scena/kadr.ts';
import { jedz, KIERUNKI_KAMERY, useKamera } from './kamera.ts';
import { kadruj, miesciSie, obrysRysunku, type Wolne } from './rozmieszczenie.ts';
import { rysowanie, ustaw } from './stan.ts';
import { widoczny } from './wynik.ts';
import { rzedna } from './Nakladka.tsx';

/** Obraz stoi przy pręcie, który przed chwilą był otwarty jak belka, więc odjeżdża od niego, zamiast przeskoczyć. */
let przyPrecie = false;
export function odjedzOdPreta(): boolean {
  const byl = przyPrecie;
  przyPrecie = false;
  return byl;
}

let wolne: Wolne = { lewo: 0, prawo: 800, gora: 0, dol: 600 };
let telefon = false;
export function ustawMiejsce(w: Wolne, t: boolean): void {
  wolne = w;
  telefon = t;
}

const nalozone = (): number => { const { uklad } = useUklad.getState(); return uklad && rysowanie().wykres ? rzedna(uklad, telefon) + 24 : 0; };

/** Wykres zakrywa linie wymiarowe, więc kadr nie trzyma dla nich miejsca. */
const zWymiarami = (): boolean => rysowanie().wykres === null;
const naEkranie = () => { const { uklad } = useUklad.getState(); return uklad && widoczny(uklad); };

/** Cała konstrukcja z tej strony, z której ktoś na nią patrzy. */
export function pokazCalosc(odRazu = false): void {
  const uklad = naEkranie();
  const { widok, otwierany } = rysowanie();
  // Obraz właśnie podjeżdża do pręta, który za chwilę otworzy się jak belka.
  if (!uklad || otwierany !== null) return;
  const k = useKamera.getState();
  jedz(kadruj(uklad, wolne, widok ? KIERUNKI_KAMERY[widok] : k, telefon, nalozone(), zWymiarami()), odRazu);
}
export function patrz(widok: IdWidoku): void {
  ustaw({ widok });
  pokazCalosc();
}
export function podjedzGdyTrzeba(): void {
  const uklad = naEkranie();
  if (!uklad || uklad.prety.length === 0 || rysowanie().otwierany !== null || miesciSie(obrysRysunku(uklad, useKamera.getState(), telefon, nalozone(), zWymiarami()), wolne)) return;
  if (rysowanie().narzedzie !== 'pret') return pokazCalosc();
  // Kto rysuje, potrzebuje jeszcze miejsca na następny pręt.
  const k = kadruj(uklad, wolne, useKamera.getState(), telefon, nalozone(), zWymiarami());
  const [x, y] = [(wolne.lewo + wolne.prawo) / 2, (wolne.gora + wolne.dol) / 2];
  jedz({ ...k, s: k.s * ODDAL, cx: x + (k.cx - x) * ODDAL, cy: y + (k.cy - y) * ODDAL });
}
const ODDAL = 0.75;
/** Czy ktoś przybliżył albo przesunął obraz tak, że nie widać całości albo jest ona dużo mniejsza, niż mogłaby być. */
export function jestCalosc(): boolean {
  const uklad = naEkranie();
  if (!uklad || uklad.prety.length === 0) return true;
  const k = useKamera.getState();
  if (!miesciSie(obrysRysunku(uklad, k, telefon, nalozone(), zWymiarami()), { lewo: wolne.lewo - 1, prawo: wolne.prawo + 1, gora: wolne.gora - 1, dol: wolne.dol + 1 })) return false;
  return k.s > 0.5 * kadruj(uklad, wolne, k, telefon, nalozone(), zWymiarami()).s;
}
/** Sam pręt na środku, zanim otworzy się jak belka. */
export function podjedzDoPreta(id: string, potem: () => void): void {
  const { uklad } = useUklad.getState();
  const p = uklad?.prety.find((q) => q.id === id);
  if (!uklad || !p) return potem();
  const k = useKamera.getState();
  przyPrecie = true;
  const prety = ciagPreta(uklad, id).map((q) => uklad.prety.find((r) => r.id === q)!);
  jedz(kadruj({ ...uklad, wezly: uklad.wezly.filter((w) => prety.some((q) => q.od === w.id || q.do === w.id)), prety, obciazenia: [], laczniki: [] }, wolne, k, telefon), false, potem);
}
