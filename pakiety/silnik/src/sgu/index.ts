/**
 * Sprawdzenia stanów granicznych użytkowalności wg rozdziału 7 PN-EN 1992-1-1 z polskim załącznikiem krajowym.
 * Każde bierze najgorszy układ obciążeń dla swojego miejsca (`uklady.ts`), a ślad mówi, który to układ.
 */
import { DOMYSLNE } from '../domyslne.ts';
import { Liczba, podstaw, wpisz } from '../liczba.ts';
import type { Model, Sekcja } from '../model.ts';
import { wymagane } from '../wymagane.ts';
import { oparta } from '../podpory.ts';
import { indeksNajwiekszego, nieDotyczy, pl, sprawdzenie, tex, wGore, type Strona } from '../sgn/wspolne.ts';
import type { Przypadek } from '../statyka/belka.ts';
import { najgorszyUkladStanu } from '../statyka/kombinacje.ts';
import { opiszMomentPodporowy } from '../statyka/moment-podporowy.ts';
import { nazwaCzesci, opisUkladu } from '../statyka/opis-ukladu.ts';
import type { Krok, PolaStanu, Sprawdzenie, Tablica, Uwaga } from '../wyniki.ts';
import { opiszZastepczyUzytkowy } from '../tarcza/zastepcze.ts';
import { sprawdzBoki } from './boki.ts';
import { krzywiznaSrednia, zeta } from './krzywizna.ts';
import { K_NAPREZEN, naprezeniaUzytkowe } from './naprezenia.ts';
import { alfaPrawa, odpowiedz } from './odpowiedz.ts';
import { historiaRys, warunkiStanu, type Warunki } from './pola.ts';
import { pelzajacyUkosnie, przekrojUzytkowy } from './przekroj-ukosny.ts';
import { dlugotrwale, mnoznikPelzania } from './reologia.ts';
import { odksztalcenie } from './rownowaga.ts';
import { geometriaRys, lukaWPolce, szerokoscRysy, W_MAX_PL, zbrojenieMinimalne, type LukaWPolce } from './rysy.ts';
import { geometriaScian, rysyScian } from './rysy-ukosne.ts';
import { sciankiNaBelce } from './scianki.ts';
import { NAZWA_SCIANY, naprezeniaUkosne, obciazenieStacji, sciskanieNarozy } from './sprawdzenia-ukosne.ts';
import { odCieciwy, odcinekWBok, smuklosc, ugieciaPrzesel, type UgieciePrzesla } from './ugiecia.ts';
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
    zapiszUklad(model, przypadki, ukladStacji(stan, pole, i), i, stan, slad);
    return;
  }
  const M = pole.sily.M[i]!;
  const znak = M < 0 ? -1 : 1;
  const j = znak < 0 ? stacjaLica(u, stan, i) : i;
  const podporowy = znak < 0 && momenty[stan].nadPodporami?.podpory.find((p) => x[j]! >= p.od - 1e-9 && x[j]! <= p.do + 1e-9 && Math.abs(p.przyjety + M) <= 1e-9 * p.przyjety);
  if (podporowy) opiszMomentPodporowy(podporowy, slad);
  const { mnozniki } = najgorszyUkladStanu(model, przypadki, stan, przypadki.map((p) => znak * p.sily.M[j]!));
  zapiszUklad(model, przypadki, mnozniki, j, stan, slad);

  const pelny = slad.at(-1);

  if (pelny && opiszZastepczyUzytkowy(model, { i, M, pelny }, slad)) return;

  if (slad.at(-1)!.wynik >= M + 1e-9 * Math.abs(M)) {
    slad.push({
      symbol: 'M', punkt: '5.3.2.2(3)', jednostka: 'kNm', wynik: M, opis: 'Do rys i naprężeń bierze się ten sam moment co do nośności, tylko z tą kombinacją. Tu decyduje 65% pełnego utwierdzenia.',
      wzor: String.raw`M = -M_{\text{podp}}`, podstawienie: tex(M, 2),
    });
  }
}

function zapiszUklad(model: Model, przypadki: readonly Przypadek[], mnozniki: ArrayLike<number>, i: number, stan: StanUzytkowy, slad: Krok[]): void {
  const skladniki = przypadki.map((p, k) => ({ c: mnozniki[k]!, M: p.sily.M[i]! })).filter(({ c, M }) => Math.abs(c * M) > 1e-9);
  const char = stan === 'charakterystyczna';
  slad.push({
    symbol: 'M', punkt: char ? 'EN 1990, 6.5.3 (6.14b)' : 'EN 1990, 6.5.3 (6.16b)', jednostka: 'kNm', wynik: skladniki.reduce((s, { c, M }) => s + c * M, 0),
    opis: `Moment w x = ${pl(model.x[i]!, 2)} m w układzie, który decyduje. ${opisUkladu(model, przypadki, mnozniki)}`,
    wzor: char ? String.raw`M = \sum M_G + M_{Q,1} + \sum \psi_0 \cdot M_{Q,i}` : String.raw`M = \sum M_G + \sum \psi_2 \cdot M_{Q,i}`,
    podstawienie: skladniki.map(({ c, M }) => String.raw`${tex(c, 2)} \cdot (${tex(M, 2)})`).join(' + ') || '0',
  });
  const dalsze = [
    ...(model.przestrzen?.bok ? [{ symbol: 'M_z', jednostka: 'kNm', opis: 'Moment w bok w tym samym układzie i miejscu.', wartosc: (p: Przypadek) => p.sily.bok!.M[i]! }] : []),
    ...(model.przestrzen?.N ? [{ symbol: 'N', jednostka: 'kN', opis: 'Siła podłużna w tym samym układzie i miejscu, dodatnia rozciąga.', wartosc: (p: Przypadek) => p.sily.N![i]! }] : []),
  ];
  for (const { wartosc, ...opis } of dalsze) {
    const czesci = przypadki.map((p, k) => ({ c: mnozniki[k]!, v: wartosc(p) })).filter(({ c, v }) => Math.abs(c * v) > 1e-9);
    slad.push({
      ...opis, punkt: 'EN 1990, 6.5.3', wynik: czesci.reduce((s, { c, v }) => s + c * v, 0),
      wzor: String.raw`${opis.symbol} = \sum \psi \cdot ${opis.symbol.replace('_z', '')}_{k}`, podstawienie: czesci.map(({ c, v }) => String.raw`${tex(c, 2)} \cdot (${tex(v, 2)})`).join(' + ') || '0',
    });
  }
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
  const przesla = policzone[0]!.przesla.map((_, k) =>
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
    if (model.przestrzen) return naprezeniaUkosne(model, sekcjaW(model, i), obciazenieStacji(pole.sily, i), alfa, pole.zarysowany[i] === 1, slad);
    return naprezeniaUzytkowe(model, sekcjaW(model, i), pole.sily.M[i]!, alfa, pole.zarysowany[i] === 1, slad);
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
      const { phi } = dlugotrwale(model);
      const kSigma = sigmaC / fck;
      slad?.push(krokPelzania(phi, kSigma));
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

const krokPelzania = (phi: number, kSigma: number): Krok => ({
  symbol: String.raw`\varphi_{nl}`, punkt: '3.1.4(4) (3.7)', jednostka: '', wynik: phi * mnoznikPelzania(kSigma),
  opis: `Współczynnik pełzania mocno ściśniętego betonu. Powyżej 0,45 wytrzymałości z dnia obciążenia, tu ${pl(kSigma, 2)}, odkształcenie rośnie szybciej niż naprężenie.`,
  wzor: String.raw`\varphi_{nl} = \varphi(\infty,t_0) \cdot e^{1{,}5 \cdot (k_\sigma - 0{,}45)},\quad k_\sigma = \frac{\sigma_c}{f_{ck}(t_0)}`,
  podstawienie: String.raw`${tex(phi, 3)} \cdot ${tex(Math.E, 4)}^{1{,}5 \cdot (${tex(Math.min(kSigma, 1), 4)} - 0{,}45)}`,
});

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
        const { stan, przekroj } = naprezeniaUkosne(model, sekcjaW(model, i), obciazenieStacji(quasi.sily, i), alfaPrawa(model, prawo), true, slad);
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
      if (slad) naprezeniaUzytkowe(model, sekcjaW(model, i), M, o.alfaE, true, slad);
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
  const { pola: quasi, mnozniki, Mrys: historia } = p.uklad;
  return {
    id: `sgu-ugiecie-${p.numer}`,
    wykonaj(slad) {
      const w = Math.abs(p.w);
      if (slad) {
        const i = stacjaNajwiekszegoMomentu(quasi.sily.M, p);
        zapiszUklad(model, przypadki, mnozniki, i, 'quasiStala', slad);
        opiszMomentPoRysach(przypadki, wymagane(quasi.sily.M[i], 'moment'), slad);
        const { alfaE, epsCs, phi } = dlugotrwale(model, slad);
        const { prawo, beta } = warunkiStanu(model, 'quasiStala');
        const wspolne = { prawo, beta, epsCs, phi };
        if (model.przestrzen) krokiKrzywizny(model, sekcjaW(model, i), quasi, i, p.uklad.rysowanie?.[i] ?? 0, wspolne, slad);
        else krokiKrzywiznyWPionie(model, sekcjaW(model, i), quasi.sily.M[i]!, historia.map((t) => t[i]!), wspolne, slad);
        const n = model.projekt.parametry.ugiecieGraniczne;
        const strzalka = model.projekt.belka.strzalkaOdwrotna ?? DOMYSLNE.strzalkaOdwrotna;
        slad.push(p.skladowe ? {
          symbol: 'f', punkt: '7.4.3(7), przyjęcie własne', jednostka: 'mm', wynik: w,
          opis: `Ugięcie wypadkowe: ${pl(p.skladowe.pion, 1)} mm w pionie i ${pl(p.skladowe.bok, 1)} mm w bok. Każde to podwójna całka z krzywizny w swoim kierunku. Norma nie odróżnia kierunków, więc z granicą porównujemy całość.`,
          wzor: String.raw`f = \sqrt{f_{pion}^2 + f_{bok}^2}`, podstawienie: String.raw`\sqrt{(${tex(p.skladowe.pion, 2)})^2 + (${tex(p.skladowe.bok, 2)})^2}`,
        } : {
          symbol: 'f', punkt: '7.4.3(7)', jednostka: 'mm', wynik: w,
          opis: `Ugięcie to podwójna całka z krzywizny po długości belki. Program liczy ją w ${model.x.length} miejscach i mierzy od linii łączącej podpory.${strzalka > 0 ? ` Strzałka odwrotna szalunku ${pl(strzalka)} mm jest już odjęta.` : ''}`,
          wzor: String.raw`f = \iint \kappa(x)\,dx^2`, podstawienie: String.raw`\alpha_e = ${tex(alfaE, 2)},\ \varepsilon_{cs} = ${tex(epsCs * 1000, 3)}\ ‰`,
        }, {
          symbol: 'f_{lim}', punkt: '7.4.1(4)', jednostka: 'mm', wynik: p.granica,
          opis: p.odcinek.rodzaj === 'przeslo' ? 'Ugięcie dopuszczalne.' : p.odcinek.prowadzony ? 'Ugięcie dopuszczalne. Belkę do łyżwy porównujemy z podwójną długością, bo to połowa symetrycznego przęsła.' : 'Ugięcie dopuszczalne. Wspornik porównujemy z podwójną długością, bo wygina się jak połowa przęsła.',
          wzor: String.raw`f_{lim} = \frac{L}{${tex(n, 0)}}`, podstawienie: String.raw`\frac{${tex(p.L * 1000, 0)}}{${tex(n, 0)}}`,
        });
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

function opiszMomentPoRysach(przypadki: readonly Przypadek[], poRysach: number, slad: Krok[]): void {
  const sprezysty = slad.find((k) => k.symbol === 'M');

  if (!sprezysty || !przypadki.some((p) => p.poRysach)) return;

  const M = Liczba.zKroku(sprezysty);
  const zmiana = Liczba.zRachunku('Zmiana momentu po zarysowaniu ramy', poRysach - sprezysty.wynik, 'kNm', [M]);

  slad.push({
    symbol: String.raw`M_{rys}`, punkt: '5.4(3)', jednostka: 'kNm', wynik: poRysach,
    opis: 'Zarysowany pręt jest bardziej podatny, więc część momentu przechodzi tam, gdzie rama pękła mniej. Program bierze sztywność każdego rygla i słupa po zarysowaniu, z pełzaniem i skurczem, i szuka momentów, przy których węzły znów do siebie pasują.',
    wzor: String.raw`M_{rys} = M + \Delta M`, ...podstaw`${wpisz(M, 2)} + (${wpisz(zmiana, 2)})`,
  });
}

const wKierunkach = ({ skladowe }: UgieciePrzesla): string =>
  (skladowe ? ` Z tego ${pl(Math.abs(skladowe.pion), 1)} mm w pionie i ${pl(Math.abs(skladowe.bok), 1)} mm w bok.` : '');

/** Skąd bierze się krzywizna w najbardziej wygiętym miejscu. @param dawne momenty, które zarysowały to miejsce wcześniej, kNm */
function krokiKrzywiznyWPionie(
  model: Model, sekcja: Sekcja, M: number, dawne: readonly number[], { prawo, beta, epsCs, phi }: Omit<Warunki, 'kt'> & { phi: number }, slad: Krok[],
): void {
  const przekroj = (strona: Strona) => odpowiedz(model, sekcja, strona, prawo);
  const o = przekroj(M < 0 ? 'gora' : 'dol');
  const moment = Math.abs(M) * 1e6;
  const { Mrys, zarysowany } = historiaRys(o, moment, dawne, (s) => przekroj(s).Mcr);
  const kSigma = naprezeniaUzytkowe(model, sekcja, M, model.stal.Es / model.beton.Ecm, zarysowany).sigmaC / model.beton.fck;
  const nieliniowe = model.pelzanieNieliniowe && kSigma > K_NAPREZEN.k2;
  if (nieliniowe) slad.push(krokPelzania(phi, kSigma));
  const alfaNl = (model.stal.Es * (1 + phi * mnoznikPelzania(kSigma))) / model.beton28.Ecm;
  const doKrzywizny = nieliniowe ? odpowiedz(model, sekcja, o.strona, { rodzaj: 'liniowe', alfaE: alfaNl }) : o;
  if (moment > 0) krzywiznaSrednia(doKrzywizny, doKrzywizny.wRysie(moment), { beta, Mrys, epsCs }, slad);
}

/** To samo w belce zginanej ukośnie. */
function krokiKrzywizny(
  model: Model, sekcja: Sekcja, pola: PolaStanu, i: number, dawne: number, { prawo, beta, epsCs, phi }: Omit<Warunki, 'kt'> & { phi: number }, slad: Krok[],
): void {
  const o = obciazenieStacji(pola.sily, i);
  const { stan } = naprezeniaUkosne(model, sekcja, o, alfaPrawa(model, prawo), pola.zarysowany[i] === 1, slad);
  const q = przekrojUzytkowy(model, sekcja, prawo);
  const s = q.stan(o, dawne, stan);
  const mocne = model.pelzanieNieliniowe ? pelzajacyUkosnie(model, phi)(sekcja, o, s) : null;
  if (mocne) slad.push(krokPelzania(phi, mocne.kSigma));
  const k = (mocne?.przekroj ?? q).krzywizna(o, mocne ? mocne.przekroj.stan(o, s.rysowanie, s, s.zarysowany) : s, { beta, epsCs });
  const z = s.zarysowany ? zeta(s.rysowanie, 1, beta) : 0;
  slad.push({
    symbol: String.raw`\zeta`, punkt: '7.4.3(3) (7.19)', jednostka: '', wynik: z,
    opis: z === 0 ? 'Beton nigdzie nie pękł, więc przekrój pracuje cały.' : 'Ta część krzywizny pochodzi z przekroju zarysowanego, reszta z betonu, który między rysami jest jeszcze cały.',
    wzor: String.raw`\zeta = 1 - \beta \cdot \left(\frac{f_{ctm}}{\sigma_{ct}}\right)^2`, podstawienie: z === 0 ? '0' : String.raw`1 - ${tex(beta)} \cdot \left(\frac{1}{${tex(s.rysowanie, 3)}}\right)^2`,
  }, {
    symbol: String.raw`\kappa_{pion}`, punkt: '7.4.3(3) (7.18)', jednostka: '1/km', wynik: k.pion * 1e6,
    opis: 'Średnia krzywizna w pionie w najbardziej wygiętym miejscu, razem ze skurczem.',
    wzor: String.raw`\kappa = \zeta \cdot \kappa_{II} + (1-\zeta) \cdot \kappa_I`, podstawienie: tex(k.pion * 1e6, 3),
  });
  if (pola.bok) {
    slad.push({
      symbol: String.raw`\kappa_{bok}`, punkt: '7.4.3(3) (7.18)', jednostka: '1/km', wynik: k.bok * 1e6,
      opis: 'Średnia krzywizna w bok w tym samym miejscu. Belka ucieka w słabszą stronę, a nie tam, gdzie pcha ją siła.',
      wzor: String.raw`\kappa = \zeta \cdot \kappa_{II} + (1-\zeta) \cdot \kappa_I`, podstawienie: tex(k.bok * 1e6, 3),
    });
  }
}

/** Ścianka stoi na belce już wygiętej od własnego ciężaru, więc szkodzi jej tylko to, o ile belka wygnie się później. */
function przyrost({ model, przypadki }: Uzytkowanie, { przeslo, uklad, stacja, koncowe, poczatkowe, granica, podane, wBok }: Przyrost): Zadanie {
  return {
    id: `sgu-przyrost-${przeslo.numer}`,
    wykonaj(slad) {
      const w = przyrostUgiecia({ koncowe, poczatkowe, ...(wBok !== undefined && { wBok }) });
      if (slad) zapiszUklad(model, przypadki, uklad.mnozniki, stacja, 'quasiStala', slad);
      slad?.push({
        symbol: String.raw`f_\infty`, punkt: '7.4.3', jednostka: 'mm', wynik: koncowe,
        opis: 'Ugięcie po latach od obciążenia prawie stałego, z pełzaniem i skurczem, w tym układzie i miejscu, w którym belka najbardziej się jeszcze wygnie.',
        wzor: String.raw`f_\infty = \iint \kappa_{\infty}(x)\,dx^2`, podstawienie: tex(koncowe, 3),
      }, {
        symbol: 'f_0', punkt: '7.4.3', jednostka: 'mm', wynik: poczatkowe,
        opis: 'Ugięcie od samych obciążeń stałych zaraz po obciążeniu. Ma je belka, na której dopiero stawia się ścianki. Pełzanie sprzed ich wykonania pomijamy, co jest po bezpiecznej stronie.',
        wzor: String.raw`f_0 = \iint \kappa_{0}(x)\,dx^2`, podstawienie: tex(poczatkowe, 3),
      }, {
        symbol: String.raw`\Delta f`, punkt: '7.4.1(5)', jednostka: 'mm', wynik: w,
        opis: 'O tyle belka wygnie się już po wykonaniu ścianek. Strzałka odwrotna tego nie zmniejsza.',
        wzor: wBok === undefined ? String.raw`\Delta f = |f_\infty - f_0|` : String.raw`\Delta f = \sqrt{(f_\infty - f_0)^2 + \Delta f_{bok}^2}`,
        podstawienie: wBok === undefined ? `${tex(Math.max(koncowe, poczatkowe), 3)} - (${tex(Math.min(koncowe, poczatkowe), 3)})`
          : String.raw`\sqrt{(${tex(koncowe, 3)} - (${tex(poczatkowe, 3)}))^2 + (${tex(wBok, 3)})^2}`,
      });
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
