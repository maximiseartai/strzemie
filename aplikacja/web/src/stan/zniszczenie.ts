/**
 * Czy belka naprawdę pęka i co wtedy widać. „Nie spełnia normy” i „pęka” to dwie różne rzeczy: norma ma zapas na słabszy beton
 * i większe obciążenie, a próba bierze średnie wytrzymałości, czyli takie, jakie ma prawdziwa belka.
 *
 * Kolejność: puszczenie obciążenia, pytanie „gdzie pęknie?”, pęknięcie, zdanie z powodem. W trakcie przeciągania nic nie pęka.
 */
import { create } from 'zustand';
import { gdzieIDlaczego, trafienie, trzyma, zamocowana, type Mechanizm, type Model, type Proba, type Projekt } from '@strzemie/silnik';
import { z } from 'zod';
import { zJednostka } from '../format.ts';
import { podwazaReszte } from '../powloka/werdykt.ts';
import { analizaProjektu } from './analiza.ts';
import { zapytajONosnosc, zbadaj, type BrakRuchu } from './liczydlo.ts';
import { zPamieci } from './pamiec-przegladarki.ts';
import {
  moznaZgadywac, NIC_NIE_WIADOMO, nowoOtwarta, poBadaniu, poPomiarze, poPytaniu, poWskazaniu, poZmianie, pytajJeszczeRaz, type CoWiadomo, type NaEkranie, type Okolicznosci, type Zapis,
} from './pekanie.ts';
import { trzyChwile, type Pokaz } from './pokaz.ts';
import { useProjekt } from './projekt.ts';
import { doProby } from './uklad.ts';
import { useWidok } from './widok.ts';

const useZapis = create<{ readonly zapis: Zapis }>(() => ({ zapis: nowoOtwarta(useProjekt.getState()) }));

const oTej = ({ belka, wiadomo }: Zapis, projekt: Projekt): CoWiadomo => (belka === projekt ? wiadomo : NIC_NIE_WIADOMO);

export const coWiadomoO = (projekt: Projekt): CoWiadomo => oTej(useZapis.getState().zapis, projekt);

export const useCoWiadomoO = (projekt: Projekt): CoWiadomo => useZapis((s) => oTej(s.zapis, projekt));

export const mniejRuchu = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------------------------------------------------------------- pytanie

/** Kto raz pominął pytanie, następnym razem od razu widzi pęknięcie. Wraca do pytań przyciskiem „Zgadnij”. */
const KLUCZ = 'strzemie-bez-pytan';
const bezPytan = (): boolean => zPamieci(KLUCZ, z.string()) !== null;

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

function odslonBelke(): void {
  const { otwarte } = useWidok.getState();
  const listaWarunkowZdradzaOdpowiedz = otwarte === 'warunki';
  useWidok.setState({ x: null, ciecie: false, otwarte: listaWarunkowZdradzaOdpowiedz ? null : otwarte });
}

function zmienZapis(zmiana: (dotad: Zapis) => Zapis): void {
  const { zapis } = useZapis.getState();
  const nowy = zmiana(zapis);

  if (nowy === zapis) return;

  if (nowy.wiadomo.stan === 'pytanie' && zapis.wiadomo.stan !== 'pytanie') odslonBelke();
  useZapis.setState({ zapis: nowy });
}

export const wskazMiejscePekniecia = (x: number): void => zmienZapis((dotad) => poWskazaniu(dotad, x));

/** Odpowiedź na pytanie. null = „Pokaż od razu”. */
export function odpowiedzNaPytanie(wybor: number | null): void {
  if (coWiadomoO(useProjekt.getState().projekt).stan !== 'pytanie') return;
  zapamietajBezPytan(wybor === null);
  useWidok.setState({ x: null });
  zmienZapis((dotad) => poPytaniu(dotad, { wybor, filmOd: 'tuzPrzedPeknieciem' }, { bezRuchu: mniejRuchu }));
}

export function zgadnij(): void {
  if (!moznaZgadywac(coWiadomoO(useProjekt.getState().projekt))) return;
  zapamietajBezPytan(false);
  useWidok.setState({ widok: '3d', panel: null });
  zmienZapis(pytajJeszczeRaz);
}

/** Kto odszedł od belki w trakcie pytania, nie odpowiada na nie. Po powrocie widzi ją pękniętą. */
function odejdzOdPytania(): void {
  if (!mozePytac()) zmienZapis((dotad) => poPytaniu(dotad, { wybor: null, filmOd: 'poWszystkim' }, { bezRuchu: mniejRuchu }));
}

export function obejrzyjOdPoczatku(pokaz: Pokaz): void {
  useWidok.setState({ strona: 'belka', widok: '3d' });

  if (mniejRuchu()) pokaz.ustaw(trzyChwile(pokaz.przebieg)[0]);
  else pokaz.odPoczatku();
}

// ---------------------------------------------------------------- kiedy

/** Próba zakłada to samo co norma: długą belkę, która zgina się w jednej płaszczyźnie. Tarczy ani belki, która wygina się w bok, nie zbada. */
export const daSieZbadac = (projekt: Projekt): boolean => {
  const w = analizaProjektu(doProby(projekt));

  return w.ok && !w.analiza.sprawdzenia.some(podwazaReszte);
};

/** Próba zgina belkę tylko w pionie. Dla belki, która zgina się też w bok, jej wynik byłby zawyżony, więc na bryle nic z niego nie pokazujemy. */
const probaRozstrzyga = (projekt: Projekt): boolean => {
  const w = analizaProjektu(doProby(projekt));

  return w.ok && w.model.przestrzen === null && !w.analiza.sprawdzenia.some(podwazaReszte);
};

const okolicznosci = (projekt: Projekt): Okolicznosci => ({ wolnoPytac: !bezPytan() && mozePytac(), bezRuchu: mniejRuchu, probaRozstrzyga: () => probaRozstrzyga(projekt) });

/** Pierwsze liczenie zawsze z ruchem, bo przeglądarka tłumaczy wtedy kod i przy pierwszym pęknięciu nie każe na siebie czekać. */
function zbadajBelke({ belka, poprzednia }: Zapis): void {
  zbadaj('belka', doProby(belka), 'srednie', poprzednia === 'otwarto' ? 'zawsze' : 'gdyPeka', (b) => {
    if (useProjekt.getState().gest !== null) return;
    zmienZapis((dotad) => (dotad.belka === belka ? poBadaniu(dotad, b, okolicznosci(belka)) : dotad));
  });
}

/** W trakcie ruchu odpowiedź bywa o położeniu sprzed kilku milisekund. To nadal lepsze niż wynik sprzed ruchu. Po puszczeniu liczy się tylko ta o belce z ekranu. */
function zmierz(projekt: Projekt, gest: string): void {
  zapytajONosnosc(doProby(projekt), (mnoznik) => {
    const teraz = useProjekt.getState();

    if (teraz.gest !== gest && teraz.projekt !== projekt) return;
    zmienZapis((dotad) => poPomiarze(dotad, { projekt, niesie: mnoznik !== null && mnoznik > 1 && probaRozstrzyga(projekt) }));
  });
}

/** Rygiel ramy po każdej zmianie dostaje z niej siły, więc ta sama belka przychodzi drugi raz. */
function poZmianieBelki(s: NaEkranie, przed: NaEkranie): void {
  const puszczono = przed.gest !== null && s.gest === null;
  const { zapis } = useZapis.getState();

  if (!puszczono && s.projekt === zapis.belka && s.sesja === zapis.sesja) return;
  zmienZapis((dotad) => poZmianie(dotad, s));

  if (s.gest === null) zbadajBelke(useZapis.getState().zapis);
  else zmierz(s.projekt, s.gest);
}

useProjekt.subscribe(poZmianieBelki);

useWidok.subscribe(odejdzOdPytania);

if (typeof Worker !== 'undefined') zbadajBelke(useZapis.getState().zapis);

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

const POWOD: Record<Mechanizm, string> = {
  zginanie: 'tam zgina się najmocniej, a pręty już się wydłużyły',
  zerwaniePretow: 'tam zgina się najmocniej, a prętów jest za mało',
  wykruszenie: 'tam zgina się najmocniej, a beton puścił przed prętami',
  scinanieBezStrzemion: 'tam siła ścina belkę, a strzemion nie ma',
  scinanieZeStrzemionami: 'tam siła ścina belkę, a strzemiona są za słabe albo za rzadkie',
  skrecanie: 'tam belka skręca się najmocniej',
  pekniecieBezPretow: 'tam zgina się najmocniej, a prętów nie ma',
};

/** Zdanie, które stoi przy belce od chwili, gdy wiadomo, że pęka, także bez filmu. */
export function zdanieOPeknieciu(model: Model, w: CoWiadomo): string | null {
  switch (w.stan) {
    case 'liczy':
    case 'nieudana':
    case 'bezOceny':
    case 'niesie':
    case 'pytanie': return null;
    case 'czekaNaFilm':
    case 'film':
    case 'bezFilmu': return ZDANIE[gdzieIDlaczego(model, w.proba).mechanizm];
  }
}

const PO_FILMIE = { peka: 'ękła', mozeTakze: 'Mogła pęknąć także tutaj', nieUnosi: 'Nie uniosłaby nawet samej siebie.' };

const BEZ_FILMU = { peka: 'ęka', mozeTakze: 'Może pęknąć także tutaj', nieUnosi: 'Nie unosi nawet samej siebie.' };

function gdzieDlaczegoIWybor(model: Model, { proba, podWlasnymCiezarem = false }: { readonly proba: Proba; readonly podWlasnymCiezarem?: boolean }, wybor: number | null, slowa: typeof PO_FILMIE): string {
  const { x, mechanizm } = gdzieIDlaczego(model, proba);
  const mocujaca = model.projekt.belka.podpory.find((p) => zamocowana(p) && Math.abs(p.x - x) < 1e-3);
  const gdzie = !mocujaca ? `w ${zJednostka(x, 'polozenie')}` : trzyma(mocujaca.wiezy.pion) ? 'przy ścianie' : 'przy łyżwie';
  const pekla = `${slowa.peka} ${gdzie}, bo ${POWOD[mechanizm]}.${podWlasnymCiezarem ? ` ${slowa.nieUnosi}` : ''}`;

  if (wybor === null) return `P${pekla}`;
  const twoj = `Twój wybór: ${zJednostka(wybor, 'polozenie')}.`;

  return trafienie(model, proba, wybor) === 'takze' ? `${twoj} ${slowa.mozeTakze}, a p${pekla}` : `${twoj} P${pekla}`;
}

/** Zdanie po wszystkim: gdzie i dlaczego, a gdy ktoś zgadywał, także obok jego odpowiedzi. Bez ocen. */
export const zdanieKoncowe = (model: Model, pokaz: Pick<Pokaz, 'proba'> & Partial<Pokaz>, wybor: number | null): string => gdzieDlaczegoIWybor(model, pokaz, wybor, PO_FILMIE);

const DLACZEGO_BEZ_FILMU: Record<BrakRuchu, string> = {
  przerwany: 'Filmu nie ma, bo dla tak cienkiej belki liczyłby się za długo.',
  awaria: 'Filmu nie ma, bo nie udało się go policzyć.',
};

export function zdanieBezFilmu(model: Model, w: CoWiadomo): string | null {
  if (w.stan === 'nieudana') return 'Nie udało się sprawdzić, czy belka pęka. Każda zmiana sprawdza to od nowa.';

  return w.stan === 'bezFilmu' ? `${gdzieDlaczegoIWybor(model, w, w.wybor, BEZ_FILMU)} ${DLACZEGO_BEZ_FILMU[w.dlaczego]}` : null;
}

/** Zdanie do obrazu w tej chwili. */
export function zdanieChwili(model: Model, pokaz: Pokaz, wybor: number | null): string {
  const { chwila } = pokaz;
  if (!chwila) return pokaz.podWlasnymCiezarem ? 'Ciężar belki i obciążenie rosną.' : 'Obciążenie rośnie.';
  return chwila.rodzaj === 'spoczynek' ? zdanieKoncowe(model, pokaz, wybor) : chwila.opis;
}
