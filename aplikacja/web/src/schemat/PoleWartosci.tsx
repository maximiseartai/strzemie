/** Pole do wpisania liczby w miejscu etykiety. Belka zmienia się już podczas pisania, Esc przywraca poprzednią wartość. */
import { useEffect } from 'react';
import { NumberField } from '@base-ui/react/number-field';
import type { Obciazenie, Projekt } from '@strzemie/silnik';
import { odwolajGestBelki, zakonczGest, zmienProjekt } from '../stan/projekt.ts';
import { ustawWartosc, wartosc } from './gest.ts';
import { nazwaObciazenia } from './Obciazenia.tsx';
import type { PodpisObciazenia } from './uklad.ts';
import type { AdresWartosci } from './useGesty.ts';
import { otwartePole } from '../gest/w-reku.ts';
import css from './schemat.module.css';
import { zaznaczPoKliku } from '../ui/zaznacz.ts';

const WPISYWANIE = 'wpisywanie';

interface Props {
  o: Obciazenie;
  adres: AdresWartosci;
  podpis: PodpisObciazenia;
  szerokosc: number;
  /** Zamienia składową widoczną na rysunku na całą wartość obciążenia. */
  calosc: (p: Projekt, id: string, v: number) => number;
  onKoniec: (oddajFokus: boolean) => void;
}

export function PoleWartosci({ o, adres, podpis, szerokosc, calosc, onKoniec }: Props) {
  useEffect(otwartePole, []);
  const szer = 96;
  const jednostka = podpis.wartosc.split('\u202f').at(-1);
  return (
    <NumberField.Root
      className={css.edytor}
      style={{ left: Math.min(Math.max(podpis.x - szer / 2, 2), szerokosc - szer - 2), top: Math.max(podpis.y - 14, 1), width: szer }}
      value={wartosc(o, adres.ktora)}
      onValueChange={(v) => v !== null && zmienProjekt((p) => ustawWartosc(p, adres.id, adres.ktora, calosc(p, adres.id, v)), WPISYWANIE)}
      step={1}
      smallStep={0.1}
      largeStep={10}
      locale="pl-PL"
      format={{ maximumFractionDigits: 3 }}
    >
      <NumberField.Input
        autoFocus
        className={css.edytorPole}
        aria-label={`${nazwaObciazenia(o)}, wartość, ${jednostka}`}
        {...zaznaczPoKliku}
        onBlur={() => {
          zakonczGest();
          onKoniec(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') odwolajGestBelki(WPISYWANIE);
          if (e.key !== 'Escape' && e.key !== 'Enter') return;
          e.preventDefault();
          e.stopPropagation();
          zakonczGest();
          onKoniec(true);
        }}
      />
      <span aria-hidden>{jednostka}</span>
    </NumberField.Root>
  );
}
