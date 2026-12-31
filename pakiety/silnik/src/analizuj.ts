/** Całość obliczeń belki: projekt na wejściu, wszystko, co pokazują ekrany, na wyjściu. */
import { TABELA_ODDZIALYWAN } from './dane/oddzialywania.ts';
import { GAMMA_C_Z_BADAN } from './domyslne.ts';
import { zaokraglijX, zbudujModel, type Model, type Uproszczenia } from './model.ts';
import { osiePozaPretem } from './osie-pojazdu.ts';
import { wgNormy, type KrokZeZrodlem } from './normy.ts';
import { czyPozar, czyPozarBelki } from './pozar/index.ts';
import { uwagiPozaNorma } from './poza-norma.ts';
import { pozarBelki, sladPozaruBelki } from './pozar/w-pionie.ts';
import { obrotBelki } from './przekroj/kierunek.ts';
import { silyWMiejscu } from './przekroj/w-miejscu.ts';
import { uwagiKsztaltu } from './przekroj/uwagi.ts';
import { uwagiWspolpracy } from './przekroj/wspolpraca.ts';
import type { Obciazenie, Projekt } from './schemat.ts';
import { czyGraniczny, sladGraniczny } from './sgn/granice.ts';
import { pl } from './sgn/wspolne.ts';
import { sladSprawdzenia, type IdSprawdzeniaSgn, type RodzajNosnosci } from './sgn/index.ts';
import { krokSytuacji, nosnoscBelki, nosnoscWSytuacjach, wSytuacji } from './sgn/sytuacje.ts';
import { przygotujUzytkowanie, sladSgu, sprawdzeniaSgu, type Uzytkowanie } from './sgu/index.ts';
import { naprezeniaStyczne } from './sgu/naprezenia-styczne.ts';
import { krzywiznaTemperatury, krzywiznaTemperaturyWBok, polaStanu, popekaneUkosnie, prawoStanu } from './sgu/pola.ts';
import { stanPrzekroju } from './sgu/stan-przekroju.ts';
import { stanPrzekrojuUkosnie } from './sgu/stan-ukosny.ts';
import { silyBelki, silyBoczneNaStrop, przypadkiRownowagi, type Przypadek } from './statyka/belka.ts';
import { obwiedniaReakcji, obwiedniaRownowagi, wspolczynnikiStanu, wyszukiwarka, zlozStan } from './statyka/kombinacje.ts';
import type { BladStatyki } from './statyka/uklad.ts';
import { uwagiUnoszenia } from './statyka/unoszenie.ts';
import { uwagiPodpor } from './statyka/uwagi-podpor.ts';
import { uwagiNachodzacych, uwagiTarcz } from './tarcza/uwagi.ts';
import type { Analiza, IdStanu, Krok, PolaStanu, Reakcja, SilyWewnetrzne, StanPrzekroju, Sytuacja, Tablica, Uwaga, WynikAnalizy } from './wyniki.ts';

type Policzona = Extract<WynikAnalizy, { ok: true }>;

const NOSNOSCI: readonly RodzajNosnosci[] = ['zginanie', 'scinanie', 'skrecanie', 'scinanieISkrecanie'];

/**
 * @param zUkladu siły belki, która jest prętem większej konstrukcji, na stacjach jej modelu. Policzyła je rama, więc podpory z projektu mówią
 * tylko, gdzie belka się opiera, a siła podłużna i zginanie w bok w przypadkach wystarczą, żeby sprawdzenia je wzięły. Brak = belka liczy siły sama.
 * @param pokazany mnożniki `zUkladu` w układzie, który ma pokazać stan `sgn`, na przykład w kombinacji wybranej w ramie. Sprawdzenia biorą i tak
 * obwiednię. Brak = układ z największym momentem
 */
export function analizuj(projekt: Projekt, uproszczenia?: Uproszczenia, zUkladu?: readonly Przypadek[], pokazany?: Float64Array): WynikAnalizy {
  const { N, bok } = zUkladu?.[0]?.sily ?? {};
  const model = zbudujModel(projekt, uproszczenia, { N: Boolean(N), bok: Boolean(bok) });
  const statyka = silyBelki(model, zUkladu);

  if (!statyka.ok) {
    const { blad } = statyka;

    return { ok: false, uwagi: [{ poziom: 'blad', pole: polePodpory(projekt, blad), tresc: blad.opis }], mechanizm: blad.rodzaj === 'mechanizm' ? blad : null };
  }

  const przypadki = statyka.wartosc;
  const nosnosc = nosnoscBelki(model, przypadki);
  const { sgn } = nosnosc;
  const pozar = projekt.pozar ? pozarBelki(model, { przypadki, ...nosnosc.trwala }, projekt.pozar) : null;
  const uzytkowanie = przygotujUzytkowanie(model, przypadki);
  const { stany, reakcje } = policzStany(model, przypadki, uzytkowanie, nosnosc.sytuacjaSgn, pokazany);
  const sgu = sprawdzeniaSgu(uzytkowanie);

  const obwiednieReakcji = {
    sgn: obwiedniaReakcji(model, przypadki, 'sgn'),
    rownowaga: obwiedniaRownowagi(model, zUkladu ? przypadki : przypadkiRownowagi(model, przypadki)),
    charakterystyczna: obwiedniaReakcji(model, przypadki, 'charakterystyczna'),
    quasiStala: obwiedniaReakcji(model, przypadki, 'quasiStala'),
  };

  const strop = silaNaStrop(model, przypadki);
  const najmniejsze = [obwiednieReakcji.sgn, obwiednieReakcji.rownowaga].map((z) => z.map((r) => ({ idPodpory: r.idPodpory, R: r.Rmin })));
  const miarodajne = najwieksze(NOSNOSCI.map((r) => nosnosc.wytezenia[r]));
  const wytezenia = { ...nosnosc.wytezenia, ...sgu.wytezenia, miarodajne };

  return {
    ok: true,
    model,
    ...(zUkladu && { zUkladu }),
    analiza: {
      x: model.x,
      sgn,
      sgnPrzesunieta: nosnosc.sgnPrzesunieta,
      VEdMiarodajne: nosnosc.VEdMiarodajne,
      stany,
      nosnosci: nosnosc.nosnosci,
      nosnosciBok: nosnosc.nosnosciBok ?? null,
      wytezenia,
      reakcje,
      obwiednieReakcji,
      sprawdzenia: [...wgNormy('EC2-1-1:2008', [...nosnosc.sprawdzenia, ...nosnosc.graniczne, ...sgu.sprawdzenia]), ...(pozar?.sprawdzenia ?? [])],
      zapas: nosnosc.zapas,
      ...(nosnosc.sytuacjaSgn && { sytuacjaSgn: nosnosc.sytuacjaSgn }),
      uwagi: [
        ...(zUkladu ? [] : uwagiNachodzacych(model)), ...uwagiTarcz(model), ...uwagiObciazen(projekt), ...uwagiStref(projekt), ...uwagiMaterialow(model), ...uwagiKierunkow(model, strop), ...uwagiUnoszenia(projekt.belka.podpory, najmniejsze), ...uwagiPodpor(model, sgn), ...nosnosc.uwagi,
        ...uwagiWspolpracy(projekt, model.rozpietosci, model.calaPolka), ...uwagiKsztaltu(model, sgn, nosnosc.nosnosci), ...nosnosc.uwagiGraniczne, ...uwagiPozaNorma(projekt), ...sgu.uwagi, ...(pozar?.uwagi ?? []),
      ],
      pozar,
      krzywe: nosnosc.krzywe ?? null,
      strop,
    },
  };
}

/** Pole projektu, które trzeba poprawić, żeby belkę dało się policzyć. */
const polePodpory = ({ belka }: Projekt, blad: BladStatyki): string =>
  (blad.rodzaj === 'przegub' ? `belka.przeguby.${belka.przeguby!.findIndex((g) => g.id === blad.idPrzegubu)}` : 'belka.podpory');

/** Z czego liczyć przekrój: żelbet, jaki jest, albo sam beton, który cały pracuje, tak jak w zadaniach z wytrzymałości materiałów. */
export type MaterialPrzekroju = 'zelbet' | 'beton';

/** Pełny obraz przekroju w miejscu `x`, m, w wybranym stanie obciążenia. */
export function przekrojW({ model: belka, analiza }: Policzona, stan: IdStanu, x: number, material: MaterialPrzekroju = 'zelbet'): StanPrzekroju {
  const model = stan === 'sgn' && analiza.sytuacjaSgn ? wSytuacji(belka, analiza.sytuacjaSgn) : belka;
  const pola = analiza.stany[stan];
  const { stacja, sekcja: zPretami, M, V, T, N, bok, x: miejsce } = silyWMiejscu(model, pola, x);
  const samBeton = material === 'beton';
  const sekcja = samBeton ? { ...zPretami, prety: [] } : zPretami;
  const rysa = samBeton ? 0 : pola.zarysowany[stacja]!;

  if (model.przestrzen) {
    const przekroj = stanPrzekrojuUkosnie(model, sekcja, { N, M, Mbok: bok?.M ?? 0 }, prawoStanu(model, stan), rysa === 1);
    const tau = naprezeniaStyczne(model, sekcja, { M, V, T, yOsi: przekroj.yOsi, bok }, rysa !== 0);

    return { ...przekroj, tau, x: miejsce };
  }

  const przekroj = stanPrzekroju(model, sekcja, M, prawoStanu(model, stan), rysa === 1);
  // Po samej rysie ukośnej siłę poprzeczną też przenosi już kratownica.
  const tau = naprezeniaStyczne(model, sekcja, { M, V, T, yOsi: przekroj.yOsi }, rysa !== 0);

  return { ...przekroj, tau, x: miejsce };
}

/** Kroki obliczeń jednego sprawdzenia, w miejscu miarodajnym. */
export const sladObliczen = (wynik: Policzona, idSprawdzenia: string): KrokZeZrodlem[] =>
  wgNormy(czyPozar(idSprawdzenia) ? 'EC2-1-2:2008' : 'EC2-1-1:2008', sladSprawdzeniaBelki(wynik, idSprawdzenia));

function sladSprawdzeniaBelki({ model, analiza, zUkladu }: Policzona, idSprawdzenia: string): Krok[] {
  const sprawdzenie = analiza.sprawdzenia.find((s) => s.id === idSprawdzenia);

  if (!sprawdzenie) return [];
  const nosnosci = sprawdzenie.grupa !== 'uzytkowalnosc' && !czyGraniczny(idSprawdzenia) && !czyPozar(idSprawdzenia);
  // Bez obciążenia wyjątkowego obwiednia i nośności w wyniku są już tymi, z których powstało sprawdzenie.
  const statyka = silyBelki(model, zUkladu);

  if (!statyka.ok) return [];
  const przypadki = statyka.wartosc;

  if (nosnosci && !analiza.sytuacjaSgn) return sladSprawdzenia(model, analiza.sgn, idSprawdzenia as IdSprawdzeniaSgn, przypadki);

  if (sprawdzenie.grupa === 'uzytkowalnosc') return sladSgu(model, przypadki, idSprawdzenia);

  const n = analiza.sytuacjaSgn
    ? nosnoscWSytuacjach(model, przypadki).find((s) => s.sytuacja === (sprawdzenie.sytuacja ?? 'trwala'))! : { ...analiza, model };

  if (czyPozarBelki(idSprawdzenia)) return model.projekt.pozar ? sladPozaruBelki(model, { przypadki, ...n }, model.projekt.pozar, idSprawdzenia) : [];

  const slad = czyGraniczny(idSprawdzenia)
    ? sladGraniczny({ model: n.model, przypadki, analiza: n }, idSprawdzenia) : sladSprawdzenia(n.model, n.sgn, idSprawdzenia as IdSprawdzeniaSgn, przypadki);

  return sprawdzenie.sytuacja && slad.length > 0 ? [krokSytuacji(n.model), ...slad] : slad;
}

/** Stany do oglądania na belce: konkretne układy obciążeń. Sprawdzenia korzystają z obwiedni, bo jeden układ nie jest najgorszy wszędzie. */
function policzStany(belka: Model, przypadki: Przypadek[], uzytkowanie: Uzytkowanie, sytuacjaSgn: Sytuacja | null, pokazany?: Float64Array): Pick<Analiza, 'stany' | 'reakcje'> {
  const obliczeniowa = sytuacjaSgn ? wSytuacji(belka, sytuacjaSgn) : belka;

  const licz = (stan: IdStanu, pola: (wspolczynniki: Float64Array, sily: SilyWewnetrzne, model: Model) => PolaStanu): { pola: PolaStanu; reakcje: Reakcja[] } => {
    const model = stan === 'sgn' ? obliczeniowa : belka;
    const wspolczynniki = stan === 'sgn' && pokazany ? pokazany : wspolczynnikiStanu(model, przypadki, stan);
    const { sily, reakcje } = zlozStan(przypadki, wspolczynniki);

    return { pola: pola(wspolczynniki, sily, model), reakcje };
  };

  const zwykly = (stan: IdStanu) => licz(stan, (wspolczynniki, sily, model) => {
    const udzial = (id: string) => wspolczynniki[przypadki.findIndex((p) => p.idObciazenia === id)] ?? 0;
    const wymuszona = krzywiznaTemperatury(model, udzial);

    if (!model.przestrzen) {
      const pola = polaStanu(model, sily, stan, { wymuszona });

      return stan === 'charakterystyczna' ? uzytkowanie.zMomentemWLicu!(stan, wspolczynniki, pola) : pola;
    }

    const opcje = { wymuszona, wymuszonaBok: krzywiznaTemperaturyWBok(model, udzial) };

    return stan === 'charakterystyczna' ? uzytkowanie.polaCharakterystyczne!(sily, opcje) : polaStanu(model, sily, stan, opcje);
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

function zakresObciazenia(o: Obciazenie, dlugosc: number): [number, number] | null {
  switch (o.rodzaj) {
    case 'sila':
    case 'moment':
    case 'skrecajacy':
      return [o.x, o.x];
    case 'liniowe':
    case 'skrecajace_liniowe':
      return [o.x1, o.x2];
    case 'pojazd':
      return !o.przejazd && osiePozaPretem(o, dlugosc).length === o.osie.length ? [o.x, o.x + Math.max(...o.osie.map((os) => os.dx))] : null;
    case 'temperatura':
      return null;
    default:
      return o satisfies never;
  }
}

function uwagiObciazen({ obciazenia, belka: { dlugosc } }: Projekt): Uwaga[] {
  return obciazenia.flatMap((o, i): Uwaga[] => {
    const zakres = zakresObciazenia(o, dlugosc);

    if (!zakres) return [];
    const [od, do_] = [Math.min(...zakres), Math.max(...zakres)];
    const nazwa = o.nazwa || TABELA_ODDZIALYWAN[o.dzialanie].nazwa;

    if ('x1' in o && zaokraglijX(od) === zaokraglijX(do_)) return [{ poziom: 'ostrzezenie', pole: `obciazenia.${i}`, tresc: `${nazwa}: początek i koniec są w tym samym miejscu, więc obciążenie nie działa.` }];

    if (od < 0 || do_ > dlugosc) {
      return [{ poziom: 'ostrzezenie', pole: `obciazenia.${i}`, tresc: `${nazwa}: część obciążenia leży poza belką i nie jest liczona.` }];
    }

    return [];
  });
}

function uwagiStref({ zbrojenie: { strzemiona } }: Projekt): Uwaga[] {
  return strzemiona.flatMap((s, i): Uwaga[] => {
    const wczesniejsza = strzemiona.slice(0, i).findIndex((w) => Math.min(w.doX, s.doX) - Math.max(w.odX, s.odX) > 1e-6);

    return wczesniejsza < 0 ? [] : [{
      poziom: 'ostrzezenie', pole: `zbrojenie.strzemiona.${i}`,
      tresc: `Strefa strzemion ${i + 1} zachodzi na strefę ${wczesniejsza + 1}. Na wspólnym odcinku liczą się tylko strzemiona ze strefy ${wczesniejsza + 1}.`,
    }];
  });
}

/** Największe obliczeniowe obciążenie boczne, które przejmuje strop. */
function silaNaStrop(model: Model, przypadki: readonly Przypadek[]): NonNullable<Analiza['strop']> | null {
  const boczne = silyBoczneNaStrop(model);

  if (!boczne) return null;
  const { zakres } = wyszukiwarka(model, przypadki, 'sgn');

  const naj = (t: Tablica[]) => {
    const { min, max } = zakres(t);

    return max.reduce((m, v, i) => Math.max(m, v, -min[i]!), 0);
  };

  return { q: naj(boczne.q), P: naj(boczne.P) };
}

function uwagiKierunkow({ projekt, przestrzen, beton, geometria }: Model, strop: Analiza['strop']): Uwaga[] {
  if (!przestrzen) return [];
  const uwagi: Uwaga[] = [];

  if (strop) {
    const sily = [...(strop.q > 1e-6 ? [`${pl(strop.q, 1)} kN/m`] : []), ...(strop.P > 1e-6 ? [`${pl(strop.P, 1)} kN w jednym miejscu`] : [])];

    if (sily.length > 0) uwagi.push({ poziom: 'informacja', pole: 'belka.stezonaZBoku', tresc: `Strop trzyma belkę z boku i przejmuje siłę poziomą, obliczeniowo do ${sily.join(' i ')}. Belka się od niej w bok nie zgina. Sprawdź, czy przeniesie ją strop i jego połączenie z belką.` });
  }

  if (obrotBelki(projekt) !== 0) {
    uwagi.push({ poziom: 'informacja', pole: 'belka.obrot', tresc: 'Belka jest obrócona, więc „w pionie” i „w bok” liczą się względem jej przekroju. Podpory też trzymają ją w tych kierunkach.' });
  }

  const chlodzenie = projekt.obciazenia.some((o) => o.rodzaj === 'temperatura' && (o.rownomierna ?? 0) < 0);

  if (chlodzenie && przestrzen.N) {
    uwagi.push({ poziom: 'informacja', pole: 'obciazenia', tresc: `Ochłodzona belka chce się skrócić, a podpory jej nie dają. Siła rośnie tylko do ${pl((beton.fctm * geometria.A) / 1000)} kN, bo wtedy beton pęka i ją zwalnia.` });
  }

  return uwagi;
}

/** γC betonu z odwiertów zostaje jak dla projektu. Niższy jest dozwolony, ale zależy od tego, jak beton zbadano, więc decyduje użytkownik. */
function uwagaBetonuZBadan({ projekt: { materialy, parametry: { gammaC } } }: Model): Uwaga[] {
  const dozwolony = Math.max(GAMMA_C_Z_BADAN.najmniej, GAMMA_C_Z_BADAN.mnoznik * gammaC);

  if (!materialy.betonZBadan || gammaC <= dozwolony) return [];

  return [{
    poziom: 'informacja', pole: 'materialy.betonZBadan',
    tresc: `Wytrzymałość jest z badań, a współczynnik betonu został taki jak dla nowej belki: γC = ${pl(gammaC, 2)}. Gdy beton oceniono w gotowej belce według PN-EN 13791, norma pozwala go obniżyć do ${pl(dozwolony, 2)} (A.2.3, NA.2.10 w Ap3:2018). Program nie robi tego sam. Wpisz tę wartość w założeniach, jeśli badanie na to pozwala.`,
  }];
}

/** Zakres normy, PN-EN 1992-1-1 3.2.2(3): f_yk od 400 do 600 MPa i stal żebrowana. */
function uwagiMaterialow(model: Model): Uwaga[] {
  const { stal, stalStrzemion } = model;

  return [...uwagaBetonuZBadan(model), ...([[stal, 'materialy.stalPodluzna', 'Pręty podłużne'], [stalStrzemion, 'materialy.stalStrzemion', 'Strzemiona']] as const)
    .filter(([s]) => s.fyk < 400 || !s.zebrowana)
    .map(([s, pole, co]): Uwaga => ({
      poziom: 'informacja', pole,
      tresc: `${co}: stal ${s.gatunek} jest poza zakresem Eurokodu 2 (żebrowana, od 400 do 600 MPa). Wynik traktuj jako oszacowanie istniejącej belki.`,
    }))];
}
