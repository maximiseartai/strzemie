/**
 * Najgorsze układy obciążeń dla użytkowalności. Jeden układ nie jest najgorszy dla całej belki: moment nad podporą rośnie,
 * gdy obciążone są oba sąsiednie przęsła, a ugięcie przęsła, gdy obciążone jest ono i co drugie dalej.
 *
 * Naprężenia i rysa zależą tylko od momentu w przekroju, więc liczymy je wprost z obwiedni momentów. Ugięcia zarysowanej belki
 * nie wolno sumować z przypadków. Wybieramy więc kilka układów w fazie sprężystej i dopiero te liczymy z rysami, pełzaniem i skurczem:
 * dla każdego przęsła i wspornika ten, który najbardziej wygina je w dół, i ten, który w górę, dla każdej podpory ten z największym
 * momentem, każde przęsło obciążone osobno, wszystkie i żadne. Ostatnie trzy są potrzebne, bo po zarysowaniu słaby wpływ dalekiego
 * przęsła może zmienić znak.
 *
 * Ugięcie zależy też od rys z przeszłości, i to w obie strony: rysy w tym przęśle je powiększają, a rysy nad podporami mogą je
 * zmniejszyć. Liczymy więc dwie skrajne historie: belkę, która widziała tylko ten układ, i taką, która widziała już wszystkie.
 * Test porównuje wynik z pełnym przeglądem 2^n układów.
 */
import type { Model } from '../model.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { najgorszyUkladStanu, obwiedniaMomentow, zlozStan, type Zakres } from '../statyka/kombinacje.ts';
import { jedenUklad, zmniejszNadPodporami } from '../statyka/moment-podporowy.ts';
import { podzialZginania, type Odcinek } from '../statyka/uklad.ts';
import { zastepczeUzytkowe } from '../tarcza/zastepcze.ts';
import { TABELA_ODDZIALYWAN } from '../dane/oddzialywania.ts';
import type { Obwiednia, PolaStanu, SilyWewnetrzne, Tablica } from '../wyniki.ts';
import { krzywiznaTemperatury, polaWarunkow, warunkiStanu, type Opcje } from './pola.ts';
import { momentyPoRysach, warunkiPoRysach } from './po-rysach.ts';
import { odCieciwy } from './ugiecia.ts';
import { przygotujPrzestrzenne } from './uklady-przestrzenne.ts';

export type StanUzytkowy = 'charakterystyczna' | 'quasiStala';

/** Konkretny układ obciążeń w stanie prawie stałym, policzony z rysami i pełzaniem. */
export interface UkladUgiecia {
  mnozniki: Float64Array;
  pola: PolaStanu;
  /** Momenty, które zarysowały belkę wcześniej, jak w `Opcje`. */
  Mrys: readonly Tablica[];
  /** To samo w belce zginanej ukośnie, jak w `Opcje`. */
  rysowanie?: Tablica;
}

export interface Uzytkowanie {
  model: Model;
  przypadki: readonly Przypadek[];
  /** Momenty do naprężeń i rys: nad podporą zespoloną w jej licu, tak jak w nośności. */
  momenty: Record<StanUzytkowy, Zakres & Pick<Obwiednia, 'nadPodporami'>>;
  /** Pola od największego i najmniejszego momentu w każdej stacji. Drugich nie ma, gdy góra nigdzie nie jest rozciągana. Bez ugięcia. */
  skrajne: Record<StanUzytkowy, PolaStanu[]>;
  /** Pełne pola układu do oglądania na belce. Potem ten układ jest też jednym z kandydatów na najgorszy. @param ukosne jak w `Opcje` */
  pokazUklad(mnozniki: Float64Array, ukosne: Uint8Array): PolaStanu;
  /** Układy, z których któryś daje największe ugięcie każdej części belki. Zawiera też ten pokazany. */
  ukladyUgiecia(): UkladUgiecia[];
  /** Ugięcie od samych obciążeń stałych zaraz po obciążeniu, mm. Tyle belka ma już za sobą, gdy stają na niej ścianki. */
  ugiecieStalych(): Tablica;
  /** To samo w bok. null = belka nie wygina się w bok. */
  ugiecieStalychWBok?(): Tablica | null;
  /**
   * Układ obciążeń, z którego pochodzą siły w jednej stacji pola z `skrajne`. Tylko w belce zginanej ukośnie, bo tam każde naroże ma
   * swój najgorszy układ, a z samego momentu nie da się go odtworzyć.
   */
  ukladStacji?(stan: StanUzytkowy, pole: PolaStanu, i: number): Float64Array;
  /**
   * Stan do oglądania na belce, w którym nad podporą zespoloną przekrój ma moment z jej lica, tak samo jak w sprawdzeniach. Ugięcie, krzywizna
   * i ścinanie zostają z pełnego wykresu. Tylko w belce zginanej w samym pionie.
   */
  zMomentemWLicu?(stan: StanUzytkowy, mnozniki: ArrayLike<number>, pola: PolaStanu): PolaStanu;
  /** Pola dla podanych sił w stanie charakterystycznym, z pamięcią tego, co policzono dla `skrajne`. */
  polaCharakterystyczne?(sily: SilyWewnetrzne, opcje: Opcje): PolaStanu;
}

export function przygotujUzytkowanie(model: Model, przypadki: readonly Przypadek[]): Uzytkowanie {
  if (model.przestrzen) return przygotujPrzestrzenne(model, przypadki);
  const n = model.x.length;
  const wOsi = { charakterystyczna: obwiedniaMomentow(model, przypadki, 'charakterystyczna'), quasiStala: obwiedniaMomentow(model, przypadki, 'quasiStala') };
  const doPrzekrojow = (stan: StanUzytkowy) => {
    const { Mmin: min, Mmax: max, nadPodporami } = zmniejszNadPodporami(model, przypadki, { Mmin: wOsi[stan].min, Mmax: wOsi[stan].max }, stan);

    return zastepczeUzytkowe(model, warunkiStanu(model, stan).prawo, { min, max, ...(nadPodporami && { nadPodporami }) });
  };
  const momenty = { charakterystyczna: doPrzekrojow('charakterystyczna'), quasiStala: doPrzekrojow('quasiStala') };
  // Ugięcie to całka z pełnego wykresu, bo tylko on jest w równowadze z obciążeniem. Rysy, które je powiększają, też są więc z niego.
  const Mrys = [wOsi.charakterystyczna.max, wOsi.charakterystyczna.min];
  const wPrzekrojach = [momenty.charakterystyczna.max, momenty.charakterystyczna.min];
  const policzPola = { charakterystyczna: polaWarunkow(model, warunkiStanu(model, 'charakterystyczna')), quasiStala: polaWarunkow(model, warunkiStanu(model, 'quasiStala')) };
  const quasi = policzPola.quasiStala;

  const zera = new Float64Array(n);
  const skrajne = (stan: StanUzytkowy): PolaStanu[] => {
    const { min, max } = momenty[stan];
    const policz = policzPola[stan];
    const strony = [max.map((M) => Math.max(M, 0)), min.map((M) => Math.min(M, 0))];
    const skala = Math.max(...max.map(Math.abs), ...min.map(Math.abs));
    // Moment na poziomie zaokrągleń nie robi z drugiej strony strefy rozciąganej.
    return strony.filter((M, k) => k === 0 || M.some((v) => v < -1e-6 * skala))
      .map((M) => policz({ M, V: zera, T: zera }, { zakres: 'przekroje', ...(stan === 'quasiStala' && { Mrys: wPrzekrojach }) }));
  };

  const wymuszona = (mnozniki: ArrayLike<number>) =>
    krzywiznaTemperatury(model, (id) => mnozniki[przypadki.findIndex((p) => p.idObciazenia === id)] ?? 0);
  const policzone = new Map<string, UkladUgiecia>();
  /** Liczy układ z każdą historią rys, a ten sam tylko raz. Oddaje ten z rysami ze wszystkich układów. */
  const dolicz = (mnozniki: Float64Array, opcje: Opcje): UkladUgiecia => {
    const klucz = mnozniki.join();
    const gotowy = policzone.get(klucz);
    if (gotowy) return gotowy;
    const policz = (historia: readonly Tablica[], o: Opcje): UkladUgiecia =>
      ({ mnozniki, Mrys: historia, pola: quasi(momentyPoRysach(przypadki, mnozniki, 'poLatach', zlozStan(przypadki, mnozniki).sily), { Mrys: historia, wymuszona: wymuszona(mnozniki), ...o }) });
    const poWszystkich = policz(Mrys, opcje);
    policzone.set(klucz, poWszystkich);
    // Te same obciążenia z pełną wartością: tyle belka musiała unieść, zanim zostało działanie prawie stałe.
    const wlasny = zlozStan(przypadki, mnozniki.map((c, k) => (c > 0 && czyZmienne(przypadki[k]!) ? 1 : c))).sily.M;
    if (!taSamaHistoria(wlasny, wOsi.charakterystyczna)) policzone.set(`${klucz}/sam`, policz([wlasny], { zakres: 'ugiecie' }));
    return poWszystkich;
  };

  const zMomentemWLicu = (stan: StanUzytkowy, mnozniki: ArrayLike<number>, pola: PolaStanu): PolaStanu => {
    const { M } = pola.sily;
    const { Mmin, nadPodporami } = zmniejszNadPodporami<Pick<Obwiednia, 'Mmin' | 'Mmax' | 'nadPodporami'>>(model, przypadki, { Mmin: M, Mmax: M }, stan, jedenUklad(mnozniki));
    const wTarczach = zastepczeUzytkowe(model, warunkiStanu(model, stan).prawo, { min: Mmin, max: Mmin }).min;

    if (!nadPodporami && wTarczach === Mmin) return pola;
    const sily = { ...pola.sily, M: Mmin };
    const w = policzPola[stan]({ ...sily, M: wTarczach }, { zakres: 'przekroje', ...(stan === 'quasiStala' && { Mrys: wPrzekrojach }) });
    return {
      ...pola, sily, ...(nadPodporami && { nadPodporami }), sigmaBetonuGora: w.sigmaBetonuGora, sigmaBetonuDol: w.sigmaBetonuDol, sigmaPretow: w.sigmaPretow, yOsi: w.yOsi, rysa: w.rysa, rozstawRys: w.rozstawRys,
      zarysowany: w.zarysowany.map((z, i) => z || (pola.rozstawRysSkosnych[i]! > 0 ? 2 : 0)),
    };
  };

  return {
    model, przypadki, momenty, zMomentemWLicu,
    skrajne: { charakterystyczna: skrajne('charakterystyczna'), quasiStala: skrajne('quasiStala') },
    pokazUklad(mnozniki, ukosne) {
      return zMomentemWLicu('quasiStala', mnozniki, dolicz(mnozniki, { ukosne }).pola);
    },
    ukladyUgiecia() {
      for (const skutki of kandydaci(model, przypadki)) {
        dolicz(najgorszyUkladStanu(model, przypadki, 'quasiStala', skutki).mnozniki, { zakres: 'ugiecie' });
      }
      return [...policzone.values()];
    },
    ugiecieStalych() {
      const stale = Float64Array.from(przypadki, (p) => (czyZmienne(p) ? 0 : 1));
      return polaWarunkow(model, warunkiPoRysach(model, 'zarazPoObciazeniu'))(momentyPoRysach(przypadki, stale, 'zarazPoObciazeniu', zlozStan(przypadki, stale).sily), { zakres: 'ugiecie' }).ugiecie;
    },
  };
}

const czyZmienne = (p: Przypadek): boolean => TABELA_ODDZIALYWAN[p.dzialanie].grupa !== 'stale';

/** Czy moment `M` sam zarysował belkę tak samo jak obwiednia, np. w belce swobodnie podpartej z obciążeniem w dół. */
const taSamaHistoria = (M: Tablica, { min, max }: Zakres): boolean => {
  const skala = 1e-9 * Math.max(...max.map(Math.abs), ...min.map(Math.abs));
  return M.every((v, i) => Math.max(v, 0) >= max[i]! - skala && Math.min(v, 0) <= Math.min(min[i]!, 0) + skala);
};

/** Skutki każdego przypadku, dla których szukamy najgorszego układu. Ujemny skutek wyłącza obciążenie zmienne. */
function* kandydaci(model: Model, przypadki: readonly Przypadek[]): Generator<number[]> {
  const podzial = podzialZginania(model);
  if (!podzial.ok) return;
  const { przesla, wezly } = podzial.wartosc;
  const { x } = model;
  const wDol = przesla.map((o) => {
    const i = stacjaPorownania(x, o);
    return przypadki.map((p) => odCieciwy(x, p.ugiecie, o, i));
  });
  for (const skutki of wDol) {
    yield skutki;
    yield skutki.map((w) => -w);
  }
  if (przesla.length === 1) return;
  // Po zarysowaniu wpływ dalekiego przęsła może zmienić znak, więc to samo sprawdzamy bez niego.
  for (const blisko of zBliska(przesla.length, przypadki)) for (const znak of [1, -1]) yield wDol[blisko.nr]!.map((w, k) => (blisko.dziala(k) ? znak * w : -1));
  for (const { lewa, prawa } of wezly) if (lewa >= 0 && prawa < x.length) yield przypadki.map((p) => -p.sily.M[lewa]!);
  // Obciążenie bez przydzielonego przęsła, np. przejazd albo temperatura, działa tam, gdzie wygina oglądane przęsło.
  const wSwoim = (p: Przypadek, k: number, domyslne: number) => wDol[p.przeslo ?? domyslne]![k]!;
  for (let nr = 0; nr < przesla.length; nr++) yield przypadki.map((p, k) => ((p.przeslo ?? nr) === nr ? wSwoim(p, k, nr) : -1));
  yield przypadki.map((p, k) => wSwoim(p, k, 0));
  yield przypadki.map(() => -1);
}

/** Tyle części belki po obu stronach oglądanej uważamy za bliskie. */
const BLISKO = 2;

/** Dla każdej części belki: które przypadki działają na nią albo obok niej. Pusta lista, gdy wszystkie są blisko. */
export const zBliska = (czesci: number, przypadki: readonly Przypadek[]): { nr: number; dziala: (k: number) => boolean }[] =>
  (czesci <= BLISKO + 1 ? [] : Array.from({ length: czesci }, (_, nr) => ({ nr, dziala: (k) => Math.abs((przypadki[k]!.przeslo ?? nr) - nr) <= BLISKO })));

/** Środek przęsła, a na wsporniku jego koniec, bo tam ugięcie jest największe. */
export function stacjaPorownania(x: Tablica, { od, do: do_, dlugosc, rodzaj }: Odcinek): number {
  if (rodzaj !== 'przeslo') return rodzaj === 'wspornikLewy' ? od : do_;
  let i = od;
  while (i < do_ && x[i]! < x[od]! + dlugosc / 2) i++;
  return i;
}
