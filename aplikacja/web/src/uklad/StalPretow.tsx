import { elementStaliPreta, ustawStalPreta } from '@strzemie/edycja/belka-stalowa';
import { GATUNKI_KONSTRUKCYJNE } from '@strzemie/silnik';
import type { Pret, Uklad } from '@strzemie/uklady';
import { zmienUklad } from '../stan/uklad.ts';
import { PoleWyboruUkladu } from './Pola.tsx';

const GATUNKI = GATUNKI_KONSTRUKCYJNE.map((gatunek) => ({ wartosc: gatunek, etykieta: gatunek }));

const TRZYMA = [
  { wartosc: 'nikt', etykieta: 'Tylko końce', opis: 'pręt może uciec w bok' },
  { wartosc: 'plyta', etykieta: 'Cała długość', opis: 'płyta albo poszycie na górnym pasie' },
] as const;

const BELKI = { wartosc: 'belki', etykieta: 'Belki poprzeczne', opis: 'w miejscach z ekranu belki' } as const;

export function StalPretow({ u, prety }: { u: Uklad; prety: readonly [Pret, ...Pret[]] }) {
  const ids = prety.map((p) => p.id);
  const element = elementStaliPreta(u, prety[0].id);

  if (!element) return null;
  const { gatunek, gornyPas } = element;

  return (
    <>
      <PoleWyboruUkladu nazwa="Gatunek stali" wartosc={gatunek} opcje={GATUNKI} onZmiana={(nowy) => zmienUklad((q) => ustawStalPreta(q, ids, { gatunek: nowy }))} />
      {prety[0].praca ? null : <PoleWyboruUkladu nazwa="Z boku trzyma" wartosc={gornyPas.trzyma} opcje={gornyPas.trzyma === 'belki' ? [...TRZYMA, BELKI] : TRZYMA} onZmiana={(kto) => { if (kto !== 'belki') zmienUklad((q) => ustawStalPreta(q, ids, { gornyPas: { trzyma: kto } })); }} />}
    </>
  );
}
