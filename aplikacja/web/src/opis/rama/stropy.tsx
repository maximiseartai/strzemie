import type { ReactNode } from 'react';
import { ciezarWarstwy, OPIS_UZYTKOWANIA, type Strop, type Warstwa } from '@strzemie/silnik';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import { parametryWRamie, type Uklad } from '@strzemie/uklady';
import { zapis } from '../../format.ts';
import notka from '../../notka/notka.module.css';
import { nazwaPreta, nazwaRygla, pret, rola } from '@strzemie/edycja/uklad';
import { stropyRamy, zebraneZeStropu, type StropRamy } from '@strzemie/edycja/stropy-ramy';
import { wymien } from '../tresc.ts';
import { naKartki } from './Tabele.tsx';

const dzialanieWarstwy = (w: Warstwa): string => ('g' in w ? 'z katalogu' : `${zapisKrotko(w.ciezar, 2)}\u202fkN/m³ · ${zapisKrotko(w.grubosc / 1000, 3)}\u202fm`);

interface Wiersz {
  readonly nazwa: string;
  readonly dzialanie: string;
  readonly wartosc: number;
  readonly stale: boolean;
}

function wierszeStropu({ warstwy, uzytkowanie, q, scianki }: Strop): Wiersz[] {
  return [
    ...warstwy.map((w): Wiersz => ({ nazwa: w.nazwa, dzialanie: dzialanieWarstwy(w), wartosc: ciezarWarstwy(w), stale: true })),
    ...(q > 0 ? [{ nazwa: `Użytkowe, ${OPIS_UZYTKOWANIA[uzytkowanie].nazwa.toLowerCase()}`, dzialanie: `kategoria ${uzytkowanie.split('-')[0]!}`, wartosc: q, stale: false }] : []),
    ...(scianki > 0 ? [{ nazwa: 'Ścianki, które można przestawić', dzialanie: '6.3.1.2(8)', wartosc: scianki, stale: false }] : []),
  ];
}

function naMetrRygla(u: Uklad, { strop, prety, obciazenia }: StropRamy): string {
  const rygle = [...prety].map((id) => pret(u, id));
  const nazwy = rygle.map((p) => (rola(u, p) === 'rygiel' ? nazwaRygla(u, p) : nazwaPreta(u, p)));
  const samePrety = nazwy.map((n) => n.slice(n.indexOf(' ') + 1));
  const kto = nazwy.length === 1 ? nazwy[0]! : `Rygle ${wymien(samePrety)}`;
  const { g, q, alfaA, szerokosc, stale, zmienne } = zebraneZeStropu(u, obciazenia[0]!.prety, strop);
  const zbiera = strop.rozklad.rodzaj === 'pasmo' ? `z pasma o szerokości ${zapis(szerokosc, 2)}\u202fm` : `z płyty opartej na czterech bokach, w najszerszym miejscu z ${zapis(szerokosc, 2)}\u202fm`;
  const naMetr = (co: string, m2: number, m: number): string => `${co} ${zapis(m2, 2)} · ${zapis(szerokosc, 2)} = ${zapis(m, 2)}\u202fkN/m`;
  const redukcja = alfaA < 1 ? ` Użytkowe jest zmniejszone współczynnikiem α_A = ${zapis(alfaA, 2)}, 6.3.1.2(10).` : '';

  return `${kto} ${nazwy.length === 1 ? 'zbiera' : 'zbierają'} ${zbiera}: ${[naMetr('stałe', g, stale), ...(zmienne > 0 ? [naMetr('użytkowe', q, zmienne)] : [])].join(', ')}.${redukcja}`;
}

function tabelaStropu(u: Uklad, s: StropRamy): ReactNode[] {
  const { gammaGsup, gammaQ } = parametryWRamie(u);
  const wiersze = wierszeStropu(s.strop);
  const gamma = (stale: boolean): number => (stale ? gammaGsup : gammaQ);
  const suma = (ktore: readonly Wiersz[], obliczeniowe: boolean): number => ktore.reduce((r, w) => r + w.wartosc * (obliczeniowe ? gamma(w.stale) : 1), 0);

  const razem = (nazwa: string, ktore: readonly Wiersz[], calosc = false): ReactNode => (
    <tr key={nazwa}><td /><th scope="row" className={notka.doLewej} colSpan={2}>{calosc ? <b>{nazwa}</b> : nazwa}</th><td>{zapis(suma(ktore, false), 2)}</td><td /><td>{zapis(suma(ktore, true), 2)}</td></tr>
  );

  const [stale, zmienne] = [wiersze.filter((w) => w.stale), wiersze.filter((w) => !w.stale)];

  return naKartki({
    nazwa: s.strop.nazwa,
    naglowek: <tr><th scope="col">Lp.</th><th scope="col" className={notka.doLewej}>Warstwa</th><th scope="col">Działanie</th><th scope="col">Charakterystyczne, kN/m²</th><th scope="col">γ</th><th scope="col">Obliczeniowe, kN/m²</th></tr>,
    wiersze: [
      ...wiersze.map((w, i) => <tr key={w.nazwa + String(i)}><td>{i + 1}</td><th scope="row" className={notka.doLewej}>{w.nazwa}</th><td>{w.dzialanie}</td><td>{zapis(w.wartosc, 2)}</td><td>{zapis(gamma(w.stale), 2)}</td><td>{zapis(w.wartosc * gamma(w.stale), 2)}</td></tr>),
      ...(stale.length > 0 && zmienne.length > 0 ? [razem('Razem stałe', stale), razem('Razem zmienne', zmienne)] : []), razem('Razem', wiersze, true),
    ],
    dopisek: naMetrRygla(u, s),
  });
}

export const obciazeniaZeStropow = (u: Uklad): ReactNode[] => stropyRamy(u).flatMap((s) => tabelaStropu(u, s));
