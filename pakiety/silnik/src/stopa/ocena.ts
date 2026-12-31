/** Obliczenia stopy: każda kombinacja przez każdy warunek, a na liście sprawdzeń zostaje najgorsza. */
import { pl } from '../sgn/wspolne.ts';
import type { Sprawdzenie, Uwaga } from '../wyniki.ts';
import type { DaneSlupa } from '../slup/dane.ts';
import { SLABSZA_WARSTWA, type CzegoNieObejmuje } from '../zakres.ts';
import { wysokosc, type DaneStopy, type KierunekStopy } from './dane.ts';
import { katTarcia, nosnoscGruntu, obrot, podanyOpor, przesuw, staleZObuStron, type NosnoscGruntu, type Obrot, type PodanyOpor, type Przesuw } from './grunt.ts';
import { ciezarStopy, kombinacjeStopy, type CiezarStopy, type KombinacjaStopy } from './obciazenia.ts';
import { ocenPolaczenie, sprawdzeniaPolaczenia, type WynikPolaczenia } from './polaczenie.ts';
import { przebicieStopy, type PrzebicieStopy } from './przebicie.ts';
import { rysyStopy, type RysyStopy } from './rysy.ts';
import { uwagiPrzemarzania } from './przemarzanie.ts';
import { cm2, KIERUNKI_PRACY, podparcia, pretyStopy, type PretyKierunku } from './przekroje.ts';
import { numerWarstwyPod, podlozeStopy } from './podloze.ts';
import { NAJCIENSZA_PODSTAWA } from './kroki-danych.ts';
import { GRUNTY, type WarstwaGruntu } from './profil.ts';
import { maTablice, parametryZTablic, zTablic } from './z-tablic.ts';
import { nazwaWarstwy, nosnoscNajgorsza, warstwyGlebiej, type NosnoscWarstwy } from './slabsza.ts';
import { osiadanieWPrzyjetym, zalozenieOsiadania } from './grunt-przyjety.ts';
import { osiadanieStopy, type BrakOsiadania, type OsiadanieStopy } from './osiadanie.ts';
import { wyparcieDna, type WyparcieDna } from './wyparcie.ts';
import { zakotwienieStopy, type ZakotwienieStopy } from './zakotwienie.ts';
import { kierunkiPretow, rozstawPretow, scinanieStopy, zginanieStopy, type ScinanieStopy, type ZginanieStopy } from './zginanie.ts';
import { bezCuPodStopa, ocenyStopy, zakresStopy, znaGlebiej, type SprawdzenieStopy } from './zakres.ts';

/** Wynik warunku w kombinacji, w której jest najgorzej. `kombinacja` to numer w `WynikStopy.kombinacje`. */
export type Najgorszy<T> = T & { kombinacja: number };

export interface WynikGruntu {
  /** Droga z podanym oporem. null = grunt opisują parametry. */
  opor: Najgorszy<PodanyOpor> | null;
  zOdplywem: Najgorszy<NosnoscGruntu> | null;
  bezOdplywu: Najgorszy<NosnoscGruntu> | null;
  warstwy: readonly Najgorszy<NosnoscWarstwy>[];
  slabsza: Najgorszy<NosnoscWarstwy> | null;
  wyparcie: WyparcieDna | null;
  osiadanie: OsiadanieStopy | null;
  /** Najgorszy z warunków z odpływem i bez. null = nie ma siły poziomej albo nie podano tarcia. */
  przesuw: Najgorszy<Przesuw> | null;
  obrot: Najgorszy<Obrot>;
  /** Suma |e|/bok od obciążeń stałych i pierwiastek z sumy kwadratów od wszystkich, wartości charakterystyczne. */
  rdzenOdStalych: Najgorszy<{ wartosc: number }>;
  odrywanie: Najgorszy<{ wartosc: number }>;
  rdzenZeZmiennymi: Najgorszy<{ wartosc: number }>;
}

export interface WynikStopy {
  ciezar: CiezarStopy;
  kombinacje: KombinacjaStopy[];
  prety: Record<KierunekStopy, PretyKierunku>;
  grunt: WynikGruntu;
  osiadanie: OsiadanieStopy | null;
  /** null w kierunku, w którym nic nie wystaje, albo gdy stopa się przewraca. W ławie liczy się tylko B. */
  zginanie: Record<KierunekStopy, Najgorszy<ZginanieStopy> | null>;
  zakotwienie: Record<KierunekStopy, Najgorszy<ZakotwienieStopy> | null>;
  scinanie: Najgorszy<ScinanieStopy> | null;
  /** Najgorsze podparcie. null = ława albo stopa, która się przewraca. */
  przebicie: Najgorszy<PrzebicieStopy> | null;
  polaczenie: WynikPolaczenia;
  rysy: Record<KierunekStopy, RysyStopy | null>;
  /** Kombinacja, w której grunt jest wykorzystany najbardziej. Od niej ekran zaczyna rysunek odporu. */
  miarodajna: number;
  sprawdzenia: SprawdzenieStopy[];
  nieObejmuje: CzegoNieObejmuje;
  uwagi: Uwaga[];
}

function najgorszy<T>(kombinacje: readonly KombinacjaStopy[], policz: (k: KombinacjaStopy) => T | null, miara: (w: T) => number): Najgorszy<T> | null {
  let naj: Najgorszy<T> | null = null;
  kombinacje.forEach((k, kombinacja) => {
    const w = policz(k);
    if (w !== null && (!naj || miara(w) > miara(naj))) naj = { ...w, kombinacja };
  });

  return naj;
}

const wytezenie = (w: { wytezenie: number }): number => w.wytezenie;
/** Wypadnięcie siły poza podstawę to nieskończony mimośród względny. */
const mimosrod = (dane: DaneStopy, k: KombinacjaStopy): [number, number] => {
  const { e, V } = k.charakterystyczne.efektywne;
  const { L, B } = dane.stopa.stopnie[0]!;
  return V > 0 ? [Math.abs(e.L) / L, Math.abs(e.B) / B] : [Infinity, Infinity];
};

/** Same warunki gruntu: wymiary podstawy, bez zbrojenia. Dobór woła to tysiące razy. */
export function ocenGrunt(dane: DaneStopy, kombinacje: readonly KombinacjaStopy[], zGlebszymi = true): WynikGruntu {
  const { grunt: g } = dane;
  const podloze = podlozeStopy(dane);
  const podSpodem = podloze?.warstwy[numerWarstwyPod(podloze, dane.stopa.glebokosc)];
  const warstwy = podloze === null || !zGlebszymi ? [] : warstwyGlebiej(dane, podloze).sprawdzane.map((nr) => najgorszy(kombinacje, (k) => nosnoscNajgorsza(dane, podloze, nr, k), wytezenie)!);
  const osiadanie = podloze === null || !zGlebszymi ? null : osiadanieStopy(dane, { podloze, przyjete: [] }, kombinacje);

  const tylkoStale = kombinacje.some((k) => k.mnozniki?.Q === 0) ? (k: KombinacjaStopy) => k.mnozniki?.Q === 0 : () => true;

  return {
    opor: g.rodzaj === 'opor' ? najgorszy(kombinacje, (k) => podanyOpor(dane, g, k), wytezenie) : null,
    zOdplywem: podloze && najgorszy(kombinacje, (k) => nosnoscGruntu(dane, podloze, k, 'zOdplywem'), wytezenie),
    bezOdplywu: podloze === null || podSpodem?.cu === undefined ? null : najgorszy(kombinacje, (k) => nosnoscGruntu(dane, podloze, k, 'bezOdplywu'), wytezenie),
    warstwy,
    slabsza: warstwy.toSorted((a, b) => b.wytezenie - a.wytezenie)[0] ?? null,
    wyparcie: podloze && wyparcieDna(dane, podloze),
    osiadanie: osiadanie === null || 'bezModulu' in osiadanie ? null : osiadanie,
    przesuw: najgorszy(kombinacje, (k) => {
      if (k.obliczeniowe.H === 0) return null;
      const [a, b] = [przesuw(dane, k, 'zOdplywem'), przesuw(dane, k, 'bezOdplywu')];
      return !b || (a && a.wytezenie >= b.wytezenie) ? a : b;
    }, wytezenie),
    obrot: najgorszy(kombinacje, (k) => obrot(dane, k), wytezenie)!,
    rdzenOdStalych: najgorszy(kombinacje, (k) => (tylkoStale(k) ? { wartosc: mimosrod(dane, k)[0] + mimosrod(dane, k)[1] } : null), (w) => w.wartosc)!,
    odrywanie: najgorszy(kombinacje, (k) => ({ wartosc: Math.hypot(...mimosrod(dane, k)) }), (w) => w.wartosc)!,
    rdzenZeZmiennymi: najgorszy(kombinacje, (k) => ({ wartosc: mimosrod(dane, k)[0] + mimosrod(dane, k)[1] }), (w) => w.wartosc)!,
  };
}

/** @param dane co najmniej jeden zestaw sił */
export function policzStope(dane: DaneStopy): WynikStopy {
  const ciezar = ciezarStopy(dane);
  const kombinacje = kombinacjeStopy(dane, ciezar);
  const zmierzony = ocenGrunt(dane, kombinacje);
  const osiadanie = zmierzony.osiadanie ?? osiadanieWPrzyjetym(dane, kombinacje);
  const grunt = 'bezModulu' in osiadanie ? zmierzony : { ...zmierzony, osiadanie };
  const praca = KIERUNKI_PRACY(dane);
  const wKierunkach = <T,>(f: (q: KierunekStopy) => T | null): Record<KierunekStopy, T | null> => ({ L: praca.includes('L') ? f('L') : null, B: f('B') });
  const zginanie = wKierunkach((q) => najgorszy(kombinacje, (k) => zginanieStopy(dane, ciezar, k, q), (w) => w.As + 1e-9 * w.M));
  const zakotwienie = wKierunkach((q) => najgorszy(kombinacje, (k) => zakotwienieStopy(dane, ciezar, k, q), wytezenie));
  const scinanie = praca.map((q) => najgorszy(kombinacje, (k) => scinanieStopy(dane, ciezar, k, q), wytezenie)).reduce((a, b) => (!a || (b && b.wytezenie > a.wytezenie) ? b : a), null);
  const przebicie = dane.stopa.rodzaj === 'lawa' ? null
    : podparcia(dane.stopa).map((p) => {
      let dotad = 0;
      return najgorszy(kombinacje, (k) => {
        const r = przebicieStopy(dane, ciezar, k, p, undefined, dotad);
        dotad = Math.max(dotad, r?.krytyczny?.wytezenie ?? 0);
        return r;
      }, wytezenie);
    }).reduce((a, b) => (!a || (b && b.wytezenie > a.wytezenie) ? b : a), null);
  const wynik = {
    ciezar, kombinacje, prety: pretyStopy(dane), grunt, osiadanie: grunt.osiadanie, zginanie, zakotwienie, scinanie, przebicie, polaczenie: ocenPolaczenie(dane, kombinacje), rysy: wKierunkach((q) => rysyStopy(dane, ciezar, kombinacje, q)),
    miarodajna: [grunt.opor, grunt.zOdplywem, grunt.bezOdplywu].filter((w) => w !== null).reduce((a, b) => (b.wytezenie > a.wytezenie ? b : a)).kombinacja,
  };
  return { ...wynik, sprawdzenia: sprawdzenia(dane, wynik), nieObejmuje: zakresStopy(grunt.osiadanie !== null), uwagi: [...uwagiStopy(dane, wynik), ...uwagiOsiadania(dane, osiadanie)] };
}

const wyjatkowa = ({ sytuacja }: KombinacjaStopy): { sytuacja?: 'wyjatkowa' } => (sytuacja === 'wyjatkowa' ? { sytuacja } : {});

type BezListy = Omit<WynikStopy, 'sprawdzenia' | 'nieObejmuje' | 'uwagi'>;
const NA_ZAJECIACH = 1 / 6;

const NAZWY_KIERUNKOW: Record<KierunekStopy, string> = { L: 'wzdłuż L', B: 'wzdłuż B' };

export function sprawdzeniaGruntu(dane: DaneStopy, { opor, zOdplywem, bezOdplywu, warstwy, wyparcie, osiadanie, przesuw: p, obrot: o, rdzenOdStalych, odrywanie, rdzenZeZmiennymi }: WynikGruntu, kombinacje: readonly KombinacjaStopy[]): SprawdzenieStopy[] {

  const oceny = ocenyStopy(dane);

  const { sprawdzenie, nieDotyczy } = oceny;

  const { opcje } = dane;
  const wspolne = (k: number) => ({ grupa: 'nosnosc', warunek: 'max', x: null, ...wyjatkowa(kombinacje[k]!) }) as const;
  const nosnosc = (id: 'nosnoscZOdplywem' | 'nosnoscBezOdplywu', nazwa: string, punkt: string, w: Najgorszy<NosnoscGruntu>) => sprawdzenie({
    id, nazwa, punkt, jednostka: 'kN', wartosc: w.Vd, granica: w.Rd, wytezenie: w.wytezenie, ...wspolne(w.kombinacja),
    opis: { dobrze: 'Grunt nie zostanie wypchnięty spod stopy.', zle: 'Grunt zostanie wypchnięty spod stopy. Powiększ ją albo posadów głębiej.' },
  });
  const naj = ([a, b]: readonly ['L' | 'B', 'L' | 'B']) => (o[a].dst * o[b].stb >= o[b].dst * o[a].stb ? o[a] : o[b]);
  const { dst, stb } = naj(['L', 'B']);
  return [
    ...(opor ? [sprawdzenie({
      id: 'naprezeniePodStopa', nazwa: opcje.rozklad === 'liniowy' ? 'Największe naprężenie pod stopą' : 'Średnie naprężenie pod stopą', punkt: 'EC7, 6.5.2.4', jednostka: 'kPa', wartosc: opor.sigma, granica: opor.q, ...wspolne(opor.kombinacja),
      opis: { dobrze: 'Grunt wytrzymuje nacisk stopy.', zle: 'Stopa naciska mocniej, niż pozwala podany opór gruntu. Powiększ ją.' },
    })] : []),
    ...(zOdplywem ? [nosnosc('nosnoscZOdplywem', 'Nośność gruntu z odpływem', 'EC7, 6.5.2, zał. D.4', zOdplywem)] : []),
    ...(bezOdplywu ? [nosnosc('nosnoscBezOdplywu', 'Nośność gruntu bez odpływu', 'EC7, 6.5.2, zał. D.3', bezOdplywu)] : []),
    ...warstwy.map((n) => sprawdzenie({
      id: `nosnoscWarstwy-${n.warstwa}`, nazwa: nazwaWarstwy(n), punkt: `EC7, 6.5.2.2(5), zał. ${n.warunki === 'zOdplywem' ? 'D.4' : 'D.3'}`, jednostka: 'kN', wartosc: n.Vd, granica: n.Rd, wytezenie: n.wytezenie, ...wspolne(n.kombinacja),
      opis: { dobrze: 'Ta warstwa głębiej też wytrzyma.', zle: 'Stopa przebije mocniejszy grunt i wciśnie się w słabszą warstwę. Powiększ ją albo posadów płycej, dalej od tej warstwy.' },
    })),
    ...(wyparcie ? [sprawdzenie({
      id: 'wyparcieDna', nazwa: 'Wyparcie dna wykopu', punkt: 'EC7, 10.2', jednostka: 'kPa', wartosc: wyparcie.cisnienie, granica: wyparcie.ciezar, wytezenie: wyparcie.wytezenie, grupa: 'nosnosc', warunek: 'max', x: null,
      opis: { dobrze: 'Grunt pod wykopem utrzyma wodę pod ciśnieniem.', zle: 'Woda pod ciśnieniem wypchnie dno wykopu. Posadów stopę płycej albo obniż wodę na czas budowy.' },
    })] : []),
    p ? sprawdzenie({
      id: 'przesuwStopy', nazwa: 'Przesuw', punkt: 'EC7, 6.5.3', jednostka: 'kN', wartosc: p.Hd, granica: p.Rd, wytezenie: p.wytezenie, ...wspolne(p.kombinacja),
      opis: { dobrze: 'Tarcie pod stopą trzyma ją w miejscu.', zle: 'Siła pozioma przesunie stopę. Dociąż ją, powiększ albo przejmij siłę ściągiem.' },
    }) : nieDotyczy({
      id: 'przesuwStopy', nazwa: 'Przesuw', punkt: 'EC7, 6.5.3', jednostka: 'kN', grupa: 'nosnosc', warunek: 'max',
      opis: kombinacje.some((k) => k.obliczeniowe.H > 0) && katTarcia(dane) === null ? 'Jest siła pozioma, ale nie podano kąta tarcia pod stopą, więc przesuw nie jest sprawdzony.' : 'Nie ma siły poziomej.',
    }),
    sprawdzenie({
      id: 'obrotStopy', nazwa: 'Obrót przez krawędź', punkt: 'EC7, 2.4.7.2', jednostka: 'kNm', wartosc: dst, granica: stb, wytezenie: o.wytezenie, ...wspolne(o.kombinacja),
      opis: { dobrze: 'Ciężar trzyma stopę przed przewróceniem.', zle: 'Stopa przewróci się przez krawędź. Powiększ ją w kierunku momentu.' },
    }),
    sprawdzenie({
      id: 'odrywanieStopy', nazwa: 'Odrywanie od wszystkich obciążeń', punkt: 'EC7, 6.5.4', jednostka: '', wartosc: odrywanie.wartosc, granica: 1 / 3, ...wspolne(odrywanie.kombinacja),
      opis: { dobrze: 'Co najmniej połowa podstawy dociska grunt.', zle: 'Siła jest dalej niż 1/3 szerokości od środka i stopa odrywa się za bardzo. Powiększ ją albo przesuń pod siłę.' },
    }),
    ...(osiadanie ? [sprawdzenieOsiadania(osiadanie, wspolne(osiadanie.kombinacja), oceny)] : []),
    ...(opcje.rdzenOdStalych ? [sprawdzenie({
      id: 'rdzenStopy', nazwa: 'Rdzeń od obciążeń stałych', punkt: 'zasada z zajęć', jednostka: '', wartosc: rdzenOdStalych.wartosc, granica: 1 / 6, ...wspolne(rdzenOdStalych.kombinacja), grupa: 'uzytkowalnosc',
      opis: { dobrze: 'Od obciążeń stałych cała podstawa dociska grunt.', zle: 'Już obciążenia stałe odrywają część podstawy, więc stopa będzie się powoli przechylać. Przesuń ją pod siłę albo powiększ.' },
    })] : []),
    ...(opcje.rdzenZeZmiennymi ? [sprawdzenie({
      id: 'rdzenZeZmiennymi', nazwa: 'Rdzeń od stałych i zmiennych', punkt: 'zasada z zajęć', jednostka: '', wartosc: rdzenZeZmiennymi.wartosc, granica: NA_ZAJECIACH, ...wspolne(rdzenZeZmiennymi.kombinacja), grupa: 'uzytkowalnosc',
      opis: { dobrze: 'Także ze zmiennymi cała podstawa dociska grunt.', zle: 'Ze zmiennymi część podstawy się odrywa. Eurokod na to pozwala, a zasada z zajęć nie. Powiększ stopę albo przesuń ją pod siłę.' },
    })] : []),
  ];
}

function sprawdzenia(dane: DaneStopy, w: BezListy): SprawdzenieStopy[] {

  const oceny = ocenyStopy(dane);

  const { sprawdzenie, zeroJedynkowe, nieDotyczy } = oceny;

  const { stopa, stal } = dane;
  const { zbrojenie: z } = stopa;
  const najcienszy = Math.min(z.L.srednica, z.B.srednica);
  const otulina = z.wprostNaGruncie ? 75 : 40;
  const ZLE_GORA = 'Podwyższ stopę albo daj więcej prętów.';
  return [
    ...sprawdzeniaGruntu(dane, w.grunt, w.kombinacje),
    ...(['L', 'B'] as const).flatMap((q) => {
      const r = w.zginanie[q];
      return r ? [sprawdzenie({
        id: `zginanieStopy-${q}`, nazwa: `Zginanie ${NAZWY_KIERUNKOW[q]}`, grupa: 'nosnosc', punkt: '6.1, 9.8.2.2', warunek: 'max', jednostka: 'cm²', x: null, wartosc: cm2(r.As), granica: cm2(r.AsPrzyjete), ...wyjatkowa(w.kombinacje[r.kombinacja]!),
        opis: { dobrze: 'Dolnych prętów jest dość na moment wspornika.', zle: `Dolnych prętów jest za mało na moment wspornika. ${ZLE_GORA}` },
      })] : [];
    }),
    ...(w.przebicie ? (() => {
      const { lico, krytyczny, kombinacja } = w.przebicie;
      const wspolne = { grupa: 'nosnosc', warunek: 'max', jednostka: 'MPa', x: null, ...wyjatkowa(w.kombinacje[kombinacja]!) } as const;
      return [
        krytyczny ? sprawdzenie({
          id: 'przebicieStopy', nazwa: 'Przebicie', punkt: '6.4.4(2)', wartosc: krytyczny.vEd, granica: krytyczny.vRd, ...wspolne,
          opis: { dobrze: 'Słup nie przebije stopy. Zbrojenie na przebicie nie jest potrzebne.', zle: 'Słup przebije stopę. Podwyższ ją, bo to działa najmocniej.' },
        }) : nieDotyczy({ id: 'przebicieStopy', nazwa: 'Przebicie', punkt: '6.4.4(2)', ...wspolne, opis: 'Każdy obwód wychodzi poza stopę, więc nie ma czego przebić.' }),
        sprawdzenie({
          id: 'przebiciePrzyLicu', nazwa: 'Przebicie przy licu słupa', punkt: '6.4.5(3)', wartosc: lico.vEd, granica: lico.vRd, ...wspolne,
          opis: { dobrze: 'Beton przy słupie nie zostanie zmiażdżony.', zle: 'Beton przy słupie zostanie zmiażdżony. Podwyższ stopę, powiększ słup albo weź mocniejszy beton.' },
        }),
      ];
    })() : []),
    w.scinanie ? sprawdzenie({
      id: 'scinanieStopy', nazwa: 'Ścinanie na całej szerokości', grupa: 'nosnosc', punkt: '6.2.2(1)', warunek: 'max', jednostka: 'kN', x: null, wartosc: Math.max(0, w.scinanie.VEd), granica: w.scinanie.VRdc, ...wyjatkowa(w.kombinacje[w.scinanie.kombinacja]!),
      opis: { dobrze: 'Beton przenosi ścinanie bez strzemion.', zle: `Stopa pęknie na całej szerokości. Podwyższ ją${w.scinanie.Asl === 0 && z.zagiecie === undefined ? ' albo zagnij końce prętów w górę, bo proste są za krótkie, żeby pomóc betonowi' : ''}.` },
    }) : nieDotyczy({ id: 'scinanieStopy', nazwa: 'Ścinanie na całej szerokości', grupa: 'nosnosc', punkt: '6.2.2(1)', warunek: 'max', jednostka: 'kN', opis: 'Przekrój w odległości d od słupa wypada już poza stopą.' }),
    ...(['L', 'B'] as const).flatMap((q) => {
      const r = w.zakotwienie[q];
      return r ? [sprawdzenie({
        id: `zakotwienieStopy-${q}`, nazwa: `Zakotwienie prętów ${NAZWY_KIERUNKOW[q]}`, grupa: 'nosnosc', punkt: '9.8.2.2', warunek: 'max', jednostka: 'mm', x: null, wartosc: r.lbd, granica: Math.max(0, r.dostepne), ...wyjatkowa(w.kombinacje[r.kombinacja]!),
        opis: { dobrze: 'Pręty sięgają dość blisko krawędzi, żeby się nie wyciągnąć.', zle: 'Pręty wyciągną się z betonu przy krawędzi. Weź cieńsze i gęściej albo zagnij końce w górę.' },
      })] : [];
    }),
    ...KIERUNKI_PRACY(dane).map((q) => sprawdzenieRys(w.rysy[q], q, oceny)),
    ...kierunkiPretow(dane).flatMap((q) => {
      const { wSwietle, min, osiowo, max } = rozstawPretow(dane, q);
      const zginany = w.zginanie[q];
      // Pręty rozdzielcze ławy: co najmniej 20% głównych, 9.3.1.1(2).
      const AsMin = zginany?.AsMin ?? (stopa.rodzaj === 'lawa' && q === 'L' ? 0.2 * Math.max(w.zginanie.B?.As ?? 0, w.zginanie.B?.AsMin ?? 0) * stopa.stopnie[0]!.B : 0);
      const wspolne = { grupa: 'konstrukcja', x: null } as const;
      return [
        zeroJedynkowe({ id: `minimumStopy-${q}`, nazwa: `Zbrojenie minimalne ${NAZWY_KIERUNKOW[q]}`, punkt: zginany ? '9.2.1.1(1)' : '9.3.1.1(2)', warunek: 'min', jednostka: 'cm²', wartosc: cm2(w.prety[q].As), granica: cm2(AsMin), ...wspolne,
          opis: { dobrze: 'Prętów jest co najmniej tyle, ile każe norma.', zle: 'Prętów jest mniej niż minimum. Dodaj je, żeby stopa nie pękła nagle.' } }),
        zeroJedynkowe({ id: `rozstawStopy-${q}`, nazwa: `Rozstaw prętów ${NAZWY_KIERUNKOW[q]}`, punkt: '9.3.1.1(3)', warunek: 'max', jednostka: 'mm', wartosc: osiowo, granica: max, ...wspolne,
          opis: { dobrze: 'Pręty leżą dość gęsto.', zle: 'Pręty leżą za rzadko. Weź cieńsze i więcej.' } }),
        zeroJedynkowe({ id: `odstepStopy-${q}`, nazwa: `Odstęp prętów ${NAZWY_KIERUNKOW[q]}`, punkt: '8.2(2)', warunek: 'min', jednostka: 'mm', wartosc: Math.max(0, wSwietle), granica: min, ...wspolne,
          opis: { dobrze: 'Beton zmieści się między prętami.', zle: 'Pręty leżą za gęsto i beton między nie nie wejdzie. Weź grubsze i mniej.' } }),
      ];
    }),
    ...sprawdzeniaPolaczenia(w.polaczenie, w.kombinacje, oceny),
    zeroJedynkowe({ id: 'otulinaStopy', nazwa: 'Otulina od spodu', grupa: 'konstrukcja', punkt: '4.4.1.3(4)', warunek: 'min', jednostka: 'mm', x: null, wartosc: z.otulina, granica: otulina,
      opis: { dobrze: 'Otulina chroni pręty przed wilgocią z gruntu.', zle: z.wprostNaGruncie ? 'Beton lany wprost na grunt potrzebuje 75 mm otuliny. Daj chudy beton albo grubszą otulinę.' : 'Na chudym betonie otulina ma mieć co najmniej 40 mm.' } }),
    zeroJedynkowe({ id: 'srednicaStopy', nazwa: 'Średnica prętów', grupa: 'konstrukcja', punkt: '9.8.2.1(1)', warunek: 'min', jednostka: 'mm', x: null, wartosc: najcienszy, granica: 8,
      opis: { dobrze: `Pręty ze stali ${stal.gatunek} są dość grube.`, zle: 'Pręty w stopie mają mieć co najmniej 8 mm.' } }),
  ];
}

function sprawdzenieRys(r: RysyStopy | null, q: KierunekStopy, { sprawdzenie, nieDotyczy }: ReturnType<typeof ocenyStopy>): SprawdzenieStopy {
  const wspolne = { id: `rysyStopy-${q}`, nazwa: `Rysy od spodu ${NAZWY_KIERUNKOW[q]}`, grupa: 'uzytkowalnosc', warunek: 'max', jednostka: 'mm', x: null } as const;

  if (!r) return nieDotyczy({ ...wspolne, punkt: '7.3.4 (7.8)', opis: 'Nic nie zgina tu stopy w zwykłym użytkowaniu.' });

  return sprawdzenie({
    ...wspolne, punkt: r.rysa ? '7.3.4 (7.8), tabl. 7.1N' : '7.1(2)', wartosc: r.w, granica: r.wMax,
    opis: {
      dobrze: r.rysa ? 'Rysy są wąskie, więc woda z gruntu nie dojdzie do prętów.' : `Beton od spodu nie pęknie. Zgina go najwyżej ${pl(r.MRys, 0)} kNm, a pęka przy ${pl(r.przekroj.Mcr, 0)} kNm.`,
      zle: 'Rysy od spodu są za szerokie. Daj więcej cieńszych prętów albo podwyższ stopę.',
    },
  });
}

function uwagiOsiadania(dane: DaneStopy, osiadanie: OsiadanieStopy | BrakOsiadania): Uwaga[] {
  if ('bezModulu' in osiadanie) {
    return [{ poziom: 'ostrzezenie', pole: 'grunt.warstwy', tresc: `Wpisz moduł M₀, który ma ${osiadanie.bezModulu.toLocaleLowerCase('pl')}, a program policzy osiadanie. W tablicach PN-81 go nie ma, więc trzeba go zbadać.` }];
  }

  const zalozenie = zalozenieOsiadania(dane, osiadanie);

  return zalozenie === null ? [] : [{ poziom: 'informacja', pole: 'grunt.M0', tresc: zalozenie }];
}

function sprawdzenieOsiadania(osiadanie: OsiadanieStopy, wspolne: Pick<Sprawdzenie, 'warunek' | 'x'>, { sprawdzenie }: ReturnType<typeof ocenyStopy>): SprawdzenieStopy {
  const { s, granica, przyjete } = osiadanie;

  const wynik = sprawdzenie({
    id: 'osiadanieStopy', nazwa: 'Osiadanie', punkt: 'EC7, 6.6.2, zał. H(4)', jednostka: 'mm', wartosc: s, granica, ...wspolne, grupa: 'uzytkowalnosc',
    opis: przyjete.length === 0
      ? { dobrze: 'Stopa osiądzie mniej, niż zniesie zwykła konstrukcja.', zle: 'Stopa osiądzie za bardzo. Powiększ ją albo posadów w sztywniejszym gruncie.' }
      : {
        dobrze: 'Nawet na najbardziej ściśliwym gruncie z tablic, który pasuje do podanych danych, stopa osiądzie mniej, niż zniesie zwykła konstrukcja.',
        zle: `Na najbardziej ściśliwym gruncie z tablic, który pasuje do podanych danych, stopa osiądzie ${pl(s, 1)} mm, a wolno ${pl(granica, 1)} mm. Wpisz warstwy z badań podłoża, a program policzy, ile osiądzie naprawdę.`,
      },
  });

  return przyjete.length === 0 ? wynik : { ...wynik, przyjete: 'grunt.warstwy', status: wynik.status === 'przekroczone' ? 'nieDotyczy' : wynik.status };
}

const nieznaneDlugotrwale = ({ zestawy }: DaneStopy): boolean => zestawy.some(({ sily: s }) => s.rodzaj === 'charakterystyczne' && s.psi2 === undefined && s.zRamy?.prawieStale === undefined && Math.abs(s.zmienne.V) + Math.hypot(s.zmienne.M.L, s.zmienne.M.B) > 0);

function opisPretow(prety: DaneSlupa['zbrojenie']['prety']): string {
  if (prety.uklad === 'okrag') return `${prety.liczba}⌀${pl(prety.srednica)}`;

  const { dol, gora, przod, tyl } = prety;

  return `${dol.liczba + gora.liczba + przod.liczba + tyl.liczba}⌀${pl(dol.srednica)}`;
}

function uwagiStopy(dane: DaneStopy, w: BezListy): Uwaga[] {
  const { stopa, grunt } = dane;
  const uwagi: Uwaga[] = [];
  const dodaj = (poziom: Uwaga['poziom'], pole: string, tresc: string) => uwagi.push({ poziom, pole, tresc });
  if (w.kombinacje.some((k) => !k.obliczeniowe.efektywne.odpor)) dodaj('blad', 'stopa.stopnie', 'Siła wypada poza podstawę, więc stopa się przewraca i zbrojenia nie da się policzyć. Powiększ ją albo przesuń pod siłę.');
  if (bezCuPodStopa(dane)) dodaj('ostrzezenie', 'grunt.cu', 'Nie podano wytrzymałości bez odpływu, więc nośność spoistego gruntu zaraz po obciążeniu nie jest sprawdzona.');
  if (grunt.rodzaj === 'opor' && grunt.tarcie === undefined && w.kombinacje.some((k) => k.obliczeniowe.H > 0)) dodaj('ostrzezenie', 'grunt.tarcie', 'Podaj kąt tarcia pod stopą, żeby program sprawdził przesuw.');

  const gora = Math.max(w.zginanie.L?.MGora ?? 0, w.zginanie.B?.MGora ?? 0);

  if (gora > 0) dodaj('informacja', 'stopa.zbrojenie', `Część stopy odrywa się od gruntu i wisi na słupie. Górę rozciąga moment ${pl(gora, 1)} kNm, a górnych prętów program nie dobiera.`);
  if (!znaGlebiej(grunt)) dodaj('informacja', 'grunt.slabsza', SLABSZA_WARSTWA.tresc);
  if (nieznaneDlugotrwale(dane) && KIERUNKI_PRACY(dane).some((q) => w.rysy[q]?.rysa)) dodaj('informacja', 'sily.psi2', 'Nie podano, jaka część obciążeń zmiennych działa stale, więc szerokość rys liczy się tak, jakby działały stale w całości. To wynik po bezpiecznej stronie.');

  const pretySlupa = opisPretow(w.polaczenie.slup.dane.zbrojenie.prety);

  if (w.polaczenie.skadPrety === 'najmniejsze') dodaj('informacja', 'stopa.slup', `Nie podano prętów słupa, więc program przyjął najmniejsze, które przenoszą te siły: ${pretySlupa}.`);

  if (w.polaczenie.skadPrety === 'przykladowe') dodaj('informacja', 'stopa.slup', `Pręty słupa, ${pretySlupa}, są przykładowe, bo nikt ich jeszcze nie dobrał.`);

  uwagi.push(...uwagiPrzemarzania(stopa.glebokosc, stopa.przemarzanie, jestWysadzinowy(dane)), ...uwagiProfilu(dane), ...uwagiObciazeniaTerenu(dane, w));

  const { wartosc } = w.grunt.rdzenZeZmiennymi;

  if (!dane.opcje.rdzenZeZmiennymi && wartosc > NA_ZAJECIACH && Number.isFinite(wartosc)) dodaj('informacja', 'opcje.rdzenZeZmiennymi', `Od stałych i zmiennych siła wychodzi poza rdzeń: ${pl(wartosc, 3)} przy granicy 1/6. Eurokod pozwala na 1/3, ale na zajęciach często wymaga się 1/6. Tę zasadę włącza się w założeniach.`);
  const { L, B } = stopa.stopnie[0]!;
  const h = wysokosc(stopa);
  if (stopa.rodzaj === 'stopa' && Math.max(L, B) > 2.5 * Math.min(L, B)) dodaj('informacja', 'stopa.stopnie', 'Stopa jest bardzo wydłużona i pracuje prawie jak belka. Odpór gruntu może się różnić od liniowego.');
  const wysieg = Math.max(0, ...(['L', 'B'] as const).map((q) => w.zginanie[q]?.wspornik.dlugosc ?? 0));

  if (h < NAJCIENSZA_PODSTAWA * (stopa.rodzaj === 'lawa' ? B : Math.max(L, B)) && wysieg <= 2.5 * h) dodaj('informacja', 'stopa.wysokosc', 'Stopa ma mniej niż 1/7 swojego boku wysokości. Na zajęciach uznaje się ją wtedy za podatną, a nacisk pod nią za nieliniowy.');
  if (wysieg > 2.5 * h) dodaj('ostrzezenie', 'stopa.stopnie', `Stopa jest cienka: wspornik ma ${pl(wysieg / h, 1)} jej wysokości. Ugnie się i nacisk nie będzie liniowy. Podwyższ ją.`);
  return uwagi;
}

const podStopa = ({ grunt, stopa }: DaneStopy): WarstwaGruntu | null => (grunt.rodzaj === 'profil' ? grunt.warstwy[numerWarstwyPod({ warstwy: grunt.warstwy }, stopa.glebokosc)]! : null);

function jestWysadzinowy(dane: DaneStopy): boolean {
  const warstwa = podStopa(dane);

  return warstwa === null || GRUNTY[warstwa.rodzaj].spoisty || warstwa.rodzaj === 'piasekPylasty' || warstwa.rodzaj === 'nasyp';
}

function uwagiProfilu(dane: DaneStopy): Uwaga[] {
  const { grunt, stopa } = dane;
  const warstwa = podStopa(dane);
  const uwagi: Uwaga[] = [];

  if (grunt.rodzaj !== 'opor' && grunt.woda !== undefined && grunt.woda < stopa.glebokosc) uwagi.push({ poziom: 'informacja', pole: 'stopa.glebokosc', tresc: 'Spód leży poniżej wody, więc wykop trzeba odwodnić.' });

  if (grunt.rodzaj !== 'profil' || warstwa === null) return uwagi;

  if (!NOSNE.has(GRUNTY[warstwa.rodzaj].grupa)) uwagi.push({ poziom: 'ostrzezenie', pole: 'grunt.warstwy', tresc: `Pod stopą leży ${GRUNTY[warstwa.rodzaj].nazwa.toLocaleLowerCase('pl')}. Takiego gruntu nie obciąża się bez wymiany albo wzmocnienia. Posadów stopę głębiej.` });

  const pozaWykresem = grunt.warstwy.filter(({ rodzaj, stan }) => stan !== undefined && maTablice(rodzaj) && parametryZTablic({ rodzaj, stan }) === null);

  for (const { rodzaj } of pozaWykresem) uwagi.push({ poziom: 'ostrzezenie', pole: 'grunt.stan', tresc: `${GRUNTY[rodzaj].nazwa} jest w stanie, którego nie ma na wykresach PN-81. Takie parametry trzeba zbadać.` });

  if (grunt.warstwy.some((w) => zTablic(w) !== null)) uwagi.push({ poziom: 'informacja', pole: 'grunt.stan', tresc: 'Parametry są z wykresów PN-81, a nie z badań. Norma podaje tam φ i c dla naprężeń całkowitych, a na zajęciach przyjmuje się je jako φ′ i c′. Prawdziwy projekt wymaga badań gruntu.' });

  return uwagi;
}

const NOSNE: ReadonlySet<string> = new Set(['zwirowy', 'piaszczysty', 'pylasty', 'gliniasty', 'ilasty']);

function uwagiObciazeniaTerenu(dane: DaneStopy, { grunt, kombinacje }: BezListy): Uwaga[] {
  const { naziom = 0 } = dane.stopa;
  const { zOdplywem } = grunt;

  if (naziom === 0 || staleZObuStron(dane.stopa) > 0 || !zOdplywem) {
    return [];
  }

  const podloze = podlozeStopy(dane)!;

  const zObuStron = nosnoscGruntu({ ...dane, stopa: { ...dane.stopa, naziomZObuStron: true } }, podloze, kombinacje[zOdplywem.kombinacja]!, 'zOdplywem');

  return [{
    poziom: 'informacja', pole: 'stopa.naziom',
    tresc: `Posadzka waży na stopie, ale oporu gruntu nie podnosi, bo nie zaznaczono, że leży na stałe z obu stron. Gdyby leżała, opór wyniósłby ${pl(zObuStron.Rd, 0)} zamiast ${pl(zOdplywem.Rd, 0)} kN. Wcześniej program doliczał ją zawsze.`,
  }];
}
