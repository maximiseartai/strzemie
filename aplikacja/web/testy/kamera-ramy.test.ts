import { ogladanyUklad, type SposobRysowania } from '../src/uklad/rozmieszczenie.ts';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';
import { sprawdzWlasnosci } from './kamera-wlasnosci.ts';

const sposob = (waski: boolean): SposobRysowania => ({ waski, nalozone: 0, zWymiarami: true });

sprawdzWlasnosci({
  ...Object.fromEntries((Object.keys(ZACZATKI) as IdZaczatku[]).map((id) => [ZACZATKI[id].nazwa, { utworz: (waski: boolean) => ogladanyUklad(zbudujZaczatek(id), sposob(waski)) }])),
  'Rama z wykresem': { utworz: (waski) => ogladanyUklad(zbudujZaczatek('rama'), { waski, nalozone: 84, zWymiarami: false }) },
});
