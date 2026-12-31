/** Skąd wzięła się rozpiętość: światło i oparcia po obu stronach. Stoi przed reakcjami, bo na kartce od tego się zaczyna. */
import { useMemo } from 'react';
import { rozpietosciPrzesel, type Projekt } from '@strzemie/silnik';
import { pokazPole } from '../dane/cel.ts';
import { useUklad } from '../stan/uklad.ts';
import { Przycisk, Przyciski } from '../ui/index.tsx';
import { ZnakPodpor } from '../ui/znaki.tsx';
import { Kroki } from './Slad.tsx';
import studia from './studia.module.css';

export function Rozpietosc({ projekt }: { projekt: Projekt }) {
  // Pręt ramy ma długość z ramy, więc światła się w nim nie wpisuje.
  const zRamy = useUklad((s) => s.pret !== null && s.uklad !== null);
  const zeStropu = useUklad((s) => s.pret !== null);
  const kroki = useMemo(() => rozpietosciPrzesel(projekt).map((p) => p.krok), [projekt]);
  if (zRamy || kroki.length === 0) return null;
  return (
    <div className={studia.czesc}>
      <Kroki kroki={kroki} odsloniete={kroki.length} />
      {zeStropu ? null : <Przyciski><Przycisk znak={ZnakPodpor} onClick={() => pokazPole({ grupa: 'belka', element: null, pole: 'belka.swiatlo' })}>Wpisz światło i oparcia</Przycisk></Przyciski>}
    </div>
  );
}
