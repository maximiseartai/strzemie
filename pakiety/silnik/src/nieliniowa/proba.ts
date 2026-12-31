/**
 * Wirtualna próba: ciężar własny działa od początku, a wszystkie pozostałe obciążenia rosną razem, aż belka się zniszczy.
 * Mnożnik 1 to obciążenia dokładnie takie, jak w projekcie. Próba kończy się, gdy wyczerpie się pierwszy przekrój.
 */
import { zbudujModel, type Model } from '../model.ts';
import { przestrzenBelki } from '../przekroj/kierunek.ts';
import type { Projekt } from '../schemat.ts';
import { pl } from '../sgn/wspolne.ts';
import { stanScinania, type StanScinania } from '../sgu/kratownica.ts';
import { krzywiznaTemperatury, polaWarunkow, WARUNKI_DORAZNE } from '../sgu/pola.ts';
import { odksztalcenie } from '../sgu/rownowaga.ts';
import { ID_CIEZARU_WLASNEGO } from '../dane/oddzialywania.ts';
import { przypadkiPodstawowe } from '../statyka/belka.ts';
import { wspolczynnikiStanu, zlozStan } from '../statyka/kombinacje.ts';
import { katSkrecenia, rozlozSkrecanie } from '../statyka/skrecanie.ts';
import { niosace } from '../podpory.ts';
import { podzialZginania } from '../statyka/uklad.ts';
import { uwagiUnoszenia } from '../statyka/unoszenie.ts';
import type {
  KrokProby, Proba, Reakcja, RodzajZdarzenia, SilyWewnetrzne, Tablica, ZdarzenieProby, Zniszczenie,
} from '../wyniki.ts';
import type { Materialy } from './krzywa-mk.ts';
import { DLUGOSC_ZMIAZDZENIA, rysaSpiralna, rysaUkosna, skupPlyniecie, sledzRysy } from './ksztalt.ts';
import { przygotujPrzekroje, type Przekroj, type Przekroje } from './przekroje.ts';
import { przygotujScinanie, ugiecieOdScinania } from './scinanie.ts';
import { HSU_MO, prawoSkrecania, VECCHIO_COLLINS, type PrawoSkrecania } from './skrecanie.ts';
import { przygotujRedystrybucje } from './zgodnosc.ts';

export interface OpcjeProby {
  materialy: Materialy;
  nosnoscScinaniaRazy?: number;
}

/** Belka, której nie da się zbadać, to zwykły wynik z powodem gotowym do pokazania. */
export type WynikProby = { ok: true; proba: Proba } | { ok: false; powod: string };

export const proba = (projekt: Projekt, opcje: OpcjeProby): WynikProby => probaModelu(zbudujModel(projekt), opcje);

/** Dokładność mnożnika niszczącego i mnożników zdarzeń. */
const DOKLADNOSC = 1e-7;
/** Kroki równomierne i zagęszczenia wokół zdarzeń. Razem zawsze od 40 do 80. */
const KROKI_ROWNOMIERNE = 40;
const KROKI_PO_PLYNIECIU = 12;
const OTOCZENIE_ZDARZENIA = 0.004;
/** Powyżej tego mnożnika uznajemy, że obciążenie belki nie niszczy. */
const MAKS_MNOZNIK = 1e6;

/** Belka przy jednym mnożniku. */
export interface StanBelki {
  sily: SilyWewnetrzne;
  /** Liczone dopiero na żądanie, bo przy zdarzeniach od zginania nie jest potrzebne. */
  scinanie(): StanScinania;
}

/** Belka doprowadzona do zniszczenia, z funkcją, która odtwarza ją przy dowolnym mniejszym mnożniku. */
export interface Obciazona {
  przekroje: Przekroje;
  graniczny: { przed: number; po: number; wynik: Miejsce };
  stanPrzy(mnoznik: number): StanBelki;
  stanSil(sily: SilyWewnetrzne): StanBelki;
  ciezarWlasny: SilyWewnetrzne;
  obciazenia: SilyWewnetrzne;
  /** Obrót na metr belki w stacji, mrad/m. */
  skret(stacja: number, T: number): number;
  reakcjePrzy(mnoznik: number, sily: SilyWewnetrzne): Reakcja[];
}

/** To samo co `proba`, ale dla gotowego modelu, np. z wytrzymałościami zmierzonymi w laboratorium. */
export function probaModelu(pelny: Model, { materialy, nosnoscScinaniaRazy }: OpcjeProby): WynikProby {
  const obciazona = doprowadzDoZniszczenia(pelny, materialy, znajdzZniszczenie, nosnoscScinaniaRazy);
  if (!obciazona.ok) return obciazona;
  const model: Model = pelny.przestrzen ? { ...pelny, przestrzen: null } : pelny;
  const { przekroje, graniczny, stanPrzy, skret, reakcjePrzy } = obciazona.belka;
  const zniszczenie = graniczny.wynik;

  const wczesniejsze = znajdzZdarzenia(model, przekroje, stanPrzy, graniczny);
  const mnozniki = wybierzMnozniki(wczesniejsze, graniczny.przed);
  const pola = polaWarunkow(model, { ...WARUNKI_DORAZNE, prawo: { rodzaj: materialy } });
  const Mrys = new Float64Array(model.x.length);
  const rysy = sledzRysy(model, przekroje);
  const kroki = mnozniki.map((mnoznik): KrokProby => {
    const { sily, scinanie } = stanPrzy(mnoznik);
    rysy.krok(mnoznik, sily, scinanie());
    // Rysa raz otwarta zostaje, nawet gdy redystrybucja odciąży przekrój.
    sily.M.forEach((M, i) => {
      if (Math.abs(M) / przekroje.w(i, M).Mcr > Math.abs(Mrys[i]!) / przekroje.w(i, Mrys[i]!).Mcr) Mrys[i] = M;
    });
    const { kappaRysy, dodatkowa } = skupPlyniecie(model, przekroje, sily.M);
    const wymuszona = krzywiznaTemperatury(model, () => mnoznik);
    const p = pola(sily, { Mrys: [Mrys], kappaRysy, dodatkowa, wymuszona, scinanie: scinanie(), ukosne: rysy.ukosne() });
    // Belka na filmie obraca się według tego samego prawa, które wyznaczyło siłę niszczącą.
    p.katSkrecenia.set(katSkrecenia(model, sily.T, skret));
    const { gamma } = scinanie();
    if (gamma) ugiecieOdScinania(model, gamma).forEach((w, i) => { p.ugiecie[i]! += w; });
    return { mnoznik, ugiecieMax: p.ugiecie.reduce((m, w) => Math.max(m, Math.abs(w)), 0), pola: p };
  });

  const ostatni = kroki.length - 1;
  const krokZdarzenia = (mnoznik: number) => mnozniki.findIndex((m) => m >= mnoznik);
  const zdarzenia: ZdarzenieProby[] = [
    ...wczesniejsze.map(({ mnoznik, rodzaj, x, opis }) => ({ krok: krokZdarzenia(mnoznik), mnoznik, rodzaj, x, opis })),
    { krok: ostatni, mnoznik: graniczny.przed, rodzaj: zniszczenie.rodzaj, x: zniszczenie.x, opis: zniszczenie.opis },
  ];
  const { pola: polaKonca, ugiecieMax } = kroki[ostatni]!;
  const { sily } = polaKonca;
  const plyniecie = zdarzenia.find((z) => z.rodzaj === 'uplastycznienie' || z.rodzaj === 'uplastycznienieGora');
  return {
    ok: true,
    proba: {
      x: model.x, materialy, kroki, zdarzenia, mnoznikGraniczny: graniczny.przed, postac: zniszczenie.rodzaj,
      przeguby: skupPlyniecie(model, przekroje, sily.M).przeguby, zniszczenie: zniszczenie.ksztalt,
      rysy: rysy.wynik(polaKonca, stanPrzy(graniczny.przed).scinanie(), zniszczenie.ksztalt, graniczny.przed),
      ugiecieTrwale: ugieciePoOdciazeniu(kroki[0]!.ugiecieMax, ugiecieMax, plyniecie && {
        ugiecie: kroki[plyniecie.krok]!.ugiecieMax, czesc: plyniecie.mnoznik / graniczny.przed,
      }),
      uwagi: [
        ...uwagiUnoszenia(model.projekt.belka.podpory, [reakcjePrzy(graniczny.przed, sily)]),
        ...(samKatownik(pelny) ? [{ poziom: 'ostrzezenie' as const, pole: 'przekroj.usztywniony', tresc: KATOWNIK_BEZ_PODPARCIA }] : []),
      ],
    },
  };
}

/**
 * Ugięcie, które zostaje po zdjęciu obciążeń, mm. Po uplastycznieniu wraca tylko część sprężysta: na belce REF z PMC13503886 daje to
 * 151 mm wobec zmierzonych 157,5. Bez płynięcia została ćwierć ugięcia w jednym badaniu, więc to szacunek. research/08, 5.4.
 */
function ugieciePoOdciazeniu(odCiezaru: number, najwieksze: number, plyniecie: { ugiecie: number; czesc: number } | undefined): number {
  const przyrost = najwieksze - odCiezaru;
  const wraca = plyniecie && plyniecie.czesc > 0 ? Math.min((plyniecie.ugiecie - odCiezaru) / plyniecie.czesc, przyrost) : 0.75 * przyrost;
  return najwieksze - wraca;
}

export type WynikNosnosci = { ok: true; mnoznik: number; postac: RodzajZdarzenia; zniszczenie: Zniszczenie } | { ok: false; powod: string };

/** Sam wynik próby, bez jej przebiegu: przy jakim mnożniku i jak belka się zniszczyła. */
export function nosnoscProby(model: Model, { materialy }: OpcjeProby): WynikNosnosci {
  const w = doprowadzDoZniszczenia(model, materialy);
  if (!w.ok) return w;
  const { przed, wynik: { rodzaj, ksztalt } } = w.belka.graniczny;
  return { ok: true, mnoznik: przed, postac: rodzaj, zniszczenie: ksztalt };
}

const ZA_KROTKA = 'Element jest krótszy niż wysoki, więc nie pęka jak belka i próba go nie opisuje.';
const TYLKO_W_PIONIE = 'Próba do zniszczenia liczy na razie tylko obciążenie w pionie, a na tę belkę działa też siła w bok albo wzdłuż. Bez niej wynik byłby zawyżony, więc go nie pokazujemy.';
const KATOWNIK_BEZ_PODPARCIA = 'Próba zakłada, że belka kątowa wygina się tylko w pionie. Bez stropu z boku wygnie się też w bok i zniszczy wcześniej, niż tu widać.';

/** Belka kątowa bez podparcia zgina się w bok od samego pionowego obciążenia. Próba liczy ją tak, jakby trzymał ją strop, i mówi o tym. */
const samKatownik = ({ przestrzen, projekt }: Model): boolean =>
  przestrzen !== null && projekt.przekroj.ksztalt === 'katowy' && przestrzenBelki({ ...projekt, przekroj: { ...projekt.przekroj, usztywniony: true } }) === null;

/** Rozpiętość najdłuższego przęsła albo podwójny wysięg wspornika, m. */
function najdluzszaCzesc(model: Model): number {
  const podzial = podzialZginania(model);
  return podzial.ok ? Math.max(...podzial.wartosc.przesla.map((o) => (o.rodzaj === 'przeslo' ? 1 : 2) * o.dlugosc)) : 0;
}

export type Doprowadzona = { ok: true; belka: Obciazona } | { ok: false; powod: string; podWlasnymCiezarem?: Miejsce };

export function doprowadzDoZniszczenia(pelny: Model, materialy: Materialy, szukaj: SzukanieZniszczenia = znajdzZniszczenie, nosnoscScinaniaRazy = 1): Doprowadzona {
  if (pelny.przestrzen && !samKatownik(pelny)) return { ok: false, powod: TYLKO_W_PIONIE };
  const model: Model = pelny.przestrzen ? { ...pelny, przestrzen: null } : pelny;
  const przypadki = przypadkiPodstawowe(model);
  if (!przypadki.ok) return { ok: false, powod: przypadki.blad.opis };
  if (najdluzszaCzesc(model) * 1000 < model.geometria.h) return { ok: false, powod: ZA_KROTKA };

  const polozone = wspolczynnikiStanu(model, przypadki.wartosc, 'teraz');
  const odPoczatku = przypadki.wartosc.map((p) => p.idObciazenia === ID_CIEZARU_WLASNEGO || p.osiadanie === true);
  const { sily: stale, reakcje: reakcjeStale } = zlozStan(przypadki.wartosc, polozone.map((c, i) => (odPoczatku[i] ? c : 0)));
  const { sily: rosnace, reakcje: reakcjeRosnace } = zlozStan(przypadki.wartosc, polozone.map((c, i) => (odPoczatku[i] ? 0 : c)));
  if ([rosnace.M, rosnace.V, rosnace.T].every((t) => t.every((v) => Math.abs(v) < 1e-9))) {
    return { ok: false, powod: 'Oprócz ciężaru własnego nic nie wywołuje sił w belce, więc nie ma czego zwiększać. Dodaj obciążenie.' };
  }

  const przekroje = przygotujPrzekroje(model, materialy);
  const redystrybuuj = przygotujRedystrybucje(model, przekroje.srednie);
  const prawaSkrecania: PrawoSkrecania[] = [];
  // Wytrzymałości obliczeniowe pokazują, co przewiduje norma, więc ścinanie i skręcanie nie biorą wtedy nic z przewidywania.
  const zmiekczenie = materialy === 'srednie' ? VECCHIO_COLLINS : HSU_MO;
  const skrecanie = (sekcja: number) => (prawaSkrecania[sekcja] ??= prawoSkrecania(model, model.sekcje[sekcja]!, model.beton.Ecm, zmiekczenie));
  const skret = (i: number, T: number) => Math.sign(T) * skrecanie(model.sekcjaStacji[i]!).skret(Math.abs(T));
  const policzScinanie = materialy === 'srednie' ? przygotujScinanie(model, skrecanie, nosnoscScinaniaRazy)
    : (sily: SilyWewnetrzne, nosnoscM: (i: number) => number) => stanScinania(model, sily, nosnoscM);
  const sprezyste = (mnoznik: number): SilyWewnetrzne => {
    const suma = (a: Float64Array, b: Float64Array) => a.map((v, i) => v + mnoznik * b[i]!);
    return {
      M: suma(stale.M, rosnace.M), V: suma(stale.V, rosnace.V), T: suma(stale.T, rosnace.T),
      ...(stale.podatne && rosnace.podatne && { podatne: { przesuw: suma(stale.podatne.przesuw, rosnace.podatne.przesuw), obrot: suma(stale.podatne.obrot, rosnace.podatne.obrot) } }),
    };
  };
  const stanSil = (sily: SilyWewnetrzne): StanBelki => {
    let policzone: StanScinania | undefined;

    return { sily, scinanie: () => (policzone ??= policzScinanie(sily, (i) => przekroje.w(i, sily.M[i]!).nosnosc)) };
  };

  const stanPrzy = (mnoznik: number): StanBelki => {
    const poRedystrybucji = redystrybuuj({ sily: sprezyste(mnoznik) });

    return stanSil({ ...poRedystrybucji, T: rozlozSkrecanie(model, poRedystrybucji.T, skret) });
  };
  /** Redystrybucja zmienia reakcję o tyle, o ile zmienia skok siły poprzecznej nad podporą. */
  const reakcjePrzy = (mnoznik: number, { V }: SilyWewnetrzne): Reakcja[] => {
    const podzial = podzialZginania(model);
    const V0 = sprezyste(mnoznik).V;
    return reakcjeStale.map((r, k) => {
      const w = podzial.ok ? podzial.wartosc.wezly.find((wezel) => wezel.podpora === k) : undefined;
      const skok = (t: Tablica) => (w ? (t[w.prawa] ?? 0) - (t[w.lewa] ?? 0) : 0);
      return { ...r, R: r.R + mnoznik * reakcjeRosnace[k]!.R + skok(V) - skok(V0) };
    });
  };
  const zniszczenieW = (s: StanBelki) => szukaj(model, przekroje, s);
  const podWlasnymCiezarem = zniszczenieW(stanPrzy(0));

  if (podWlasnymCiezarem) {
    return { ok: false, podWlasnymCiezarem, powod: 'Belka nie przenosi nawet własnego ciężaru. Zwiększ przekrój albo dodaj zbrojenie po stronie rozciąganej.' };
  }
  let nosi = 0;
  let niszczy = 1;
  let pierwsze = zniszczenieW(stanPrzy(niszczy));
  while (!pierwsze) {
    nosi = niszczy;
    niszczy *= 2;
    if (niszczy > MAKS_MNOZNIK) return { ok: false, powod: 'Obciążenie jest tak małe, że nawet milion razy większe nie zniszczy belki. Zwiększ je.' };
    pierwsze = zniszczenieW(stanPrzy(niszczy));
  }
  const graniczny = polowienie(nosi, { mnoznik: niszczy, wynik: pierwsze }, (m) => zniszczenieW(stanPrzy(m)));
  return { ok: true, belka: { przekroje, graniczny, stanPrzy, stanSil, ciezarWlasny: stale, obciazenia: rosnace, skret, reakcjePrzy } };
}

// --- Zdarzenia ---

interface Zdarzenie {
  mnoznik: number;
  rodzaj: RodzajZdarzenia;
  x: number;
  opis: string;
}

/** Miejsce, w którym belka się zniszczyła. */
export interface Miejsce extends Omit<Zdarzenie, 'mnoznik'> {
  ksztalt: Zniszczenie;
}

/**
 * Stacja, w której `miara` jest największa i sięga 1. Równe wartości rozstrzyga `remis`, a gdy i on jest równy,
 * np. na odcinku stałego momentu, bierzemy środek.
 */
function najbardziej({ sily: { M } }: StanBelki, miara: (stacja: number) => number, remis: (stacja: number) => number): number | null {
  const wartosci = M.map((_, i) => miara(i));
  const najwieksza = wartosci.reduce((m, v) => Math.max(m, v), 0);
  if (najwieksza < 1) return null;
  const rowne = (v: number, max: number) => v === max || v >= max * (1 - 1e-9);
  const miejsca = Array.from(M.keys()).filter((i) => rowne(wartosci[i]!, najwieksza));
  const najlepszy = miejsca.reduce((m, i) => Math.max(m, remis(i)), 0);
  const wygrane = miejsca.filter((i) => rowne(remis(i), najlepszy));
  return wygrane[(wygrane.length - 1) >> 1]!;
}

const bezRemisu = () => 0;

/**
 * Siła poprzeczna przy podporze jest wyrównana na odcinku d, bo obciążenie schodzi tam wprost do podpory.
 * Rysa ukośna otwiera się na końcu tego odcinka, najdalej od podpory.
 */
const odPodpory = ({ x, projekt: { belka } }: Model) => (stacja: number): number =>
  Math.min(...niosace(belka.podpory).map((p) => Math.abs(p.x - x[stacja]!)));

const metry = (x: number): string => `${pl(x, 2)} m`;

export type SzukanieZniszczenia = (model: Model, przekroje: Przekroje, stan: StanBelki) => Miejsce | null;

const znajdzZniszczenie: SzukanieZniszczenia = (model, przekroje, stan) => zniszczenieOdZginania(model, przekroje, stan) ?? zniszczenieOdScinania(model, stan);

export function zniszczenieOdZginania(model: Model, przekroje: Przekroje, stan: StanBelki): Miejsce | null {
  const { sily } = stan;
  const zginanie = najbardziej(stan, (i) => {
    const wykorzystanie = Math.abs(sily.M[i]!) / przekroje.w(i, sily.M[i]!).nosnosc;
    return wykorzystanie > 1 ? wykorzystanie : 0;
  }, bezRemisu);

  return zginanie === null ? null : opiszZginanie(model, przekroje.w(zginanie, sily.M[zginanie]!), zginanie);
}

export function zniszczenieOdScinania(model: Model, stan: StanBelki): Miejsce | null {
  const { sily } = stan;
  const scinanie = stan.scinanie();
  const miejsce = najbardziej(stan, (i) => (scinanie.zarysowanie[i]! > 1 && scinanie.kratownica[i]! > 1 ? scinanie.kratownica[i]! : 0), odPodpory(model));
  if (miejsce === null) return null;
  const x = model.x[scinanie.krytyczny[miejsce]!]!;
  const strzemiona = model.sekcje[model.sekcjaStacji[miejsce]!]!.strzemiona;
  const zmiazdzonePasma = scinanie.pasma[miejsce]! >= 1;
  if (scinanie.odSkrecania[miejsce]! > scinanie.zarysowanie[miejsce]! / 2) {
    return {
      rodzaj: 'skrecanie', x, ksztalt: rysaSpiralna(model, scinanie.cotTheta[miejsce]!, x, sily.T[miejsce]!, zmiazdzonePasma),
      opis: `Belkę ukręciło w x = ${metry(x)}: rysy owinęły ją spiralnie, a ${strzemiona ? 'zbrojenie nie przejęło całego momentu skręcającego' : 'nie ma strzemion, które by ją spięły'}.`,
    };
  }
  const ksztalt = rysaUkosna(model, sily, scinanie, miejsce, zmiazdzonePasma);
  return {
    rodzaj: 'scinanie', x, ksztalt,
    opis: !strzemiona
      ? `Rysa ukośna przecięła belkę w x = ${metry(x)}. Nie ma tam strzemion, więc nic jej nie zatrzymało. To zniszczenie nagłe, bez ostrzeżenia.`
      : ksztalt.odspojenieDo !== null
        ? `Strzemiona w x = ${metry(x)} stoją tak rzadko, że rysa ukośna minęła je wszystkie i przecięła belkę. Zagęść je.`
      : !zmiazdzonePasma
        ? `Strzemiona w x = ${metry(x)} już się tylko wydłużały, rysa ukośna się otworzyła i belka się ścięła.`
        : `Ukośne pasma betonu między rysami zmiażdżyły się w x = ${metry(x)}, zanim strzemiona osiągnęły granicę plastyczności.`,
  };
}

function opiszZginanie(model: Model, { o, krucha, zbrojonyPoRozciaganej }: Przekroj, stacja: number): Miejsce {
  const x = model.x[stacja]!;
  const strona = o.strona === 'dol' ? 'dołem' : 'górą';
  if (o.przekroj.prety.length === 0) {
    return { rodzaj: 'utrataRownowagi', x, ksztalt: { rodzaj: 'pekniecie', x, strona: o.strona }, opis: `Beton pękł w x = ${metry(x)}, a w tym miejscu nie ma żadnych prętów. Belka rozpadła się od razu.` };
  }

  if (!zbrojonyPoRozciaganej) {
    return { rodzaj: 'utrataRownowagi', x, ksztalt: { rodzaj: 'pekniecie', x, strona: o.strona }, opis: `Beton pękł w x = ${metry(x)}, a pręty leżą po drugiej stronie, tam, gdzie belka jest ściskana. Belka rozpadła się od razu.` };
  }

  const { przyczyna, koniec } = o.granica!;
  const osOdRozciaganej = koniec.eps0 / koniec.kappa;
  const zerwanie: Zniszczenie = { rodzaj: 'zerwaniePretow', x, strona: o.strona, wysokoscRysy: osOdRozciaganej };
  if (krucha) {
    return {
      rodzaj: przyczyna === 'stal' ? 'zerwaniePreta' : 'utrataRownowagi', x,
      ksztalt: przyczyna === 'stal' ? zerwanie : { rodzaj: 'pekniecie', x, strona: o.strona },
      opis: `Beton pękł w x = ${metry(x)} i belka od razu straciła nośność. Prętów ${strona} jest za mało, żeby przejąć siłę, którą przed chwilą niósł beton.`,
    };
  }
  if (przyczyna === 'stal') {
    return { rodzaj: 'zerwaniePreta', x, ksztalt: zerwanie, opis: `Pręty ${strona} zerwały się w x = ${metry(x)}. Zbrojenia jest mało, więc całe odkształcenie zebrało się w jednej szerokiej rysie.` };
  }
  const sciskana = o.przekroj.h - osOdRozciaganej;
  const skrocenie = -odksztalcenie(koniec, o.przekroj.h);
  return {
    rodzaj: 'zmiazdzenie', x,
    ksztalt: {
      rodzaj: 'zmiazdzenie', x, strona: o.strona, dlugosc: DLUGOSC_ZMIAZDZENIA * o.przekroj.h,
      // Kruszy się ta część strefy ściskanej, która skróciła się ponad granicę sprężystości εc3 z tablicy 3.1.
      glebokosc: sciskana * (1 - model.beton.epsC3 / skrocenie),
    },
    opis: o.plyniecie
      ? `Beton po stronie ściskanej zmiażdżył się w x = ${metry(x)}. Wcześniej pręty płynęły, więc belka ostrzegła dużym ugięciem i szerokimi rysami.`
      : `Beton po stronie ściskanej zmiażdżył się w x = ${metry(x)}, zanim pręty zaczęły płynąć. Zbrojenia jest za dużo, więc zniszczenie jest nagłe.`,
  };
}

/** Co może się wydarzyć po drodze do zniszczenia. Miara dochodzi do 1 w chwili zdarzenia. */
interface Definicja {
  rodzaj: RodzajZdarzenia;
  /** Czy to zdarzenie od siły poprzecznej, której największa wartość jest przy podporze. */
  przyPodporze?: true;
  miara(p: Przekroje, s: StanBelki): (stacja: number) => number;
  opis(x: string, przekroj: { krucha: boolean; maStrzemiona: boolean }): string;
}

/** Miara dla momentów jednego znaku. */
const zginania = (znak: 1 | -1, granica: 'Mcr' | 'My'): Definicja['miara'] => (p, { sily: { M } }) => (i) =>
  (znak * M[i]! > 0 ? Math.abs(M[i]!) / p.w(i, M[i]!)[granica] : 0);

const opisRysy = (skad: string, prety: string): Definicja['opis'] => (x, { krucha }) =>
  `Pierwsza rysa od ${skad}, w x = ${x}. Beton nie wytrzymał rozciągania${krucha ? '.' : ` i siłę przejęły ${prety} pręty.`}`;

const ZDARZENIA: Definicja[] = [
  { rodzaj: 'zarysowanie', miara: zginania(1, 'Mcr'), opis: opisRysy('dołu', 'dolne') },
  { rodzaj: 'zarysowanie', miara: zginania(-1, 'Mcr'), opis: opisRysy('góry', 'górne') },
  {
    rodzaj: 'rysaUkosna', przyPodporze: true, miara: (_, { scinanie }) => { const { zarysowanie } = scinanie(); return (i) => zarysowanie[i]!; },
    opis: (x, { maStrzemiona }) => `Pojawia się rysa ukośna w x = ${x}. ${maStrzemiona
      ? 'Od tej chwili siłę poprzeczną przenoszą strzemiona, a nie sam beton.' : 'Nie ma tam strzemion, które mogłyby ją zszyć.'}`,
  },
  {
    rodzaj: 'uplastycznienie', miara: zginania(1, 'My'),
    opis: (x) => `Dolne pręty zaczynają płynąć w x = ${x}. Wydłużają się prawie bez wzrostu siły, więc ugięcie szybko rośnie.`,
  },
  {
    rodzaj: 'uplastycznienieGora', miara: zginania(-1, 'My'),
    opis: (x) => `Górne pręty zaczynają płynąć w x = ${x}. Wydłużają się prawie bez wzrostu siły, więc belka ugina się tam jak na zawiasie.`,
  },
  {
    rodzaj: 'uplastycznienieStrzemion', przyPodporze: true,
    miara: (_, { scinanie }) => {
      const { zarysowanie, sigma, strzemiona } = scinanie();
      return (i) => (zarysowanie[i]! > 1 && !Number.isNaN(sigma[i]) ? strzemiona[i]! : 0);
    },
    opis: (x) => `Strzemiona osiągają granicę plastyczności w x = ${x}. Rysa ukośna zaczyna się otwierać.`,
  },
];

const KROKI_SZUKANIA = 40;

/** Zdarzenia aż do zniszczenia włącznie. To, co dzieje się w chwili zniszczenia, dostaje mnożnik graniczny. */
function znajdzZdarzenia(
  model: Model, przekroje: Przekroje, stanPrzy: (mnoznik: number) => StanBelki, graniczny: { przed: number; po: number },
): Zdarzenie[] {
  const stany = Array.from({ length: KROKI_SZUKANIA + 1 }, (_, k) => {
    const mnoznik = (graniczny.po * k) / KROKI_SZUKANIA;
    return { mnoznik, stan: stanPrzy(mnoznik) };
  });
  return ZDARZENIA.flatMap(({ rodzaj, przyPodporze, miara, opis }): Zdarzenie[] => {
    const remis = przyPodporze ? odPodpory(model) : bezRemisu;
    const szukajW = (stan: StanBelki) => {
      const i = najbardziej(stan, miara(przekroje, stan), remis);
      return i === null ? null : { i: przyPodporze ? stan.scinanie().krytyczny[i]! : i, krucha: przekroje.w(i, stan.sily.M[i]!).krucha };
    };
    for (const [k, { mnoznik, stan }] of stany.entries()) {
      const wynik = szukajW(stan);
      if (!wynik) continue;
      const poczatek = polowienie(stany[k - 1]?.mnoznik ?? mnoznik, { mnoznik, wynik }, (m) => szukajW(stanPrzy(m)));
      const { i, krucha } = poczatek.wynik;
      const x = model.x[i]!;
      const maStrzemiona = model.sekcje[model.sekcjaStacji[i]!]!.strzemiona !== null;
      return [{ mnoznik: Math.min(poczatek.po, graniczny.przed), rodzaj, x, opis: opis(metry(x), { krucha, maStrzemiona }) }];
    }
    return [];
  }).sort((a, b) => a.mnoznik - b.mnoznik);
}

/**
 * Zawęża przedział, w którym `szukaj` zaczyna coś znajdować: w `przed` jeszcze nie, w `po` już tak.
 * Dokładność jest względem górnego końca na starcie, bo zdarzenie może zajść zaraz po ruszeniu z miejsca.
 */
function polowienie<T>(
  przed: number, koniec: { mnoznik: number; wynik: T }, szukaj: (mnoznik: number) => T | null,
): { przed: number; po: number; wynik: T } {
  let { mnoznik: po, wynik } = koniec;
  const dokladnosc = DOKLADNOSC * po;
  while (po - przed > dokladnosc) {
    const srodek = (przed + po) / 2;
    const znalezione = szukaj(srodek);
    if (znalezione === null) przed = srodek;
    else {
      po = srodek;
      wynik = znalezione;
    }
  }
  return { przed, po, wynik };
}

/** Kroki próby: równomiernie, gęściej wokół zdarzeń i między płynięciem a zniszczeniem, gdzie ugięcie rośnie najszybciej. */
function wybierzMnozniki(zdarzenia: Zdarzenie[], graniczny: number): number[] {
  const mnozniki = Array.from({ length: KROKI_ROWNOMIERNE + 1 }, (_, k) => (graniczny * k) / KROKI_ROWNOMIERNE);
  for (const { mnoznik } of zdarzenia) {
    mnozniki.push(mnoznik, mnoznik - OTOCZENIE_ZDARZENIA * graniczny, mnoznik + OTOCZENIE_ZDARZENIA * graniczny);
  }
  const plyniecie = zdarzenia.find((z) => z.rodzaj === 'uplastycznienie' || z.rodzaj === 'uplastycznienieGora')?.mnoznik;
  if (plyniecie !== undefined) {
    for (let k = 1; k < KROKI_PO_PLYNIECIU; k++) mnozniki.push(plyniecie + ((graniczny - plyniecie) * k) / KROKI_PO_PLYNIECIU);
  }
  const wZakresie = mnozniki.map((m) => Math.min(Math.max(m, 0), graniczny));
  return [...new Set(wZakresie)].sort((a, b) => a - b);
}
