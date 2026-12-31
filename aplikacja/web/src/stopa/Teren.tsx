import { GLEBOKOSCI_PRZEMARZANIA, PRZEMARZANIE_W_MIEJSCOWOSCIACH, type GlebokoscPrzemarzania, type Przemarzanie, zGranic } from '@strzemie/silnik';
import type { Uklad } from '@strzemie/uklady';

import cssDanych from '../dane/dane.module.css';
import { zJednostka } from '../format.ts';
import { zmienUklad } from '../stan/uklad.ts';
import { PoleUkladu, PoleWyboruUkladu, ZaznacznikUkladu } from '../uklad/Pola.tsx';

import { stopaZ, zmienBryle, type Bryla } from './model.ts';

const NIEZNANA = 'nieznana';

const wartoscStrefy = (glebokosc: GlebokoscPrzemarzania): string => `strefa ${glebokosc}`;

const PRZEMARZANIE = new Map<string, Przemarzanie>([
  ...Object.entries(PRZEMARZANIE_W_MIEJSCOWOSCIACH.miejscowosci).map(([miejscowosc, glebokosc]) => [miejscowosc, { glebokosc, miejscowosc }] as const),
  ...GLEBOKOSCI_PRZEMARZANIA.map((glebokosc) => [wartoscStrefy(glebokosc), { glebokosc }] as const),
]);

const OPCJE = [
  { wartosc: NIEZNANA, etykieta: 'Nie podano' },
  ...Array.from(PRZEMARZANIE, ([wartosc, { glebokosc, miejscowosc }]) => ({ wartosc, etykieta: miejscowosc ?? `Strefa ${zJednostka(glebokosc, 'polozenie')}` })),
];

const wybrane = ({ przemarzanie }: Bryla): string => (przemarzanie ? (przemarzanie.miejscowosc ?? wartoscStrefy(przemarzanie.glebokosc)) : NIEZNANA);

function zPrzemarzaniem(u: Uklad, wartosc: string): Uklad {
  const { przemarzanie: _, ...bez } = stopaZ(u).stopa;
  const przemarzanie = PRZEMARZANIE.get(wartosc);

  return { ...u, elementy: u.elementy!.map((e) => (e === stopaZ(u) ? { ...stopaZ(u), stopa: przemarzanie ? { ...bez, przemarzanie } : bez } : e)) };
}

export function Miejscowosc({ u }: { u: Uklad }) {
  return <PoleWyboruUkladu nazwa="Miejscowość" wartosc={wybrane(stopaZ(u).stopa)} opcje={OPCJE} onZmiana={(wartosc) => zmienUklad((q) => zPrzemarzaniem(q, wartosc))} />;
}

export function Posadzka({ u, zeStropu }: { u: Uklad; zeStropu: boolean }) {
  const { stopa } = stopaZ(u);
  const { naziom = 0, naziomZObuStron = false, naziomZmienny = 0 } = stopa;

  return (
    <>
      <PoleUkladu nazwa="Posadzka nad stopą" jednostka="kPa" krok={0.5} miejsca={1} {...zGranic('naziom')} wartosc={naziom} zmien={(q, wartosc) => zmienBryle(q, { naziom: wartosc })} />
      {naziom > 0 ? <ZaznacznikUkladu nazwa="Leży na stałe z obu stron" wartosc={naziomZObuStron} onZmiana={(tak) => zmienUklad((q) => zmienBryle(q, { naziomZObuStron: tak }))} /> : null}
      {zeStropu
        ? <p className={cssDanych.dopisek}>Zmiennego obciążenia posadzki strop nie dolicza.</p>
        : <PoleUkladu nazwa="Zmienne na posadzce" jednostka="kPa" krok={0.5} miejsca={1} {...zGranic('naziom')} wartosc={naziomZmienny} zmien={(q, wartosc) => zmienBryle(q, { naziomZmienny: wartosc })} />}
    </>
  );
}
