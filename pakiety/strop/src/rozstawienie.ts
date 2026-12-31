/**
 * Rozstawienie stropu: prostokąt hali i dwie siatki linii. Z nich wychodzą rozpiętości, wymiary wstępne i zużycie betonu, czyli to, co na
 * zajęciach oddaje się jako dwa warianty do porównania. Gotowy wariant zamienia się w teczkę.
 */
import { betonKlasy, nowyProjekt, smukloscPodstawowa, stalGatunku, type GatunekStali, type IdOddzialywania, type KlasaBetonu, type Parametry, type Warstwa } from '@strzemie/silnik';
import { ciezarPodlogi, jednaLiczba } from './podloga.ts';
import { pl } from '@strzemie/silnik/zapis';

export interface Hala {
  /** W osiach ścian albo słupów skrajnych, m. */
  dlugosc: number;
  szerokosc: number;
  /** Co stoi na obwodzie: ściany, które niosą krawędź stropu, albo słupy z belkami. */
  brzeg: 'sciany' | 'slupy';
}

/** Linie są w środku hali, bez krawędzi. Mierzy się je od lewego dolnego naroża, m. */
export interface Rzut extends Hala {
  /** Bok hali, wzdłuż którego biegną podciągi. Żebra biegną w poprzek. */
  podciagi: 'dlugosc' | 'szerokosc';
  /** Osie podciągów, w poprzek nich. */
  osiePodciagow: number[];
  /** Osie słupów i żeber, wzdłuż podciągu. */
  osieSlupow: number[];
  osieZeber: number[];
}

/** Z czego i na co projektuje się strop. Obciążenia charakterystyczne, kN/m². */
export interface Zalozenia {
  /** Podłoga bez płyty. */
  warstwy: readonly Warstwa[];
  q: number;
  dzialanie: IdOddzialywania;
  beton: KlasaBetonu;
  stal: GatunekStali;
  otulinaPlyty: number;
  otulinaBelek: number;
  /** m. */
  wysokoscSlupa: number;
  /** Obliczeniowy opór gruntu, kPa. */
  oporGruntu: number;
  parametry: Parametry;
}

export const zalozeniaDomyslne = (): Zalozenia => {
  const { materialy, parametry } = nowyProjekt();
  return { warstwy: jednaLiczba(1.5), q: 5, dzialanie: 'D', beton: materialy.beton, stal: materialy.stalPodluzna, otulinaPlyty: 20, otulinaBelek: 25, wysokoscSlupa: 4, oporGruntu: 250, parametry };
};

/** Granice rozsądnych rozpiętości, m. Żebra i podciągi: L/d z tablicy 7.4N przy zwykłych wysokościach. Płyta: żeby wystarczyło 8 do 12 cm. */
export const ZWYKLE_ROZPIETOSCI = { plyta: [1.8, 2.7], zebro: [5, 7], podciag: [5.4, 8.1] } as const;
/** Belka na ekranie ma najwyżej 8 podpór, więc dłuższą halę dzieli dylatacja. */
const NAJWIECEJ_PRZESEL = 7;

export const rowneOsie = (dlugosc: number, przesel: number): number[] => Array.from({ length: przesel - 1 }, (_, i) => (dlugosc * (i + 1)) / przesel);
const ilePrzesel = (dlugosc: number, [od, dokad]: readonly [number, number]): number => Math.max(1, Math.round(dlugosc / ((od + dokad) / 2)));

/** Dwa warianty z równymi przęsłami: podciągi wzdłuż hali i w poprzek. To punkt wyjścia do przesuwania linii. */
export function dwaWarianty(hala: Hala): [Rzut, Rzut] {
  const wariant = (podciagi: Rzut['podciagi']): Rzut => {
    const [wzdluz, wPoprzek] = podciagi === 'dlugosc' ? [hala.dlugosc, hala.szerokosc] : [hala.szerokosc, hala.dlugosc];
    const przeslaPodciagu = ilePrzesel(wzdluz, ZWYKLE_ROZPIETOSCI.podciag);
    // Żebro stoi też na osi słupa, więc każde przęsło podciągu dzieli się na równe pola.
    const pola = przeslaPodciagu * ilePrzesel(wzdluz / przeslaPodciagu, ZWYKLE_ROZPIETOSCI.plyta);
    return { ...hala, podciagi, osiePodciagow: rowneOsie(wPoprzek, ilePrzesel(wPoprzek, ZWYKLE_ROZPIETOSCI.zebro)), osieSlupow: rowneOsie(wzdluz, przeslaPodciagu), osieZeber: rowneOsie(wzdluz, pola) };
  };
  return [wariant('dlugosc'), wariant('szerokosc')];
}

/** Osie wszystkich elementów w układzie podciągu: `x` wzdłuż niego, `z` w poprzek. */
export interface Siatka {
  Lx: number;
  Lz: number;
  /** Podpory płyty, żebra i podciągu, od krawędzi do krawędzi. */
  plyta: number[];
  zebro: number[];
  podciag: number[];
  /** Osie samych żeber, podciągów i słupów. Na ścianach ich nie ma. */
  zebra: number[];
  podciagi: number[];
  slupy: number[];
}

export function siatkaRzutu(r: Rzut): Siatka {
  const [Lx, Lz] = r.podciagi === 'dlugosc' ? [r.dlugosc, r.szerokosc] : [r.szerokosc, r.dlugosc];
  const wSrodku = (osie: readonly number[], L: number) => [...new Set(osie.map((v) => Math.round(v * 1e6) / 1e6))].filter((v) => v > 0.05 && v < L - 0.05).sort((a, b) => a - b);
  const [zebra, podciagi, slupy] = [wSrodku(r.osieZeber, Lx), wSrodku(r.osiePodciagow, Lz), wSrodku(r.osieSlupow, Lx)];
  const zBrzegiem = (osie: number[], L: number) => [0, ...osie, L];
  const sameElementy = (osie: number[], L: number) => (r.brzeg === 'slupy' ? zBrzegiem(osie, L) : osie);
  return {
    Lx, Lz, plyta: zBrzegiem(zebra, Lx), zebro: zBrzegiem(podciagi, Lz), podciag: zBrzegiem(slupy, Lx),
    zebra: sameElementy(zebra, Lx), podciagi: sameElementy(podciagi, Lz), slupy: sameElementy(slupy, Lx),
  };
}

export const przesla = (osie: readonly number[]): number[] => osie.slice(1).map((v, i) => v - osie[i]!);

/** Wysokość z dwóch warunków. Decyduje większa, a między nimi widać, na ile strop jest smukły, a na ile obciążony. mm. */
export interface WymiarBelki {
  b: number;
  h: number;
  hSmuklosc: number;
  hMoment: number;
}

export interface Wariant {
  siatka: Siatka;
  rozpietosci: { plyta: number[]; zebro: number[]; podciag: number[] };
  wymiary: { plyta: WymiarBelki; zebro: WymiarBelki; podciag: WymiarBelki; /** Bok słupa, mm. */ slup: number; /** m. */ stopa: { B: number; wysokosc: number } };
  /** m³. Żebra i podciągi bez płyty nad nimi. `strop` to płyta, żebra i podciągi, czyli to, co porównuje się na zajęciach. */
  beton: { plyta: number; zebra: number; podciagi: number; slupy: number; stopy: number; strop: number; razem: number };
  ile: { zebra: number; podciagi: number; slupy: number };
  /** Co jest poza zwykłym zakresem. */
  uwagi: string[];
}

/** Stopnie zbrojenia, które zakłada się na początku: dla żebra i podciągu z przykładu w research/22c, 3.1, dla płyty z tablicy 7.4N. */
const RO = { plyta: 0.005, zebro: 0.012, podciag: 0.015 } as const;
/** Średnice, od których zwykle zaczyna się zbrojenie, mm. */
const FI = { plyta: 8, belka: 20, strzemie: 8 } as const;

/** Spód stopy od poziomu posadzki, m, i grunt nad nią, kN/m³, dopóki nikt nie wpisze własnych. */
export const GLEBOKOSC_STOPY = 1.2;
export const ZASYPKA = 18;

/** 7.4.2: przęsło swobodne 1,0, skrajne 1,3, środkowe 1,5. */
const K = { swobodne: 1, skrajne: 1.3, srodkowe: 1.5 } as const;
const wGore = (v: number, krok: number): number => Math.ceil(v / krok - 1e-9) * krok;

export function policzWariant(rzut: Rzut, z: Zalozenia): Wariant {
  const siatka = siatkaRzutu(rzut);
  const rozpietosci = { plyta: przesla(siatka.plyta), zebro: przesla(siatka.zebro), podciag: przesla(siatka.podciag) };
  const { fck } = betonKlasy(z.beton);
  const fcd = (z.parametry.alfaCC * fck) / z.parametry.gammaC;
  const fyd = stalGatunku(z.stal).fyk / z.parametry.gammaS;
  const { gammaGsup, gammaQ, ksi, kombinacja } = z.parametry;
  const gammaG = kombinacja === '6.10' ? gammaGsup : ksi * gammaGsup;

  const zeSmuklosci = (przeslaElementu: number[], ro: number): number => Math.max(...przeslaElementu.map((L, i) => {
    const k = przeslaElementu.length === 1 ? K.swobodne : i === 0 || i === przeslaElementu.length - 1 ? K.skrajne : K.srodkowe;
    return (L * 1000) / smukloscPodstawowa({ K: k, fck, ro, roPrim: 0 });
  }));
  /** @param q kN/m, obliczeniowe. Moment 0,1·q·l², a w belce swobodnej 0,125·q·l². */
  const zMomentu = (przeslaElementu: number[], ro: number, q: number, b: number): number => {
    const L = Math.max(...przeslaElementu);
    const xi = Math.min((ro * fyd) / fcd, 0.45);
    return Math.sqrt(((przeslaElementu.length === 1 ? 0.125 : 0.1) * q * L ** 2 * 1e6) / (xi * (1 - xi / 2) * fcd * b));
  };

  const podloga = ciezarPodlogi(z.warstwy);
  const naM2 = (gPlyty: number) => gammaG * (podloga + gPlyty) + gammaQ * z.q;
  const plyta = ((): WymiarBelki => {
    const a = z.otulinaPlyty + FI.plyta / 2;
    const hSmuklosc = zeSmuklosci(rozpietosci.plyta, RO.plyta) + a;
    const hMoment = zMomentu(rozpietosci.plyta, RO.plyta, naM2(hSmuklosc * 0.025), 1000) + a;
    return { b: 1000, h: Math.max(80, wGore(Math.max(hSmuklosc, hMoment), 10)), hSmuklosc, hMoment };
  })();
  const obliczeniowe = naM2(plyta.h * 0.025);
  const belka = (przeslaElementu: number[], ro: number, pasmo: number): WymiarBelki => {
    const a = z.otulinaBelek + FI.strzemie + FI.belka / 2;
    const hSmuklosc = zeSmuklosci(przeslaElementu, ro) + a;
    let wynik: WymiarBelki = { b: 200, h: 0, hSmuklosc, hMoment: 0 };
    // Szersza belka może być niższa, więc szukamy pierwszej o zwykłych proporcjach.
    for (let b = 200; b <= 600; b += 50) {
      const wlasny = gammaG * b * Math.max(hSmuklosc, 1.5 * b) * 1e-6 * 25;
      const hMoment = zMomentu(przeslaElementu, ro, obliczeniowe * pasmo + wlasny, b) + a;
      wynik = { b, h: Math.max(plyta.h + 150, wGore(Math.max(hSmuklosc, hMoment), 50)), hSmuklosc, hMoment };
      if (wynik.h <= 2.5 * b) break;
    }
    return wynik;
  };
  /** Szerokość stropu, z której zbiera najbardziej obciążona belka. */
  const pasmo = (osie: number[], brzeg: boolean): number => {
    const l = przesla(osie);
    return Math.max(...l.slice(1).map((v, i) => (v + l[i]!) / 2), brzeg ? Math.max(l[0]!, l.at(-1)!) / 2 : 0, l.length === 1 ? l[0]! / 2 : 0);
  };
  const naBrzegu = rzut.brzeg === 'slupy';
  const zebro = belka(rozpietosci.zebro, RO.zebro, pasmo(siatka.plyta, naBrzegu));
  const podciag = belka(rozpietosci.podciag, RO.podciag, pasmo(siatka.zebro, naBrzegu));

  const pole = pasmo(siatka.zebro, naBrzegu) * pasmo(siatka.podciag, naBrzegu);
  const N = pole * obliczeniowe * 1.1;
  // 1% stali i zapas na moment i smukłość.
  const slup = Math.max(250, wGore((z.wysokoscSlupa * 1000) / 15, 50), wGore(Math.sqrt((N * 1e3) / (0.8 * (fcd + 0.01 * fyd))), 50));
  const wysokoscStopy = (B: number) => Math.max(0.3, wGore((B - slup / 1000) / 3, 0.05));
  let B = 0.8;
  // Na stopie leży jeszcze zasypka, a to tyle co kilkanaście centymetrów jej boku.
  const naMetrze = (h: number) => h * 25 + Math.max(0, GLEBOKOSC_STOPY - h) * ZASYPKA;
  while (N + gammaG * B * B * naMetrze(wysokoscStopy(B)) > z.oporGruntu * B * B && B < 12) B = Math.round((B + 0.1) * 10) / 10;
  const stopa = { B, wysokosc: Math.round(wysokoscStopy(B) * 100) / 100 };

  const { Lx, Lz } = siatka;
  const ile = { zebra: siatka.zebra.length, podciagi: siatka.podciagi.length, slupy: siatka.podciagi.length * siatka.slupy.length };
  const m3 = (b: number, h: number, L: number) => b * h * 1e-6 * L;
  const beton = {
    plyta: Lx * Lz * (plyta.h / 1000),
    zebra: ile.zebra * m3(zebro.b, zebro.h - plyta.h, Lz - (ile.podciagi * podciag.b) / 1000),
    podciagi: ile.podciagi * m3(podciag.b, podciag.h - plyta.h, Lx),
    slupy: ile.slupy * m3(slup, slup, z.wysokoscSlupa),
    stopy: ile.slupy * stopa.B ** 2 * stopa.wysokosc,
  };
  const strop = beton.plyta + beton.zebra + beton.podciagi;
  return {
    siatka, rozpietosci, wymiary: { plyta, zebro, podciag, slup, stopa }, ile, beton: { ...beton, strop, razem: strop + beton.slupy + beton.stopy },
    uwagi: uwagiWariantu(rozpietosci, siatka, { zebro, podciag }),
  };
}

const m = (v: number): string => pl(v, 2);

function uwagiWariantu(rozpietosci: Wariant['rozpietosci'], s: Siatka, { zebro, podciag }: Pick<Wariant['wymiary'], 'zebro' | 'podciag'>): string[] {
  const OPISY = { plyta: ['Płyta', 'Będzie gruba i ciężka.'], zebro: ['Żebro', 'Będzie wysokie i ciężkie.'], podciag: ['Podciąg', 'Będzie wysoki i ciężki.'] } as const;
  const zakresy = (Object.keys(OPISY) as (keyof typeof OPISY)[]).flatMap((k) => {
    const [nazwa, zaDlugo] = OPISY[k];
    const [od, dokad] = ZWYKLE_ROZPIETOSCI[k];
    const L = Math.max(...rozpietosci[k]);
    return [
      ...(L > dokad + 1e-6 ? [`${nazwa} ma przęsło ${m(L)} m, a zwykle najwyżej ${m(dokad)} m. ${zaDlugo}`] : []),
      ...(L < od - 1e-6 ? [`${nazwa} ma najdłuższe przęsło ${m(L)} m, a zwykle od ${m(od)} m. Elementów będzie dużo.`] : []),
      ...(k !== 'plyta' && rozpietosci[k].length > NAJWIECEJ_PRZESEL ? [`${nazwa} ma ${rozpietosci[k].length} przęseł. Podziel halę dylatacją, bo program liczy najwyżej ${NAJWIECEJ_PRZESEL}.`] : []),
    ];
  });
  const [krotkie, dlugie] = [Math.min(...rozpietosci.zebro), Math.max(...rozpietosci.plyta)];
  const brakuje = s.slupy.filter((x) => x > 0.05 && x < s.Lx - 0.05 && !s.zebra.some((q) => Math.abs(q - x) < 0.01));
  return [
    ...zakresy,
    ...(krotkie < 2 * dlugie - 1e-6 ? [`Pole płyty ${m(dlugie)} × ${m(krotkie)} m jest za mało wydłużone. Poniżej 2 : 1 płyta pracuje w dwóch kierunkach (5.3.1(5)), a tu liczymy jeden.`] : []),
    ...(podciag.h < zebro.h ? ['Podciąg wyszedł niższy od żebra, więc żebro nie ma się na czym oprzeć. Zmień rozstaw słupów albo podciągów.'] : []),
    ...(brakuje.length > 0 ? ['Nad słupem nie ma żebra, więc rama jest w tym miejscu słabiej usztywniona. Zwykle stawia się żebro na osi słupów.'] : []),
  ];
}
