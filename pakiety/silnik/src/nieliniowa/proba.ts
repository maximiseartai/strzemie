/**
 * Wirtualna próba: ciężar własny działa od początku, a wszystkie pozostałe obciążenia rosną razem, aż belka się zniszczy.
 * Mnożnik 1 to obciążenia dokładnie takie, jak w projekcie. Próba kończy się, gdy wyczerpie się pierwszy przekrój.
 */
import { zbudujModel, type Model } from '../model.ts';
import type { Projekt } from '../schemat.ts';
import { pl, wysokoscUzyteczna, type Strona } from '../sgn/wspolne.ts';
import { modelSredni, stanScinania, type StanScinania } from '../sgu/kratownica.ts';
import { odpowiedz, type Odpowiedz } from '../sgu/odpowiedz.ts';
import { krzywiznaTemperatury, polaWarunkow, WARUNKI_DORAZNE } from '../sgu/pola.ts';
import { ID_CIEZARU_WLASNEGO, ID_OSIADANIA, przypadkiPodstawowe } from '../statyka/belka.ts';
import { wspolczynnikiStanu, zlozStan } from '../statyka/kombinacje.ts';
import type { KrokProby, Proba, RodzajZdarzenia, SilyWewnetrzne, Tablica, ZdarzenieProby } from '../wyniki.ts';
import { galazZarysowana, type Materialy } from './krzywa-mk.ts';
import { przygotujRedystrybucje } from './zgodnosc.ts';

export interface OpcjeProby {
  materialy: Materialy;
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
interface StanBelki {
  sily: SilyWewnetrzne;
  scinanie: StanScinania;
}

/** To samo co `proba`, ale dla gotowego modelu, np. z wytrzymałościami zmierzonymi w laboratorium. */
export function probaModelu(model: Model, { materialy }: OpcjeProby): WynikProby {
  const przypadki = przypadkiPodstawowe(model);
  if (!przypadki.ok) return { ok: false, powod: przypadki.blad.opis };

  const polozone = wspolczynnikiStanu(model, przypadki.wartosc, 'teraz');
  const odPoczatku = przypadki.wartosc.map((p) => p.idObciazenia === ID_CIEZARU_WLASNEGO || p.idObciazenia === ID_OSIADANIA);
  const stale = zlozStan(przypadki.wartosc, polozone.map((c, i) => (odPoczatku[i] ? c : 0))).sily;
  const rosnace = zlozStan(przypadki.wartosc, polozone.map((c, i) => (odPoczatku[i] ? 0 : c))).sily;
  if ([rosnace.M, rosnace.V, rosnace.T].every((t) => t.every((v) => Math.abs(v) < 1e-9))) {
    return { ok: false, powod: 'Oprócz ciężaru własnego nic nie wywołuje sił w belce, więc nie ma czego zwiększać. Dodaj obciążenie.' };
  }

  const przekroje = przygotujPrzekroje(model, materialy);
  const redystrybuuj = przygotujRedystrybucje(model, przekroje.srednie);
  const doScinania = materialy === 'srednie' ? modelSredni(model) : model;
  const stanPrzy = (mnoznik: number): StanBelki => {
    const suma = (a: Float64Array, b: Float64Array) => a.map((v, i) => v + mnoznik * b[i]!);
    const sprezyste = { M: suma(stale.M, rosnace.M), V: suma(stale.V, rosnace.V), T: suma(stale.T, rosnace.T) };
    const sily = redystrybuuj({ sily: sprezyste });
    return { sily, scinanie: stanScinania(doScinania, sily, (i) => przekroje.w(i, sily.M[i]!).nosnosc) };
  };
  const zniszczenieW = (s: StanBelki) => znajdzZniszczenie(model, przekroje, s);

  if (zniszczenieW(stanPrzy(0))) {
    return { ok: false, powod: 'Belka nie przenosi nawet własnego ciężaru. Zwiększ przekrój albo dodaj zbrojenie po stronie rozciąganej.' };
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
  const zniszczenie = graniczny.wynik;

  const wczesniejsze = znajdzZdarzenia(model, przekroje, stanPrzy, graniczny);
  const mnozniki = wybierzMnozniki(wczesniejsze, graniczny.przed);
  const pola = polaWarunkow(model, { ...WARUNKI_DORAZNE, prawo: { rodzaj: materialy } });
  const Mrys = new Float64Array(model.x.length);
  const kroki = mnozniki.map((mnoznik): KrokProby => {
    const { sily } = stanPrzy(mnoznik);
    // Rysa raz otwarta zostaje, nawet gdy redystrybucja odciąży przekrój.
    sily.M.forEach((M, i) => {
      if (Math.abs(M) / przekroje.w(i, M).Mcr > Math.abs(Mrys[i]!) / przekroje.w(i, Mrys[i]!).Mcr) Mrys[i] = M;
    });
    const kappaRysy = przekroje.wRysach(sily.M);
    const wymuszona = krzywiznaTemperatury(model, () => mnoznik);
    const p = pola(sily, { Mrys, kappaRysy, wymuszona });
    return { mnoznik, ugiecieMax: p.ugiecie.reduce((m, w) => Math.max(m, Math.abs(w)), 0), pola: p };
  });

  const ostatni = kroki.length - 1;
  const krokZdarzenia = (mnoznik: number) => mnozniki.findIndex((m) => m >= mnoznik);
  const zdarzenia: ZdarzenieProby[] = [
    ...wczesniejsze.map(({ mnoznik, rodzaj, x, opis }) => ({ krok: krokZdarzenia(mnoznik), mnoznik, rodzaj, x, opis })),
    { krok: ostatni, mnoznik: graniczny.przed, rodzaj: zniszczenie.rodzaj, x: zniszczenie.x, opis: zniszczenie.opis },
  ];
  return {
    ok: true,
    proba: { x: model.x, materialy, kroki, zdarzenia, mnoznikGraniczny: graniczny.przed, postac: zniszczenie.rodzaj },
  };
}

// --- Przekroje ---

/** Punkt prawa przekroju: moment w kNm, krzywizna średnia w 1/m, w rysie w 1/mm. */
interface Wezel {
  M: number;
  srednia: number;
  wRysie: number;
}

/** Zachowanie przekroju przy jednym znaku momentu. Momenty w kNm, bez znaku. */
interface Przekroj {
  o: Odpowiedz;
  Mcr: number;
  /** Początek płynięcia prętów, nieskończoność gdy nie płyną. */
  My: number;
  /** Największy moment, jaki przekrój uniesie: w rysie albo, gdy jest kruchy, tuż przed nią. */
  nosnosc: number;
  krucha: boolean;
  /** Łamana rosnąca z momentem. Między węzłami interpolujemy liniowo. */
  wezly: Wezel[];
  /** Węzeł w chwili płynięcia. Przyrost krzywizny ponad niego to część plastyczna. */
  plyniecie: Wezel | null;
  /** Zasięg płynięcia prętów w każdą stronę od przekroju, m. */
  zasieg: number;
}

/** Przyrost momentu na odcinku za szczytem, względem nośności. Prawo stacji musi rosnąć, żeby rozwiązanie było jedno. */
const WZROST_ZA_SZCZYTEM = 1e-4;

function przygotujPrzekroj(o: Odpowiedz, d: number): Przekroj {
  const Mcr = o.Mcr / 1e6;
  const krucha = o.Mu < o.Mcr;
  const kappaCr = o.Mcr / (o.Ec * o.fazaI.I);
  const wezly: Wezel[] = [{ M: 0, srednia: 0, wRysie: 0 }, { M: Mcr, srednia: kappaCr * 1000, wRysie: kappaCr }];
  let plyniecie: Wezel | null = null;
  if (!krucha) {
    const { szczyt } = o.granica!;
    for (const p of galazZarysowana(o)) {
      const M = p.kappa > szczyt.kappa ? szczyt.M * (1 + WZROST_ZA_SZCZYTEM * (p.kappa / szczyt.kappa - 1)) : p.M;
      const wezel = { M: Math.max(M / 1e6, wezly[wezly.length - 1]!.M * (1 + 1e-9)), srednia: p.srednia * 1000, wRysie: p.kappa };
      wezly.push(wezel);
      if (o.plyniecie && !plyniecie && p.kappa >= o.plyniecie.kappa) plyniecie = wezel;
    }
  }
  const ostatni = wezly[wezly.length - 1]!;
  // Dalej przekrój już nie istnieje. Strome prawo tylko trzyma rozwiązanie w ryzach i ujawnia, że nośność jest przekroczona.
  wezly.push({ M: ostatni.M * 1.001, srednia: ostatni.srednia * 2, wRysie: ostatni.wRysie });
  // Rysa ukośna pod 45° przenosi rozciąganie prętów o a_l = z·cotθ/2 (9.2), więc pręty płyną także obok największego momentu.
  return { o, Mcr, nosnosc: ostatni.M, krucha, wezly, plyniecie, My: plyniecie?.M ?? Infinity, zasieg: (0.9 * d) / 2 / 1000 };
}

/** Odcinek łamanej, na którym leży `M`. */
function odcinekPrawa({ wezly }: Przekroj, M: number): [Wezel, Wezel] {
  let a = 0;
  let b = wezly.length - 1;
  while (b - a > 1) {
    const s = (a + b) >> 1;
    if (wezly[s]!.M <= M) a = s;
    else b = s;
  }
  return [wezly[a]!, wezly[b]!];
}

function przygotujPrzekroje(model: Model, materialy: Materialy) {
  const { x, sekcje, sekcjaStacji } = model;
  const n = x.length;
  const gotowe = sekcje.map((): Partial<Record<Strona, Przekroj>> => ({}));
  const w = (stacja: number, M: number): Przekroj => {
    const s = sekcjaStacji[stacja]!;
    const strona: Strona = M < 0 ? 'gora' : 'dol';
    return (gotowe[s]![strona] ??= przygotujPrzekroj(
      odpowiedz(model, sekcje[s]!, strona, { rodzaj: materialy }), wysokoscUzyteczna(model, sekcje[s]!, strona),
    ));
  };
  const plastyczna = new Float64Array(n);
  const pochodnaPlastycznej = new Float64Array(n);

  /**
   * Krzywizna w każdej stacji: część do płynięcia z własnego momentu, a część plastyczna największa z sąsiedztwa,
   * bo płynięcie rozchodzi się wzdłuż prętów na `zasieg`. Bez tego przegub plastyczny miałby długość jednej stacji
   * i belka ciągła łamałaby się, zanim zdąży przekazać moment dalej.
   */
  const krzywizny = (M: Tablica, pole: 'srednia' | 'wRysie', krzywizna: Tablica, pochodna: Tablica): void => {
    for (let i = 0; i < n; i++) {
      const p = w(i, M[i]!);
      const modul = Math.abs(M[i]!);
      const [a, b] = odcinekPrawa(p, modul);
      const nachylenie = (b[pole] - a[pole]) / (b.M - a.M);
      // Za końcem prawa krzywizna w rysie już nie rośnie, a średnia rośnie bez końca.
      const kappa = a[pole] + nachylenie * (modul - a.M);
      const plynie = p.plyniecie !== null && modul > p.My;
      plastyczna[i] = plynie ? kappa - p.plyniecie![pole] : 0;
      pochodnaPlastycznej[i] = plynie ? nachylenie : 0;
      krzywizna[i] = plynie ? p.plyniecie![pole] : kappa;
      pochodna[i] = plynie ? 0 : nachylenie;
    }
    for (let i = 0; i < n; i++) {
      const znak = M[i]! < 0 ? -1 : 1;
      const zasieg = w(i, M[i]!).zasieg;
      let skad = i;
      for (const krok of [-1, 1]) {
        for (let j = i + krok; j >= 0 && j < n && Math.abs(x[j]! - x[i]!) <= zasieg; j += krok) {
          if (plastyczna[j]! > plastyczna[skad]! && M[j]! * znak > 0) skad = j;
        }
      }
      krzywizna[i] = znak * (krzywizna[i]! + plastyczna[skad]!);
      pochodna[i]! += pochodnaPlastycznej[skad]!;
    }
  };
  return {
    w,
    srednie: (M: Tablica, krzywizna: Tablica, pochodna: Tablica) => krzywizny(M, 'srednia', krzywizna, pochodna),
    /** Krzywizna w rysie, 1/mm, bez znaku. */
    wRysach(M: Tablica): Tablica {
      const wynik = new Float64Array(n);
      krzywizny(M, 'wRysie', wynik, new Float64Array(n));
      return wynik.map(Math.abs);
    },
  };
}

type Przekroje = ReturnType<typeof przygotujPrzekroje>;

// --- Zdarzenia ---

interface Miejsce {
  rodzaj: RodzajZdarzenia;
  x: number;
  opis: string;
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
  Math.min(...belka.podpory.map((p) => Math.abs(p.x - x[stacja]!)));

const metry = (x: number): string => `${pl(x, 2)} m`;

function znajdzZniszczenie(model: Model, przekroje: Przekroje, stan: StanBelki): Miejsce | null {
  const { sily, scinanie } = stan;
  const zginanie = najbardziej(stan, (i) => {
    const wykorzystanie = Math.abs(sily.M[i]!) / przekroje.w(i, sily.M[i]!).nosnosc;
    return wykorzystanie > 1 ? wykorzystanie : 0;
  }, bezRemisu);
  if (zginanie !== null) return opiszZginanie(model, przekroje.w(zginanie, sily.M[zginanie]!), zginanie);

  const miejsce = najbardziej(stan, (i) => (scinanie.zarysowanie[i]! > 1 && scinanie.kratownica[i]! > 1 ? scinanie.kratownica[i]! : 0), odPodpory(model));
  if (miejsce === null) return null;
  const x = model.x[miejsce]!;
  const strzemiona = model.sekcje[model.sekcjaStacji[miejsce]!]!.strzemiona;
  if (scinanie.odSkrecania[miejsce]! > scinanie.zarysowanie[miejsce]! / 2) {
    return {
      rodzaj: 'skrecanie', x,
      opis: `Belkę ukręciło w x = ${metry(x)}: rysy owinęły ją spiralnie, a ${strzemiona ? 'zbrojenie nie przejęło całego momentu skręcającego' : 'nie ma strzemion, które by ją spięły'}.`,
    };
  }
  return {
    rodzaj: 'scinanie', x,
    opis: !strzemiona
      ? `Rysa ukośna przecięła belkę w x = ${metry(x)}. Nie ma tam strzemion, więc nic jej nie zatrzymało. To zniszczenie nagłe, bez ostrzeżenia.`
      : scinanie.strzemiona[miejsce]! >= 1
        ? `Strzemiona w x = ${metry(x)} już się tylko wydłużały, rysa ukośna się otworzyła i belka się ścięła.`
        : `Ukośne pasma betonu między rysami zmiażdżyły się w x = ${metry(x)}, zanim strzemiona osiągnęły granicę plastyczności.`,
  };
}

function opiszZginanie(model: Model, { o, krucha }: Przekroj, stacja: number): Miejsce {
  const x = model.x[stacja]!;
  const strona = o.strona === 'dol' ? 'dołem' : 'górą';
  if (o.przekroj.prety.length === 0) {
    return { rodzaj: 'utrataRownowagi', x, opis: `Beton pękł w x = ${metry(x)}, a w tym miejscu nie ma żadnych prętów. Belka rozpadła się od razu.` };
  }
  const { przyczyna } = o.granica!;
  if (krucha) {
    return {
      rodzaj: przyczyna === 'stal' ? 'zerwaniePreta' : 'utrataRownowagi', x,
      opis: `Beton pękł w x = ${metry(x)} i belka od razu straciła nośność. Prętów ${strona} jest za mało, żeby przejąć siłę, którą przed chwilą niósł beton.`,
    };
  }
  if (przyczyna === 'stal') {
    return { rodzaj: 'zerwaniePreta', x, opis: `Pręty ${strona} zerwały się w x = ${metry(x)}. Zbrojenia jest mało, więc całe odkształcenie zebrało się w jednej szerokiej rysie.` };
  }
  return {
    rodzaj: 'zmiazdzenie', x,
    opis: o.plyniecie
      ? `Beton po stronie ściskanej zmiażdżył się w x = ${metry(x)}. Wcześniej pręty płynęły, więc belka ostrzegła dużym ugięciem i szerokimi rysami.`
      : `Beton po stronie ściskanej zmiażdżył się w x = ${metry(x)}, zanim pręty zaczęły płynąć. Zbrojenia jest za dużo, więc zniszczenie jest nagłe.`,
  };
}

interface Zdarzenie extends Miejsce {
  mnoznik: number;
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
    rodzaj: 'rysaUkosna', przyPodporze: true, miara: (_, { scinanie }) => (i) => scinanie.zarysowanie[i]!,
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
    miara: (_, { scinanie }) => (i) => (scinanie.zarysowanie[i]! > 1 && !Number.isNaN(scinanie.sigma[i]) ? scinanie.strzemiona[i]! : 0),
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
      return i === null ? null : { i, krucha: przekroje.w(i, stan.sily.M[i]!).krucha };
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
