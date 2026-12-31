/**
 * Nośność belki w każdej sytuacji obliczeniowej, 2.4.2.4. Zwykle jest jedna. Obciążenie wyjątkowe dokłada drugą: działa rzadko i krótko,
 * więc w kombinacji z nim (6.11b) norma pozwala na mniejsze współczynniki materiałów. Zwykłe kombinacje zostają przy zwykłych,
 * dlatego obie sytuacje liczymy osobno i w każdym miejscu pokazujemy tę, która bardziej wykorzystuje belkę.
 */
import { TABELA_ODDZIALYWAN } from '../dane/oddzialywania.ts';
import { GAMMA_WYJATKOWE } from '../domyslne.ts';
import { podstaw, wpisz } from '../liczba.ts';
import type { Model } from '../model.ts';
import type { Parametry } from '../schemat.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { obwiedniaSgn } from '../statyka/kombinacje.ts';
import { zmniejszNadPodporami } from '../statyka/moment-podporowy.ts';
import type { Krok, NosnosciBok, Obwiednia, Sprawdzenie, StatusSprawdzenia, Sytuacja, Tablica, Uwaga, Zapas } from '../wyniki.ts';
import { zWyrownaniem } from '../plyta/wyrownanie.ts';
import { sprawdzeniaGraniczne, uwagiGraniczne } from './granice.ts';
import { nosnosciWzdluz, type NosnosciWzdluz, type RodzajNosnosci } from './index.ts';
import { pl } from './wspolne.ts';
import { gamma } from './zrodla.ts';

/** Współczynniki materiałów w danej sytuacji. Gdy użytkownik podał mniejsze niż wyjątkowe, zostają jego. */
export const wspolczynnikiMaterialow = ({ gammaC, gammaS }: Pick<Parametry, 'gammaC' | 'gammaS'>, sytuacja: Sytuacja): Pick<Parametry, 'gammaC' | 'gammaS'> =>
  (sytuacja === 'trwala' ? { gammaC, gammaS } : { gammaC: Math.min(gammaC, GAMMA_WYJATKOWE.gammaC), gammaS: Math.min(gammaS, GAMMA_WYJATKOWE.gammaS) });

/** Ta sama belka, ale tylko z kombinacjami jednej sytuacji i z jej współczynnikami. */
export const wSytuacji = (model: Model, sytuacja: Sytuacja): Model => {
  const { parametry } = model.projekt;
  return { ...model, sytuacja, projekt: { ...model.projekt, parametry: { ...parametry, ...wspolczynnikiMaterialow(parametry, sytuacja) } } };
};

/** Nośność w jednej sytuacji. */
export interface NosnoscSytuacji extends NosnosciWzdluz {
  sytuacja: Sytuacja;
  model: Model;
  sgn: Obwiednia;
  graniczne: Sprawdzenie[];
}

/** Belka bez obciążenia wyjątkowego ma jedną sytuację i liczy się wprost na podanym modelu. */
export function nosnoscWSytuacjach(model: Model, przypadki: readonly Przypadek[]): NosnoscSytuacji[] {
  const wyjatkowa = przypadki.some((p) => TABELA_ODDZIALYWAN[p.dzialanie].grupa === 'wyjatkowe');
  const policz = (m: Model, sytuacja: Sytuacja): NosnoscSytuacji => {
    const sprezysta = zmniejszNadPodporami(m, przypadki, obwiedniaSgn(m, przypadki));
    const sgn = m.wyrownaneMomenty ? zWyrownaniem(m, sprezysta) : sprezysta;
    const wzdluz = nosnosciWzdluz(m, sgn, przypadki);
    return { ...wzdluz, sytuacja, model: m, sgn, graniczne: sprawdzeniaGraniczne({ model: m, przypadki, analiza: { sgn, ...wzdluz } }) };
  };
  return wyjatkowa ? (['trwala', 'wyjatkowa'] as const).map((s) => policz(wSytuacji(model, s), s)) : [policz(model, 'trwala')];
}

/** Nośność belki ze wszystkich sytuacji razem. */
export interface NosnoscBelki extends NosnosciWzdluz {
  sgn: Obwiednia;
  graniczne: Sprawdzenie[];
  uwagiGraniczne: Uwaga[];
  zapas: Zapas;
  /** Sytuacja, w której zginanie jest najbliżej wyczerpania. null = jest tylko jedna. */
  sytuacjaSgn: Sytuacja | null;
  /** Zwykła sytuacja sama, dla pożaru: ma własną kombinację, więc uderzenia z nim nie łączymy. */
  trwala: NosnoscSytuacji;
}

export function nosnoscBelki(model: Model, przypadki: readonly Przypadek[]): NosnoscBelki {
  const sytuacje = nosnoscWSytuacjach(model, przypadki);
  const zapas = szybkiZapas(sytuacje);
  const [a, b] = sytuacje as [NosnoscSytuacji, NosnoscSytuacji?];
  const doGranic = (s: NosnoscSytuacji) => uwagiGraniczne({ model: s.model, przypadki, analiza: s });
  if (!b) return { ...a, uwagiGraniczne: doGranic(a), zapas, sytuacjaSgn: null, trwala: a };

  /** W każdej stacji wykres i nośność biorą się z tej samej sytuacji, więc ich stosunek zgadza się z wytężeniem. */
  const wedlug = (rodzaj: RodzajNosnosci) => {
    const [wa, wb] = [a.wytezenia[rodzaj], b.wytezenia[rodzaj]];
    return (ta: Tablica, tb: Tablica): Tablica => ta.map((v, i) => (wb[i]! > wa[i]! ? tb[i]! : v));
  };
  const [zgina, scina, skreca, razem] = [wedlug('zginanie'), wedlug('scinanie'), wedlug('skrecanie'), wedlug('scinanieISkrecanie')];
  const [na, nb] = [a.nosnosci, b.nosnosci];
  const najwiecej = (t: Tablica) => t.reduce((m, v) => Math.max(m, v), 0);
  const sytuacjaSgn = najwiecej(b.wytezenia.zginanie) > najwiecej(a.wytezenia.zginanie) ? b : a;
  return {
    sgn: {
      Mmin: zgina(a.sgn.Mmin, b.sgn.Mmin), Mmax: zgina(a.sgn.Mmax, b.sgn.Mmax), Vmin: scina(a.sgn.Vmin, b.sgn.Vmin), Vmax: scina(a.sgn.Vmax, b.sgn.Vmax),
      Tmin: skreca(a.sgn.Tmin, b.sgn.Tmin), Tmax: skreca(a.sgn.Tmax, b.sgn.Tmax),
      N: a.sgn.N && b.sgn.N ? { min: zgina(a.sgn.N.min, b.sgn.N.min), max: zgina(a.sgn.N.max, b.sgn.N.max) } : null,
      bok: a.sgn.bok && b.sgn.bok ? {
        Mmin: zgina(a.sgn.bok.Mmin, b.sgn.bok.Mmin), Mmax: zgina(a.sgn.bok.Mmax, b.sgn.bok.Mmax), Vmin: scina(a.sgn.bok.Vmin, b.sgn.bok.Vmin), Vmax: scina(a.sgn.bok.Vmax, b.sgn.bok.Vmax),
      } : null,
      ...(a.sgn.nadPodporami && b.sgn.nadPodporami && {
        nadPodporami: {
          MminWOsi: zgina(a.sgn.nadPodporami.MminWOsi, b.sgn.nadPodporami.MminWOsi),
          podpory: a.sgn.nadPodporami.podpory.map((p, i) => {
            const s = model.x.indexOf(p.x);
            return b.wytezenia.zginanie[s]! > a.wytezenia.zginanie[s]! ? b.sgn.nadPodporami!.podpory[i]! : p;
          }),
        },
      }),
    },
    nosnosci: {
      MRdDol: zgina(na.MRdDol, nb.MRdDol), MRdGora: zgina(na.MRdGora, nb.MRdGora),
      VRdc: scina(na.VRdc, nb.VRdc), VRds: scina(na.VRds, nb.VRds), VRdmax: scina(na.VRdmax, nb.VRdmax), VRd: scina(na.VRd, nb.VRd), cotTheta: scina(na.cotTheta, nb.cotTheta),
      cotThetaT: skreca(na.cotThetaT, nb.cotThetaT), TRdc: skreca(na.TRdc, nb.TRdc), TRdmax: skreca(na.TRdmax, nb.TRdmax), TRd: skreca(na.TRd, nb.TRd),
    },
    wytezenia: {
      zginanie: zgina(a.wytezenia.zginanie, b.wytezenia.zginanie), scinanie: scina(a.wytezenia.scinanie, b.wytezenia.scinanie),
      skrecanie: skreca(a.wytezenia.skrecanie, b.wytezenia.skrecanie), scinanieISkrecanie: razem(a.wytezenia.scinanieISkrecanie, b.wytezenia.scinanieISkrecanie),
    },
    sgnPrzesunieta: { Mmin: zgina(a.sgnPrzesunieta.Mmin, b.sgnPrzesunieta.Mmin), Mmax: zgina(a.sgnPrzesunieta.Mmax, b.sgnPrzesunieta.Mmax) },
    VEdMiarodajne: scina(a.VEdMiarodajne, b.VEdMiarodajne),
    nosnosciBok: a.nosnosciBok && b.nosnosciBok ? wBok(a.nosnosciBok, b.nosnosciBok, zgina, scina) : null,
    krzywe: sytuacjaSgn.krzywe ?? null,
    sprawdzenia: gorsze(a.sprawdzenia, b.sprawdzenia), graniczne: gorsze(a.graniczne, b.graniczne),
    uwagi: [uwagaWyjatkowej(model.projekt.parametry), ...rozneUwagi([...a.uwagi, ...b.uwagi])], uwagiGraniczne: rozneUwagi([...doGranic(a), ...doGranic(b)]),
    zapas, sytuacjaSgn: sytuacjaSgn.sytuacja, trwala: a,
  };
}

type Wybor = (a: Tablica, b: Tablica) => Tablica;
const wBok = (a: NosnosciBok, b: NosnosciBok, zgina: Wybor, scina: Wybor): NosnosciBok =>
  ({ MRd: zgina(a.MRd, b.MRd), VRds: scina(a.VRds, b.VRds), VRdmax: scina(a.VRdmax, b.VRdmax), VRdc: scina(a.VRdc, b.VRdc) });

const RANGA: Record<StatusSprawdzenia, number> = { nieDotyczy: 0, spelnione: 1, blisko: 2, przekroczone: 3 };

/** Z każdego warunku zostaje gorszy wynik. Przy równych, np. dla otuliny, zostaje zwykła sytuacja. */
function gorsze(zwykle: readonly Sprawdzenie[], wyjatkowe: readonly Sprawdzenie[]): Sprawdzenie[] {
  const oznacz = (s: Sprawdzenie): Sprawdzenie => ({ ...s, sytuacja: 'wyjatkowa', opis: `${s.opis} Decyduje obciążenie wyjątkowe.` });
  const gorszy = (a: Sprawdzenie, b: Sprawdzenie | undefined) =>
    (b && (RANGA[b.status] - RANGA[a.status] || b.wytezenie - a.wytezenie) > 0 ? oznacz(b) : a);
  return [
    ...zwykle.map((a) => gorszy(a, wyjatkowe.find((b) => b.id === a.id))),
    ...wyjatkowe.filter((b) => !zwykle.some((a) => a.id === b.id)).map(oznacz),
  ];
}

const rozneUwagi = (uwagi: readonly Uwaga[]): Uwaga[] => uwagi.filter((u, i) => uwagi.findIndex((q) => q.tresc === u.tresc) === i);

function uwagaWyjatkowej(p: Parametry): Uwaga {
  const { gammaC, gammaS } = wspolczynnikiMaterialow(p, 'wyjatkowa');
  return {
    poziom: 'informacja', pole: 'parametry.gammaC',
    tresc: `Obciążenie wyjątkowe zdarza się rzadko, więc w kombinacji z nim załącznik krajowy podaje γC = ${pl(gammaC, 2)} i γS = ${pl(gammaS, 2)} (2.4.2.4, tablica NA.2). Zwykłe kombinacje program sprawdza osobno, z γC = ${pl(p.gammaC, 2)} i γS = ${pl(p.gammaS, 2)}, i pokazuje gorszy wynik.`,
  };
}

/** Pierwszy krok śladu warunku, o którym decyduje obciążenie wyjątkowe. */
export function krokSytuacji(model: Model): Krok {
  const { gammaC, gammaS } = model.projekt.parametry;

  return {
    symbol: String.raw`\gamma_C`, punkt: '2.4.2.4(1), tabl. NA.2', jednostka: '', wynik: gammaC,
    opis: `Decyduje kombinacja z obciążeniem wyjątkowym (6.11b), więc współczynniki materiałów są mniejsze: dla betonu ${pl(gammaC, 2)}, dla stali ${pl(gammaS, 2)}.`,
    wzor: String.raw`\gamma_C,\ \gamma_S`, ...podstaw`${wpisz(gamma(model, 'gammaC'), 2)},\ ${wpisz(gamma(model, 'gammaS'), 2)}`,
  };
}

// --- Zapas ---

/** Tych warunków wzrost wszystkich obciążeń nie zmienia: dwa zależą od kształtu belki, a przy odrywaniu tak samo rośnie siła, która belkę dociska. */
const NIE_ROSNIE: ReadonlySet<string> = new Set(['granicaBelki', 'smukloscBoczna', 'odrywanie']);

/** Warunek nośności najbliższy wyczerpania, który rośnie razem z obciążeniem. null = belka nie jest obciążona. */
export function najblizszyWyczerpania(sytuacje: readonly NosnoscSytuacji[]): Sprawdzenie | null {
  let naj: Sprawdzenie | null = null;
  for (const s of sytuacje.flatMap((q) => [...q.sprawdzenia, ...q.graniczne])) {
    if (s.grupa !== 'nosnosc' || s.status === 'nieDotyczy' || NIE_ROSNIE.has(s.id) || s.wytezenie <= 0) continue;
    if (!naj || s.wytezenie > naj.wytezenie) naj = s;
  }
  return naj;
}

export const zapasZ = (s: Sprawdzenie | null, mnoznik = s ? 1 / s.wytezenie : Infinity): Zapas => ({ mnoznik, przyczyna: s?.id ?? '', x: s?.x ?? 0 });

const szybkiZapas = (sytuacje: readonly NosnoscSytuacji[]): Zapas => zapasZ(najblizszyWyczerpania(sytuacje));
