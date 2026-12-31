/**
 * Sprawdzenia stanów granicznych użytkowalności wg rozdziału 7 PN-EN 1992-1-1 z polskim załącznikiem krajowym.
 * Każde bierze najgorszy układ obciążeń dla swojego miejsca (`uklady.ts`), a ślad mówi, który to układ.
 */
import { DOMYSLNE } from '../domyslne.ts';
import { Liczba } from '../liczba.ts';
import type { Model } from '../model.ts';
import { wymagane } from '../wymagane.ts';
import { oparta } from '../podpory.ts';
import { indeksNajwiekszego, nieDotyczy, pl, sprawdzenie, wGore, type Strona } from '../sgn/wspolne.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { najgorszyUkladStanu } from '../statyka/kombinacje.ts';
import { opiszMomentPodporowy } from '../statyka/moment-podporowy.ts';
import { zrodlaNadPodpora } from '../sgn/podpora-kroki.ts';
import { nazwaCzesci } from '../statyka/opis-ukladu.ts';
import type { Krok, PolaStanu, Sprawdzenie, Tablica, Uwaga } from '../wyniki.ts';
import { opiszZastepczyUzytkowy } from '../tarcza/zastepcze.ts';
import { sprawdzBoki } from './boki.ts';
import { krokiKrzywizny, pelzanieMocnoSciskanego } from './krzywizna-kroki.ts';
import { KrokiKrzywiznyUkosnej } from './krzywizna-ukosna-kroki.ts';
import { krokiNaprezen } from './naprezenia-kroki.ts';
import { krokiReologii, krokPelzaniaMocnego, modulPrzy } from './reologia-kroki.ts';
import { krokiPrzyrostu, krokiUgiecia, liczbaZCalejBelki } from './ugiecie-kroki.ts';
import { K_NAPREZEN, naprezeniaUzytkowe } from './naprezenia.ts';
import { alfaPrawa, odpowiedz } from './odpowiedz.ts';
import { historiaRys, warunkiStanu } from './pola.ts';
import { dlugotrwale, mnoznikPelzania } from './reologia.ts';
import { odksztalcenie } from './rownowaga.ts';
import { geometriaRys, lukaWPolce, szerokoscRysy, W_MAX_PL, zbrojenieMinimalne, type LukaWPolce } from './rysy.ts';
import { geometriaScian, rysyScian } from './rysy-ukosne.ts';
import { sciankiNaBelce } from './scianki.ts';
import { NAZWA_SCIANY, naprezeniaUkosne, obciazenieStacji, sciskanieNarozy } from './sprawdzenia-ukosne.ts';
import { odCieciwy, odcinekWBok, smuklosc, ugieciaPrzesel, type UgieciePrzesla } from './ugiecia.ts';
import { krokiUkladu, krokMomentuPoRysach, krokZUtwierdzenia } from './uklad-kroki.ts';
import { przygotujUzytkowanie, type StanUzytkowy, type UkladUgiecia, type Uzytkowanie } from './uklady.ts';

export { krzywiznaTemperatury, polaStanu, prawoStanu, type Opcje as OpcjePol } from './pola.ts';
export { naprezeniaStyczne, type SilyPrzekroju } from './naprezenia-styczne.ts';
export { stanPrzekroju, type PrawoMaterialu, type StanZginania } from './stan-przekroju.ts';
export { przygotujUzytkowanie, type Uzytkowanie } from './uklady.ts';

export interface WynikSgu {
  sprawdzenia: Sprawdzenie[];
  /** Największe wykorzystanie w każdej stacji, każde z własnego układu obciążeń. */
  wytezenia: { rysa: Tablica; ugiecie: Tablica };
  uwagi: Uwaga[];
}

/** Sprawdzenie, które potrafi się policzyć także z zapisem kroków. Notka i tabela wyników korzystają z tej samej funkcji. */
interface Zadanie {
  id: string;
  wykonaj(slad?: Krok[]): Sprawdzenie;
}

export function sprawdzeniaSgu(u: Uzytkowanie): WynikSgu {
  const { wMax } = u.model.projekt.parametry;
  const ugiecia = najgorszeUgiecia(u);
  return {
    sprawdzenia: zadania(u, ugiecia).map((z) => z.wykonaj()),
    wytezenia: { rysa: najwiekszeZ(u.skrajne.quasiStala.map((p) => p.rysa)).map((w) => w / wMax), ugiecie: ugiecia.wykorzystanie },
    uwagi: [...uwagiPelzania(u), ...uwagiStrzalki(u.model, ugiecia.przesla), ...uwagiPretowWPolce(u)],
  };
}

/** Kroki obliczeń jednego sprawdzenia. Pusta lista, gdy takiego nie ma. */
export function sladSgu(model: Model, przypadki: readonly Przypadek[], id: string): Krok[] {
  const slad: Krok[] = [];
  const u = przygotujUzytkowanie(model, przypadki);
  zadania(u, najgorszeUgiecia(u)).find((z) => z.id === id)?.wykonaj(slad);
  return slad;
}

function zadania(u: Uzytkowanie, { przesla, przyrosty }: Ugiecia): Zadanie[] {
  return [
    ...naprezenia(u),
    rysa(u),
    ...zbrojenieNaRysy(u),
    { id: 'sgu-boki', wykonaj: (slad) => sprawdzBoki(u, slad) },
    ...przesla.flatMap((p, k) => [ugiecie(u, p), ...(przyrosty[k] ? [przyrost(u, przyrosty[k])] : []), smukloscPrzesla(u, p)]),
  ];
}

// --- Najgorsze miejsce i układ ---

const najwiekszeZ = (tablice: readonly Tablica[]): Tablica => {
  const wynik = tablice[0]!.slice();
  for (const t of tablice.slice(1)) for (let i = 0; i < wynik.length; i++) wynik[i] = Math.max(wynik[i]!, t[i]!);
  return wynik;
};

/** Stacja, w której wielkość jest największa po obu stronach obwiedni, i pola tej strony. */
function najgorszaStacja(u: Uzytkowanie, stan: StanUzytkowy, wielkosc: (p: PolaStanu) => Tablica): { i: number; pole: PolaStanu } {
  const pola = u.skrajne[stan];
  const tablice = pola.map(wielkosc);
  const naj = indeksNajwiekszego(najwiekszeZ(tablice));
  const pole = pola[tablice.reduce((a, t, k) => (t[naj]! > tablice[a]![naj]! ? k : a), 0)]!;
  const lico = pole.sily.M[naj]! < 0 ? stacjaLica(u, stan, naj) : naj;
  // Przy innych prętach w licu niż nad osią zostaje miejsce, z którego są pręty.
  return { i: u.model.sekcjaStacji[lico] === u.model.sekcjaStacji[naj] ? lico : naj, pole };
}

/** Nad podporą zespoloną cały jej odcinek ma moment z lica, więc miejscem jest lico po tej stronie. Gdzie indziej ta sama stacja. */
function stacjaLica({ model: { x }, momenty }: Uzytkowanie, stan: StanUzytkowy, i: number): number {
  const { min, nadPodporami } = momenty[stan];
  const p = nadPodporami?.podpory.find((q) => x[i]! >= q.od - 1e-9 && x[i]! <= q.do + 1e-9);
  if (!p || min[i] === nadPodporami!.MminWOsi[i]) return i;
  const zLewej = i <= x.findIndex((v) => Math.abs(v - p.x) < 1e-9);
  const lico = x.findIndex((v) => Math.abs(v - (zLewej ? p.od : p.do)) < 1e-9);
  return min[lico] === min[i] ? lico : i;
}

/** Moment w miejscu miarodajnym i układ obciążeń, z którego pochodzi. */
function krokUkladu(u: Uzytkowanie, stan: StanUzytkowy, i: number, pole: PolaStanu, slad: Krok[] | undefined): void {
  if (!slad) return;
  const { model, przypadki, momenty, ukladStacji } = u;
  const { x } = model;
  if (ukladStacji) {
    krokiUkladu({ model, przypadki, stan, mnozniki: ukladStacji(stan, pole, i), i }, slad);
    return;
  }
  const M = pole.sily.M[i]!;
  const znak = M < 0 ? -1 : 1;
  const j = znak < 0 ? stacjaLica(u, stan, i) : i;
  const podporowy = znak < 0 && momenty[stan].nadPodporami?.podpory.find((p) => x[j]! >= p.od - 1e-9 && x[j]! <= p.do + 1e-9 && Math.abs(p.przyjety + M) <= 1e-9 * p.przyjety);
  const nadPodpora = podporowy ? opiszMomentPodporowy(podporowy, slad, zrodlaNadPodpora({ model, przypadki, stan }, podporowy)) : null;
  const { mnozniki } = najgorszyUkladStanu(model, przypadki, stan, przypadki.map((p) => znak * p.sily.M[j]!));
  krokiUkladu({ model, przypadki, stan, mnozniki, i: j }, slad);

  const pelny = slad.at(-1);

  if (pelny && opiszZastepczyUzytkowy(model, { i, M, pelny }, slad)) return;

  if (nadPodpora && pelny && pelny.wynik >= M + 1e-9 * Math.abs(M)) krokZUtwierdzenia(M, nadPodpora, slad);
}

/** Ugięcia każdej części belki, każde w swoim najgorszym układzie. */
export interface Ugiecia {
  przesla: (UgieciePrzesla & { uklad: UkladUgiecia })[];
  /** Pusta, gdy projekt nie ogranicza przyrostu. */
  przyrosty: Przyrost[];
  wykorzystanie: Tablica;
}

interface Przyrost {
  przeslo: UgieciePrzesla;
  uklad: UkladUgiecia;
  stacja: number;
  /** Ugięcie po latach i ugięcie od obciążeń stałych zaraz po obciążeniu, mm. */
  koncowe: number;
  poczatkowe: number;
  granica: number;
  /** Czy projekt mówi, że ścianki będą. */
  podane: boolean;
  /** O ile belka wygnie się jeszcze w bok, mm. Tylko w belce, która wygina się w bok. */
  wBok?: number;
}

/** Przyrost ugięcia: w belce zginanej ukośnie wypadkowy z obu kierunków. */
export const przyrostUgiecia = ({ koncowe, poczatkowe, wBok }: Pick<Przyrost, 'koncowe' | 'poczatkowe' | 'wBok'>): number =>
  (wBok === undefined ? Math.abs(koncowe - poczatkowe) : Math.hypot(koncowe - poczatkowe, wBok));

export function najgorszeUgiecia(u: Uzytkowanie): Ugiecia {
  const { model } = u;
  const { belka } = model.projekt;
  const strzalka = belka.strzalkaOdwrotna ?? DOMYSLNE.strzalkaOdwrotna;
  const uklady = u.ukladyUgiecia();
  const policzone = uklady.map((uklad) => ({ uklad, ...ugieciaPrzesel(model, uklad.pola.ugiecie, strzalka, uklad.pola.bok?.ugiecie) }));
  const [pierwszy] = policzone;

  if (!pierwszy) return { przesla: [], przyrosty: [], wykorzystanie: new Float64Array(model.x.length) };
  const przesla = pierwszy.przesla.map((_, k) =>
    policzone.map(({ uklad, przesla: p }) => ({ ...p[k]!, uklad })).reduce((a, b) => (Math.abs(b.w) > Math.abs(a.w) ? b : a)));

  const scianki = sciankiNaBelce(model.projekt);
  const przyrosty: Przyrost[] = [];
  if (scianki) {
    const stale = u.ugiecieStalych();
    const staleBok = u.ugiecieStalychWBok?.() ?? null;
    const boczny = staleBok ? odcinekWBok(model) : null;
    for (const przeslo of przesla) {
      const { odcinek, L } = przeslo;
      let naj: Przyrost | undefined;
      for (const uklad of uklady) {
        for (let i = odcinek.od; i <= odcinek.do; i++) {
          const koncowe = odCieciwy(model.x, uklad.pola.ugiecie, odcinek, i);
          const poczatkowe = odCieciwy(model.x, stale, odcinek, i);
          const wBoku = boczny?.(i);
          const wBok = wBoku ? odCieciwy(model.x, uklad.pola.bok!.ugiecie, wBoku, i) - odCieciwy(model.x, staleBok!, wBoku, i) : undefined;
          const kandydat = { koncowe, poczatkowe, ...(wBok !== undefined && { wBok }) };
          if (!naj || przyrostUgiecia(kandydat) > przyrostUgiecia(naj)) {
            naj = { przeslo, uklad, stacja: i, ...kandydat, granica: (L * 1000) / scianki.n, podane: scianki.podane };
          }
        }
      }
      przyrosty.push(naj!);
    }
  }
  return { przesla, przyrosty, wykorzystanie: najwiekszeZ(policzone.map((p) => p.wykorzystanie)) };
}

// --- Sprawdzenia ---

const grupa = 'uzytkowalnosc' as const;
const sekcjaW = (model: Model, stacja: number) => model.sekcje[model.sekcjaStacji[stacja]!]!;
const sciskanie = (p: PolaStanu): Tablica => p.sigmaBetonuGora.map((g, i) => Math.max(0, -g, -p.sigmaBetonuDol[i]!));
/** Największe ściskanie betonu w stacji. Przy zginaniu ukośnym trzeba sprawdzić każde naroże, a nie tylko górę i dół. */
const sciskanieW = (model: Model, stan: StanUzytkowy): ((p: PolaStanu) => Tablica) => {
  if (!model.przestrzen) return sciskanie;
  const Ec = model.stal.Es / alfaPrawa(model, warunkiStanu(model, stan).prawo);
  return (p) => sciskanieNarozy(model, p, Ec);
};

function naprezenia(u: Uzytkowanie): Zadanie[] {
  const { model } = u;
  const { beton: { fck, Ecm }, stal: { fyk, Es } } = model;
  const { ekspozycja, ekspozycjaDodatkowa = [] } = model.projekt.srodowisko;
  const { k1, k2, k3 } = K_NAPREZEN;
  const { alfaE } = dlugotrwale(model);
  const wStacji = (pole: PolaStanu, stan: StanUzytkowy, i: number, alfa: number, slad?: Krok[]) => {
    krokUkladu(u, stan, i, pole, slad);
    const zarysowany = pole.zarysowany[i] === 1;
    const r = { model, i, alfaE: alfa, zarysowany, modul: modulPrzy(model, alfa) };

    if (model.przestrzen) {
      if (slad) new KrokiKrzywiznyUkosnej(r, slad).naprezenia(slad);

      return naprezeniaUkosne(model, sekcjaW(model, i), obciazenieStacji(pole.sily, i), alfa, zarysowany);
    }

    if (slad) krokiNaprezen(r, wymagane(pole.sily.M[i], 'moment'), slad);

    return naprezeniaUzytkowe(model, sekcjaW(model, i), wymagane(pole.sily.M[i], 'moment'), alfa, zarysowany);
  };

  const betonChar: Zadanie = {
    id: 'sgu-beton-charakterystyczna',
    wykonaj(slad) {
      const dane = { id: this.id, nazwa: 'Ściskanie betonu', grupa, punkt: '7.2(2), NA.2.6', warunek: 'max' as const, jednostka: 'MPa' };
      if (!/^X[DS]/.test(ekspozycja) && !ekspozycjaDodatkowa.some((k) => k.startsWith('XF'))) {
        return nieDotyczy({ ...dane, opis: `Warunek chroni przed rysami wzdłuż prętów w klasach XD, XF i XS. Klasa ${ekspozycja} go nie wymaga.` });
      }
      const { i, pole } = najgorszaStacja(u, 'charakterystyczna', sciskanieW(model, 'charakterystyczna'));
      return sprawdzenie({
        ...dane, x: model.x[i]!, wartosc: wStacji(pole, 'charakterystyczna', i, Es / Ecm, slad).sigmaC, granica: k1 * fck,
        opis: {
          dobrze: 'Beton nie popęka wzdłuż prętów od zbyt dużego ściskania.',
          zle: 'Beton może popękać wzdłuż prętów i wpuścić chlorki do stali. Zwiększ wysokość przekroju albo klasę betonu.',
        },
      });
    },
  };
  const betonQuasi: Zadanie = {
    id: 'sgu-beton-quasi-stala',
    wykonaj(slad) {
      const { i, pole } = najgorszaStacja(u, 'quasiStala', sciskanieW(model, 'quasiStala'));
      const { sigmaC } = wStacji(pole, 'quasiStala', i, Es / Ecm, slad);
      const wynik = sprawdzenie({
        id: this.id, nazwa: 'Ściskanie betonu a pełzanie', grupa, punkt: '7.2(3), 3.1.4(4)', warunek: 'max', jednostka: 'MPa',
        x: model.x[i]!, wartosc: sigmaC, granica: k2 * fck,
        opis: {
          dobrze: 'Beton pełza proporcjonalnie do obciążenia, więc ugięcie jest policzone poprawnie.',
          zle: 'Beton jest tak ściśnięty, że pełza szybciej, niż zakłada obliczenie, więc ugięcie będzie większe od podanego. Zwiększ wysokość przekroju albo klasę betonu.',
        },
      });
      if (wynik.status !== 'przekroczone' || !model.pelzanieNieliniowe) return wynik;
      // Norma niczego tu nie zabrania. Każe tylko policzyć pełzanie inaczej, a ugięcie już to robi.
      const kSigma = sigmaC / fck;
      slad?.push(krokPelzaniaMocnego(krokiReologii(model, []).phi, Liczba.zRachunku('Ściskanie betonu względem jego wytrzymałości', kSigma, '', slad.flatMap((k) => (k.symbol === String.raw`\sigma_c` ? [Liczba.zKroku(k)] : [])))));
      return {
        ...wynik, status: 'nieDotyczy',
        opis: `Tylko informacja: beton jest ściśnięty do ${procentWytrzymalosci(kSigma)} wytrzymałości, więc pełza ${pl(mnoznikPelzania(kSigma), 2)} raza mocniej niż zwykle. Ugięcie już to uwzględnia.`,
      };
    },
  };
  const stal: Zadanie = {
    id: 'sgu-stal',
    wykonaj(slad) {
      const { i, pole } = najgorszaStacja(u, 'charakterystyczna', (p) =>
        Float64Array.from(p.sily.M, (_, j) => p.sigmaPretow.reduce((m, t) => (t[j]! > m ? t[j]! : m), 0)));
      return sprawdzenie({
        id: this.id, nazwa: 'Naprężenie w prętach', grupa, punkt: '7.2(5)', warunek: 'max', jednostka: 'MPa',
        x: model.x[i]!, wartosc: wStacji(pole, 'charakterystyczna', i, alfaE, slad).sigmaS, granica: k3 * fyk,
        opis: {
          dobrze: 'Pręty pracują sprężyście, więc rysy zamkną się po odciążeniu. Wartość uwzględnia pełzanie betonu.',
          zle: 'Pręty mogą się trwale wydłużyć i zostawić szerokie rysy. Dodaj pręty rozciągane albo zwiększ wysokość przekroju.',
        },
      });
    },
  };
  return [betonChar, betonQuasi, stal];
}

/** „63%”, a w przeciążonej belce „ponad 100%”. */
const procentWytrzymalosci = (kSigma: number): string => (kSigma > 1 ? 'ponad 100%' : `${pl(kSigma * 100)}%`);

/** Powyżej tej części f_ck beton może się z czasem zmiażdżyć pod samym stałym obciążeniem, research/12, 4.1. */
const GRANICA_TRWALA = 0.75;

function uwagiPelzania(u: Uzytkowanie): Uwaga[] {
  const { model } = u;
  if (!model.pelzanieNieliniowe) return [];
  const { i, pole } = najgorszaStacja(u, 'quasiStala', sciskanieW(model, 'quasiStala'));
  const alfaE = model.stal.Es / model.beton.Ecm;
  const kSigma = (model.przestrzen
    ? naprezeniaUkosne(model, sekcjaW(model, i), obciazenieStacji(pole.sily, i), alfaE, pole.zarysowany[i] === 1)
    : naprezeniaUzytkowe(model, sekcjaW(model, i), pole.sily.M[i]!, alfaE, pole.zarysowany[i] === 1)).sigmaC / model.beton.fck;
  if (kSigma <= K_NAPREZEN.k2) return [];
  const { phi } = dlugotrwale(model);
  const wstep = `W x = ${pl(model.x[i]!, 2)} m stałe obciążenie ściska beton do ${procentWytrzymalosci(kSigma)} jego wytrzymałości.`;
  return [kSigma > GRANICA_TRWALA
    ? { poziom: 'ostrzezenie', pole: 'przekroj', tresc: `${wstep} Powyżej 75% beton może się z czasem zmiażdżyć. Zwiększ przekrój albo klasę betonu.` }
    : { poziom: 'informacja', pole: 'przekroj', tresc: `${wstep} Beton pełza wtedy mocniej: współczynnik pełzania rośnie z ${pl(phi, 1)} do ${pl(phi * mnoznikPelzania(kSigma), 1)}. Ugięcie już to uwzględnia.` }];
}

function uwagiStrzalki({ projekt: { belka } }: Model, przesla: readonly UgieciePrzesla[]): Uwaga[] {
  const strzalka = belka.strzalkaOdwrotna ?? DOMYSLNE.strzalkaOdwrotna;
  const max = Math.min(...przesla.map((p) => (p.L * 1000) / 250));
  return strzalka <= max ? [] : [{
    poziom: 'ostrzezenie', pole: 'belka.strzalkaOdwrotna',
    tresc: `Strzałka odwrotna ${pl(strzalka)} mm jest za duża: norma pozwala wygiąć szalunek najwyżej o L/250, czyli ${pl(Math.floor(max))} mm.`,
  }];
}

/** Co zrobić z rozciąganą półką, której pręty nie obejmują. */
const radaPolki = (strona: Strona, { szerokosc, zasieg, coIle }: LukaWPolce): string =>
  `Pręty pilnują ${pl(zasieg)} mm z ${pl(szerokosc)} mm szerokości, która współpracuje. Dołóż w półce pręty ${strona === 'dol' ? 'dolne' : 'górne'} najwyżej co ${pl(Math.floor(coIle / 10) * 10)} mm albo przenieś tam część tych ze środnika (9.2.1.2(2)).`;

/**
 * Nad podporą pośrednią norma każe rozłożyć pręty na szerokości współpracującej półki, 9.2.1.2(2), także wtedy, gdy sama rysa jest jeszcze
 * dość wąska. Gdy jest za szeroka, mówi o tym już warunek na rysę.
 */
function uwagiPretowWPolce({ model, momenty: { charakterystyczna: { min } } }: Uzytkowanie): Uwaga[] {
  const { x, projekt: { belka } } = model;
  const skala = min.reduce((m, v) => Math.max(m, -v), 0);
  const osie = belka.podpory.map((p) => p.x);
  const skrajne = [Math.min(...osie), Math.max(...osie)];
  for (const p of belka.podpory) {
    const i = x.findIndex((v) => v >= p.x - 1e-6);
    const posrednia = oparta(p) && !skrajne.includes(p.x);
    if (!posrednia || i < 0 || -min[i]! <= 1e-6 * skala) continue;
    const luka = lukaWPolce(geometriaRys(model, sekcjaW(model, i), 'gora'));
    if (!luka) continue;
    return [{
      poziom: 'informacja', pole: 'zbrojenie.prety',
      tresc: `Nad podporą ${p.id} rozciągana jest półka. ${radaPolki('gora', luka)} Pręty płyty też się liczą, ale program ich nie zna.`,
    }];
  }
  return [];
}

/** Stacja z najszerszą rysą i układ, od którego powstaje. */
export const miejsceRysy = (u: Uzytkowanie): { i: number; pole: PolaStanu } => najgorszaStacja(u, 'quasiStala', (p) => p.rysa);

function rysa(u: Uzytkowanie): Zadanie {
  const { model } = u;
  return {
    id: 'sgu-rysa',
    wykonaj(slad) {
      const { wMax } = model.projekt.parametry;
      const { ekspozycja } = model.projekt.srodowisko;
      const dane = { id: this.id, nazwa: 'Szerokość rysy', grupa, punkt: '7.3.4 (7.8), tabl. 7.1N', warunek: 'max' as const, jednostka: 'mm' };
      const { i, pole: quasi } = miejsceRysy(u);
      if (quasi.rysa[i] === 0) {
        return sprawdzenie({
          ...dane, x: null, wartosc: 0, granica: wMax,
          opis: {
            dobrze: u.skrajne.quasiStala.some((p) => p.zarysowany.includes(1))
              ? 'Belka pęka tylko na krótko, pod największym obciążeniem. Pod stałym rysy się zamykają.' : 'Belka nie pęka, bo moment jest mniejszy od rysującego.',
            zle: '',
          },
        });
      }
      const { prawo, kt } = warunkiStanu(model, 'quasiStala');
      const tablicowa = W_MAX_PL[ekspozycja];
      const skad = wMax === tablicowa ? '' : ` Dla klasy ${ekspozycja} norma dopuszcza ${pl(tablicowa, 1)} mm.`;
      if (model.przestrzen) {
        krokUkladu(u, 'quasiStala', i, quasi, slad);
        const { stan, przekroj } = naprezeniaUkosne(model, sekcjaW(model, i), obciazenieStacji(quasi.sily, i), alfaPrawa(model, prawo), true);
        if (slad) new KrokiKrzywiznyUkosnej({ model, i, alfaE: alfaPrawa(model, prawo), zarysowany: true, modul: krokiReologii(model, []).EcEff }, slad).naprezenia(slad);
        const g = geometriaScian(model, sekcjaW(model, i));
        const { najgorsza } = rysyScian(model, g, przekroj, stan, kt);
        const wPolce = rysyScian(model, g, przekroj, stan, kt, najgorsza).bezPretow;
        const szerokosc = rysyScian(model, g, przekroj, stan, kt, najgorsza, slad).w[najgorsza];
        const boczna = najgorsza === 'przod' || najgorsza === 'tyl';
        return sprawdzenie({
          ...dane, x: model.x[i]!, wartosc: szerokosc, granica: wMax,
          opis: {
            dobrze: `Rysy są na tyle wąskie, że stal jest chroniona. Najszersza jest ${NAZWA_SCIANY[najgorsza]}.${skad}`,
            zle: wPolce && !boczna ? `Rysy w półce, dalej od prętów, są za szerokie. ${radaPolki(najgorsza, wPolce)}${skad}` : `Rysy ${NAZWA_SCIANY[najgorsza]} są za szerokie. ${boczna ? 'Dodaj pręty na bokach belki, bo same naroża nie ściągają rys w połowie jej wysokości.' : 'Daj więcej cieńszych prętów o tym samym polu albo zwiększ zbrojenie.'}${skad}`,
          },
        });
      }
      const M = quasi.sily.M[i]!;
      const strona: Strona = M < 0 ? 'gora' : 'dol';
      const o = odpowiedz(model, sekcjaW(model, i), strona, prawo);
      krokUkladu(u, 'quasiStala', i, quasi, slad);
      if (slad) krokiNaprezen({ model, i, alfaE: o.alfaE, zarysowany: true, modul: krokiReologii(model, []).EcEff }, M, slad);
      const punkt = o.wRysie(Math.abs(M) * 1e6);
      const { w, bezPretow } = szerokoscRysy(geometriaRys(model, sekcjaW(model, i), strona), punkt.eps0 / punkt.kappa, (y) => odksztalcenie(punkt, y), kt, slad);
      return sprawdzenie({
        ...dane, x: model.x[i]!, wartosc: w, granica: wMax,
        opis: {
          dobrze: `Rysy są na tyle wąskie, że stal jest chroniona.${skad}`,
          zle: bezPretow ? `Rysy w półce, dalej od prętów, są za szerokie. ${radaPolki(strona, bezPretow)}${skad}`
            : `Rysy są za szerokie. Daj więcej cieńszych prętów o tym samym polu albo zwiększ zbrojenie.${skad}`,
        },
      });
    },
  };
}

function zbrojenieNaRysy(u: Uzytkowanie): Zadanie[] {
  const { model, momenty: { charakterystyczna: { min, max } } } = u;
  const strony: { strona: Strona; M: Tablica; gdzie: string }[] = [
    { strona: 'dol', M: max, gdzie: 'dołem' }, { strona: 'gora', M: min.map((v) => -v), gdzie: 'górą' },
  ];
  const Mmax = Math.max(...max.map(Math.abs), ...min.map(Math.abs));
  return strony.flatMap(({ strona, M, gdzie }): Zadanie[] => {
    const naj = indeksNajwiekszego(M);
    // Moment na poziomie zaokrągleń nie robi z tej strony strefy rozciąganej.
    if (M[naj]! <= 1e-6 * Mmax) return [];
    const lico = strona === 'gora' ? stacjaLica(u, 'charakterystyczna', naj) : naj;
    const i = model.sekcjaStacji[lico] === model.sekcjaStacji[naj] ? lico : naj;
    return [{
      id: `sgu-as-min-${strona}`,
      wykonaj(slad) {
        const { AsMin, As } = zbrojenieMinimalne(model, sekcjaW(model, i), strona, slad);
        return sprawdzenie({
          id: this.id, nazwa: `Zbrojenie na rysy ${gdzie}`, grupa, punkt: '7.3.2 (7.1)', warunek: 'min', jednostka: 'mm²',
          x: model.x[i]!, wartosc: As, granica: AsMin,
          opis: {
            dobrze: 'Pręty przejmą siłę z pękającego betonu, więc zamiast jednej szerokiej rysy powstanie wiele wąskich.',
            zle: `Prętów jest za mało, żeby przejąć siłę z pękającego betonu. Dodaj ${gdzie} co najmniej ${wGore(AsMin - As)} mm² stali.`,
          },
        });
      },
    }];
  });
}

const nazwaPrzesla = ({ odcinek, numer }: UgieciePrzesla): string => nazwaCzesci(odcinek, numer);

function ugiecie({ model, przypadki }: Uzytkowanie, p: UgieciePrzesla & { uklad: UkladUgiecia }): Zadanie {
  const { pola: quasi, mnozniki } = p.uklad;
  return {
    id: `sgu-ugiecie-${p.numer}`,
    wykonaj(slad) {
      const w = Math.abs(p.w);
      if (slad) {
        const i = stacjaNajwiekszegoMomentu(quasi.sily.M, p);
        const uklad = { model, przypadki, stan: 'quasiStala', mnozniki, i } as const;
        krokiUkladu(uklad, slad);
        krokMomentuPoRysach(uklad, wymagane(quasi.sily.M[i], 'moment'), slad);
        krokiSztywnosci({ model, przypadki, przeslo: p, i, slad });
      }
      return sprawdzenie({
        id: this.id, nazwa: `Ugięcie, ${nazwaPrzesla(p)}`, grupa, punkt: '7.4.3, 7.4.1(4)', warunek: 'max', jednostka: 'mm',
        x: model.x[p.stacja]!, wartosc: w, granica: p.granica,
        opis: {
          dobrze: `Belka wygnie się ${p.w < 0 ? 'w górę ' : ''}o ${pl(w, 1)} mm, licząc po latach razem z pełzaniem i skurczem.${wKierunkach(p)}`,
          zle: `Belka wygnie się za mocno. ${p.skladowe && Math.abs(p.skladowe.bok) > Math.abs(p.skladowe.pion) ? 'Ucieka głównie w bok, więc najwięcej da szerszy przekrój albo podparcie z boku.' : 'Najwięcej daje większa wysokość przekroju, potem więcej prętów rozciąganych.'}${wKierunkach(p)}`,
        },
      });
    },
  };
}

const wKierunkach = ({ skladowe }: UgieciePrzesla): string =>
  (skladowe ? ` Z tego ${pl(Math.abs(skladowe.pion), 1)} mm w pionie i ${pl(Math.abs(skladowe.bok), 1)} mm w bok.` : '');

interface SztywnoscPrzesla {
  readonly model: Model;
  readonly przypadki: readonly Przypadek[];
  readonly przeslo: UgieciePrzesla & { uklad: UkladUgiecia };
  readonly i: number;
  readonly slad: Krok[];
}

function krokiSztywnosci({ model, przypadki, przeslo: p, i, slad }: SztywnoscPrzesla): void {
  const { pola, Mrys: historia, rysowanie } = p.uklad;
  const reologia = krokiReologii(model, slad);
  const { alfaE, epsCs, phi } = dlugotrwale(model);
  const { beta } = warunkiStanu(model, 'quasiStala');
  const M = slad.findLast((k) => k.symbol === 'M' || k.symbol === String.raw`M_{rys}`);
  const krzywizny = !M ? [] : model.przestrzen ? wDwochPlaszczyznach() : wPionie(Liczba.zKroku(M));
  const ponownie = (m: Model, nowe: readonly Przypadek[]) => najgorszeUgiecia(przygotujUzytkowanie(m, nowe)).przesla.find((q) => q.numer === p.numer);

  krokiUgiecia({ model, przypadki, przeslo: p, alfaE: Liczba.zRachunku('Ile razy stal jest sztywniejsza od betonu', alfaE, '', [reologia.EcEff]), epsCs: reologia.epsCs, krzywizny, ponownie }, slad);

  function wPionie(moment: Liczba): readonly Liczba[] {
    if (moment.wartosc === 0) return [];
    const dawne_kNm = historia.map((t) => wymagane(t[i], 'dawny moment'));
    const sekcja = sekcjaW(model, i);
    const o = odpowiedz(model, sekcja, moment.wartosc < 0 ? 'gora' : 'dol', { rodzaj: 'liniowe', alfaE });
    const { zarysowany } = historiaRys(o, Math.abs(moment.wartosc) * 1e6, dawne_kNm, (s) => odpowiedz(model, sekcja, s, { rodzaj: 'liniowe', alfaE }).Mcr);
    const mocny = pelzanieMocnoSciskanego(model, { sekcja, M_kNm: moment.wartosc, zarysowany, phi });
    const nieliniowe = model.pelzanieNieliniowe && mocny.kSigma > K_NAPREZEN.k2;

    return [krokiKrzywizny({ model, przypadki, i, M: moment, dawne_kNm, alfaE, epsCs, beta, nieliniowe, reologia }, slad)];
  }

  function wDwochPlaszczyznach(): readonly Liczba[] {
    const dawne = rysowanie?.[i] ?? 0;
    const zHistorii = (m: Model, nowe: readonly Przypadek[]): number => najgorszeUgiecia(przygotujUzytkowanie(m, nowe)).przesla.find((q) => q.numer === p.numer)?.uklad.rysowanie?.[i] ?? Number.NaN;
    const kroki = new KrokiKrzywiznyUkosnej({
      model, i, alfaE, zarysowany: pola.zarysowany[i] === 1, modul: reologia.EcEff,
      poLatach: { epsCs: reologia.epsCs, beta, phi: reologia.phi, dawne, historia: liczbaZCalejBelki({ model, przypadki }, { nazwa: 'Największe zarysowanie w historii', jednostka: '', wartosc: dawne }, zHistorii) },
    }, slad);
    kroki.naprezenia(slad);

    return kroki.srednia(slad, pola.bok !== null && pola.bok !== undefined);
  }
}

/** Ścianka stoi na belce już wygiętej od własnego ciężaru, więc szkodzi jej tylko to, o ile belka wygnie się później. */
function przyrost({ model, przypadki }: Uzytkowanie, { przeslo, uklad, stacja, koncowe, poczatkowe, granica, podane, wBok }: Przyrost): Zadanie {
  return {
    id: `sgu-przyrost-${przeslo.numer}`,
    wykonaj(slad) {
      const w = przyrostUgiecia({ koncowe, poczatkowe, ...(wBok !== undefined && { wBok }) });
      if (slad) krokiUkladu({ model, przypadki, stan: 'quasiStala', mnozniki: uklad.mnozniki, i: stacja }, slad);
      if (slad) {
        const ponownie = (m: Model, nowe: readonly Przypadek[]) => najgorszeUgiecia(przygotujUzytkowanie(m, nowe)).przyrosty.find((q) => q.przeslo.numer === przeslo.numer);
        krokiPrzyrostu({ model, przypadki }, { koncowe, poczatkowe, razem: w, ...(wBok !== undefined && { wBok }) }, ponownie, slad);
      }
      const wynik = sprawdzenie({
        id: this.id, nazwa: `Przyrost ugięcia, ${nazwaPrzesla(przeslo)}`, grupa, punkt: '7.4.1(5)', warunek: 'max', jednostka: 'mm',
        x: model.x[stacja]!, wartosc: w, granica,
        opis: podane ? {
          dobrze: `Po wykonaniu ścianek belka wygnie się jeszcze o ${pl(w, 1)} mm, więc nie popękają.`,
          zle: `Po wykonaniu ścianek belka wygnie się jeszcze o ${pl(w, 1)} mm i mogą popękać. Zwiększ wysokość przekroju albo oddziel ścianki od belki. Jeśli nic kruchego na niej nie stoi, wyłącz ten warunek w danych belki.`,
        } : {
          dobrze: `Jeśli staną na niej ścianki, nie popękają: belka wygnie się po ich wykonaniu jeszcze o ${pl(w, 1)} mm.`,
          zle: `Jeśli staną na niej ścianki, mogą popękać: belka wygnie się po ich wykonaniu jeszcze o ${pl(w, 1)} mm, a norma dopuszcza ${pl(granica, 1)} mm. Podaj w danych belki, czy będą.`,
        },
      });
      // O ściankach, których nikt nie zapowiedział, program może tylko zapytać.
      return podane ? wynik : { ...wynik, przyjete: 'belka.przyrostGraniczny', status: wynik.status === 'przekroczone' ? 'nieDotyczy' : wynik.status };
    },
  };
}

function smukloscPrzesla({ model, przypadki, momenty: { charakterystyczna: { max, min } } }: Uzytkowanie, p: UgieciePrzesla): Zadanie {
  const obwiednia = max.map((v, i) => (p.odcinek.rodzaj !== 'przeslo' && -min[i]! > v ? min[i]! : v));
  return {
    id: `sgu-smuklosc-${p.numer}`,
    wykonaj(slad) {
      const i = stacjaNajwiekszegoMomentu(obwiednia, p);
      const M = obwiednia[i]!;
      const { sigmaS } = naprezeniaUzytkowe(model, sekcjaW(model, i), M, dlugotrwale(model).alfaE, true);
      const s = smuklosc(model, p, i, M, sigmaS, slad, przypadki[0]?.ciagleKonce);
      const dane = { id: this.id, nazwa: `Smukłość L/d, ${nazwaPrzesla(p)}`, grupa, punkt: '7.4.2 (7.16)', warunek: 'max' as const, jednostka: '', rosnieZObciazeniem: true };
      if (!s) return nieDotyczy({ ...dane, opis: 'Metody nie da się użyć, bo po stronie rozciąganej nie ma prętów albo belka nie jest zginana.' });
      const { LdoD: wartosc, graniczna: granica } = s;
      return {
        ...dane, wartosc, granica, wytezenie: wartosc / granica, x: model.x[i]!, status: 'nieDotyczy',
        opis: `Tylko informacja, bo ugięcie jest policzone dokładnie. ${wartosc <= granica
          ? 'Metoda uproszczona też by je przyjęła.' : 'Sama metoda uproszczona kazałaby policzyć ugięcie, co program zrobił.'}`,
      };
    },
  };
}

/** W przęśle miarodajny jest moment, który wygina je w dół, a na wsporniku największy z obu znaków. */
function stacjaNajwiekszegoMomentu(M: Tablica, { odcinek: { od, do: do_, rodzaj } }: UgieciePrzesla): number {
  const waga = (i: number) => (rodzaj === 'przeslo' ? M[i]! : Math.abs(M[i]!));
  let k = od;
  for (let i = od; i <= do_; i++) if (waga(i) > waga(k)) k = i;
  return k;
}
