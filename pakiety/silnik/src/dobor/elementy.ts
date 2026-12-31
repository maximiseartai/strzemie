/** Od czego zależy wynik sprawdzenia: konkretne pręty, strzemiona, beton albo podpora. Odpowiada na pytanie „co tu decyduje”. */
import type { Model } from '../model.ts';
import type { NosnosciWzdluz } from '../sgn/index.ts';
import { pl, type Strona } from '../sgn/wspolne.ts';
import { wSytuacji } from '../sgn/sytuacje.ts';
import { nosnoscZginania } from '../sgn/zginanie.ts';
import type { GrupaPretow, StrefaStrzemion } from '../schemat.ts';
import type { Sprawdzenie } from '../wyniki.ts';

/** Wynik nośności, z którego da się odczytać, co decyduje. Pasuje tu też cała `Analiza`. */
export interface Podstawa {
  model: Model;
  analiza: Pick<NosnosciWzdluz, 'sgnPrzesunieta' | 'nosnosci' | 'wytezenia'>;
}

export type Element =
  /** `id` to grupy prętów. Puste = po tej stronie nie ma prętów. */
  | { rodzaj: 'prety'; strona: Strona; id: string[]; opis: string }
  /** `id` to strefy strzemion. Puste = w tym miejscu nie ma strzemion. */
  | { rodzaj: 'strzemiona'; id: string[]; opis: string }
  | { rodzaj: 'polki'; id: []; opis: string }
  | { rodzaj: 'beton'; id: []; opis: string }
  /** Sztywność całej belki: najpierw wysokość, potem pręty rozciągane. */
  | { rodzaj: 'sztywnosc'; strona: Strona; id: string[]; opis: string }
  | { rodzaj: 'podpora'; id: string[]; opis: string };

export const opisGrupy = (g: Pick<GrupaPretow, 'liczba' | 'srednica'>): string => `${g.liczba} fi ${pl(g.srednica)}`;
export const opisStrefy = (s: Pick<StrefaStrzemion, 'srednica' | 'rozstaw' | 'ramiona'>): string =>
  `fi ${pl(s.srednica)} co ${pl(s.rozstaw)} mm${s.ramiona > 2 ? `, ${s.ramiona} ${s.ramiona < 5 ? 'ramiona' : 'ramion'}` : ''}`;

const PRZYMIOTNIK: Record<Strona, string> = { dol: 'dolne', gora: 'górne' };

/** Stacja sprawdzenia. W miejscu skoku są dwie, więc wygrywa ta bardziej wytężona. */
export function stacjaSprawdzenia({ model: { x }, analiza: { wytezenia } }: Podstawa, s: Sprawdzenie): number {
  const t = s.id in wytezenia ? wytezenia[s.id as keyof typeof wytezenia] : null;
  let naj = 0;
  for (let i = 1; i < x.length; i++) {
    const [odleglosc, dotad] = [Math.abs(x[i]! - (s.x ?? 0)), Math.abs(x[naj]! - (s.x ?? 0))];
    if (odleglosc < dotad || (odleglosc === dotad && t !== null && t[i]! > t[naj]!)) naj = i;
  }
  return naj;
}

/** Strona, po której w tej stacji pręty są bardziej wykorzystane. */
export function stronaRozciagana({ sgnPrzesunieta: { Mmin, Mmax }, nosnosci: { MRdDol, MRdGora } }: Podstawa['analiza'], i: number): Strona {
  const wykorzystanie = (M: number, MRd: number) => (M <= 0 ? 0 : M / MRd);
  const [dol, gora] = [wykorzystanie(Mmax[i]!, MRdDol[i]!), wykorzystanie(-Mmin[i]!, MRdGora[i]!)];
  // Bez prętów po obu stronach oba stosunki są nieskończone, wtedy decyduje sam moment.
  return dol === gora ? (Mmax[i]! >= -Mmin[i]! ? 'dol' : 'gora') : dol > gora ? 'dol' : 'gora';
}

export function elementSprawdzenia(p: Podstawa, s: Sprawdzenie): Element {
  const { analiza } = p;
  const model = s.sytuacja ? wSytuacji(p.model, s.sytuacja) : p.model;
  const { zbrojenie, belka } = model.projekt;
  const i = stacjaSprawdzenia(p, s);
  const x = model.x[i]!;
  // Stacje są zaokrąglone do 1 µm, a końce prętów nie.
  const wMiejscu = (g: { odX: number; doX: number }) => g.odX <= x + 1e-6 && x - 1e-6 <= g.doX;
  const nazwaPodpory = belka.podpory.find((q) => Math.abs(q.x - (s.x ?? NaN)) < 1e-6)?.id;

  const grupy = (strona: Strona) => zbrojenie.prety.filter((g) => g.polozenie === strona && wMiejscu(g));
  const prety = (strona: Strona): Element => {
    const g = grupy(strona);
    return {
      rodzaj: 'prety', strona, id: g.map((q) => q.id),
      opis: g.length > 0 ? `pręty ${PRZYMIOTNIK[strona]} ${g.map(opisGrupy).join(' i ')}` : `brak prętów ${strona === 'dol' ? 'dolnych' : 'górnych'}`,
    };
  };
  const strzemiona = (): Element => {
    const nr = model.sekcje[model.sekcjaStacji[i]!]!.strzemiona?.indeksStrefy;
    const strefa = nr === undefined ? undefined : zbrojenie.strzemiona[nr];
    return { rodzaj: 'strzemiona', id: strefa ? [strefa.id] : [], opis: strefa ? `strzemiona ${opisStrefy(strefa)}` : 'brak strzemion' };
  };
  const beton = (opis: string): Element => ({ rodzaj: 'beton', id: [], opis });
  const strona = stronaRozciagana(analiza, i);
  // Ukośne pasma betonu miażdżą się wg (6.5), (6.9) i (6.29). Zbrojenie już wtedy nie pomaga.
  const miazdzy = /\(6\.(5|9|29)\)/.test(s.punkt);

  if (/^sgu-(ugiecie|przyrost)-/.test(s.id)) {
    const g = grupy(strona);
    return { rodzaj: 'sztywnosc', strona, id: g.map((q) => q.id), opis: `wysokość przekroju ${pl(model.geometria.h)} mm i ${prety(strona).opis}` };
  }
  switch (s.id) {
    case 'zginanie':
      // Silnik policzył już, że wystarczy zagęścić strzemiona, które trzymają pręty ściskane.
      if (/Zagęść strzemiona/.test(s.opis)) return strzemiona();
      return nosnoscZginania(model, model.sekcje[model.sekcjaStacji[i]!]!, strona).postac === 'przezbrojony' ? beton('beton ściskany') : prety(strona);
    case 'scinanie':
      return analiza.nosnosci.VRdmax[i] === 0 ? prety(strona) : miazdzy ? beton('ukośne pasma betonu') : strzemiona();
    case 'scinanieISkrecanie':
      return miazdzy ? beton('ukośne pasma betonu') : s.punkt.includes('(6.28)') ? prety(strona) : strzemiona();
    case 'skrecanie':
      return analiza.nosnosci.TRdmax[i]! <= analiza.nosnosci.TRd[i]! ? beton('ukośne pasma betonu') : strzemiona();
    case 'podwieszenie':
    case 'siatkaPionowa':
    case 'stopienStrzemion':
    case 'rozstawStrzemion':
    case 'rozstawRamion':
      return strzemiona();
    case 'zakotwieniePrzyPrzegubie':
      return prety(/górn/.test(s.opis) ? 'gora' : 'dol');
    case 'zakotwienieNaPodporze':
    case 'doprowadzeniePretow':
    case 'sgu-as-min-dol':
      return prety('dol');
    case 'pretyNadPodpora':
    case 'sgu-as-min-gora':
      return prety('gora');
    case 'docisk':
    case 'krzyzulecTarczy':
      return { rodzaj: 'podpora', id: nazwaPodpory ? [nazwaPodpory] : [], opis: `beton nad podporą ${nazwaPodpory ?? ''}`.trim() };
    case 'odrywanie':
      return { rodzaj: 'podpora', id: nazwaPodpory ? [nazwaPodpory] : [], opis: `podpora ${nazwaPodpory ?? ''}`.trim() };
    case 'sgu-beton-charakterystyczna':
    case 'sgu-beton-quasi-stala':
    case 'klasaBetonu':
      return beton('beton ściskany');
    case 'statecznoscBoczna':
      return beton('szerokość belki');
    case 'polkaISrodnik':
      return s.punkt.includes('(6.21)') ? { rodzaj: 'polki', id: [], opis: 'pręty poprzeczne półek' } : beton('beton między półką a środnikiem');
    case 'pozar-scinanie':
    case 'pozar-skrecanie':
      return strzemiona();
    default:
      return prety(strona);
  }
}
