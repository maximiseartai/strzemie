/**
 * Czy belka naprawdę pęka i co wtedy widać. „Nie spełnia normy” i „pęka” to dwie różne rzeczy: norma ma zapas na słabszy beton
 * i większe obciążenie, a próba bierze średnie wytrzymałości, czyli takie, jakie ma prawdziwa belka.
 *
 * Kolejność: puszczenie obciążenia, pytanie „gdzie pęknie?”, pęknięcie, zdanie z powodem. W trakcie przeciągania nic nie pęka.
 */
import { create } from 'zustand';
import { trafienie, zamocowana, type Mechanizm, type Model, type Proba, type Projekt } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
import { podwazaReszte } from '../powloka/werdykt.ts';
import { analizaProjektu } from './analiza.ts';
import { zapytajONosnosc, zbadaj, type Badanie } from './liczydlo.ts';
import { KROTKIE_DOJSCIE, trzyChwile, utworzPokaz, type Pokaz } from './pokaz.ts';
import { useProjekt } from './projekt.ts';
import { TELEFON, useWidok } from './widok.ts';

interface StanZniszczenia {
  /** Przy ilu obecnych obciążeniach belka pęka. Do 1 = pęka już teraz. null = jeszcze nie wiadomo albo nie da się zbadać. */
  mnoznik: number | null;
  /** Ostatnia zbadana belka. Z niej są położenia rys. */
  zbadana: { projekt: Projekt; proba: Proba } | null;
  /** Belka pod obecnym obciążeniem jest pęknięta albo właśnie pęka. */
  pokaz: Pokaz | null;
  /** Miejsce, które użytkownik wskazał w pytaniu. */
  wybor: number | null;
}

export const useZniszczenie = create<StanZniszczenia>(() => ({ mnoznik: null, zbadana: null, pokaz: null, wybor: null }));

export const mniejRuchu = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- pytanie

/** Kto raz pominął pytanie, następnym razem od razu widzi pęknięcie. Wraca do pytań przyciskiem „Zgadnij”. */
const KLUCZ = 'strzemie-bez-pytan';
const bezPytan = (): boolean => {
  try {
    return localStorage.getItem(KLUCZ) !== null;
  } catch {
    return false;
  }
};
function zapamietajBezPytan(tak: boolean): void {
  try {
    if (tak) localStorage.setItem(KLUCZ, '1');
    else localStorage.removeItem(KLUCZ);
  } catch {
    // Przeglądarka bez pamięci pyta za każdym razem.
  }
}

/** Pytanie ma sens tylko wtedy, gdy widać całą belkę i nic obok nie zdradza odpowiedzi. */
function mozePytac(): boolean {
  const { strona, widok, panel } = useWidok.getState();
  return strona === 'belka' && widok === '3d' && panel === null;
}

/** Na telefonie otwarta grupa zajmuje pół ekranu. Ktoś właśnie w niej pracuje, więc pytanie czeka, aż ją zamknie. */
const grupaZaslania = (): boolean => !['warunki', null].includes(useWidok.getState().otwarte) && window.matchMedia(TELEFON).matches;
let pytanieCzeka = false;

function zapytaj(): void {
  pytanieCzeka = grupaZaslania();
  if (pytanieCzeka) return;
  // Lista warunków zdradza odpowiedź.
  const zamknij = useWidok.getState().otwarte === 'warunki';
  useWidok.setState({ pytanie: { x: null }, pekniecie: null, x: null, ciecie: false, ...(zamknij ? { otwarte: null } : {}) });
}

/** Odpowiedź na pytanie. null = „Pokaż od razu”. */
export function odpowiedzNaPytanie(x: number | null): void {
  if (!useWidok.getState().pytanie) return;
  zapamietajBezPytan(x === null);
  useWidok.setState({ pytanie: null, x: null });
  useZniszczenie.setState({ wybor: x });
  pokazPekniecie(CHWILA_PO_PYTANIU);
}

export function zgadnij(): void {
  zapamietajBezPytan(false);
  if (!useZniszczenie.getState().pokaz) return;
  useZniszczenie.setState({ pokaz: null, wybor: null });
  useWidok.setState((s) => ({ widok: '3d', panel: null, otwarte: grupaZaslania() ? null : s.otwarte }));
  zapytaj();
}

// ---------------------------------------------------------------- pęknięcie

/** Belka stoi już pod pełnym obciążeniem, więc po pytaniu nie zaczynamy od połowy, tylko tuż przed pęknięciem, s. */
const CHWILA_PO_PYTANIU = -0.3;

/** Rusza, gdy ruch jest policzony. Bez podanej chwili belka jest od razu pęknięta. */
let czekaNaRuch: { od: number | null } | null = null;

function pokazPekniecie(od: number | null): void {
  czekaNaRuch = { od };
  const { projekt } = useProjekt.getState();
  zbadaj('belka', projekt, 'srednie', 'gdyPeka', (b) => przyjmijRuch(projekt, b));
}

function przyjmijRuch(projekt: Projekt, { proba, powod, ruch }: Badanie): void {
  if (!czekaNaRuch || !proba || !ruch || useProjekt.getState().projekt !== projekt) return;
  const { od } = czekaNaRuch;
  czekaNaRuch = null;
  if (ruch === 'przerwany') {
    useWidok.setState({ pekniecie: { zdanie: ZA_CIENKA, odtworz: null } });
    return;
  }
  if ('bezRuchu' in ruch) {
    useWidok.setState({ pekniecie: { zdanie: BEZ_FILMU, odtworz: null } });
    return;
  }
  const { przebieg } = ruch;
  const pokaz = utworzPokaz({ proba, ...ruch }, KROTKIE_DOJSCIE, powod !== null);
  if (od === null || mniejRuchu()) pokaz.ustaw(przebieg.czas);
  else {
    pokaz.ustaw(od);
    pokaz.graj();
  }
  useZniszczenie.setState({ pokaz });
  useWidok.setState({ pekniecie: { zdanie: ZDANIE[przebieg.mechanizm], odtworz: () => odtworz(pokaz) } });
}

function odtworz(pokaz: Pokaz): void {
  useWidok.setState({ strona: 'belka', widok: '3d' });
  if (mniejRuchu()) pokaz.ustaw(trzyChwile(pokaz.przebieg)[0]);
  else pokaz.odPoczatku();
}

/** Wraca cała belka, w tej samej klatce. */
function przywrocCala(): void {
  czekaNaRuch = null;
  if (useZniszczenie.getState().pokaz) useZniszczenie.setState({ pokaz: null, wybor: null });
  const { pekniecie, pytanie } = useWidok.getState();
  if (pekniecie || pytanie) useWidok.setState({ pekniecie: null, pytanie: null });
}

// ---------------------------------------------------------------- kiedy

/**
 * Czy belka niosła, zanim ktoś ją ostatnio zmienił. Film jest tylko przy przejściu z „niesie” na „pęka”.
 * null = nowa belka, której nikt jeszcze nie zbadał. Kto zmienił ją szybciej, niż program zdążył policzyć, też ma zobaczyć pytanie i film.
 */
let niosla: boolean | null = null;
let sesja: number | null = null;

/** Próba zakłada to samo co norma: długą belkę, która zgina się w jednej płaszczyźnie. Tarczy ani belki, która wygina się w bok, nie zbada. */
export const daSieZbadac = (projekt: Projekt): boolean => {
  const w = analizaProjektu(projekt);
  return w.ok && !w.analiza.sprawdzenia.some(podwazaReszte);
};

/** Próba zgina belkę tylko w pionie. Dla belki, która zgina się też w bok, jej wynik byłby zawyżony, więc na bryle nic z niego nie pokazujemy. */
const tylkoWPionie = (projekt: Projekt): boolean => {
  const w = analizaProjektu(projekt);
  return w.ok && w.model.przestrzen === null;
};

/** Użytkownik puścił obciążenie albo zatwierdził liczbę. */
function ustal(projekt: Projekt): void {
  const nowaBelka = useProjekt.getState().sesja !== sesja;
  // Kto poprawia belkę, zanim zobaczył pytanie, nadal ma je przed sobą.
  const nioslaPrzedtem = !nowaBelka && (niosla !== false || pytanieCzeka);
  if (nowaBelka) {
    niosla = null;
    pytanieCzeka = false;
  }
  sesja = useProjekt.getState().sesja;
  // Pierwsze liczenie zawsze z ruchem, bo przeglądarka tłumaczy wtedy kod i przy pierwszym pęknięciu nie każe na siebie czekać.
  const ruch = nowaBelka ? 'zawsze' : 'gdyPeka';
  let pierwszaOdpowiedz = true;
  zbadaj('belka', projekt, 'srednie', ruch, (b) => {
    const { projekt: biezacy, gest } = useProjekt.getState();
    if (biezacy !== projekt || gest !== null) return;
    if (pierwszaOdpowiedz) {
      pierwszaOdpowiedz = false;
      const mnoznik = daSieZbadac(projekt) && tylkoWPionie(projekt) ? (b.proba?.mnoznikGraniczny ?? null) : null;
      niosla = mnoznik === null || mnoznik > 1;
      useZniszczenie.setState({ mnoznik, zbadana: b.proba && { projekt, proba: b.proba } });
      if (niosla) {
        pytanieCzeka = false;
        przywrocCala();
        return;
      }
      if (nioslaPrzedtem && !bezPytan() && mozePytac()) zapytaj();
      else czekaNaRuch = { od: nioslaPrzedtem ? -Infinity : null };
    }
    przyjmijRuch(projekt, b);
  });
}

useProjekt.subscribe((s, przed) => {
  const zmieniony = s.projekt !== przed.projekt;
  if (!zmieniony && !(przed.gest !== null && s.gest === null)) return;
  if (s.gest === null) {
    // Belka, która już leży, czeka na wynik tak, jak leży. Film, także zatrzymany, i pytanie dotyczą poprzedniej belki, więc kończą się od razu.
    const { pokaz } = useZniszczenie.getState();
    if ((pokaz && pokaz.miejsce < 1) || useWidok.getState().pytanie) przywrocCala();
    ustal(s.projekt);
    return;
  }
  przywrocCala();
  const { gest, projekt } = s;
  zapytajONosnosc(projekt, (mnoznik) => {
    // Podczas przeciągania odpowiedź dotyczy położenia sprzed kilku milisekund. To nadal lepsze niż wynik sprzed gestu.
    if (useProjekt.getState().gest === gest) useZniszczenie.setState({ mnoznik: daSieZbadac(projekt) && tylkoWPionie(projekt) ? mnoznik : null });
  });
});

// Kto odszedł od belki w trakcie pytania, nie odpowiada na nie. Po powrocie widzi ją pękniętą.
useWidok.subscribe((s, przed) => {
  if ((s.pytanie || pytanieCzeka) && (s.widok !== przed.widok || s.strona !== przed.strona || s.panel !== przed.panel) && !mozePytac()) {
    pytanieCzeka = false;
    useWidok.setState({ pytanie: null });
    pokazPekniecie(null);
  } else if (pytanieCzeka && !grupaZaslania()) zapytaj();
});

if (typeof Worker !== 'undefined') ustal(useProjekt.getState().projekt);

// ---------------------------------------------------------------- słowa

const ZDANIE: Record<Mechanizm, string> = {
  zginanie: 'Belka pęka: beton się kruszy',
  zerwaniePretow: 'Belka pęka: prętów jest za mało',
  wykruszenie: 'Belka pęka: beton puścił przed prętami',
  scinanieBezStrzemion: 'Belka pęka: ścina się, bo nie ma strzemion',
  scinanieZeStrzemionami: 'Belka pęka: ścina się mimo strzemion',
  skrecanie: 'Belka pęka: ukręca się',
  pekniecieBezPretow: 'Belka pęka: nie ma w niej prętów',
};

const ZA_CIENKA = 'Belka pęka, ale jest za cienka, żeby pokazać jak';
const BEZ_FILMU = 'Belka pęka, ale tak połączonej nie da się pokazać w ruchu';

const POWOD: Record<Mechanizm, string> = {
  zginanie: 'tam zgina się najmocniej, a pręty już się wydłużyły',
  zerwaniePretow: 'tam zgina się najmocniej, a prętów jest za mało',
  wykruszenie: 'tam zgina się najmocniej, a beton puścił przed prętami',
  scinanieBezStrzemion: 'tam siła ścina belkę, a strzemion nie ma',
  scinanieZeStrzemionami: 'tam siła ścina belkę, a strzemiona są za słabe albo za rzadkie',
  skrecanie: 'tam belka skręca się najmocniej',
  pekniecieBezPretow: 'tam zgina się najmocniej, a prętów nie ma',
};

/** Zdanie po wszystkim: gdzie i dlaczego, a gdy ktoś zgadywał, także obok jego odpowiedzi. Bez ocen. */
export function zdanieKoncowe(model: Model, { proba, przebieg, podWlasnymCiezarem = false }: Pick<Pokaz, 'proba' | 'przebieg'> & Partial<Pokaz>, wybor: number | null): string {
  const przyScianie = model.projekt.belka.podpory.some((p) => zamocowana(p) && Math.abs(p.x - przebieg.x) < 1e-3);
  const gdzie = `${podWlasnymCiezarem ? 'pod własnym ciężarem ' : ''}${przyScianie ? 'przy ścianie' : `w ${zJednostka(przebieg.x, 'polozenie')}`}`;
  if (wybor === null) return `Pękła ${gdzie}, bo ${POWOD[przebieg.mechanizm]}.`;
  const twoj = `Twój wybór: ${zJednostka(wybor, 'polozenie')}.`;
  return trafienie(model, proba, wybor) === 'takze'
    ? `${twoj} Mogła pęknąć także tutaj, a pękła ${gdzie}, bo ${POWOD[przebieg.mechanizm]}.`
    : `${twoj} Pękła ${gdzie}, bo ${POWOD[przebieg.mechanizm]}.`;
}

/** Zdanie do obrazu w tej chwili. */
export function zdanieChwili(model: Model, pokaz: Pokaz, wybor: number | null): string {
  const { chwila } = pokaz;
  if (!chwila) return pokaz.podWlasnymCiezarem ? 'Ciężar belki i obciążenie rosną.' : 'Obciążenie rośnie.';
  return chwila.rodzaj === 'spoczynek' ? zdanieKoncowe(model, pokaz, wybor) : chwila.opis;
}
