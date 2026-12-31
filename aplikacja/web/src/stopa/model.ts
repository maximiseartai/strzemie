import { modelStopy } from '@strzemie/edycja/stopa';
import { useUklad } from '../stan/uklad.ts';

export { ksztalt, ktoreSily, startowaStopa, stopaPodSlup, wysokosc, zeStopaRamy, type Bryla, type Ksztalt, type Slup } from '@strzemie/edycja/stopa';

type Model = ReturnType<typeof modelStopy>;
const naOtwartej = <A extends unknown[], W>(co: (m: Model) => (...a: A) => W) => (...a: A): W => co(modelStopy(useUklad.getState().stopa))(...a);

export const stopaZ = naOtwartej((m) => m.stopaZ);
export const zmienElement = naOtwartej((m) => m.zmienElement);
export const zmienBryle = naOtwartej((m) => m.zmienBryle);
export const slupZ = naOtwartej((m) => m.slupZ);
export const policzona = naOtwartej((m) => m.policzona);
export const silyZ = naOtwartej((m) => m.silyZ);
export const zRamy = naOtwartej((m) => m.zRamy);
export const zakresBoku = naOtwartej((m) => m.zakresBoku);
export const zakresWysokosci = naOtwartej((m) => m.zakresWysokosci);
export const zakresPrzesuniecia = naOtwartej((m) => m.zakresPrzesuniecia);
export const ustawBok = naOtwartej((m) => m.ustawBok);
export const ustawWysokosc = naOtwartej((m) => m.ustawWysokosc);
export const ustawGlebokosc = naOtwartej((m) => m.ustawGlebokosc);
export const ustawPrzesuniecie = naOtwartej((m) => m.ustawPrzesuniecie);
export const ustawSlup = naOtwartej((m) => m.ustawSlup);
export const ustawKsztalt = naOtwartej((m) => m.ustawKsztalt);
export const ustawMimosrod = naOtwartej((m) => m.ustawMimosrod);
export const zmienZestaw = naOtwartej((m) => m.zmienZestaw);
export const dodajZestaw = naOtwartej((m) => m.dodajZestaw);
export const usunZestaw = naOtwartej((m) => m.usunZestaw);
export const bezPochodzenia = naOtwartej((m) => m.bezPochodzenia);
export const parametryStopy = naOtwartej((m) => m.parametryStopy);
export const zmienParametry = naOtwartej((m) => m.zmienParametry);
