/**
 * Szerokość współpracująca półki, 5.3.2.1. Naprężenia dochodzą do półki ze środnika, więc jej dalekie części prawie nie pracują. Im bliżej siebie
 * moment zmienia znak, tym węższa część pomaga, dlatego nad podporą współpracuje mniej niż w przęśle.
 *
 * Podana szerokość półki to z założenia szerokość współpracująca (tak mówi pole w `schemat.ts`). Żadna płyta nie daje jednak więcej niż
 * 0,2·l_0 z każdej strony, (5.7a). Reguła jest więc taka:
 * - wysięg do 0,2·l_0 zostaje bez zmian. Ponowne zastosowanie (5.7a) do szerokości, którą ktoś już z niej policzył, karałoby go drugi raz,
 * - większy wysięg nie może być szerokością współpracującą, więc to cała płyta i dopiero wtedy liczymy ją z (5.7a).
 * Gdy podana wartość mogłaby być i jednym, i drugim, program mówi o tym w uwadze.
 */
import { kolejnePary } from '../krotki.ts';
import { oparcieWProjekcie } from '../oparcie.ts';
import { oparta, trzyma, zamocowana } from '../podpory.ts';
import type { Podpora, Projekt, Przekroj } from '../schemat.ts';
import type { Uwaga } from '../wyniki.ts';
import type { Strona } from './geometria.ts';
import { pl } from '../zapis.ts';

/** Odległości między miejscami zerowania momentów, rys. 5.2, w jednej części belki między podporami, m. */
export interface RozpietosciZastepcze {
  odX: number;
  doX: number;
  /** W przęśle, gdzie ściskana jest góra. */
  przeslo: number;
  /** Nad podporą i na wsporniku, gdzie ściskany jest dół. Mniejsza z obu końców. null = belka nigdzie się tak nie zgina. */
  podpora: number | null;
}

/** Część rozpiętości, na której moment nad podporą ma znak przeciwny niż w przęśle, rys. 5.2. */
const PRZY_PODPORZE = 0.15;

/** l_0 / l w przęśle: swobodnym, skrajnym i pośrednim. */
const wPrzesle = (koncowCiaglych: number): number => (koncowCiaglych === 0 ? 1 : koncowCiaglych === 1 ? 0.85 : 0.7);

export function rozpietosciZastepcze(projekt: Pick<Projekt, 'belka' | 'przekroj'>): RozpietosciZastepcze[] {
  const { belka } = projekt;
  const L = belka.dlugosc;
  const podpory = belka.podpory.filter((p) => p.x <= L && (oparta(p) || zamocowana(p))).sort((a, b) => a.x - b.x);
  const [pierwsza] = podpory;
  const ostatnia = podpory.at(-1);

  if (!pierwsza || !ostatnia) return [];

  if (belka.przeguby?.some((g) => g.zwalnia.obrot || g.zwalnia.pion) || podpory.some((p) => !trzyma(p.wiezy.pion))) return zPrzegubami(belka, podpory);
  const lewy = pierwsza.x;
  const prawy = L - ostatnia.x;
  const wynik: RozpietosciZastepcze[] = [];
  /** Ściana działa jak lustro: belka zachowuje się przy niej tak, jakby po drugiej stronie szło takie samo przęsło albo wspornik. */
  const wspornik = (wysieg: number, p: Podpora, sasiednie: number | undefined): number =>
    (sasiednie !== undefined && oparta(p) ? PRZY_PODPORZE * sasiednie + wysieg : 2 * wysieg);

  const miedzyPodporami = kolejnePary(podpory);
  const przesla = miedzyPodporami.map(([a, b]) => b.x - a.x);
  /** Kawałek belki, który tylko przykrywa podporę, nie jest wspornikiem i niczego nie zgina w górę. */
  const maWspornik = (p: Podpora) => oparcieWProjekcie(projekt, p).belkaBiegnieTylkoW === null;
  if (lewy > 1e-6) {
    const l0 = wspornik(lewy, pierwsza, przesla[0]);
    wynik.push({ odX: 0, doX: lewy, przeslo: l0, podpora: l0 });
  }

  for (const [i, [a, b]] of miedzyPodporami.entries()) {
    const l = b.x - a.x;

    const nadPodpora = (p: Podpora, sasiednie: number | undefined, wysieg: number): number | null =>
      (zamocowana(p) ? 2 * PRZY_PODPORZE * l : sasiednie !== undefined ? PRZY_PODPORZE * (l + sasiednie) : maWspornik(p) ? PRZY_PODPORZE * l + wysieg : null);
    const konce = [nadPodpora(a, przesla[i - 1], i === 0 ? lewy : 0), nadPodpora(b, przesla[i + 1], i === przesla.length - 1 ? prawy : 0)];
    const nad = konce.filter((v) => v !== null);
    wynik.push({ odX: a.x, doX: b.x, przeslo: wPrzesle(nad.length) * l, podpora: nad.length > 0 ? Math.min(...nad) : null });
  }

  if (prawy > 1e-6) {
    const l0 = wspornik(prawy, ostatnia, przesla.at(-1));
    wynik.push({ odX: ostatnia.x, doX: L, przeslo: l0, podpora: l0 });
  }
  return wynik;
}

/** Miejsce, w którym kończy się kawałek belki: podpora, przegub, łyżwa albo wolny koniec. */
type Granica =
  | { readonly x: number; readonly rodzaj: 'podpora'; readonly podpora: Podpora }
  | { readonly x: number; readonly rodzaj: 'przegub' | 'lyzwa' | 'koniec' };

type Znak = 1 | -1;

const przeciwny = (znak: Znak): Znak => (znak === 1 ? -1 : 1);

/**
 * To samo dla belki z przegubami i łyżwami. W przegubie moment jest zerowy na pewno, więc zamiast ułamka rozpiętości mamy prawdziwą odległość.
 * Łyżwa działa jak lustro: kawałek belki zachowuje się przy niej jak połowa przęsła dwa razy dłuższego. Tam, gdzie miejsce zerowe zależy
 * od obciążenia, bierzemy krótszą odległość, bo węższa półka daje mniejszą nośność.
 */
function zPrzegubami({ dlugosc: L, przeguby = [] }: Projekt['belka'], podpory: readonly Podpora[]): RozpietosciZastepcze[] {
  const granice: Granica[] = [
    ...podpory.map((p): Granica => (trzyma(p.wiezy.pion) ? { x: p.x, rodzaj: 'podpora', podpora: p } : { x: p.x, rodzaj: 'lyzwa' })),
    ...przeguby.filter((g) => (g.zwalnia.obrot || g.zwalnia.pion) && podpory.every((p) => p.x !== g.x)).map((g): Granica => ({ x: g.x, rodzaj: g.zwalnia.obrot ? 'przegub' : 'lyzwa' })),
  ].sort((a, b) => a.x - b.x);

  const [pierwsza] = granice;

  if (pierwsza && pierwsza.x > 1e-6) granice.unshift({ x: 0, rodzaj: 'koniec' });
  const ostatnia = granice.at(-1);

  if (ostatnia && ostatnia.x < L - 1e-6) granice.push({ x: L, rodzaj: 'koniec' });
  const nadPrzegubem = (g: Granica) => przeguby.some((q) => q.x === g.x && q.zwalnia.obrot);

  /** Czy belka za tą granicą trzyma ją od obrotu, więc góra jest tu rozciągana. */
  const ciagla = (i: number, znak: Znak): boolean => {
    const g = granice[i];

    return g?.rodzaj === 'podpora' && !nadPrzegubem(g) && (zamocowana(g.podpora) || granice[i + znak] !== undefined);
  };

  /** Odległość od podpory `i` do najbliższego zera momentu w kawałku, który od niej odchodzi w stronę `znak`. */
  const doZera = (g: Granica, i: number, znak: Znak): number => {
    const dalej = granice[i + znak];

    if (!dalej) return 0;
    const l = Math.abs(dalej.x - g.x);
    switch (dalej.rodzaj) {
      case 'koniec': return l;
      case 'lyzwa': return PRZY_PODPORZE * 2 * l;
      case 'podpora': return PRZY_PODPORZE * l;
      case 'przegub': {
        // Gdy za przegubem belka jest sztywno podparta, podpiera on ten kawałek jak podpora. W przeciwnym razie to czysty wspornik.
        const za = granice[i + 2 * znak];
        return za?.rodzaj === 'podpora' && ciagla(i + 2 * znak, znak) ? Math.min(l, PRZY_PODPORZE * Math.abs(za.x - g.x)) : l;
      }

      default: return dalej satisfies never;
    }
  };

  return kolejnePary(granice).map(([a, b], i) => {
    const l = b.x - a.x;
    const konce = [{ i, znak: 1, g: a }, { i: i + 1, znak: -1, g: b }] as const;

    const nad = konce.flatMap(({ g, ...k }) => (g.rodzaj === 'podpora' && ciagla(k.i, przeciwny(k.znak))
      ? [doZera(g, k.i, k.znak) + doZera(g, k.i, zamocowana(g.podpora) ? k.znak : przeciwny(k.znak))] : []));

    const lustro = konce.some((k) => k.g.rodzaj === 'lyzwa') ? 2 : 1;
    const gorne = Math.min(2, lustro * nad.length);
    const wolny = konce.some((k) => k.g.rodzaj === 'koniec');
    const podpora = nad.length > 0 ? Math.min(...nad) : null;

    return { odX: a.x, doX: b.x, przeslo: wolny ? podpora ?? 2 * l : wPrzesle(gorne) * lustro * l, podpora: wolny ? podpora ?? 2 * l : podpora };
  });
}

/** (5.7a) z oboma ograniczeniami dla całej płyty o wysięgu `b`, mm. */
export const zCalejPlyty = (b: number, l0: number): number => Math.min(0.2 * b + 100 * l0, 200 * l0, b);

/** Największy wysięg, jaki może mieć szerokość współpracująca, 0,2·l_0, mm. */
export const najwiekszyWysieg = (l0: number): number => 200 * l0;

/** b_eff,i podanego wysięgu, mm. Kto wpisał dokładnie 0,2·l_0, nie traci szerokości przez zaokrąglenie. @param l0 w metrach */
export const wysiegWspolpracujacy = (b: number, l0: number): number => (b <= najwiekszyWysieg(l0) * (1 + 1e-9) ? b : zCalejPlyty(b, l0));

/** Półka wystająca poza środnik. */
export interface WysiegPolki {
  strona: Strona;
  /** Pole projektu z jej szerokością. */
  pole: string;
  bw: number;
  /** Wysięg z jednej strony i ile takich jest. */
  b: number;
  ile: 1 | 2;
  /** Ten sam przekrój z innym wysięgiem. */
  zmien: (p: Przekroj, wysieg: number) => Przekroj;
}

const obcyPrzekroj = (q: Przekroj): never => {
  throw new Error(`Wysięg półki należy do innego kształtu niż ${q.ksztalt}.`);
};

/** Półki, których szerokość podaje użytkownik. Płyta skrzynki między ściankami ma środniki po obu stronach i jej tu nie ma. */
export function wysiegi(p: Przekroj): WysiegPolki[] {
  switch (p.ksztalt) {
    case 'teowy':
      return [{ strona: p.polka, pole: 'przekroj.bf', bw: p.bw, b: (p.bf - p.bw) / 2, ile: 2, zmien: (q, b) => (q.ksztalt === 'teowy' ? { ...q, bf: p.bw + 2 * b } : obcyPrzekroj(q)) }];
    case 'katowy':
      return [{ strona: p.polka, pole: 'przekroj.bf', bw: p.bw, b: p.bf - p.bw, ile: 1, zmien: (q, b) => (q.ksztalt === 'katowy' ? { ...q, bf: p.bw + b } : obcyPrzekroj(q)) }];
    case 'dwuteowy':
      return [
        { strona: 'gora', pole: 'przekroj.bg', bw: p.bw, b: (p.bg - p.bw) / 2, ile: 2, zmien: (q, b) => (q.ksztalt === 'dwuteowy' ? { ...q, bg: p.bw + 2 * b } : obcyPrzekroj(q)) },
        { strona: 'dol', pole: 'przekroj.bd', bw: p.bw, b: (p.bd - p.bw) / 2, ile: 2, zmien: (q, b) => (q.ksztalt === 'dwuteowy' ? { ...q, bd: p.bw + 2 * b } : obcyPrzekroj(q)) },
      ];
    case 'skrzynkowy':
      return [{ strona: 'gora', pole: 'przekroj.wspornik', bw: p.b, b: p.wspornik, ile: 2, zmien: (q, b) => (q.ksztalt === 'skrzynkowy' ? { ...q, wspornik: b } : obcyPrzekroj(q)) }];
    case 'prostokat':
    case 'trapezowy':
      return [];
    default:
      return p satisfies never;
  }
}

/** Rozpiętość, od której zależy ściskana półka: górna pracuje w przęśle, dolna nad podporą. null = nie jest ściskana. */
export const przySciskaniu = (strona: Strona, r: RozpietosciZastepcze): number | null => (strona === 'gora' ? r.przeslo : r.podpora);

/** Rozpiętość dla półki rozciąganej: górna pęka nad podporą, dolna w przęśle. */
export const przyRozciaganiu = (strona: Strona, r: RozpietosciZastepcze): number => (strona === 'gora' ? r.podpora ?? r.przeslo : r.przeslo);

/** Zwężona półka w jednej części belki, do śladu i uwag. */
export interface ZwezonaPolka {
  strona: Strona;
  bw: number;
  /** Podany wysięg i współpracujący, mm. */
  b: number;
  bEff: number;
  ile: 1 | 2;
  l0: number;
}

/** Przekrój, w którym półka ściskana ma szerokość współpracującą. O rozciąganej mówi `rozciaganaPolka`. null = podana szerokość mieści się w granicach. */
export function zwezPolke(przekroj: Przekroj, r: RozpietosciZastepcze, rozciagana: Strona): { przekroj: Przekroj; polka: ZwezonaPolka } | null {
  const q = wysiegi(przekroj).find((p) => p.strona !== rozciagana);
  const l0 = q ? przySciskaniu(q.strona, r) : null;
  if (!q || l0 === null) return null;
  const bEff = wysiegWspolpracujacy(q.b, l0);
  if (bEff >= q.b) return null;
  const { strona, bw, b, ile, zmien } = q;
  return { przekroj: zmien(przekroj, bEff), polka: { strona, bw, b, bEff, ile, l0 } };
}

/**
 * Rozciągana półka na odcinku belki. Jej współpracująca część wyznacza, ile betonu pęka razem ze środnikiem, bo 5.3.2.1 dotyczy wszystkich stanów
 * granicznych, i na jakiej szerokości mają leżeć pręty, 9.2.1.2(2). Odcinek może sięgać kilku podpór, więc liczy się najszersza.
 * null = po tej stronie nie ma półki.
 */
export function rozciaganaPolka(przekroj: Przekroj, rozpietosci: readonly RozpietosciZastepcze[], odcinek: { odX: number; doX: number }, strona: Strona): ZwezonaPolka | null {
  const q = wysiegi(przekroj).find((p) => p.strona === strona && p.b > 0);
  if (!q) return null;
  const { bw, b, ile } = q;
  return rozpietosci.filter((r) => r.odX < odcinek.doX && r.doX > odcinek.odX)
    .map((r) => przyRozciaganiu(strona, r)).map((l0): ZwezonaPolka => ({ strona, bw, b, ile, l0, bEff: wysiegWspolpracujacy(b, l0) }))
    .reduce((a, p) => (p.bEff > a.bEff ? p : a), { strona, bw, b, ile, l0: 0, bEff: 0 });
}

export const calaSzerokosc = ({ bw, ile }: Pick<ZwezonaPolka, 'bw' | 'ile'>, wysieg: number): number => bw + ile * wysieg;

const mm = (v: number): string => pl(v);
const zakres = (wartosci: readonly number[]): string => {
  const [min, max] = [Math.min(...wartosci), Math.max(...wartosci)];
  return mm(min) === mm(max) ? `${mm(min)} mm` : `od ${mm(min)} do ${mm(max)} mm, zależnie od przęsła`;
};
const NAZWA: Record<Strona, string> = { dol: 'Dolna półka', gora: 'Górna półka' };

/**
 * Co program zrobił z podaną szerokością półki.
 * @param liczyCala belka zginana też w bok albo liczona z uproszczeniem bierze całą podaną półkę, więc tylko o tym mówi
 */
export function uwagiWspolpracy(projekt: Projekt, rozpietosci: readonly RozpietosciZastepcze[], liczyCala: boolean): Uwaga[] {
  const zPozarem = projekt.pozar ? ' Pożar liczy z całą podaną półką.' : '';
  return wysiegi(projekt.przekroj).flatMap((q): Uwaga[] => {
    const czesci = rozpietosci.flatMap((r) => {
      const l0 = przySciskaniu(q.strona, r);
      return l0 === null ? [] : [{ l0, bEff: wysiegWspolpracujacy(q.b, l0), plyta: zCalejPlyty(q.b, l0) }];
    });
    if (czesci.length === 0 || q.b <= 0) return [];
    const zwezone = czesci.filter((c) => c.bEff < q.b);
    if (zwezone.length > 0) {
      const szerokosc = zakres(zwezone.map((c) => calaSzerokosc(q, c.bEff)));
      const granica = zakres(zwezone.map((c) => najwiekszyWysieg(c.l0)));
      const wstep = q.strona === 'gora'
        ? `${NAZWA.gora} wystaje ${mm(q.b)} mm poza środnik, a współpracować z belką może najwyżej 0,2·l0, czyli ${granica}. To cała płyta, a nie jej współpracująca część.`
        : `${NAZWA.dol} jest ściskana nad podporą, gdzie moment szybko zmienia znak, więc współpracuje tam węższa jej część: wysięg do ${granica}, a podano ${mm(q.b)} mm.`;
      return [{
        poziom: liczyCala ? 'ostrzezenie' : 'informacja', pole: q.pole,
        tresc: `${wstep} ${liczyCala ? `Ta belka zgina się też w bok i program liczy całą podaną półkę. Wpisz szerokość współpracującą b_eff: ${szerokosc}`
          : `Program liczy z szerokością współpracującą b_eff: ${szerokosc}`} (5.3.2.1, wzór (5.7a)).${liczyCala ? '' : zPozarem}`,
      }];
    }
    // Podana szerokość może być już współpracująca. Wtedy zwężenie jej jeszcze raz byłoby błędem, więc program tylko pyta.
    const watpliwe = czesci.filter((c) => c.plyta < q.b);
    if (watpliwe.length === 0) return [];
    return [{
      poziom: 'informacja', pole: q.pole,
      tresc: `Program przyjął, że podana szerokość półki to już szerokość współpracująca. Jeśli to cała szerokość płyty, wpisz ${zakres(watpliwe.map((c) => calaSzerokosc(q, c.plyta)))} (5.3.2.1, wzór (5.7a)).`,
    }];
  });
}
