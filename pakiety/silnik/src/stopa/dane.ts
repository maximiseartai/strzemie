/**
 * Stopa fundamentowa: bryła, grunt, siły ze słupa i zbrojenie. Skąd wzięły się siły, wie dopiero układ, w którym stoi słup.
 *
 * Rzut ma dwa kierunki, nazwane jak na zajęciach: `L` i `B`. Środek osi leży w środku podstawy. Dodatnia siła pozioma i dodatni moment
 * dociskają krawędź po dodatniej stronie, więc M i H·h się dodają. Siła pionowa jest dodatnia w dół.
 *
 * Bryła, grunt i głębokości są w metrach, słup i pręty w milimetrach. Siły w kN i kNm, naprężenia w gruncie w kPa, w betonie w MPa.
 */
import { wGranicach } from '../dane/granice.ts';
import { z } from 'zod';
import type { Beton, Stal } from '../materialy.ts';
import type { Parametry } from '../schemat.ts';
import type { KrokZeZrodlem } from '../normy.ts';

import { zProfilGruntu } from './profil.ts';
import { zPrzemarzanie } from './przemarzanie.ts';
import type { SlupNaStopie } from './slup-na-stopie.ts';


export const KIERUNKI_STOPY = ['L', 'B'] as const;
export type KierunekStopy = (typeof KIERUNKI_STOPY)[number];
export type WKierunkach<T> = Record<KierunekStopy, T>;
export const drugi = (k: KierunekStopy): KierunekStopy => (k === 'L' ? 'B' : 'L');

const zPretyStopy = z.object({ liczba: wGranicach('pretowStopy').int(), srednica: wGranicach('srednica') });

/** Pola stopy bez warunków między nimi. Z niego element układu bierze wszystko oprócz słupa. */
export const zKsztaltStopy = z.object({
  /** Ława to pasek ściany o długości 1 m w kierunku L. */
  rodzaj: z.enum(['stopa', 'lawa']),
  /** Od spodu. Pierwszy to podstawa, następne stoją na niej, środkiem pod słupem. Jeden stopień = stopa płaska. m. */
  stopnie: z.array(z.object({ L: wGranicach('bokStopy'), B: wGranicach('bokStopy'), h: wGranicach('stopienStopy') })).min(1).max(3),
  /** mm. W ławie `L` to 1000. */
  slup: z.discriminatedUnion('ksztalt', [
    z.object({ ksztalt: z.literal('prostokat'), L: wGranicach('scianaNaLawie'), B: wGranicach('scianaNaLawie') }),
    z.object({ ksztalt: z.literal('kolo'), srednica: wGranicach('wymiar') }),
  ]),
  /** O ile środek słupa jest przesunięty od środka podstawy, m. */
  przesuniecie: z.object({ L: wGranicach('przesuniecieSlupa'), B: wGranicach('przesuniecieSlupa') }),
  /** Od terenu do spodu, m. */
  glebokosc: wGranicach('glebokosc'),
  /** Ciężar objętościowy zasypki nad stopą, kN/m³. */
  zasypka: wGranicach('zasypka'),
  naziom: wGranicach('naziom').optional(),
  naziomZObuStron: z.boolean().optional(),
  naziomZmienny: wGranicach('naziom').optional(),
  przemarzanie: zPrzemarzanie.optional(),
  /** Jak wysoko nad spodem podano siły, m. Od tego zależy ramię siły poziomej. Brak = na wierzchu stopy. */
  poziomSil: wGranicach('glebokosc').optional(),
  zbrojenie: z.object({
    /** Otulina nominalna dolnych prętów, mm. */
    otulina: wGranicach('otulina'),
    /** Czy beton leży wprost na gruncie, bez chudego betonu. Brak = na chudym betonie. */
    wprostNaGruncie: z.boolean().optional(),
    /** Pręty biegnące w tym kierunku leżą najniżej. */
    dolem: z.enum(KIERUNKI_STOPY),
    /** Pręty biegnące w danym kierunku, rozłożone równo na całej szerokości. */
    L: zPretyStopy,
    B: zPretyStopy,
    /** Długość pionowego końca zagiętych prętów, mm. Brak = pręty proste. */
    zagiecie: wGranicach('zagiecie').optional(),
  }),
});

export const zStopa = zKsztaltStopy.superRefine((s, ctx) => {
  const zle = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  const c = wymiarySlupa(s.slup);
  s.stopnie.forEach((stopien, i) => {
    const wyzszy = s.stopnie[i + 1] ?? { L: c.L, B: c.B };
    for (const k of KIERUNKI_STOPY) {
      const wystaje = wyzszy[k] / 2 + (i === 0 ? Math.abs(s.przesuniecie[k]) : 0) > stopien[k] / 2 + 1e-9;
      if (wystaje) zle(['stopnie', i, k], i === s.stopnie.length - 1 ? 'Słup wystaje poza stopę.' : 'Wyższy stopień wystaje poza niższy.');
    }
  });
  if (wysokosc(s) > s.glebokosc + 1e-9) zle(['glebokosc'], 'Stopa wystaje ponad teren. Zwiększ głębokość albo zmniejsz wysokość.');
  if (s.poziomSil !== undefined && s.poziomSil < wysokosc(s) - 1e-9) zle(['poziomSil'], 'Siły nie mogą działać wewnątrz stopy.');
  if (s.rodzaj === 'lawa' && (s.stopnie.some((p) => p.L !== 1) || s.slup.ksztalt !== 'prostokat' || s.slup.L !== 1000 || s.przesuniecie.L !== 0)) {
    zle(['rodzaj'], 'Ława to pasek ściany o długości 1 m.');
  }
});
export type Stopa = z.infer<typeof zStopa>;

const tarcie = wGranicach('tarciePodStopa').optional();

const zSlabszaWarstwa = z.object({
  strop: wGranicach('glebokosc'),
  ciezar: wGranicach('ciezarGruntu'),
  fi: wGranicach('katTarcia'),
  c: wGranicach('spojnosc'),
  cu: wGranicach('bezOdplywu').optional(),
});
export const zGrunt = z.discriminatedUnion('rodzaj', [
  /** Opór podany w dokumentacji geotechnicznej albo w temacie zadania. */
  z.object({
    rodzaj: z.literal('opor'),
    /** kPa. */
    q: wGranicach('oporGruntu'),
    /** `obliczeniowy` porównuje się z siłami obliczeniowymi, `dopuszczalny` z charakterystycznymi. */
    wartosc: z.enum(['obliczeniowy', 'dopuszczalny']),
    /** Kąt tarcia między stopą a gruntem, stopnie. Brak = przesuwu nie sprawdzamy. */
    tarcie,
  }),
  /** Parametry charakterystyczne do wzorów załącznika D Eurokodu 7. */
  z.object({
    rodzaj: z.literal('parametry'),
    /** kN/m³, obok stopy i pod nią. */
    ciezar: wGranicach('ciezarGruntu'),
    /** Pod stopą, gdy jest tam inny grunt. Brak = ten sam. */
    ciezarPod: wGranicach('ciezarGruntu').optional(),
    /** φ′, stopnie. */
    fi: wGranicach('katTarcia'),
    /** c′, kPa. */
    c: wGranicach('spojnosc'),
    /** Wytrzymałość na ścinanie bez odpływu, kPa. Brak = grunt sypki, woda od razu odpływa. */
    cu: wGranicach('bezOdplywu').optional(),
    /** Brak = 2/3 φ′. */
    tarcie,
    /** Głębokość zwierciadła wody od terenu, m. Brak = wody nie ma. */
    woda: wGranicach('odTerenu').optional(),
    slabsza: zSlabszaWarstwa.optional(),
  }),
  zProfilGruntu,
]);
export type Grunt = z.infer<typeof zGrunt>;

const zPoziome = z.object({ L: wGranicach('sila'), B: wGranicach('sila') });
const zMomenty = z.object({ L: wGranicach('moment'), B: wGranicach('moment') });
/** Siły z jednego układu obciążeń. */
export const zSilyStopy = z.object({ V: wGranicach('sila'), H: zPoziome, M: zMomenty, T: wGranicach('moment').optional() });
export type SilyStopy = z.infer<typeof zSilyStopy>;
export const SILY_ZEROWE: SilyStopy = { V: 0, H: { L: 0, B: 0 }, M: { L: 0, B: 0 } };

/**
 * Siły na stopę z reakcji podpory w układzie, w którym L leży wzdłuż osi x, a B wzdłuż z. Reakcja działa na słup, a na stopę to samo
 * w przeciwną stronę. Momenty układu są prawoskrętne, a tutaj dodatni dociska dodatnią krawędź.
 */
export const silyZReakcji = ({ sila: [x, y, z], moment: [wokolX, wokolY, wokolZ] }: { sila: readonly [number, number, number]; moment: readonly [number, number, number] }): SilyStopy =>
  ({ V: y, H: { L: -x, B: -z }, M: { L: wokolZ, B: -wokolX }, ...(wokolY !== 0 && { T: -wokolY }) });

/**
 * Siły, które występują naraz, jak zestaw w słupie. Zmienne są już zsumowane z ψ₀ obciążeń towarzyszących. Największe V i największe M
 * z różnych układów to dwa zestawy.
 */
export const zZestawSilStopy = z.object({
  id: z.string().min(1).max(40),
  nazwa: z.string().max(120),
  sytuacja: z.enum(['trwala', 'wyjatkowa']),
  sily: z.discriminatedUnion('rodzaj', [
    /** `psi0` do (6.10a). Brak = 1, czyli zwykłe (6.10). */
    z.object({
      rodzaj: z.literal('charakterystyczne'), stale: zSilyStopy, zmienne: zSilyStopy, psi0: wGranicach('czescZmiennych').optional(), psi2: wGranicach('czescZmiennych').optional(),
      /**
       * Kombinacja, którą wybrała już rama: jej siły obliczeniowe i mnożnik obciążeń stałych, ten sam dla ciężaru stopy. Zastępuje układy
       * z obciążeniem zmiennym, które stopa składa sama. Brak = składa je sama.
       */
      zRamy: z.object({ razem: zSilyStopy, G: wGranicach('wspolczynnikGruntu'), prawieStale: zSilyStopy.optional() }).optional(),
    }),
    /** N_Ed i M_Ed przepisane z zadania. `srednia` zamienia je na charakterystyczne, brak = 1,4. */
    z.object({ rodzaj: z.literal('obliczeniowe'), razem: zSilyStopy, srednia: wGranicach('sredniWspolczynnik').optional() }),
  ]),
});
export type ZestawSilStopy = z.infer<typeof zZestawSilStopy>;

/** Załącznik krajowy do PN-EN 1997-1 (Ap2:2010), podejście obliczeniowe 2*. Co potwierdzono, mówi docs/STOPA.md. */
export const WSPOLCZYNNIKI_GRUNTU_PL = {
  /** Wypieranie i przesuw, zestaw R2. */
  gammaRv: 1.4, gammaRh: 1.1,
  /** Obrót, stan EQU: stałe utrzymujące i przewracające, zmienne przewracające. */
  gammaGstb: 0.9, gammaGdst: 1.1, gammaQdst: 1.5,
} as const;
export const zWspolczynnikiGruntu = z.object({ gammaRv: wGranicach('wspolczynnikGruntu'), gammaRh: wGranicach('wspolczynnikGruntu'), gammaGstb: wGranicach('wspolczynnikGruntu'), gammaGdst: wGranicach('wspolczynnikGruntu'), gammaQdst: wGranicach('wspolczynnikGruntu') });
export type WspolczynnikiGruntu = z.infer<typeof zWspolczynnikiGruntu>;

export const zOpcjeStopy = z.object({
  /** Gdzie zaczyna się wspornik: 0,15 szerokości słupa w głąb od lica albo w licu. */
  przekroj: z.enum(['wGlebi', 'lico']),
  /** Prostokątny wspornik obejmuje całą szerokość stopy, trapezowy tylko pole między narożami słupa i stopy. */
  wsporniki: z.enum(['prostokatne', 'trapezowe']),
  /** Co porównać z podanym oporem: największe naprężenie przy krawędzi czy średnie na polu efektywnym. */
  rozklad: z.enum(['liniowy', 'efektywny']),
  /** Czy od samych obciążeń stałych cała podstawa ma dociskać grunt. */
  rdzenOdStalych: z.boolean(),
  rdzenZeZmiennymi: z.boolean(),
  odprezenie: z.enum(['sztywne', 'wiotkie', 'pominiete']),
  najwiekszeOsiadanie: wGranicach('najwiekszeOsiadanie'),
  /** Ramię sił w przekroju jako część d. Gdy z równowagi wychodzi mniejsze, liczy się mniejsze. */
  ramie: wGranicach('ramie'),
});
export type OpcjeStopy = z.infer<typeof zOpcjeStopy>;
export const OPCJE_STOPY: OpcjeStopy = { przekroj: 'wGlebi', wsporniki: 'prostokatne', rozklad: 'liniowy', rdzenOdStalych: true, rdzenZeZmiennymi: false, odprezenie: 'sztywne', najwiekszeOsiadanie: 50, ramie: 0.9 };

export interface DaneStopy {
  stopa: Stopa;
  grunt: Grunt;
  beton: Beton;
  stal: Stal;
  /** Żelbet, kN/m³. */
  ciezar: number;
  /** mm. */
  kruszywo: number;
  parametry: Parametry;
  wspolczynniki: WspolczynnikiGruntu;
  zestawy: readonly ZestawSilStopy[];
  opcje: OpcjeStopy;
  slupNaStopie?: SlupNaStopie;
}

/** Kroki dotyczące jednej rzeczy, którą ekran podświetla. */
export interface CzescStopy {
  nazwa: string;
  kroki: KrokZeZrodlem[];
}

export interface RozdzialStopy {
  id: 'dane' | 'obciazenia' | 'naprezenia' | 'grunt' | 'warstwy' | 'osiadanie' | 'przesuw' | 'zginanie' | 'zakotwienie' | 'przebicie' | 'scinanie' | 'rysy' | 'polaczenie';
  tytul: string;
  /** Dlaczego rozdział jest pusty albo niepełny. null = nic nie brakuje. */
  uwaga: string | null;
  czesci: CzescStopy[];
}

// --- Wymiary, m ---

export const wysokosc = ({ stopnie }: Pick<Stopa, 'stopnie'>): number => stopnie.reduce((s, p) => s + p.h, 0);

/** Boki słupa, m. Koło zastępuje kwadrat o tym samym polu, tak jak przy momentach liczy się je zwykle na zajęciach. */
export function wymiarySlupa(slup: Stopa['slup']): WKierunkach<number> & { pole: number } {
  if (slup.ksztalt === 'prostokat') return { L: slup.L / 1e3, B: slup.B / 1e3, pole: (slup.L * slup.B) / 1e6 };
  const pole = (Math.PI * slup.srednica ** 2) / 4e6;
  return { L: Math.sqrt(pole), B: Math.sqrt(pole), pole };
}
