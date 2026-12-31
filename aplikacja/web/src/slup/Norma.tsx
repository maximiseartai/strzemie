/** Zakładka „Norma”: metoda drugiego rzędu, imperfekcja i współczynniki, czyli to, czego początkujący nie potrzebuje. */
import type { ReactNode } from 'react';
import { ListChecks, RotateCcw } from 'lucide-react';
import { PARAMETRY_PL, type Parametry, zGranic } from '@strzemie/silnik';
import { parametryWRamie, pekaniePreta, type ElementSlup, type Uklad } from '@strzemie/uklady';
import { ZPowrotem } from '../dane/pola.tsx';
import { zapis } from '../format.ts';
import { jestSamymSlupem, useSlupNaEkranie, useUklad, zmienUklad } from '../stan/uklad.ts';
import { pokazObliczenia } from '../stan/widok.ts';
import { rola, zParametrami } from '@strzemie/edycja/uklad';
import { PoleUkladu, PoleWyboruUkladu, ZaznacznikUkladu } from '../uklad/Pola.tsx';
import { Przycisk } from '../ui/index.tsx';
import { WierszPrzejscia } from '../ui/przejscia.tsx';
import { zmienElement } from '@strzemie/edycja/slup';
import { wynikSlupa } from './wynik.ts';
import css from '../powloka/norma.module.css';

type Liczbowy = 'gammaC' | 'gammaS' | 'alfaCC' | 'gammaGsup' | 'gammaGinf' | 'gammaQ';
const WSPOLCZYNNIKI: readonly { klucz: Liczbowy; nazwa: string; min: number; max: number; tylkoRama?: true }[] = [
  { klucz: 'gammaC', nazwa: 'Beton γC', ...zGranic('gammaC') }, { klucz: 'gammaS', nazwa: 'Stal γS', ...zGranic('gammaS') }, { klucz: 'alfaCC', nazwa: 'Ściskanie αcc', ...zGranic('alfaCC') },
  { klucz: 'gammaGsup', nazwa: 'Stałe γG,sup', ...zGranic('gammaGsup'), tylkoRama: true }, { klucz: 'gammaGinf', nazwa: 'Stałe odciążające γG,inf', ...zGranic('gammaGinf'), tylkoRama: true }, { klucz: 'gammaQ', nazwa: 'Zmienne γQ', ...zGranic('gammaQ'), tylkoRama: true },
];

export function Norma() {
  const id = useSlupNaEkranie();
  const uklad = useUklad((s) => s.uklad);
  if (!uklad || id === null) return null;
  const w = wynikSlupa(uklad, id);
  if (!w.ok) return null;
  const { e } = w;
  const sam = jestSamymSlupem(uklad);
  const peknieJakisRygiel = uklad.prety.some((p) => rola(uklad, p) === 'rygiel' && pekaniePreta(uklad, p) !== 'niePeka');

  // W ramie z obwiednią współczynniki kombinacji ma rama, więc ich zmiana dotyczy wszystkich elementów.
  const parametry = parametryWRamie(uklad, e.parametry);
  const zmienParametry = (u: Uklad, po: Parametry): Uklad => zParametrami(zmienElement(u, id, (x) => ({ ...x, parametry: po })), parametry, po);
  const zmien = (z: Partial<ElementSlup>) => zmienUklad((u) => zmienElement(u, id, (x) => ({ ...x, ...z })));
  const parametr = (klucz: Liczbowy, tresc: ReactNode) => (
    <ZPowrotem key={klucz} zmienione={parametry[klucz] !== PARAMETRY_PL[klucz]} domyslna={zapis(PARAMETRY_PL[klucz], 2)} onPowrot={() => zmienUklad((u) => zmienParametry(u, { ...parametry, [klucz]: PARAMETRY_PL[klucz] }))}>{tresc}</ZPowrotem>
  );
  const warunki = w.s.wynik.sprawdzenia.filter((s) => s.grupa === 'konstrukcja');
  const zle = warunki.filter((s) => s.status === 'przekroczone');
  return (
    <div className={css.norma}>
      <div className={css.przejscie}>
        <WierszPrzejscia
          znak={ListChecks} nazwa="Warunki konstrukcyjne" stan={zle.length === 0 ? 'spełnione' : `przekroczone: ${zle.length}`}
          onClick={() => pokazObliczenia((zle[0] ?? warunki[0]!).id)}
        />
      </div>
      <h3>Drugi rząd</h3>
      <PoleWyboruUkladu nazwa="Metoda" wartosc={e.metoda ?? 'krzywizna'} opcje={[{ wartosc: 'krzywizna', etykieta: 'Krzywizna', opis: 'nominalna, 5.8.8' }, { wartosc: 'sztywnosc', etykieta: 'Sztywność', opis: 'nominalna, 5.8.7' }]} onZmiana={(metoda) => zmien({ metoda })} />
      <PoleWyboruUkladu
        nazwa="Imperfekcja" wartosc={e.imperfekcja ?? (uklad.obwiednia?.przechyl ? 'przechyl' : 'mimosrod')} onZmiana={(imperfekcja) => zmien({ imperfekcja })}
        opcje={[{ wartosc: 'mimosrod', etykieta: 'Ze wzoru', opis: 'mimośród, 5.2(7)' }, { wartosc: 'uproszczona', etykieta: 'l₀/400', opis: 'uproszczona, 5.2(9)' }, ...(sam ? [] : [{ wartosc: 'przechyl' as const, etykieta: 'Przechył', opis: 'całej ramy, 5.2(8)' }])]}
      />
      <ZaznacznikUkladu nazwa="A = 0,7 i B = 1,1 w smukłości granicznej" wartosc={e.przyblizoneAB ?? false} onZmiana={(przyblizoneAB) => zmien({ przyblizoneAB })} />
      {sam || !peknieJakisRygiel ? null : <PoleUkladu nazwa="Sztywność rygli" jednostka="" krok={0.05} miejsca={2} {...zGranic('sztywnoscRygli')} wartosc={e.sztywnoscRygli ?? 0.5} zmien={(u, sztywnoscRygli) => zmienElement(u, id, (x) => ({ ...x, sztywnoscRygli }))} />}
      <h3>Współczynniki</h3>
      {WSPOLCZYNNIKI.filter((q) => !sam || !q.tylkoRama).map(({ klucz, nazwa, min, max }) => parametr(klucz, <PoleUkladu nazwa={nazwa} jednostka="" krok={0.05} miejsca={2} min={min} max={max} wartosc={parametry[klucz]} zmien={(u, v) => zmienParametry(u, { ...parametry, [klucz]: v })} />))}
      {WSPOLCZYNNIKI.some(({ klucz }) => parametry[klucz] !== PARAMETRY_PL[klucz]) ? <Przycisk znak={RotateCcw} onClick={() => zmienUklad((u) => zmienParametry(u, PARAMETRY_PL))}>Przywróć domyślne</Przycisk> : null}
    </div>
  );
}
