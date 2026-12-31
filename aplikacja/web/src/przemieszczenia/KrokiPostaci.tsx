import type { ReactNode } from 'react';
import { amplitudyPostaci, ortogonalnosc, tex4, type Drgania, type Ortogonalnosc, type Postac, type SkalaPostaci } from '@strzemie/metody';
import { bezResztek } from '@strzemie/uklady';
import { Wzor } from '../obliczenia/Wzor.tsx';
import { Segmenty } from '../ui/index.tsx';
import type { KrokMetody } from './Krok.tsx';
import { macierzTex, Szeroki, wektorTex } from './KrokiMacierzy.tsx';
import { ustaw } from './stan.ts';
import { wymagane } from '@strzemie/silnik/krotki';

const NAJWIECEJ_ROWNAN = 4;

const PIERWSZYCH_POSTACI = 3;

const SKALE: { wartosc: SkalaPostaci; etykieta: string }[] = [
  { wartosc: 'pierwsza', etykieta: 'Pierwsza = 1' },
  { wartosc: 'najwieksza', etykieta: 'Największa = 1' },
];

const wNawiasie = (v: number): string => (v < 0 ? `(${tex4(v)})` : tex4(v));

function rownaniePostaci(B: readonly (readonly number[])[], { lambda }: Postac, A: readonly number[], nr: number): string {
  const uklad = B.map((wiersz, i) => wiersz.map((v, k) => Number(i === k) - lambda * v));
  const niewiadome = A.map((a, i) => (i === 0 ? tex4(a) : `a_{${i + 1}}`));

  return `\\lambda_{${nr + 1}}:\\; ${macierzTex(uklad, 1)}${wektorTex(niewiadome)} = \\mathbf 0 \\;\\Rightarrow\\; ${wektorTex(niewiadome)} = ${wektorTex([...A])}`;
}

export function krokPostaci(d: Drgania, B: readonly (readonly number[])[], skala: SkalaPostaci, miniatury: ReactNode): KrokMetody {
  const amplitudy = d.postacie.slice(0, PIERWSZYCH_POSTACI).map((postac) => amplitudyPostaci(postac, skala));
  const zRownania = skala === 'pierwsza' && d.stopnie.length > 1 && d.stopnie.length <= NAJWIECEJ_ROWNAN;

  return {
    id: 'postacie',
    tytul: 'Postacie drgań',
    tresc: (
      <>
        <p>Z równań wychodzą tylko proporcje, więc jedną amplitudę przyjmuje się równą 1. Każda następna postać jest bardziej powyginana.</p>
        <Segmenty nazwa="Skala postaci" wartosc={skala} opcje={SKALE} onZmiana={(skalaPostaci) => ustaw({ skalaPostaci })} />
        {miniatury}
        {zRownania ? amplitudy.map((A, nr) => (A[0] === 1 ? <Szeroki key={nr} opis={`Równania postaci ${nr + 1}`} tex={rownaniePostaci(B, wymagane(d.postacie[nr], 'postać drgań'), A, nr)} /> : null)) : null}
      </>
    ),
  };
}

function warunekTex({ pierwsza, druga, skladniki, sumaKg, sumaWartosciKg }: Ortogonalnosc): string {
  return `\\{a^{(${pierwsza + 1})}\\},\\{a^{(${druga + 1})}\\}:\\; ${skladniki.map(({ masaKg, a, b }) => `${wNawiasie(masaKg)}\\cdot ${wNawiasie(a)}\\cdot ${wNawiasie(b)}`).join(' + ')} = ${tex4(bezResztek(sumaKg, sumaWartosciKg))}`;
}

export function krokOrtogonalnosci(d: Drgania, skala: SkalaPostaci): KrokMetody[] {
  if (d.postacie.length < 2) return [];

  const wspolneMasy = d.M.some((wiersz, i) => wiersz.some((masa, k) => i !== k && masa !== 0));

  return [{
    id: 'ortogonalnosc',
    tytul: 'Ortogonalność postaci',
    wynik: '\\textstyle\\sum m\\,a^{(1)} a^{(2)} = 0',
    tresc: (
      <>
        <Wzor tex={wspolneMasy ? '\\{a^{(r)}\\}^T\\,[M]\\,\\{a^{(s)}\\} = 0, \\qquad r \\ne s' : '\\sum_i m_i\\,a_i^{(r)}\\,a_i^{(s)} = 0, \\qquad r \\ne s'} />
        {ortogonalnosc(d, skala, PIERWSZYCH_POSTACI).map((warunek) => <Szeroki key={`${warunek.pierwsza},${warunek.druga}`} opis={`Warunek dla postaci ${warunek.pierwsza + 1} i ${warunek.druga + 1}`} tex={warunekTex(warunek)} />)}
        {wspolneMasy ? <p>Jedna z mas rusza się razem z kilkoma współrzędnymi, więc macierz mas ma też wyrazy poza przekątną.</p> : null}
        <p>To sprawdzenie częstości i postaci. Z amplitud zaokrąglonych na kartce zostaje mała reszta.</p>
      </>
    ),
  }];
}
