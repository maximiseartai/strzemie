import { polacz } from '../../src/agent/polaczenie.ts';
import { nowaBelka, otworzZapisany, rozwiazKonflikt, uruchomZapis, useZapis, jestZapisany } from '../../src/api/zapis.ts';
import { cofnijNaEkranie, dokument, migawka, ponowNaEkranie } from '../../src/stan/dokument.ts';
import { useProjekt, zakonczGest, zmienProjekt } from '../../src/stan/projekt.ts';
import { kliknij } from './powiadomienia.ts';

export const strona = { polacz, uruchomZapis, useZapis, jestZapisany, nowaBelka, otworzZapisany, rozwiazKonflikt, kliknij, cofnijNaEkranie, ponowNaEkranie, dokument, migawka, useProjekt, zakonczGest, zmienProjekt };

export type Strona = typeof strona;

Object.assign(globalThis, { strona });
