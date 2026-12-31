import { useMemo } from 'react';
import type { Powierzchnia } from '@strzemie/powierzchnie';
import type { Okno } from '../kamera/prawo.ts';
import type { Kamera } from '../kamera/rzut.ts';
import { zakresWokol, type Plaszczyzna } from '../siatka/linie.ts';
import { Siatka } from '../siatka/Siatka.tsx';
import { rogiBryly } from './przestrzen.ts';
import { useEkran } from './stan.ts';

const WOKOL_M = 1;

export const plaszczyznaKsztaltu = (praca: Powierzchnia['praca']): Plaszczyzna => ({ os: praca === 'tarcza' ? 'z' : 'y', wartosc: 0 });

export function Tlo({ p, k, okno, telefon }: { p: Powierzchnia; k: Kamera; okno: Okno; telefon: boolean }) {
  const rysuje = useEkran((s) => s.narzedzie === 'obrys');
  const rogi = useMemo(() => rogiBryly(p), [p]);
  const podloga = Math.min(...rogi.map((q) => q.y));

  return <Siatka k={k} okno={okno} zakres={zakresWokol(rogi, WOKOL_M)} podloga={podloga} telefon={telefon} rysowana={rysuje ? plaszczyznaKsztaltu(p.praca) : null} domyslnie={rysuje || p.obrys.length === 0} />;
}
