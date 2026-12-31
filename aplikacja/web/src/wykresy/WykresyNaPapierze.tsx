import type { IdStanu, Projekt } from '@strzemie/silnik';
import { SZER_TRESCI } from '../notka/skala.ts';
import { OsPozioma, Wykres } from '../notka/Wykres.tsx';
import { utworzOsX } from '../os-x.ts';
import type { DaneWykresu } from './serie.ts';

const WYSOKOSC_PX = 148;

export function WykresyNaPapierze({ projekt, dane, stan }: { projekt: Projekt; dane: readonly DaneWykresu[]; stan: IdStanu }) {
  const { dlugosc, podpory } = projekt.belka;
  const os = utworzOsX(dlugosc, SZER_TRESCI);

  return (
    <div>
      {dane.map((d) => <Wykres key={d.wielkosc} dane={d} stan={stan} os={os} wysokosc={WYSOKOSC_PX} podpory={podpory.map((p) => p.x)} />)}
      <OsPozioma os={os} podpory={podpory} />
    </div>
  );
}
