/** Pola paska konstrukcji. Wyglądają tak jak pola belki, tylko zmieniają inny dokument. */
import type { ReactNode } from 'react';
import { Collapsible } from '@base-ui/react/collapsible';
import type { Uklad } from '@strzemie/uklady';
import { NaglowekGrupy } from '../dane/pola.tsx';
import { zakonczGestUkladu, zmienUklad } from '../stan/uklad.ts';
import { Dymek, PoleLiczbowe, Wybor, type OpcjaWyboru } from '../ui/index.tsx';
import type { Znak } from '../ui/znaki.tsx';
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

/** Wiersz danych z bieżącą wartością, taki sam jak w belce. */
export function Wiersz({ znak, nazwa, streszczenie, klawisz, otwarty, onZmiana, children }: { znak: Znak; nazwa: string; streszczenie: string; klawisz: string; otwarty: boolean; onZmiana: (o: boolean) => void; children: ReactNode }) {
  return (
    <Collapsible.Root render={<section />} open={otwarty} onOpenChange={onZmiana}>
      <h2 className={cssDanych.naglowekGrupy}>
        <Dymek tresc={`Klawisz ${klawisz}`}>
          <Collapsible.Trigger className={cssDanych.przelacznikGrupy} aria-keyshortcuts={klawisz}><NaglowekGrupy znak={znak} nazwa={nazwa} streszczenie={streszczenie} uwag={0} /></Collapsible.Trigger>
        </Dymek>
      </h2>
      <Collapsible.Panel className={cssDanych.panelGrupy}><div className={cssDanych.trescGrupy}>{children}</div></Collapsible.Panel>
    </Collapsible.Root>
  );
}
