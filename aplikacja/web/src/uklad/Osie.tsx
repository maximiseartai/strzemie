import { useState } from 'react';
import { Crosshair, Grid2x2 } from 'lucide-react';
import type { Uklad } from '@strzemie/uklady';
import { useKamera } from '../kamera/ekran.ts';
import { rzut, type Kamera } from '../kamera/rzut.ts';
import { useUklad } from '../stan/uklad.ts';
import { POLE, Przycisk, Przyciski } from '../ui/index.tsx';
import { naRozstawy, osieNaRysunku, promienKolka, osieZeSlupow, zRozstawow, type OsieKonstrukcyjne, type OsPozioma } from './osie.ts';
import { ustaw, useRysowanie } from './stan.ts';
import { pokazCalosc } from './widok.ts';
import { otworzMiejsce } from './wpisy.ts';
import { plaszczyznaPatrzenia } from './wspolrzedne.ts';
import css from './osie.module.css';

const POLA = [{ os: 'x', nazwa: 'Osie 1, 2 w prawo' }, { os: 'z', nazwa: 'Osie A, B w głąb' }] as const satisfies readonly { os: OsPozioma; nazwa: string }[];


function zmienOsie(osie: OsieKonstrukcyjne | null): void {
  ustaw({ osie });
  pokazCalosc();
}

export function PolaOsi({ telefon }: { telefon: boolean }) {
  const osie = useRysowanie((s) => s.osie);
  const wprost = useKamera(plaszczyznaPatrzenia);

  return (
    <>
      <Przyciski>
        <Przycisk znak={Grid2x2} aria-pressed={osie !== null} onClick={() => zmienOsie(osie ? null : osieZeSlupow(useUklad.getState().uklad!))}>Osie konstrukcyjne</Przycisk>
        {telefon ? <Przycisk znak={Crosshair} onClick={otworzMiejsce}>Wpisz współrzędne</Przycisk> : null}
      </Przyciski>
      {osie ? POLA.map(({ os, nazwa }) => os === wprost ? null : <PoleRozstawow key={os} nazwa={nazwa} osie={osie} os={os} />) : null}
    </>
  );
}

function PoleRozstawow({ nazwa, osie, os }: { nazwa: string; osie: OsieKonstrukcyjne; os: OsPozioma }) {
  const [tekst, ustawTekst] = useState(() => naRozstawy(osie[os]));
  const zle = zRozstawow(tekst, os) === null;

  const wpisz = (nowy: string) => {
    ustawTekst(nowy);
    const nowe = zRozstawow(nowy, os, osie[os][0]);

    if (nowe) zmienOsie({ ...osie, [os]: nowe });
  };

  return (
    <label className={css.pole}>
      <span>{nazwa}</span>
      <span className={POLE.ramka} data-blad={zle ? '' : undefined}>
        <input className={POLE.wejscie} aria-label={`${nazwa}, rozstawy w metrach`} aria-invalid={zle || undefined} placeholder="2×5 4" autoComplete="off" value={tekst} onChange={(e) => wpisz(e.target.value)} />
        <span className={POLE.jednostka}>m</span>
      </span>
    </label>
  );
}

export function OsieNaRysunku({ u, k, telefon, lewo, prawo }: { u: Uklad; k: Kamera; telefon: boolean; lewo: number; prawo: number }) {
  const osie = useRysowanie((s) => s.osie);

  if (!osie) return null;

  const E = rzut(k);
  const r = promienKolka(telefon);

  return (
    <svg className={css.osie} aria-hidden data-osie="">
      {osieNaRysunku(u, k, osie).map(({ nazwa, os, od, kolko }) => {
        const [[x1, y1], [x2, y2]] = [E(od), E(kolko)];
        const odslonieta = x2 - r > lewo && x2 + r < prawo;

        return (
          <g key={os + nazwa} data-os={nazwa}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} />
            {odslonieta ? <><circle cx={x2} cy={y2} r={r} /><text x={x2} y={y2 + 4} textAnchor="middle">{nazwa}</text></> : null}
          </g>
        );
      })}
    </svg>
  );
}
