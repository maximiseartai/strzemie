/** Pola paska konstrukcji. Wyglądają tak jak pola belki, tylko zmieniają inny dokument. */
import type { ComponentProps } from 'react';
import type { Uklad } from '@strzemie/uklady';
import { WierszDanych } from '../dane/WierszDanych.tsx';
import { zakonczGestUkladu, zmienUklad } from '../stan/uklad.ts';
import { PoleLiczbowe, Wybor, type OpcjaWyboru } from '../ui/index.tsx';
import cssDanych from '../dane/dane.module.css';

interface PropsLiczby {
  nazwa: string;
  jednostka: string;
  wartosc: number;
  krok?: number;
  miejsca?: number;
  min?: number;
  max?: number;
}
/** Zmiana wpisana w pole to jeden krok cofania. */
export function PoleUkladu({ nazwa, zmien, krok = 0.1, miejsca = 3, ...reszta }: PropsLiczby & { zmien: (u: Uklad, v: number) => Uklad }) {
  return <PoleLiczbowe etykieta={nazwa} krok={krok} miejsca={miejsca} {...reszta} onZmiana={(v) => zmienUklad((u) => zmien(u, v), `pole:${nazwa}`)} onKoniec={zakonczGestUkladu} />;
}
/** Wartość, którą dostanie następna rzecz, a nie ta, która już stoi. */
export function PoleNarzedzia({ nazwa, onZmiana, krok = 1, miejsca = 2, ...reszta }: PropsLiczby & { onZmiana: (v: number) => void }) {
  return <PoleLiczbowe etykieta={nazwa} krok={krok} miejsca={miejsca} {...reszta} onZmiana={onZmiana} />;
}

export function PoleWyboruUkladu<T extends string>({ nazwa, wartosc, opcje, onZmiana }: { nazwa: string; wartosc: T; opcje: readonly OpcjaWyboru<T>[]; onZmiana: (v: T) => void }) {
  return <div className={cssDanych.poleWyboru}><span className={cssDanych.etykieta}>{nazwa}</span><Wybor nazwa={nazwa} wartosc={wartosc} opcje={opcje} onZmiana={onZmiana} /></div>;
}

export function ZaznacznikUkladu({ nazwa, wartosc, onZmiana }: { nazwa: string; wartosc: boolean; onZmiana: (v: boolean) => void }) {
  return <label className={cssDanych.zaznacznik}><input type="checkbox" checked={wartosc} onChange={(e) => onZmiana(e.target.checked)} /><span>{nazwa}</span></label>;
}

export function Wiersz({ klawisz, ...reszta }: Omit<ComponentProps<typeof WierszDanych>, 'klawisze'> & { klawisz: string }) {
  return <WierszDanych {...reszta} klawisze={[klawisz]} />;
}
