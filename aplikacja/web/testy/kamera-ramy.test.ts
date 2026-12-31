import { ogladanyUklad, type SposobRysowania } from '../src/uklad/rozmieszczenie.ts';
import { ZACZATKI, zbudujZaczatek, type IdZaczatku } from '@strzemie/edycja/zaczatki';
import { sprawdzWlasnosci } from './kamera-wlasnosci.ts';

const sposob = (telefon: boolean): SposobRysowania => ({ telefon, nalozone: 0, zWymiarami: true });

sprawdzWlasnosci({
  ...Object.fromEntries((Object.keys(ZACZATKI) as IdZaczatku[]).map((id) => [ZACZATKI[id].nazwa, { utworz: (telefon: boolean) => ogladanyUklad(zbudujZaczatek(id), sposob(telefon)) }])),
  'Rama z wykresem': { utworz: (telefon) => ogladanyUklad(zbudujZaczatek('rama'), { telefon, nalozone: 84, zWymiarami: false }) },
});
