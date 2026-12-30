import type { ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { PARAMETRY_PL, type Parametry } from '@strzemie/silnik';
import { useProjekt } from '../stan/projekt.ts';
import { Przycisk } from '../ui/index.tsx';
import { edytuj, zmienRaz } from './edycja.ts';
import { zmienioneParametry } from './opisy.ts';
import { Pole, PoleWyboru, Zaznacznik } from './pola.tsx';
import css from './dane.module.css';

type Liczbowy = { [K in keyof Parametry]: Parametry[K] extends number ? K : never }[keyof Parametry];

interface Opis { klucz: Liczbowy; nazwa: ReactNode; jednostka?: string; miejsca?: number; krok?: number; min?: number; max?: number }

const MATERIALY: readonly Opis[] = [
  { klucz: 'gammaC', nazwa: <>Beton γ<sub>C</sub></>, min: 1, max: 3 },
  { klucz: 'gammaS', nazwa: <>Stal γ<sub>S</sub></>, min: 1, max: 3 },
  { klucz: 'alfaCC', nazwa: <>Ściskanie α<sub>cc</sub></>, min: 0.5, max: 1 },
  { klucz: 'alfaCT', nazwa: <>Rozciąganie α<sub>ct</sub></>, min: 0.5, max: 1 },
];
const KOMBINACJE: readonly Opis[] = [
  { klucz: 'gammaGsup', nazwa: <>Stałe γ<sub>G,sup</sub></>, min: 1, max: 3 },
  { klucz: 'gammaGinf', nazwa: <>Stałe odciążające γ<sub>G,inf</sub></>, min: 0.5, max: 1.5 },
  { klucz: 'gammaQ', nazwa: <>Zmienne γ<sub>Q</sub></>, min: 0, max: 3 },
  { klucz: 'ksi', nazwa: 'Redukcja ξ', min: 0.5, max: 1 },
];
const UZYTKOWALNOSC: readonly Opis[] = [
  { klucz: 'wMax', nazwa: 'Rysa do', jednostka: 'mm', min: 0.05, max: 1 },
  { klucz: 'ugiecieGraniczne', nazwa: <>Ugięcie do <i>L</i> /</>, miejsca: 0, krok: 10, min: 50, max: 2000 },
];

const zmien = (z: Partial<Parametry>) => zmienRaz((p) => ({ ...p, parametry: { ...p.parametry, ...z } }));

export default function Zalozenia() {
  const p = useProjekt((s) => s.projekt.parametry);
  const zmienione = new Set(zmienioneParametry(p));

  const powrot = (klucz: keyof Parametry, pole: 'liczba' | 'wybor' | 'zaznacznik', tresc: ReactNode) => (
    <div key={klucz} className={css.zPowrotem} data-pole={pole} data-zmienione={zmienione.has(klucz) || undefined}>
      {tresc}
      {zmienione.has(klucz) ? (
        <Przycisk wariant="cichy" ikona={`Wróć do wartości domyślnej: ${domyslna(klucz)}`} onClick={() => zmien({ [klucz]: PARAMETRY_PL[klucz] })}>
          <RotateCcw size={14} aria-hidden />
        </Przycisk>
      ) : null}
    </div>
  );
  const liczbowe = (opisy: readonly Opis[]) => opisy.map(({ klucz, nazwa, jednostka = '', miejsca = 2, krok = 0.05, ...zakres }) => powrot(klucz, 'liczba', (
    <Pole
      nazwa={nazwa} jednostka={jednostka} wartosc={p[klucz]} miejsca={miejsca} krok={krok} {...zakres} uwagi={`parametry.${klucz}`}
      onZmiana={(v) => edytuj(`parametry:${klucz}`, (pr) => ({ ...pr, parametry: { ...pr.parametry, [klucz]: v } }))}
    />
  )));

  return (
    <>
      <p className={css.dopisek}>Wartości domyślne to załącznik krajowy PL do PN-EN 1992-1-1 i PN-EN 1990.</p>
      {zmienione.size > 0 ? (
        <Przycisk onClick={() => zmien(PARAMETRY_PL)}><RotateCcw size={14} aria-hidden />Przywróć wszystkie domyślne</Przycisk>
      ) : null}
      <div className={css.podtytul}><h3>Materiały</h3></div>
      {liczbowe(MATERIALY)}
      <div className={css.podtytul}><h3>Ścinanie</h3></div>
      {powrot('cotTheta', 'wybor', (
        <PoleWyboru
          nazwa="Kąt krzyżulców" wartosc={p.cotTheta === null ? 'auto' : 'staly'}
          opcje={[{ wartosc: 'auto', etykieta: 'Najkorzystniejszy' }, { wartosc: 'staly', etykieta: 'Ustalony' }]}
          onZmiana={(v) => zmien({ cotTheta: v === 'auto' ? null : p.cotThetaMax })}
        />
      ))}
      {p.cotTheta === null ? (
        <>
          {liczbowe([{ klucz: 'cotThetaMin', nazwa: 'Najmniejszy cot θ', min: 1, max: p.cotThetaMax }])}
          {liczbowe([{ klucz: 'cotThetaMax', nazwa: 'Największy cot θ', min: p.cotThetaMin, max: 2.5 }])}
        </>
      ) : (
        <Pole
          nazwa="cot θ" jednostka="" wartosc={p.cotTheta} miejsca={2} krok={0.05} min={1} max={2.5} uwagi="parametry.cotTheta"
          onZmiana={(v) => edytuj('parametry:cotTheta', (pr) => ({ ...pr, parametry: { ...pr.parametry, cotTheta: v } }))}
        />
      )}
      <div className={css.podtytul}><h3>Kombinacje obciążeń</h3></div>
      {powrot('kombinacja', 'wybor', (
        <PoleWyboru
          nazwa="Wzór PN-EN 1990" wartosc={p.kombinacja}
          opcje={[{ wartosc: '6.10ab', etykieta: '6.10a i 6.10b' }, { wartosc: '6.10', etykieta: '6.10' }]}
          onZmiana={(kombinacja) => zmien({ kombinacja })}
        />
      ))}
      {liczbowe(p.kombinacja === '6.10' ? KOMBINACJE.filter((o) => o.klucz !== 'ksi') : KOMBINACJE)}
      {powrot('szachownica', 'zaznacznik', (
        <Zaznacznik nazwa="Zmienne na wybranych przęsłach" wartosc={p.szachownica} onZmiana={(szachownica) => zmien({ szachownica })} />
      ))}
      <div className={css.podtytul}><h3>Użytkowanie</h3></div>
      {liczbowe(UZYTKOWALNOSC)}
    </>
  );
}

const zapis = new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 });

function domyslna(klucz: keyof Parametry): string {
  const v = PARAMETRY_PL[klucz];
  if (typeof v === 'number') return zapis.format(v);
  if (typeof v === 'boolean') return v ? 'włączone' : 'wyłączone';
  return v ?? 'najkorzystniejszy';
}
