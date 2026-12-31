import { useMemo, useState, type ReactNode } from 'react';
import { PARAMETRY_PL, type Parametry, zGranic } from '@strzemie/silnik';
import { RotateCcw } from 'lucide-react';
import { zapasSlowami } from '../powloka/werdykt.ts';
import { analizaProjektu, dokladnyZapas } from '../stan/analiza.ts';
import { useProjekt } from '../stan/projekt.ts';
import { Przycisk, Segmenty } from '../ui/index.tsx';
import { edytuj, zmienRaz } from './edycja.ts';
import { zmienioneParametry } from './opisy.ts';
import { Pole, PoleWyboru, Zaznacznik, ZPowrotem } from './pola.tsx';
import css from './dane.module.css';
import { zapisKrotko } from '@strzemie/silnik/zapis';

type Liczbowy = { [K in keyof Parametry]: Parametry[K] extends number ? K : never }[keyof Parametry];

interface Opis { klucz: Liczbowy; nazwa: ReactNode; jednostka?: string; miejsca?: number; krok?: number; min?: number; max?: number }

const GAMMA_C: readonly Opis[] = [{ klucz: 'gammaC', nazwa: <>Beton γ<sub>C</sub></>, ...zGranic('gammaC') }];
const MATERIALY: readonly Opis[] = [
  { klucz: 'gammaS', nazwa: <>Stal γ<sub>S</sub></>, ...zGranic('gammaS') },
  { klucz: 'alfaCC', nazwa: <>Ściskanie α<sub>cc</sub></>, ...zGranic('alfaCC') },
  { klucz: 'alfaCT', nazwa: <>Rozciąganie α<sub>ct</sub></>, ...zGranic('alfaCT') },
];
const KOMBINACJE: readonly Opis[] = [
  { klucz: 'gammaGsup', nazwa: <>Stałe γ<sub>G,sup</sub></>, ...zGranic('gammaGsup') },
  { klucz: 'gammaGinf', nazwa: <>Stałe odciążające γ<sub>G,inf</sub></>, ...zGranic('gammaGinf') },
  { klucz: 'gammaQ', nazwa: <>Zmienne γ<sub>Q</sub></>, ...zGranic('gammaQ') },
  { klucz: 'ksi', nazwa: 'Redukcja ξ', ...zGranic('ksi') },
];
const UZYTKOWALNOSC: readonly Opis[] = [
  { klucz: 'wMax', nazwa: 'Rysa do', jednostka: 'mm', ...zGranic('rysa') },
  { klucz: 'ugiecieGraniczne', nazwa: <>Ugięcie do <i>L</i> /</>, miejsca: 0, krok: 10, ...zGranic('ugiecie') },
];

const zmien = (z: Partial<Parametry>) => zmienRaz((p) => ({ ...p, parametry: { ...p.parametry, ...z } }));

export default function Zalozenia() {
  const p = useProjekt((s) => s.projekt.parametry);
  const zmienione = new Set(zmienioneParametry(p));

  const powrot = (klucz: keyof Parametry, pole: 'liczba' | 'wybor' | 'zaznacznik', tresc: ReactNode) => (
    <ZPowrotem key={klucz} pole={pole} zmienione={zmienione.has(klucz)} domyslna={domyslna(klucz)} onPowrot={() => zmien({ [klucz]: PARAMETRY_PL[klucz] })}>{tresc}</ZPowrotem>
  );
  const liczbowe = (opisy: readonly Opis[]) => opisy.map(({ klucz, nazwa, jednostka = '', miejsca = 2, krok = 0.05, ...zakres }) => powrot(klucz, 'liczba', (
    <Pole
      nazwa={nazwa} jednostka={jednostka} wartosc={p[klucz]} miejsca={miejsca} krok={krok} {...zakres} uwagi={`parametry.${klucz}`}
      onZmiana={(v) => edytuj(`parametry:${klucz}`, (pr) => ({ ...pr, parametry: { ...pr.parametry, [klucz]: v } }))}
    />
  )));

  return (
    <>
      {zmienione.size > 0 ? (
        <Przycisk znak={RotateCcw} onClick={() => zmien(PARAMETRY_PL)}>Przywróć domyślne</Przycisk>
      ) : null}
      <h3>Materiały</h3>
      <GammaC inna={liczbowe(GAMMA_C)} />
      {liczbowe(MATERIALY)}
      <h3>Ścinanie</h3>
      {powrot('cotTheta', 'wybor', (
        <PoleWyboru
          nazwa="Kąt krzyżulców" wartosc={p.cotTheta === null ? 'auto' : 'staly'}
          opcje={[{ wartosc: 'auto', etykieta: 'Automatyczny' }, { wartosc: 'staly', etykieta: 'Ustalony' }]}
          onZmiana={(v) => zmien({ cotTheta: v === 'auto' ? null : p.cotThetaMax })}
        />
      ))}
      {p.cotTheta === null ? (
        <>
          {liczbowe([{ klucz: 'cotThetaMin', nazwa: 'Najmniejszy cot θ', ...zGranic('cotTheta'), max: p.cotThetaMax }])}
          {liczbowe([{ klucz: 'cotThetaMax', nazwa: 'Największy cot θ', ...zGranic('cotTheta'), min: p.cotThetaMin }])}
        </>
      ) : (
        <Pole
          nazwa="cot θ" jednostka="" wartosc={p.cotTheta} miejsca={2} krok={0.05} {...zGranic('cotTheta')} uwagi="parametry.cotTheta"
          onZmiana={(v) => edytuj('parametry:cotTheta', (pr) => ({ ...pr, parametry: { ...pr.parametry, cotTheta: v } }))}
        />
      )}
      <h3>Kombinacje obciążeń</h3>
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
      <h3>Użytkowanie</h3>
      {liczbowe(UZYTKOWALNOSC)}
    </>
  );
}

/** Załącznik krajowy podaje 1,4, a wielu konstruktorów liczy ostrożniej, na 1,5. Oba wyniki stoją obok siebie, więc widać, ile ten spór znaczy dla tej belki. */
const SPORNE = [1.4, 1.5] as const;

function GammaC({ inna }: { inna: ReactNode }) {
  const projekt = useProjekt((s) => s.projekt);
  const { gammaC } = projekt.parametry;
  const sporna = SPORNE.some((v) => v === gammaC);
  const [chceInna, ustaw] = useState(false);
  const wyniki = useMemo(() => SPORNE.map((v) => {
    const p = v === gammaC ? projekt : { ...projekt, parametry: { ...projekt.parametry, gammaC: v } };
    const wynik = analizaProjektu(p);
    const mnoznik = wynik.ok ? dokladnyZapas(wynik).mnoznik : Number.POSITIVE_INFINITY;
    return Number.isFinite(mnoznik) ? zapasSlowami(mnoznik) : '';
  }), [projekt, gammaC]);
  const opcje = [
    ...SPORNE.map((v, i) => ({ wartosc: String(v), etykieta: <span className={css.wariant}><span>γ<sub>C</sub> {zapisKrotko(v)}</span><small>{wyniki[i]}</small></span> })),
    { wartosc: 'inna', etykieta: 'Inny' },
  ];
  return (
    <>
      <Segmenty
        nazwa="Współczynnik betonu" wartosc={chceInna || !sporna ? 'inna' : String(gammaC)} opcje={opcje}
        onZmiana={(v) => {
          ustaw(v === 'inna');
          if (v !== 'inna') zmien({ gammaC: Number(v) });
        }}
      />
      {chceInna || !sporna ? inna : null}
    </>
  );
}


function domyslna(klucz: keyof Parametry): string {
  const v = PARAMETRY_PL[klucz];
  if (typeof v === 'number') return zapisKrotko(v);
  if (typeof v === 'boolean') return v ? 'włączone' : 'wyłączone';
  return v ?? 'automatyczny';
}
