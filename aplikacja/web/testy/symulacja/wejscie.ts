import { polacz } from '../../src/agent/polaczenie.ts';
import { nowaBelka, rozwiazKonflikt, uruchomZapis, useZapis, jestZapisany } from '../../src/api/zapis.ts';
import { cofnijNaEkranie, dokument, migawka, ponowNaEkranie } from '../../src/stan/dokument.ts';
import { useProjekt, zakonczGest, zmienProjekt } from '../../src/stan/projekt.ts';

export const strona = { polacz, uruchomZapis, useZapis, jestZapisany, nowaBelka, rozwiazKonflikt, cofnijNaEkranie, ponowNaEkranie, dokument, migawka, useProjekt, zakonczGest, zmienProjekt };

export type Strona = typeof strona;

Object.assign(globalThis, { strona });
