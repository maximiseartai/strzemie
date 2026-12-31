/**
 * Odporność ogniowa belki wg PN-EN 1992-1-2:2008: na ile minut pożaru wystarcza nośność, co decyduje i gdzie.
 *
 * Norma daje dwie równoprawne drogi, 4.1(1): tablice i obliczenie. Program liczy obie i nigdy ich nie uśrednia.
 * Wymaganie jest spełnione, gdy spełnia je którakolwiek.
 */
import { opiszOslabienie } from '../tarcza/zastepcze.ts';
import { nazwaBetonu } from '../materialy.ts';
import type { Model } from '../model.ts';
import { trzyma, zamocowana } from '../podpory.ts';
import { ilePretow, srednicaStrony } from '../sgn/konstrukcja.ts';
import type { Strona } from '../sgn/index.ts';
import { nieDotyczy, pl, polePretow, sprawdzenie, tex } from '../sgn/wspolne.ts';
import { wgNormy, type SprawdzenieZeZrodlem } from '../normy.ts';
import type { Krok, Obwiednia, Sprawdzenie, Tablica, Uwaga } from '../wyniki.ts';
import { iso834 } from './materialy.ts';
import { CZAS_MAX, KROK_KLATKI, obrysPrzekroju, type PoleTemperatury } from './pole.ts';
import { czyRozciagany, przekrojWOgniu, type Pret, type PrzebiegStali, type PrzekrojWOgniu, type RamieStrzemienia } from './przekroj.ts';
import type { NosnoscGraniczna } from './redystrybucja.ts';
import { nosnoscScinaniaWOgniu, nosnoscSkrecaniaWOgniu, punktStrzemienia } from './scinanie.ts';
import { odczytajTablice, wTablicach, type BelkaWTablicy, type OdczytTablicy } from './tablice.ts';
import type { KlasaR, UstawieniaPozaru } from './ustawienia.ts';
import { belkaWOgniu, glownyPrzegub, policzZginanie, type BelkaNaZimno, type WynikWzdluz, type ZginanieWPozarze } from './wzdluz.ts';
import { odpryskiwanie, uwagiZakresu } from './zakres.ts';
import { nosnoscZginania } from './zginanie.ts';

export { KLASY_R, POZAR_PO_WLACZENIU, zPozar, type KlasaR, type UstawieniaPozaru } from './ustawienia.ts';

export { CZAS_MAX, KROK_KLATKI, LICZBA_KLATEK, klatkaPola, przebiegTemperatury, type PoleTemperatury } from './pole.ts';

export { ZALOZENIA_NA } from './zakres.ts';

export type { BelkaNaZimno } from './wzdluz.ts';

export type { PrzebiegStali, RamieStrzemienia } from './przekroj.ts';

export type { OdczytTablicy, WierszTablicy } from './tablice.ts';

/** `odpryskiwanie` to zginanie po utracie otuliny pręta narożnego. */
export type PostacWPozarze = 'zginanie' | 'scinanie' | 'skrecanie' | 'odpryskiwanie';

/** Jeden wykres: nośność spada, skutek obciążenia stoi w miejscu, a przecięcie to czas. */
export interface NosnoscWCzasie {
  /** Minuty do wyczerpania. `CZAS_MAX` = co najmniej tyle. */
  czas: number;
  /** Miejsce, które decyduje, m. */
  x: number;
  /** kNm albo kN, stały przez cały pożar. W belce ciągłej to moment, który dałoby obciążenie bez pomocy podpór. */
  skutek: number;
  /** W tych samych jednostkach, w każdej klatce. W belce ciągłej z pomocą górnych prętów nad podporami. */
  nosnosc: Tablica;
  jednostka: 'kNm' | 'kN';
  /** Ile razy większe obciążenie z pożaru belka by przeniosła, w każdej klatce. */
  mnoznik: Tablica;
  /** Przekroje wykorzystane w całości w chwili wyczerpania, m. Puste przy ścinaniu i skręcaniu. */
  przeguby: { x: number; strona: Strona }[];
}

export type WynikTablicowy = ({ stosuje: true } & OdczytTablicy) | { stosuje: false; powod: string };

export interface AnalizaPozarowa {
  pole: PoleTemperatury;
  /** Temperatura i reszta wytrzymałości każdego pręta, `[grupa][nr]`, jak `projekt.zbrojenie.prety`. */
  prety: PrzebiegStali[][];
  /** To samo dla ramion strzemion, po jednej pozycji na strefę z `projekt.zbrojenie.strzemiona`. null = strefa nie działa. */
  strzemiona: ({ y: number; ramiona: RamieStrzemienia[] } | null)[];
  /** Siły w pożarze, E_d,fi. */
  sily: Obwiednia;
  /** Droga pierwsza: obliczenie. Najkrótszy czas i postać, która go daje. */
  czas: number;
  przyczyna: PostacWPozarze;
  x: number;
  /** null = nic nie skręca belki albo norma nie wymaga sprawdzenia odpryskiwania. */
  przebieg: Record<'zginanie' | 'scinanie', NosnoscWCzasie> & Record<'skrecanie' | 'odpryskiwanie', NosnoscWCzasie | null>;
  /** Droga druga: tablice 5.5 do 5.7. */
  tablica: WynikTablicowy;
  /** Czy belka ma wymaganą klasę R którąkolwiek drogą. null = nie ma wymagania. */
  spelnia: boolean | null;
  /** Odpowiedź dla użytkownika. */
  zdanie: string;
  /** Puste bez wymaganej klasy R. */
  sprawdzenia: SprawdzenieZeZrodlem[];
  uwagi: Uwaga[];
}

export type IdSprawdzeniaPozaru = `pozar-${PostacWPozarze | 'tablica'}`;

const SPRAWDZENIA_POZARU: Record<IdSprawdzeniaPozaru, true> = { 'pozar-zginanie': true, 'pozar-scinanie': true, 'pozar-skrecanie': true, 'pozar-odpryskiwanie': true, 'pozar-tablica': true };

export const czyPozarBelki = (id: string): id is IdSprawdzeniaPozaru => Object.hasOwn(SPRAWDZENIA_POZARU, id);

export const czyPozar = (id: string): boolean => id.startsWith('pozar-');

export function analizaPozarowa(model: Model, zimna: BelkaNaZimno, ustawienia: UstawieniaPozaru): AnalizaPozarowa {
  return policz(model, zimna, ustawienia).analiza;
}

interface Policzone {
  o: PrzekrojWOgniu;
  w: WynikWzdluz;
  /** Zginanie bez pręta narożnego. */
  bezPreta: ZginanieWPozarze | null;
  tablica: { dane: BelkaWTablicy; odczyt: OdczytTablicy } | null;
  analiza: AnalizaPozarowa;
}

function policz(model: Model, zimna: BelkaNaZimno, ustawienia: UstawieniaPozaru): Policzone {
  const o = przekrojWOgniu(model, ustawienia);
  const w = belkaWOgniu(o, zimna);
  const { zginanie, scinanie, skrecanie } = w;
  const strona = glownyPrzegub(zginanie.klatki[klatkaWyczerpania(zginanie.mnoznik)]!)?.strona ?? 'dol';
  // Góra pod stropem się nie grzeje, więc górne pręty nie tracą tam otuliny.
  const naroznik = strona === 'gora' && ustawienia.strony === 'trzy' ? null : pretNarozny(model, strona);
  const rozciaganych = Math.max(...model.sekcje.map((s) => s.prety.filter(czyRozciagany(model.geometria.h, strona)).length));
  const bezPreta = naroznik && odpryskiwanie(model, rozciaganych).bezPreta ? policzZginanie(o, zginanie.belka, zimna, w.lbd, naroznik) : null;

  const przebieg: AnalizaPozarowa['przebieg'] = {
    zginanie: wykresZginania(model, zginanie),
    scinanie: wykres(model, scinanie, 'kN', (i, k) => {
      const { sila: { pelna, wOdleglosciD } } = scinanie;
      const v = scinanie.nosnosc(i, k);

      return pelna[i]! * v.VRd > wOdleglosciD[i]! * v.VRdmax ? pelna[i]! : wOdleglosciD[i]!;
    }),
    skrecanie: skrecanie && wykres(model, skrecanie, 'kNm', skrecanie.TEd),
    odpryskiwanie: bezPreta && wykresZginania(model, bezPreta),
  };

  // Przy równych czasach, np. gdy wszystkie przekraczają 240 minut, decyduje mniejszy zapas na końcu.
  const postacie = (['zginanie', 'scinanie', 'skrecanie', 'odpryskiwanie'] as const).flatMap((id) => {
    const p = przebieg[id];

    return p ? [{ id, ...p, naKoncu: p.mnoznik.at(-1)! }] : [];
  });

  const najgorsza = postacie.reduce((a, b) => (b.czas < a.czas || (b.czas === a.czas && b.naKoncu < a.naKoncu) ? b : a));

  const dane = belkaDoTablicy(o, zimna, w);
  const tablica = 'powod' in dane ? null : { dane, odczyt: odczytajTablice(dane) };

  const wyniki = { o, w, bezPreta, tablica };
  const powod = 'powod' in dane ? dane.powod : '';
  const ocena = ocen(wyniki, przebieg, najgorsza.czas, ustawienia.wymagana, powod);

  return {
    ...wyniki,
    analiza: {
      pole: o.pole,
      prety: model.prety.map((grupa) => grupa.map(o.pret)),
      strzemiona: model.projekt.zbrojenie.strzemiona.map((_, i) => {
        const sekcja = model.sekcje.find((s) => s.strzemiona?.indeksStrefy === i);

        return sekcja ? punktStrzemienia(o, sekcja, polePretow(model, sekcja, 'dol') > 0 ? 'dol' : 'gora') : null;
      }),
      sily: w.sily,
      czas: najgorsza.czas, przyczyna: najgorsza.id, x: najgorsza.x, przebieg,
      tablica: tablica ? { stosuje: true, ...tablica.odczyt } : { stosuje: false, powod },
      ...ocena,
      uwagi: [
        ...ocena.uwagi,
        ...uwagiZakresu(model, ustawienia, { redystrybucja: zginanie.belka.niewiadome > 0, a: tablica && tablica.dane.a }),
      ],
    },
  };
}

// --- Wykresy ---

/** Klatka, w której nośność jest już wyczerpana, a gdy nigdy nie jest, ostatnia. */
const klatkaWyczerpania = (mnoznik: Tablica): number => {
  const k = mnoznik.findIndex((m) => m < 1);

  return k < 0 ? mnoznik.length - 1 : k;
};

function wykres(model: Model, p: { mnoznik: Tablica; stacja: Uint16Array; czas: number }, jednostka: 'kNm' | 'kN', skutekW: (stacja: number, klatka: number) => number): NosnoscWCzasie {
  const k = klatkaWyczerpania(p.mnoznik);
  const i = p.stacja[k]!;
  const skutek = skutekW(i, k);

  return { czas: p.czas, x: model.x[i]!, skutek, nosnosc: p.mnoznik.map((m) => (Number.isFinite(m) ? m * skutek : Infinity)), jednostka, mnoznik: p.mnoznik, przeguby: [] };
}

function wykresZginania(model: Model, z: ZginanieWPozarze): NosnoscWCzasie {
  const g = z.klatki[klatkaWyczerpania(z.mnoznik)]!;
  const glowny = glownyPrzegub(g);

  return {
    ...wykres(model, z, 'kNm', () => (glowny ? sumaSkutkow(z, g) : 0)),
    przeguby: g.przeguby.map((p) => ({ x: model.x[p.stacja]!, strona: p.strona })).sort((a, b) => a.x - b.x),
  };
}

const skutekPrzegubu = ({ belka }: ZginanieWPozarze, { stacja, strona }: NosnoscGraniczna['przeguby'][number]): number =>
  (strona === 'dol' ? belka.Mmax[stacja]! : -belka.Mmin[stacja]!);

/** Skutek obciążenia w równaniu równowagi, w którym nośność głównego przegubu ma wagę 1. */
const sumaSkutkow = (z: ZginanieWPozarze, g: NosnoscGraniczna): number =>
  g.przeguby.reduce((s, p) => s + (p.waga / glownyPrzegub(g)!.waga) * skutekPrzegubu(z, p), 0);

// --- Tablice ---

/** Skrajny pręt warstwy najbliższej krawędzi: grzeje się z dwóch stron i pierwszy traci otulinę. */
function pretNarozny({ prety, geometria: { h } }: Model, strona: Strona): Pret | null {
  const odKrawedzi = (p: Pret) => (strona === 'dol' ? p.y : h - p.y);

  return prety.flat().filter(czyRozciagany(h, strona)).reduce<Pret | null>((a, p) => {
    const blizej = a ? odKrawedzi(a) - odKrawedzi(p) : Infinity;

    return blizej > 1e-9 || (blizej > -1e-9 && Math.abs(p.z) > Math.abs(a!.z)) ? p : a;
  }, null);
}

function belkaDoTablicy({ model, ustawienia: { strony, oslona, kruszywo } }: PrzekrojWOgniu, { sgn, nosnosci }: BelkaNaZimno, { sily, skrecanie }: WynikWzdluz): BelkaWTablicy | { powod: string } {
  const { x, geometria, beton, projekt: { belka, parametry } } = model;
  const { h, bw, A } = geometria;

  if (belka.przeguby?.length || belka.podpory.some((p) => !trzyma(p.wiezy.pion))) return { powod: 'Tablice normy nie obejmują belek z przegubami ani z łyżwą. Zostaje obliczenie.' };
  const podpory = [...belka.podpory].sort((a, b) => a.x - b.x);
  const wysieg = Math.max(podpory[0]!.x, belka.dlugosc - podpory.at(-1)!.x);

  if (podpory.length < 2 || wysieg > h / 1000) return { powod: 'Tablice normy nie obejmują wsporników. Zostaje obliczenie.' };

  if (geometria.otwor) return { powod: 'Tablice normy nie obejmują skrzynek. Zostaje obliczenie.' };

  if (!wTablicach(beton.fck)) return { powod: `Tablice normy nie obejmują betonu ${nazwaBetonu(beton)}. Zostaje obliczenie.` };

  // Wykorzystanie prętów w przęśle: moment z pożaru względem nośności na zimno. Skręcanie zajmuje te same pręty.
  let najgorsza = 0;
  let wykorzystanie = 0;

  for (let i = 0; i < x.length; i++) {
    const zginanie = nosnosci.MRdDol[i]! > 0 ? Math.max(0, sily.Mmax[i]!) / nosnosci.MRdDol[i]! / parametry.gammaS : 0;
    const u = Math.max(zginanie, skrecanie?.wykorzystanie(i, 0).prety ?? 0);

    if (u > wykorzystanie) [najgorsza, wykorzystanie] = [i, u];
  }

  const rozciagane = model.sekcje[model.sekcjaStacji[najgorsza]!]!.prety.filter(czyRozciagany(h, 'dol'));

  if (rozciagane.length === 0) return { powod: 'W przęśle nie ma dolnych prętów, więc nie ma czego porównać z tablicą.' };
  const obrys = obrysPrzekroju(geometria);

  const boki = (y: number) => {
    const wiersz = obrys.filter((p) => y >= p.y0 && y <= p.y1);

    return { od: Math.min(...wiersz.map((p) => p.z0)), do: Math.max(...wiersz.map((p) => p.z1)) };
  };

  const doBoku = (p: Pret) => {
    const b = boki(p.y);

    return Math.min(b.do - p.z, p.z - b.od) + oslona;
  };

  const osie = rozciagane.map((p) => ({ As: p.As, y: p.y, a: Math.min(p.y + oslona, doBoku(p), strony === 'cztery' ? h - p.y + oslona : Infinity) }));
  const As = osie.reduce((s, p) => s + p.As, 0);
  const najnizej = Math.min(...osie.map((p) => p.y));
  const pas = boki(osie.reduce((s, p) => s + p.As * p.y, 0) / As);

  // Dolna półka: pełna grubość i połowa skosu.
  const polka = geometria.polki.find((p) => p.strona === 'dol');
  const dEff = polka ? (polka.grubosc + polka.y1) / 2 : null;

  const ciagla = podpory.length > 2;

  return {
    uklad: ciagla ? 'ciagla' : 'swobodna', strony, wapienne: kruszywo === 'wapienne', fck: beton.fck,
    b: pas.do - pas.od + 2 * oslona, bw: bw + 2 * oslona, h: h + (strony === 'cztery' ? 2 : 1) * oslona, Ac: A, dEff,
    a: osie.reduce((s, p) => s + p.As * p.a, 0) / As,
    aMin: Math.min(...osie.map((p) => p.a)),
    aBok: Math.min(...rozciagane.filter((p) => p.y <= najnizej + 1).map(doBoku)),
    jednaWarstwa: osie.every((p) => Math.abs(p.y - najnizej) <= Math.max(...rozciagane.map((q) => q.srednica)) / 2),
    wykorzystanie,
    ...(ciagla && { duzeScinanie: duzeScinanie(model, sgn, nosnosci.VRdmax), goraWystarcza: goraWystarcza(model) }),
  };
}

/** Warunek tablicy 5.7 przy pierwszych podporach pośrednich, 5.6.3(6). */
function duzeScinanie({ x, projekt: { belka } }: Model, { Vmin, Vmax }: Obwiednia, VRdmax: Tablica): boolean {
  const podpory = [...belka.podpory].sort((a, b) => a.x - b.x);

  return ([[0, 1], [podpory.length - 1, podpory.length - 2]] as const).some(([skrajna, posrednia]) => {
    if (zamocowana(podpory[skrajna]!)) return false;
    const i = [x.indexOf(podpory[posrednia]!.x), x.lastIndexOf(podpory[posrednia]!.x)];

    return i.some((k) => k >= 0 && Math.max(Vmax[k]!, -Vmin[k]!) > (2 / 3) * VRdmax[k]!);
  });
}

/** Od R 90 górne pręty muszą sięgać dalej, bo moment przechodzi na podpory, 5.6.3(3) (5.11). */
function goraWystarcza(model: Model): boolean {
  const { x, projekt: { belka } } = model;
  const podpory = belka.podpory.map((p) => p.x).sort((a, b) => a - b);
  const pole = (i: number) => polePretow(model, model.sekcje[model.sekcjaStacji[i]!]!, 'gora');

  return podpory.slice(1, -1).every((os, k) => [podpory[k]!, podpory[k + 2]!].every((sasiad) => {
    const l = Math.abs(sasiad - os);
    const wPrzesle = (v: number) => (v - os) * (sasiad - os) >= 0 && Math.abs(v - os) <= 0.3 * l;
    const stacje = [...x.keys()].filter((i) => wPrzesle(x[i]!));
    const nadPodpora = Math.max(...stacje.filter((i) => Math.abs(x[i]! - os) < 1e-6).map(pole));

    return stacje.every((i) => pole(i) >= nadPodpora * (1 - (2.5 * Math.abs(x[i]! - os)) / l) - 1e-6);
  }));
}

// --- Ocena ---

const wDol5 = (v: number): number => Math.floor(v / 5) * 5;

const wGore5 = (v: number): number => Math.ceil(v / 5 - 1e-9) * 5;

/** Czas dla czytelnika: w dół do 5 minut, bo dokładniejszy udawałby pewność, której metoda nie daje. */
const naOkolo = (czas: number): string => (czas >= CZAS_MAX ? `co najmniej ${CZAS_MAX} minut` : czas < KROK_KLATKI ? 'mniej niż 5 minut' : `około ${wDol5(czas)} minut`);

function ocen(
  { o, w, bezPreta, tablica }: Omit<Policzone, 'analiza'>, przebieg: AnalizaPozarowa['przebieg'], czas: number, wymagana: KlasaR | null, powodBezTablicy: string,
): Pick<AnalizaPozarowa, 'spelnia' | 'zdanie' | 'sprawdzenia' | 'uwagi'> {
  const czasem = `W pożarze nośność wystarcza na ${naOkolo(czas)}, licząc uproszczoną metodą normy`;

  if (wymagana === null) return { spelnia: null, zdanie: `${czasem}.`, sprawdzenia: [], uwagi: [] };

  const x = (p: NosnoscWCzasie) => `x = ${pl(p.x, 2)} m`;
  const wspolne = { grupa: 'nosnosc', warunek: 'min', jednostka: 'min', granica: wymagana } as const;

  const obliczone = (id: PostacWPozarze, nazwa: string, punkt: string, p: NosnoscWCzasie, dobrze: string, zle: () => string): Sprawdzenie => sprawdzenie({
    ...wspolne, id: `pozar-${id}`, nazwa, punkt, x: p.x, wartosc: Math.floor(p.czas),
    // Przy czasie obciętym do 240 minut stosunek czasów nic nie mówi, więc liczy się zapas nośności.
    wytezenie: p.czas >= CZAS_MAX ? Math.min(wymagana / CZAS_MAX, 1 / p.mnoznik.at(-1)!) : wymagana / p.czas,
    opis: { dobrze, zle: p.czas < wymagana ? zle() : '' },
  });

  const klatka = wymagana / KROK_KLATKI;
  const { zginanie: M, scinanie: V, skrecanie: T, odpryskiwanie: S } = przebieg;

  const obliczenie = [
    obliczone('zginanie', 'Zginanie w pożarze', '4.2.4, 6.1', M,
      `Pręty utrzymają moment przez ${naOkolo(M.czas)}. Najbliżej wyczerpania jest ${x(M)}.`, () => radaNaZginanie(o, w.zginanie, klatka)),
    obliczone('scinanie', 'Ścinanie w pożarze', 'załącznik D', V,
      `Strzemiona i beton utrzymają siłę poprzeczną przez ${naOkolo(V.czas)}. Najbliżej wyczerpania jest ${x(V)}.`, () => radaNaScinanie(o, w, klatka)),
    T ? obliczone('skrecanie', 'Skręcanie w pożarze', 'załącznik D', T,
      `Belka utrzyma skręcanie razem ze ścinaniem i zginaniem przez ${naOkolo(T.czas)}.`, () => radaNaSkrecanie(o, w, klatka))
      : nieDotyczy({ ...wspolne, id: 'pozar-skrecanie', nazwa: 'Skręcanie w pożarze', punkt: 'załącznik D', opis: 'Brak skręcania.' }),
    ...(S && bezPreta ? [obliczone('odpryskiwanie', 'Odpryskiwanie otuliny w pożarze', '4.5.1(5)', S,
      `Wilgotny beton może w ogniu odprysnąć. Nawet gdy odsłoni pręt w narożu, nośność wystarczy na ${naOkolo(S.czas)}.`,
      () => `Wilgotny beton może w ogniu odprysnąć i odsłonić pręt w narożu. Bez niego nośność wystarcza na ${naOkolo(S.czas)}. ${radaNaZginanie(o, bezPreta, klatka)}`)] : []),
  ];

  const wiersz = tablica?.odczyt.wiersze.find((q) => q.klasa >= wymagana);
  const klasa = tablica?.odczyt.klasa ?? 0;
  const zTablicy = { ...wspolne, id: 'pozar-tablica', nazwa: 'Tablica odporności ogniowej', punkt: `5.6, tabl. ${wiersz?.tablica ?? '5.5'}` } as const;

  const odczyt = tablica && wiersz
    ? sprawdzenie({
      ...zTablicy, wartosc: klasa, x: null,
      wytezenie: wiersz.spelnia
        ? Math.max(wiersz.bMin / tablica.dane.b, (wiersz.a ?? 0) / tablica.dane.a, (wiersz.aBok ?? 0) / tablica.dane.aBok)
        : Math.max(1.001, wymagana / klasa),
      opis: { dobrze: `Wymiary i położenie prętów dają klasę R ${klasa} wprost z tablicy.`, zle: radaTablicy(o.model, wiersz, wymagana) },
    })
    : nieDotyczy({ ...zTablicy, opis: powodBezTablicy });

  const zObliczenia = obliczenie.every((s) => s.status !== 'przekroczone');
  const zTablic = wiersz?.spelnia ?? false;
  const spelnia = zObliczenia || zTablic;
  // Druga droga, która nie wystarczyła, nie jest błędem belki, więc nie może świecić na czerwono.
  const zbedne = (s: Sprawdzenie, tresc: string): Sprawdzenie => (spelnia && s.status === 'przekroczone' ? { ...s, status: 'nieDotyczy', wytezenie: 0, opis: tresc } : s);

  const sprawdzenia = wgNormy('EC2-1-2:2008', [
    ...obliczenie.map((s) => zbedne(s, `Obliczenie daje ${naOkolo(s.wartosc)}, ale klasę R ${wymagana} potwierdza tablica normy. Obie drogi są równoprawne.`)),
    zbedne(odczyt, `Z tablicy wychodzi ${klasa > 0 ? `tylko R ${klasa}` : 'mniej niż R 30'}, ale klasę R ${wymagana} potwierdza obliczenie. Obie drogi są równoprawne.`),
  ]);

  const najgorsze = obliczenie.reduce((a, b) => (b.wytezenie > a.wytezenie ? b : a));

  const uwagi: Uwaga[] = !zObliczenia && zTablic ? [{
    poziom: 'ostrzezenie', pole: 'pozar',
    tresc: `Tablica normy daje tej belce R ${klasa}, a obliczenie ${naOkolo(czas)}. Norma uznaje obie drogi, ale belkę warto poprawić. ${najgorsze.opis}`,
  }] : [];

  const zdanie = zObliczenia ? `${czasem}. Wymagane jest ${wymagana}.`
    : zTablic ? `Belka ma wymaganą klasę R ${wymagana} według tablicy normy. Obliczenie daje ${naOkolo(czas)}.`
      : `${czasem}, a wymagane jest ${wymagana}. ${najgorsze.opis}`;

  return { spelnia, zdanie, sprawdzenia, uwagi };
}

// --- Rady ---

const BEZ_OGNIA = 'Belka nie unosi tego obciążenia nawet bez ognia. Najpierw popraw jej zwykłą nośność.';

const NAZWA: Record<Strona, string> = { dol: 'dolne', gora: 'górne' };

/** Pręty odsunięte od powierzchni tak, jakby otulina urosła o `mm`. */
const glebiej = (prety: readonly Pret[], h: number, mm: number): Pret[] =>
  prety.map((p) => ({ ...p, y: p.y < h / 2 ? p.y + mm : p.y - mm, z: Math.sign(p.z) * Math.max(0, Math.abs(p.z) - mm) }));

function radaNaZginanie(o: PrzekrojWOgniu, z: ZginanieWPozarze, klatka: number): string {
  const { model } = o;
  const g = z.klatki[klatka]!;
  const p = glownyPrzegub(g);

  if (!p || z.mnoznik[0]! < 1) return BEZ_OGNIA;
  const { h } = model.geometria;
  const wx = `x = ${pl(model.x[p.stacja]!, 2)} m`;
  const { prety, pelne } = z.prety(p.stacja, p.strona, klatka);
  const jest = z.nosnosc(p.stacja, p.strona, klatka);
  const potrzeba = jest + (1 - g.mnoznik) / p.waga;

  if (p.strona === 'gora' && nosnoscZginania(o, pelne.prety, 'gora', klatka).MRd >= potrzeba) {
    return `Pręty górne kończą się w ${wx} za wcześnie, bo w pożarze moment przechodzi z przęsła na podpory. Przedłuż je.`;
  }

  const rady: string[] = [];
  const { otulina } = model.projekt.zbrojenie;

  if (p.strona === 'dol') {
    for (let mm = 5; mm <= 40; mm += 5) {
      if (nosnoscZginania(o, glebiej(prety, h, mm), p.strona, klatka).MRd < potrzeba) continue;
      rady.push(`zwiększ otulinę z ${pl(otulina)} do ${pl(otulina + mm)} mm`);
      break;
    }
  }

  const n = nosnoscZginania(o, prety, p.strona, klatka);
  const rozciagane = prety.filter(czyRozciagany(h, p.strona));
  const naMm2 = n.F > 0 ? n.F / rozciagane.reduce((s, q) => s + q.As, 0) : 0;
  const brakuje = naMm2 > 0 ? ((potrzeba - jest) * 1e3) / (n.z * naMm2) : Infinity;
  const jestPretow = rozciagane.reduce((s, q) => s + q.As, 0);

  if (brakuje <= jestPretow) rady.push(`dodaj w ${wx} pręty ${NAZWA[p.strona]}, około ${ilePretow(brakuje, srednicaStrony(model, p.strona))}`);

  if (rady.length === 0) return `Pręty ${NAZWA[p.strona]} w ${wx} nagrzewają się za mocno. Zwiększ szerokość belki i otulinę albo osłoń belkę.`;
  const zdanie = rady.join(' albo ');

  return `Pręty ${NAZWA[p.strona]} za szybko się nagrzewają: ${zdanie}. Pomoże też szersza belka.`;
}

const NAJGESTSZE_Z_RADY = 50;

function radaNaScinanie({ model }: PrzekrojWOgniu, { scinanie }: WynikWzdluz, klatka: number): string {
  if (scinanie.mnoznik[0]! < 1) return BEZ_OGNIA;
  const { strzemiona: strefy } = model.projekt.zbrojenie;
  // Każda strefa ma inną siłę, więc każda dostaje własny rozstaw.
  const rozstawy = new Map<number, number>();

  for (let i = 0; i < model.x.length; i++) {
    const { sekcja: { strzemiona: s } } = scinanie.dane(i);
    const wytrzyma = ({ VRd, VRdmax }: Pick<ReturnType<typeof scinanie.nosnosc>, 'VRd' | 'VRdmax'>) => scinanie.sila.wOdleglosciD[i]! <= VRd && scinanie.sila.pelna[i]! <= VRdmax;

    if (wytrzyma(scinanie.nosnosc(i, klatka))) continue;
    const wx = `x = ${pl(model.x[i]!, 2)} m`;
    const najwiecejBetonu = s ? scinanie.poZageszczeniu(i, klatka, s.rozstaw / NAJGESTSZE_Z_RADY).VRdmax : scinanie.nosnosc(i, klatka).VRdmax;

    if (scinanie.sila.pelna[i]! > najwiecejBetonu) return `Środnik w ${wx} za bardzo się nagrzewa, więc gęstsze strzemiona nie pomogą. Zwiększ szerokość belki albo otulinę.`;

    if (!s) return `Beton w ${wx} pęknie ukośnie, a nie ma tam strzemion. Dodaj strzemiona albo zwiększ szerokość belki.`;
    let rozstaw = Math.ceil(s.rozstaw / 10) * 10 - 10;

    while (rozstaw >= NAJGESTSZE_Z_RADY && !wytrzyma(scinanie.poZageszczeniu(i, klatka, s.rozstaw / rozstaw))) rozstaw -= 10;

    if (rozstaw < NAJGESTSZE_Z_RADY) return `Strzemiona w ${wx} prawie całkiem słabną, więc samo zagęszczenie nie wystarczy. Zwiększ otulinę albo osłoń belkę.`;
    rozstawy.set(s.indeksStrefy, Math.min(rozstaw, rozstawy.get(s.indeksStrefy) ?? Infinity));
  }

  const zdania = [...Map.groupBy(rozstawy, ([, rozstaw]) => rozstaw)].map(([rozstaw, lista]) =>
    `do ${rozstaw} mm ${lista.map(([nr]) => `od ${pl(strefy[nr]!.odX, 2)} do ${pl(strefy[nr]!.doX, 2)} m`).join(' i ')}`);

  return `Strzemiona za szybko słabną. Zagęść je ${zdania.join(', ')}. Pomoże też grubsza otulina.`;
}

function radaNaSkrecanie(o: PrzekrojWOgniu, { skrecanie, scinanie }: WynikWzdluz, klatka: number): string {
  if (skrecanie!.mnoznik[0]! < 1) return BEZ_OGNIA;
  const i = skrecanie!.stacja[klatka]!;
  const wx = `x = ${pl(o.model.x[i]!, 2)} m`;
  const { beton, strzemiona, prety } = skrecanie!.wykorzystanie(i, klatka);
  const { sekcja: { strzemiona: s }, ustawienia: { cotTheta: cot } } = scinanie.dane(i);

  const przyRozstawie = (rozstaw: number): boolean => {
    const kat = scinanie.katPoZageszczeniu(i, s!.rozstaw / rozstaw);

    return Math.max(strzemiona * (rozstaw / s!.rozstaw) * (cot / kat), beton * ((kat + 1 / kat) / (cot + 1 / cot)), prety * (kat / cot)) <= 1;
  };

  if (beton >= strzemiona && beton >= prety) return `Beton w ${wx} za bardzo się nagrzewa, więc gęstsze strzemiona nie pomogą. Zwiększ szerokość belki.`;

  if (prety > strzemiona) return `Prętów podłużnych w ${wx} nie wystarcza na skręcanie i zginanie razem. Dodaj pręty w narożach albo zwiększ otulinę.`;
  let rozstaw = s ? Math.ceil(s.rozstaw / 10) * 10 - 10 : 0;

  while (rozstaw >= NAJGESTSZE_Z_RADY && !przyRozstawie(rozstaw)) rozstaw -= 10;

  return rozstaw >= NAJGESTSZE_Z_RADY ? `Strzemiona w ${wx} za szybko słabną. Zagęść je do najwyżej ${rozstaw} mm. Pomoże też grubsza otulina.`
    : `Dodaj w ${wx} grubsze zamknięte strzemiona i zwiększ otulinę albo szerokość belki.`;
}

function radaTablicy(model: Model, { brakuje, brakujeOsi, klasa }: { brakuje: string | null; brakujeOsi: number; klasa: number }, wymagana: KlasaR): string {
  const { otulina } = model.projekt.zbrojenie;

  const rady = [
    ...(brakuje ? [`Potrzebna jest ${brakuje}.`] : []),
    ...(brakujeOsi > 0 ? [`Pręty leżą o ${pl(Math.ceil(brakujeOsi))} mm za płytko, więc zwiększ otulinę z ${pl(otulina)} do ${pl(wGore5(otulina + brakujeOsi))} mm.`] : []),
  ];

  return `${rady.join(' ')} To wymagania tablicy dla R ${Math.max(klasa, wymagana)}.`;
}

// --- Ślad obliczeń ---

/**
 * Kroki jednego sprawdzenia. Pokazujemy chwilę wymaganą, a bez wymagania tę, w której nośność się kończy.
 * Każda liczba powstaje w tej samej funkcji co wynik.
 */
export function sladPozaru(model: Model, zimna: BelkaNaZimno, ustawienia: UstawieniaPozaru, id: IdSprawdzeniaPozaru): Krok[] {
  const { o, w, bezPreta, tablica, analiza } = policz(model, zimna, ustawienia);
  const slad: Krok[] = [];

  if (id === 'pozar-tablica') {
    const klasa = ustawienia.wymagana === null ? undefined : tablica?.odczyt.wiersze.find((q) => q.klasa >= ustawienia.wymagana!)?.klasa;

    if (tablica) odczytajTablice(tablica.dane, slad, klasa);

    return slad;
  }

  const chwila = (czas: number) => (ustawienia.wymagana ?? Math.min(CZAS_MAX, Math.max(KROK_KLATKI, wDol5(czas)))) / KROK_KLATKI;

  switch (id) {
    case 'pozar-zginanie':
      sladZginania(o, w.zginanie, chwila(w.zginanie.czas), slad);
      break;
    case 'pozar-odpryskiwanie':
      if (bezPreta) sladZginania(o, bezPreta, chwila(bezPreta.czas), slad);
      break;
    case 'pozar-scinanie':
      sladScinania(o, w, chwila(w.scinanie.czas), slad);
      break;
    case 'pozar-skrecanie':
      if (w.skrecanie) sladSkrecania(o, w, chwila(w.skrecanie.czas), slad);
      break;
    default:
      id satisfies never;
  }

  const czas = analiza.przebieg[id.slice('pozar-'.length) as PostacWPozarze]?.czas;

  if (czas !== undefined && slad.length > 0) {
    slad.push({
      symbol: 't_{fi}', punkt: '2.4.2, 4.2', jednostka: 'min', wynik: czas,
      opis: czas >= CZAS_MAX ? `Nośność nie wyczerpała się przez ${CZAS_MAX} minut, a dłużej program nie liczy.`
        : 'Chwila, w której spadająca nośność zrównuje się ze skutkiem obciążenia. Nośność liczymy co 5 minut, pomiędzy po prostej.',
      wzor: String.raw`R_{fi}(t_{fi}) = E_{d,fi}`, podstawienie: tex(czas),
    });
  }

  return slad;
}

function sladOgnia(o: PrzekrojWOgniu, klatka: number, slad: Krok[]): void {
  const t = o.pole.czasy[klatka]!;
  slad.push({
    symbol: String.raw`\theta_g`, punkt: 'PN-EN 1991-1-2, 3.2.1 (3.4)', jednostka: '°C', wynik: iso834(t),
    opis: `Temperatura gazu wokół belki po ${t} minutach pożaru standardowego. Temperaturę wewnątrz belki liczymy z przewodzenia ciepła na siatce co 10 mm.`,
    wzor: String.raw`\theta_g = 20 + 345 \cdot \log_{10}(8 \cdot t + 1)`, podstawienie: String.raw`20 + 345 \cdot \log_{10}(8 \cdot ${tex(t, 0)} + 1)`,
  });
}

const KOMBINACJA = String.raw`E_{d,fi} = \sum G_k + \psi_1 \cdot Q_{k,1} + \sum \psi_{2,i} \cdot Q_{k,i}`;

function sladZginania(o: PrzekrojWOgniu, z: ZginanieWPozarze, klatka: number, slad: Krok[]): void {
  const { x } = o.model;
  const g = z.klatki[klatka]!;
  const glowny = glownyPrzegub(g);

  if (!glowny) return;
  const redystrybucja = g.przeguby.length > 1;
  sladOgnia(o, klatka, slad);
  const E = sumaSkutkow(z, g);
  slad.push({
    symbol: redystrybucja ? 'M_{0,fi}' : 'M_{Ed,fi}', punkt: 'PN-EN 1991-1-2, 4.3.1; PN-EN 1990 (6.11b)', jednostka: 'kNm', wynik: E,
    opis: redystrybucja
      ? `Moment w x = ${pl(x[glowny.stacja]!, 2)} m, który dałoby obciążenie z pożaru, gdyby podpory w niczym nie pomagały. W pożarze nie dodaje się współczynników bezpieczeństwa.`
      : `Moment w x = ${pl(x[glowny.stacja]!, 2)} m od obciążeń w pożarze: stałe w całości, największe zmienne razy ψ1, pozostałe razy ψ2, bez współczynników bezpieczeństwa.`,
    wzor: KOMBINACJA, podstawienie: tex(E, 2),
  });
  // Najpierw przęsło, potem podpory. W każdym przegubie ta sama droga obliczeń.
  const kolejne = [glowny, ...g.przeguby.filter((p) => p !== glowny)];
  const skladniki: string[] = [];
  let suma = 0;

  for (const [i, p] of kolejne.entries()) {
    const kroki: Krok[] = [];
    const { prety, pelne } = z.prety(p.stacja, p.strona, klatka);
    nosnoscZginania(o, prety, p.strona, klatka, kroki, pelne.prety);
    const waga = p.waga / glowny.waga;
    const MRd = z.nosnosc(p.stacja, p.strona, klatka);
    suma += waga * MRd;
    skladniki.push(String.raw`${tex(waga, 3)} \cdot ${tex(MRd, 2)}`);

    if (i > 0) {
      slad.push({
        symbol: `M_{Rd,fi,${i + 1}}`, punkt: '6.1, 4.2.4', jednostka: 'kNm', wynik: MRd,
        opis: `Nośność w x = ${pl(x[p.stacja]!, 2)} m, gdzie rozciągana jest ${p.strona === 'dol' ? 'dolna' : 'górna'} strona. ${p.strona === 'gora' ? 'Górne pręty są chłodniejsze, więc przejmują moment z przęsła.' : ''}`.trim(),
        wzor: String.raw`M_{Rd,fi} = F_{s,fi} \cdot z_{fi}`, podstawienie: (kroki.find((k) => k.symbol === 'M_{Rd,fi}') ?? kroki.at(-1)!).podstawienie,
      });
    } else {
      slad.push(...kroki);
      opiszOslabienie(o.model, { i: p.stacja, strona: p.strona, symbol: 'M_{Rd,fi}', MRd }, slad);
    }
  }

  if (redystrybucja) {
    slad.push({
      symbol: 'M_{Rd,fi,razem}', punkt: 'załącznik E.3, równowaga', jednostka: 'kNm', wynik: suma,
      opis: 'Nośność przęsła razem z pomocą podpór. Wagi wynikają z równowagi: moment nad podporą odciąża przęsło tym mniej, im dalej od niej.',
      wzor: String.raw`M_{Rd,fi,razem} = \sum \alpha_i \cdot M_{Rd,fi,i}`, podstawienie: skladniki.join(' + '),
    });
  }

  const R = redystrybucja ? suma : z.nosnosc(glowny.stacja, glowny.strona, klatka);
  slad.push({
    symbol: String.raw`\frac{E_{d,fi}}{R_{d,fi}}`, punkt: '2.4.1(2) (2.3)', jednostka: '', wynik: E / R,
    opis: 'Wykorzystanie nośności w tej chwili pożaru. Powyżej 1 belka już nie unosi obciążenia.',
    wzor: String.raw`\frac{E_{d,fi}}{R_{d,fi,t}} \le 1`, podstawienie: String.raw`\frac{${tex(E, 2)}}{${tex(R, 2)}}`,
  });
}

function sladScinania(o: PrzekrojWOgniu, { scinanie, zredukowane }: WynikWzdluz, klatka: number, slad: Krok[]): void {
  const i = scinanie.stacja[klatka]!;
  const { sekcja, strona, punkt, ustawienia } = scinanie.dane(i);
  sladOgnia(o, klatka, slad);
  const n = nosnoscScinaniaWOgniu(o, sekcja, strona, klatka, zredukowane[klatka]!, punkt, ustawienia, slad);
  const [pelna, wOdleglosci] = [scinanie.sila.pelna[i]!, scinanie.sila.wOdleglosciD[i]!];
  const zmiazdzenie = pelna * n.VRd > wOdleglosci * n.VRdmax;
  const [V, R] = zmiazdzenie ? [pelna, n.VRdmax] : [wOdleglosci, n.VRd];
  slad.push({
    symbol: 'V_{Ed,fi}', punkt: 'PN-EN 1991-1-2, 4.3.1; 6.2.1(8)', jednostka: 'kN', wynik: V,
    opis: `Siła poprzeczna od obciążeń w pożarze w x = ${pl(o.model.x[i]!, 2)} m, bez współczynników bezpieczeństwa.`,
    wzor: KOMBINACJA, podstawienie: tex(V, 2),
  }, {
    symbol: String.raw`\frac{V_{Ed,fi}}{V_{Rd,fi}}`, punkt: '2.4.1(2) (2.3)', jednostka: '', wynik: V / R,
    opis: zmiazdzenie ? 'Wykorzystanie krzyżulców betonowych na zmiażdżenie.' : 'Wykorzystanie nośności na ścinanie w tej chwili pożaru.',
    wzor: String.raw`\frac{V_{Ed,fi}}{V_{Rd,fi}} \le 1`, podstawienie: String.raw`\frac{${tex(V, 2)}}{${tex(R, 2)}}`,
  });
}

function sladSkrecania(o: PrzekrojWOgniu, { skrecanie, scinanie, zredukowane }: WynikWzdluz, klatka: number, slad: Krok[]): void {
  const s = skrecanie!;
  const i = s.stacja[klatka]!;
  const { sekcja, punkt, ustawienia } = scinanie.dane(i);
  const T = s.TEd(i);
  sladOgnia(o, klatka, slad);
  slad.push({
    symbol: 'T_{Ed,fi}', punkt: 'PN-EN 1991-1-2, 4.3.1', jednostka: 'kNm', wynik: T,
    opis: `Moment skręcający od obciążeń w pożarze w x = ${pl(o.model.x[i]!, 2)} m, bez współczynników bezpieczeństwa.`,
    wzor: KOMBINACJA, podstawienie: tex(T, 3),
  });
  nosnoscSkrecaniaWOgniu(o, sekcja, klatka, zredukowane[klatka]!, punkt, ustawienia.cotTheta, slad);
  const u = s.wykorzystanie(i, klatka);
  slad.push({
    symbol: String.raw`\eta_{T,fi}`, punkt: '6.3.2, załącznik D', jednostka: '', wynik: u.razem,
    opis: 'Najsłabsze ogniwo przy wszystkich siłach razem. Pierwsza liczba to beton bez rys, dalej krzyżulce, strzemiona i pręty podłużne.',
    wzor: String.raw`\eta_{T,fi} = \min(\eta_{rysa}; \max(\eta_{beton}; \eta_{strzemiona}; \eta_{prety}))`,
    podstawienie: String.raw`\min(${[u.rysa, u.beton, u.strzemiona, u.prety].map((v) => (Number.isFinite(v) ? tex(v, 3) : String.raw`\infty`)).join('; ')})`,
  });
}
