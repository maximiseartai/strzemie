/** Całość obliczeń belki: projekt na wejściu, wszystko, co pokazują ekrany, na wyjściu. */
import { TABELA_ODDZIALYWAN } from './dane/oddzialywania.ts';
import { zbudujModel, type Model, type Uproszczenia } from './model.ts';
import { analizaPozarowa, czyPozar, sladPozaru } from './pozar/index.ts';
import { uwagiKsztaltu } from './przekroj/uwagi.ts';
import type { Obciazenie, Projekt } from './schemat.ts';
import { czyGraniczny, sladGraniczny, sprawdzeniaGraniczne, uwagiGraniczne, type Kontekst } from './sgn/granice.ts';
import { nosnosciWzdluz, sladSprawdzenia, type IdSprawdzeniaSgn, type RodzajNosnosci } from './sgn/index.ts';
import { przygotujUzytkowanie, sladSgu, sprawdzeniaSgu, type Uzytkowanie } from './sgu/index.ts';
import { naprezeniaStyczne } from './sgu/naprezenia-styczne.ts';
import { krzywiznaTemperatury, polaStanu, popekaneUkosnie, prawoStanu } from './sgu/pola.ts';
import { stanPrzekroju } from './sgu/stan-przekroju.ts';
import { przypadkiPodstawowe, przypadkiRownowagi, type Przypadek } from './statyka/belka.ts';
import { obwiedniaReakcji, obwiedniaRownowagi, obwiedniaSgn, wspolczynnikiStanu, zlozStan } from './statyka/kombinacje.ts';
import { uwagiUnoszenia } from './statyka/unoszenie.ts';
import type { Analiza, IdStanu, Krok, PolaStanu, Reakcja, SilyWewnetrzne, Sprawdzenie, StanPrzekroju, Tablica, Uwaga, WynikAnalizy } from './wyniki.ts';

type Policzona = Extract<WynikAnalizy, { ok: true }>;

const NOSNOSCI: readonly RodzajNosnosci[] = ['zginanie', 'scinanie', 'skrecanie', 'scinanieISkrecanie'];

export function analizuj(projekt: Projekt, uproszczenia?: Uproszczenia): WynikAnalizy {
  const model = zbudujModel(projekt, uproszczenia);
  const statyka = przypadkiPodstawowe(model);
  if (!statyka.ok) {
    return { ok: false, uwagi: [{ poziom: 'blad', pole: 'belka.podpory', tresc: statyka.blad.opis }] };
  }
  const przypadki = statyka.wartosc;
  const sgn = obwiedniaSgn(model, przypadki);
  const nosnosc = nosnosciWzdluz(model, sgn);
  const pozar = projekt.pozar ? analizaPozarowa(model, { przypadki, sgn, nosnosci: nosnosc.nosnosci }, projekt.pozar) : null;
  const uzytkowanie = przygotujUzytkowanie(model, przypadki);
  const { stany, reakcje } = policzStany(model, przypadki, uzytkowanie);
  const sgu = sprawdzeniaSgu(uzytkowanie);
  const graniczne: Kontekst = { model, przypadki, analiza: { sgn, sgnPrzesunieta: nosnosc.sgnPrzesunieta, nosnosci: nosnosc.nosnosci } };
  const obwiednieReakcji = {
    sgn: obwiedniaReakcji(model, przypadki, 'sgn'),
    rownowaga: obwiedniaRownowagi(model, przypadkiRownowagi(model, przypadki)),
    charakterystyczna: obwiedniaReakcji(model, przypadki, 'charakterystyczna'),
    quasiStala: obwiedniaReakcji(model, przypadki, 'quasiStala'),
  };
  const najmniejsze = [obwiednieReakcji.sgn, obwiednieReakcji.rownowaga].map((z) => z.map((r) => ({ idPodpory: r.idPodpory, R: r.Rmin })));
  const miarodajne = najwieksze(NOSNOSCI.map((r) => nosnosc.wytezenia[r]));
  const wytezenia = { ...nosnosc.wytezenia, ...sgu.wytezenia, miarodajne };
  return {
    ok: true,
    model,
    analiza: {
      x: model.x,
      sgn,
      sgnPrzesunieta: nosnosc.sgnPrzesunieta,
      VEdMiarodajne: nosnosc.VEdMiarodajne,
      stany,
      nosnosci: nosnosc.nosnosci,
      wytezenia,
      reakcje,
      obwiednieReakcji,
      sprawdzenia: [...nosnosc.sprawdzenia, ...sprawdzeniaGraniczne(graniczne), ...sgu.sprawdzenia, ...(pozar?.sprawdzenia ?? [])],
      zapas: policzZapas(nosnosc.sprawdzenia.filter((s) => (NOSNOSCI as readonly string[]).includes(s.id))),
      uwagi: [
        ...uwagiObciazen(projekt), ...uwagiMaterialow(model), ...uwagiUnoszenia(projekt.belka.podpory, najmniejsze), ...nosnosc.uwagi,
        ...uwagiKsztaltu(model, sgn, nosnosc.nosnosci), ...uwagiGraniczne(graniczne), ...sgu.uwagi, ...(pozar?.uwagi ?? []),
      ],
      pozar,
    },
  };
}

/** Pełny obraz przekroju w miejscu `x`, m, w wybranym stanie obciążenia. */
export function przekrojW({ model, analiza }: Policzona, stan: IdStanu, x: number): StanPrzekroju {
  const pola = analiza.stany[stan];
  const i = stacjaPrzy(model.x, x);
  const sekcja = model.sekcje[model.sekcjaStacji[i]!]!;
  const [M, V, T] = [pola.sily.M[i]!, pola.sily.V[i]!, pola.sily.T[i]!];
  const przekroj = stanPrzekroju(model, sekcja, M, prawoStanu(model, stan), pola.zarysowany[i] === 1);
  // Po samej rysie ukośnej siłę poprzeczną też przenosi już kratownica.
  const tau = naprezeniaStyczne(model, sekcja, { M, V, T, yOsi: przekroj.yOsi }, pola.zarysowany[i] !== 0);
  return { ...przekroj, tau, x: model.x[i]! };
}

/** Kroki obliczeń jednego sprawdzenia, w miejscu miarodajnym. */
export function sladObliczen({ model, analiza }: Policzona, idSprawdzenia: string): Krok[] {
  const sprawdzenie = analiza.sprawdzenia.find((s) => s.id === idSprawdzenia);
  if (!sprawdzenie) return [];
  if (czyPozar(idSprawdzenia)) {
    const [statyka, ustawienia] = [przypadkiPodstawowe(model), model.projekt.pozar];
    return statyka.ok && ustawienia
      ? sladPozaru(model, { przypadki: statyka.wartosc, sgn: analiza.sgn, nosnosci: analiza.nosnosci }, ustawienia, idSprawdzenia) : [];
  }
  if (sprawdzenie.grupa !== 'uzytkowalnosc' && !czyGraniczny(idSprawdzenia)) return sladSprawdzenia(model, analiza.sgn, idSprawdzenia as IdSprawdzeniaSgn);
  const statyka = przypadkiPodstawowe(model);
  if (!statyka.ok) return [];
  return czyGraniczny(idSprawdzenia)
    ? sladGraniczny({ model, przypadki: statyka.wartosc, analiza }, idSprawdzenia) : sladSgu(model, statyka.wartosc, idSprawdzenia);
}

/** Stany do oglądania na belce: konkretne układy obciążeń. Sprawdzenia korzystają z obwiedni, bo jeden układ nie jest najgorszy wszędzie. */
function policzStany(model: Model, przypadki: Przypadek[], uzytkowanie: Uzytkowanie): Pick<Analiza, 'stany' | 'reakcje'> {
  const licz = (stan: IdStanu, pola: (wspolczynniki: Float64Array, sily: SilyWewnetrzne) => PolaStanu): { pola: PolaStanu; reakcje: Reakcja[] } => {
    const wspolczynniki = wspolczynnikiStanu(model, przypadki, stan);
    const { sily, reakcje } = zlozStan(przypadki, wspolczynniki);
    return { pola: pola(wspolczynniki, sily), reakcje };
  };
  const zwykly = (stan: IdStanu) => licz(stan, (wspolczynniki, sily) => {
    const udzial = (id: string) => wspolczynniki[przypadki.findIndex((p) => p.idObciazenia === id)] ?? 0;
    return polaStanu(model, sily, stan, { wymuszona: krzywiznaTemperatury(model, udzial) });
  });
  const [teraz, sgn, charakterystyczna] = [zwykly('teraz'), zwykly('sgn'), zwykly('charakterystyczna')];
  // Rysa otwarta przez pełne obciążenie zostaje także wtedy, gdy działa już tylko jego stała część.
  const quasiStala = licz('quasiStala', (wspolczynniki) => uzytkowanie.pokazUklad(wspolczynniki, popekaneUkosnie(charakterystyczna.pola)));
  return {
    stany: { teraz: teraz.pola, sgn: sgn.pola, charakterystyczna: charakterystyczna.pola, quasiStala: quasiStala.pola },
    reakcje: {
      teraz: teraz.reakcje, sgn: sgn.reakcje, charakterystyczna: charakterystyczna.reakcje, quasiStala: quasiStala.reakcje,
    },
  };
}

function najwieksze(tablice: Tablica[]): Tablica {
  const wynik = tablice[0]!.slice();
  for (const t of tablice.slice(1)) for (let i = 0; i < wynik.length; i++) wynik[i] = Math.max(wynik[i]!, t[i]!);
  return wynik;
}

/** Przy proporcjonalnym wzroście obciążeń wytężenie rośnie liniowo, więc mnożnik to jego odwrotność. */
function policzZapas(sprawdzenia: Sprawdzenie[]): Analiza['zapas'] {
  const naj = sprawdzenia.reduce((a, b) => (b.wytezenie > a.wytezenie ? b : a));
  return { mnoznik: 1 / naj.wytezenie, przyczyna: naj.id as RodzajNosnosci, x: naj.x ?? 0 };
}

/** Najbliższa stacja. W miejscu skoku wygrywa bardziej obciążona strona, a więc ta, o którą pyta użytkownik. */
function stacjaPrzy(stacje: Tablica, x: number): number {
  let i = 0;
  for (let k = 1; k < stacje.length; k++) if (Math.abs(stacje[k]! - x) < Math.abs(stacje[i]! - x)) i = k;
  return i;
}

function zakresObciazenia(o: Obciazenie): [number, number] | null {
  switch (o.rodzaj) {
    case 'sila':
    case 'moment':
    case 'skrecajacy':
      return [o.x, o.x];
    case 'liniowe':
    case 'skrecajace_liniowe':
      return [o.x1, o.x2];
    case 'pojazd':
      return o.przejazd ? null : [o.x, o.x + Math.max(...o.osie.map((os) => os.dx))];
    case 'temperatura':
      return null;
    default:
      return o satisfies never;
  }
}

function uwagiObciazen({ obciazenia, belka: { dlugosc } }: Projekt): Uwaga[] {
  return obciazenia.flatMap((o, i): Uwaga[] => {
    const zakres = zakresObciazenia(o);
    if (!zakres) return [];
    const [od, do_] = zakres;
    const nazwa = o.nazwa || TABELA_ODDZIALYWAN[o.dzialanie].nazwa;
    if (do_ < od) return [{ poziom: 'ostrzezenie', pole: `obciazenia.${i}`, tresc: `${nazwa}: koniec leży przed początkiem, więc obciążenie nie działa.` }];
    if (od < 0 || do_ > dlugosc) {
      return [{ poziom: 'ostrzezenie', pole: `obciazenia.${i}`, tresc: `${nazwa}: część obciążenia leży poza belką i nie jest liczona.` }];
    }
    return [];
  });
}

/** Zakres normy, PN-EN 1992-1-1 3.2.2(3): f_yk od 400 do 600 MPa i stal żebrowana. */
function uwagiMaterialow({ stal, stalStrzemion }: Model): Uwaga[] {
  return ([[stal, 'materialy.stalPodluzna', 'Pręty podłużne'], [stalStrzemion, 'materialy.stalStrzemion', 'Strzemiona']] as const)
    .filter(([s]) => s.fyk < 400 || !s.zebrowana)
    .map(([s, pole, co]) => ({
      poziom: 'informacja', pole,
      tresc: `${co}: stal ${s.gatunek} jest poza zakresem Eurokodu 2 (żebrowana, od 400 do 600 MPa). Wynik traktuj jako oszacowanie istniejącej belki.`,
    }));
}
