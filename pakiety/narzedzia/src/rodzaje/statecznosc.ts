import { jestKratownica } from '@strzemie/edycja/uklad';
import { krokiStatecznosci, policzWyboczenie, wierszeWyboczenia, zalozeniaWyboczenia, zdanieDrugiegoRzedu, zdanieKratownicy, zdanieWyboczenia } from '@strzemie/edycja/wyboczenie';
import { wyboczenie, type SlupUkladu, type Uklad } from '@strzemie/uklady';
import { liczba, wTekscie, zdania } from '../wspolne.ts';
import { BEZ_WSPOLCZYNNIKOW, policzonyUklad } from './sily-ramy.ts';
import type { Statecznosc } from './typ.ts';

const NAJWIECEJ_SCISKANYCH = 12;

const ALFA = 'α_cr, tyle razy mogą wzrosnąć wszystkie obciążenia do wyboczenia';

export function statecznoscKonstrukcji(u: Uklad): Statecznosc {
  const { w, ostrzezenia } = policzonyUklad(u);
  const { wynik, kombinacja } = policzWyboczenie(u, { policzony: w });

  if (!wynik.ok) return { liczby: [], zdania: [...zdania(wynik.uwagi), ...ostrzezenia] };
  const s = wynik.wynik;
  const zrodlo = `stateczność, ${kombinacja ? 'najgorsza kombinacja' : BEZ_WSPOLCZYNNIKOW}`;
  const wiersze = wierszeWyboczenia(u, s);
  const pokazane = wiersze.toSorted((a, b) => Number(b.decyduje) - Number(a.decyduje)).slice(0, NAJWIECEJ_SCISKANYCH);

  return {
    liczby: [
      liczba(ALFA, s.mnoznik, '', zrodlo),
      ...pokazane.flatMap(({ nazwa, N, Nkr, L, l0, decyduje }) => [
        liczba(`${nazwa}: N, ściskanie dodatnie`, N, 'kN', zrodlo), liczba(`${nazwa}: N_kr`, Nkr, 'kN', zrodlo), ...(decyduje ? [liczba(`${nazwa}: długość wyboczeniowa, przy długości ${wTekscie(L)} m`, l0, 'm', zrodlo)] : []),
      ]),
    ],
    zdania: [
      `${zdanieWyboczenia(u, s)}.`, jestKratownica(u) ? zdanieKratownicy(s) : zdanieDrugiegoRzedu(s), ...(kombinacja ? [`Najgorsza kombinacja: ${kombinacja}.`] : []), ...zalozeniaWyboczenia(u, s),
      ...(pokazane.every((q) => q.decyduje) ? [] : ['Pręt bez długości wyboczeniowej jest słabo ściskany, a wyboczenie zaczyna się w innym, więc tej długości dla niego nie podawaj.']),
      ...(wiersze.length > NAJWIECEJ_SCISKANYCH ? [`Pokazano ${NAJWIECEJ_SCISKANYCH} z ${wiersze.length} ściskanych prętów, najpierw te, od których zaczyna się wyboczenie.`] : []), ...ostrzezenia,
    ],
  };
}

export function statecznoscSlupa({ rama, mnozniki, dane: { zestawy } }: SlupUkladu): Statecznosc {
  const policzone = mnozniki.map((m, nr) => ({ m, nr, alfa: wyboczenie(rama, m, { elementy: [], postac: false }).mnoznik ?? Infinity }));
  const naj = policzone.reduce((a, b) => (b.alfa < a.alfa ? b : a));
  const rozdzialy = krokiStatecznosci(rama, naj.m);
  const uwagi = rozdzialy.flatMap((r) => (r.uwaga ? [r.uwaga] : []));

  if (naj.alfa === Infinity) return { liczby: [], zdania: uwagi.length > 0 ? uwagi : ['W żadnym zestawie słup nie jest ściskany, więc się nie wyboczy.'] };

  return {
    liczby: [liczba(ALFA, naj.alfa, '', `mechanika, zestaw sił „${zestawy[naj.nr]!.nazwa}”`)],
    zdania: [...uwagi, `To najmniejszy mnożnik ze wszystkich zestawów sił (${mnozniki.length}). Dotyczy całego układu liczonego sprężyście, bez rys i pełzania. Drugi rząd według normy jest w warunkach słupa.`],
    kroki: rozdzialy.flatMap((r) => r.czesci.flatMap((c) => c.kroki)),
  };
}
