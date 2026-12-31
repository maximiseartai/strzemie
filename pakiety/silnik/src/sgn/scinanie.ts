/**
 * Ścinanie wg 6.2. Bez strzemion decyduje beton (6.2.2). Ze strzemionami belka pracuje jak kratownica (6.2.3):
 * strzemiona są rozciąganymi słupkami, a ukośne pasma betonu ściskanymi krzyżulcami pod kątem θ.
 * Ten sam kąt θ obowiązuje dla ścinania, skręcania i dodatkowego rozciągania prętów podłużnych.
 */
import { pracujacy, type Model, type Sekcja } from '../model.ts';
import type { ZbrojeniePolek } from '../schemat.ts';
import type { Krok } from '../wyniki.ts';
import { polePasa, przekrojZastepczy, silaWSciance, wysokoscRury, type PrzekrojZastepczy } from './skrecanie.ts';
import { fcd, fctd, fyd, fywd, ni, polePretow, polozeniePreta, tex, wysokoscUzyteczna, type Strona } from './wspolne.ts';
import { nosnoscZginania } from './zginanie.ts';

export interface SilaNaKratownice {
  naStrzemiona: number;
  naBeton: number;
}

export interface SilyPrzekroju {
  /** kN. Znak bez znaczenia. */
  VEd: number;
  VEdNaStrzemiona?: number;
  /** kNm. Znak wskazuje stronę rozciąganą: ujemny = góra. */
  MEd: number;
  /** kNm. Znak bez znaczenia. */
  TEd: number;
  /** Pręty rozciągane zakotwione na l_bd + d poza przekrojem (rys. 6.3), mm². Domyślnie wszystkie główne tej strony. */
  Asl?: number;
  /** Nośność na zginanie tej strony, kNm, gdy jest już policzona. Potrzebna tylko do doboru kąta przy skręcaniu. */
  MRd?: number;
  /** Siła podłużna w tym miejscu, kN, dodatnia = rozciąganie. Brak = belka jej nie ma. */
  N?: ZakresSily;
  /** Ramię sił, mm, gdy siła podłużna zmienia je względem 0,9·d. */
  z?: number;
  zTarczy?: Krok | undefined;
  /** Pochylenie krzyżulców, gdy wybrano je już dla obu kierunków razem. */
  cotTheta?: number;
}

/** Najmniejsza i największa siła, kN. */
export interface ZakresSily {
  min: number;
  max: number;
}

/** Średnie naprężenie od siły podłużnej, MPa, ściskanie dodatnie jak w 6.2.2(1). */
const sigmaCp = (model: Model, N: number): number => (-N * 1e3) / model.geometria.A;

/** Współczynnik k_1 z 6.2.2(1): ile z tego naprężenia pomaga betonowi przy ścinaniu. */
const K1_PODLUZNEJ = 0.15;

/**
 * Dodatek do naprężenia, które beton przenosi bez strzemion, MPa. Ściskanie pomaga, a rozciąganie szkodzi. Bierzemy najmniej korzystną siłę.
 */
function wplywNaBeton(model: Model, N: ZakresSily, slad?: Krok[]): number {
  const [cp, granica] = [sigmaCp(model, N.max), 0.2 * fcd(model)];
  const wynik = Math.min(cp, granica);
  slad?.push({
    symbol: String.raw`\sigma_{cp}`, punkt: '6.2.2(1)', jednostka: 'MPa', wynik,
    opis: `Średnie naprężenie od siły podłużnej. ${wynik >= 0 ? 'Ściskanie zamyka rysy ukośne, więc pomaga.' : 'Rozciąganie otwiera rysy ukośne, więc zmniejsza nośność.'}`,
    wzor: String.raw`\sigma_{cp} = \min(\frac{N_{Ed}}{A_c}; 0{,}2 \cdot f_{cd})`,
    podstawienie: String.raw`\min(\frac{${tex(-N.max, 2)} \cdot 10^{3}}{${tex(model.geometria.A, 0)}}; ${tex(granica, 2)})`,
  });

  return K1_PODLUZNEJ * wynik;
}

/**
 * Osłabienie krzyżulców przez duże ściskanie, (6.11N). Norma pozwala też na wzrost powyżej 1, ale tylko w konstrukcjach sprężonych,
 * więc w zwykłym żelbecie go nie bierzemy.
 */
export function alfaCw(model: Model, N: ZakresSily | undefined, slad?: Krok[]): number {
  if (!N) return 1;
  const wzgledne = Math.max(0, sigmaCp(model, N.min)) / fcd(model);
  const wynik = Math.max(0, Math.min(1, 2.5 * (1 - wzgledne)));

  if (slad && wynik < 1) {
    slad.push({
      symbol: String.raw`\alpha_{cw}`, punkt: '6.2.3(3) (6.11.cN)', jednostka: '', wynik,
      opis: 'Duża siła ściskająca zajmuje część wytrzymałości betonu, więc na ukośne krzyżulce zostaje mniej.',
      wzor: String.raw`\alpha_{cw} = \min(1; 2{,}5 \cdot (1 - \frac{\sigma_{cp}}{f_{cd}}))`,
      podstawienie: String.raw`\min(1; 2{,}5 \cdot (1 - ${tex(wzgledne, 3)}))`,
    });
  }

  return wynik;
}

/** O ile siła podłużna podnosi albo obniża moment rysujący od skręcania. Wynika z naprężeń głównych, norma tego nie mówi. */
export const wplywNaRyseSkretna = (model: Model, N: ZakresSily | undefined): number =>
  (N ? Math.sqrt(Math.max(0, 1 + sigmaCp(model, N.max) / fctd(model))) : 1);

export interface NosnoscScinania {
  strona: Strona;
  /** mm. 0 = po stronie rozciąganej nie ma prętów, więc nie ma też nośności na ścinanie. */
  d: number;
  /** Bez strzemion, (6.2), kN. */
  VRdc: number;
  /** Sam wzór (6.2.a), bez dolnej granicy (6.2.b), kN. Tylko z nim wolno porównać siłę zmniejszoną przez β, 6.2.2(6). */
  VRdcA: number;
  /** Strzemiona, (6.8), kN. */
  VRds: number;
  /** Zmiażdżenie krzyżulców, (6.9), a bez strzemion (6.5), kN. */
  VRdmax: number;
  /** Miarodajna: sam beton albo kratownica, zależnie od tego, co przenosi więcej. */
  VRd: number;
  cotTheta: number;
  /** Przesunięcie wykresu momentów, mm. */
  al: number;
}

export function nosnoscScinania(model: Model, sekcja: Sekcja, sily: SilyPrzekroju, slad?: Krok[]): NosnoscScinania {
  const strona: Strona = sily.MEd < 0 ? 'gora' : 'dol';
  const d = wysokoscUzyteczna(model, sekcja, strona);
  const s = sekcja.strzemiona;

  if (d === 0) {
    return { strona, d, VRdc: 0, VRdcA: 0, VRds: 0, VRdmax: 0, VRd: 0, cotTheta: wGranicach(model, 1), al: 0 };
  }

  const { bw } = model.geometria;
  const pas: PasScinany = { b: bw, d, Asl: sily.Asl ?? polePretow(model, sekcja, strona), N: sily.N };
  const VRdc = nosnoscBezStrzemion(model, pas, slad);
  const VRdcA = naPrzekroj(pas, naprezeniaBezStrzemion(model, pas).zPretow, wplyw(model, pas));
  const nu = ni(model, slad);
  const fc = fcd(model, slad);

  if (!s) {
    const VRdmax = (0.5 * bw * d * nu * fc) / 1e3;
    slad?.push({
      symbol: 'V_{Rd,max}', punkt: '6.2.2(6) (6.5)', jednostka: 'kN', wynik: VRdmax,
      opis: 'Siła poprzeczna, przy której miażdży się beton. Bez strzemion sprawdza się ją dla pełnej siły przy podporze.',
      wzor: String.raw`V_{Rd,max} = 0{,}5 \cdot b_w \cdot d \cdot \nu \cdot f_{cd}`,
      podstawienie: String.raw`0{,}5 \cdot ${tex(bw)} \cdot ${tex(d)} \cdot ${tex(nu, 3)} \cdot ${tex(fc, 2)} \cdot 10^{-3}`,
    }, {
      symbol: 'a_l', punkt: '6.2.2(5)', jednostka: 'mm', wynik: d,
      opis: 'O tyle przesuwa się wykres momentów, bo ukośna rysa przenosi rozciąganie do sąsiedniego przekroju.',
      wzor: 'a_l = d', podstawienie: tex(d),
    });

    return { strona, d, VRdc, VRdcA, VRds: 0, VRdmax, VRd: VRdc, cotTheta: wGranicach(model, 1), al: d };
  }

  const z = Math.min(sily.z ?? 0.9 * d, sily.zTarczy?.wynik ?? Infinity);
  slad?.push(sily.zTarczy && z === sily.zTarczy.wynik ? { ...sily.zTarczy, symbol: 'z' } : sily.z !== undefined && sily.z < 0.9 * d - 1e-9 ? {
    symbol: 'z', punkt: '6.2.3(1)', jednostka: 'mm', wynik: z,
    opis: 'Ramię sił w kratownicy. Siła ściskająca powiększa strefę ściskaną, więc 0,9 wysokości użytecznej maleje tak samo jak ramię sił w stanie granicznym.',
    wzor: String.raw`z = 0{,}9 \cdot d \cdot \frac{z(N_{Ed})}{z(0)}`, podstawienie: String.raw`0{,}9 \cdot ${tex(d)} \cdot ${tex(z / (0.9 * d), 3)}`,
  } : {
    symbol: 'z', punkt: '6.2.3(1)', jednostka: 'mm', wynik: z,
    opis: 'Ramię sił w kratownicy. Przy zwykłym zginaniu norma pozwala przyjąć 0,9 wysokości użytecznej.',
    wzor: String.raw`z = 0{,}9 \cdot d`, podstawienie: String.raw`0{,}9 \cdot ${tex(d)}`,
  });
  const fyw = fywd(model, slad);
  const cotTheta = sily.cotTheta ?? dobierzKat(model, sekcja, strona, z, sily, slad);
  const alfa = alfaCw(model, sily.N, slad);

  const VRds = ((s.Asw / s.rozstaw) * z * fyw * cotTheta) / 1e3;
  const VRdmax = (alfa * bw * z * nu * fc) / (cotTheta + 1 / cotTheta) / 1e3;
  const VRd = Math.max(VRdc, Math.min(VRds, VRdmax));
  const al = (z * cotTheta) / 2;
  slad?.push(
    {
      symbol: 'V_{Rd,s}', punkt: '6.2.3(3) (6.8)', jednostka: 'kN', wynik: VRds,
      opis: 'Siła poprzeczna, którą przeniosą strzemiona przecięte jedną ukośną rysą. Liczą się wszystkie ramiona.',
      wzor: String.raw`V_{Rd,s} = \frac{A_{sw}}{s} \cdot z \cdot f_{ywd} \cdot \cot\theta`,
      podstawienie: String.raw`\frac{${tex(s.Asw, 2)}}{${tex(s.rozstaw)}} \cdot ${tex(z)} \cdot ${tex(fyw)} \cdot ${tex(cotTheta, 3)} \cdot 10^{-3}`,
    },
    {
      symbol: 'V_{Rd,max}', punkt: '6.2.3(3) (6.9)', jednostka: 'kN', wynik: VRdmax,
      opis: 'Siła poprzeczna, przy której miażdżą się ukośne krzyżulce betonowe. Gęstsze strzemiona już tu nie pomogą.',
      wzor: String.raw`V_{Rd,max} = \frac{${alfa < 1 ? String.raw`\alpha_{cw} \cdot ` : ''}b_w \cdot z \cdot \nu \cdot f_{cd}}{\cot\theta + \tan\theta}`,
      podstawienie: String.raw`\frac{${alfa < 1 ? String.raw`${tex(alfa, 3)} \cdot ` : ''}${tex(bw)} \cdot ${tex(z)} \cdot ${tex(nu, 3)} \cdot ${tex(fc, 2)}}{${tex(cotTheta, 3)} + \frac{1}{${tex(cotTheta, 3)}}} \cdot 10^{-3}`,
    },
    {
      symbol: 'V_{Rd}', punkt: '6.2.1(3), 6.2.3(3)', jednostka: 'kN', wynik: VRd,
      opis: 'Nośność na ścinanie: słabsze z ogniw kratownicy, a gdy sam beton przenosi więcej, to beton. Tych dwóch wartości nie wolno dodawać.',
      wzor: String.raw`V_{Rd} = \max(V_{Rd,c}; \min(V_{Rd,s}; V_{Rd,max}))`,
      podstawienie: String.raw`\max(${tex(VRdc)}; \min(${tex(VRds)}; ${tex(VRdmax)}))`,
    },
    {
      symbol: 'a_l', punkt: '9.2.1.3(2) (9.2)', jednostka: 'mm', wynik: al,
      opis: 'O tyle przesuwa się wykres momentów, bo ukośna rysa przenosi rozciąganie do sąsiedniego przekroju.',
      wzor: String.raw`a_l = \frac{z \cdot \cot\theta}{2}`,
      podstawienie: String.raw`\frac{${tex(z)} \cdot ${tex(cotTheta, 3)}}{2}`,
    },
  );

  return { strona, d, VRdc, VRdcA, VRds, VRdmax, VRd, cotTheta, al };
}

/** Pas betonu, który przenosi ścinanie bez strzemion: szerokość, wysokość użyteczna i pręty rozciągane, mm i mm². */
interface PasScinany {
  b: number;
  d: number;
  Asl: number;
  N?: ZakresSily | undefined;
}

/** Naprężenia z (6.2.a) i (6.3N), bez wpływu siły podłużnej, MPa. */
function naprezeniaBezStrzemion({ beton: { fck }, projekt: { parametry: { gammaC } } }: Model, { b, d, Asl }: PasScinany) {
  const k = Math.min(2, 1 + Math.sqrt(200 / d));
  const rho = Math.min(0.02, Asl / (b * d));

  return { k, rho, zPretow: (0.18 / gammaC) * k * Math.cbrt(100 * rho * fck), vmin: 0.035 * k ** 1.5 * Math.sqrt(fck) };
}

const wplyw = (model: Model, { N }: PasScinany, slad?: Krok[]): number => (N ? wplywNaBeton(model, N, slad) : 0);

const naPrzekroj = ({ b, d }: PasScinany, v: number, zPodluzna: number): number => (Math.max(0, v + zPodluzna) * b * d) / 1e3;

/** Większa z nośności (6.2.a) i (6.2.b), kN. */
export function nosnoscBezStrzemion(model: Model, pas: PasScinany, slad?: Krok[]): number {
  const { beton: { fck }, projekt: { parametry: { gammaC } } } = model;
  const { b, d, Asl, N } = pas;
  const { k, rho, zPretow, vmin } = naprezeniaBezStrzemion(model, pas);
  const zPodluzna = wplyw(model, pas, slad);
  const VRdc = naPrzekroj(pas, Math.max(zPretow, vmin), zPodluzna);
  slad?.push(
    {
      symbol: 'k', punkt: '6.2.2(1)', jednostka: '', wynik: k,
      opis: 'Wpływ wielkości belki: im wyższa belka, tym mniejsze naprężenie ścinające przenosi beton.',
      wzor: String.raw`k = \min(1 + \sqrt{\frac{200}{d}}; 2)`,
      podstawienie: String.raw`\min(1 + \sqrt{\frac{200}{${tex(d)}}}; 2)`,
    },
    {
      symbol: String.raw`\rho_l`, punkt: '6.2.2(1), rys. 6.3', jednostka: '', wynik: rho,
      opis: 'Stopień zbrojenia podłużnego. Liczą się tylko pręty rozciągane, zakotwione poza tym przekrojem.',
      wzor: String.raw`\rho_l = \min(\frac{A_{sl}}{b_w \cdot d}; 0{,}02)`,
      podstawienie: String.raw`\min(\frac{${tex(Asl)}}{${tex(b)} \cdot ${tex(d)}}; 0{,}02)`,
    },
    {
      symbol: 'v_{min}', punkt: '6.2.2(1) (6.3N)', jednostka: 'MPa', wynik: vmin,
      opis: 'Najmniejsze naprężenie ścinające, które beton przeniesie nawet przy słabym zbrojeniu podłużnym.',
      wzor: String.raw`v_{min} = 0{,}035 \cdot k^{1{,}5} \cdot \sqrt{f_{ck}}`,
      podstawienie: String.raw`0{,}035 \cdot ${tex(k, 3)}^{1{,}5} \cdot \sqrt{${tex(fck)}}`,
    },
    {
      symbol: 'V_{Rd,c}', punkt: '6.2.2(1) (6.2.a), (6.2.b)', jednostka: 'kN', wynik: VRdc,
      opis: 'Siła poprzeczna, którą przeniesie sam beton, bez strzemion.',
      wzor: N
        ? String.raw`V_{Rd,c} = (\max(\frac{0{,}18}{\gamma_C} \cdot k \cdot (100 \cdot \rho_l \cdot f_{ck})^{1/3}; v_{min}) + 0{,}15 \cdot \sigma_{cp}) \cdot b_w \cdot d`
        : String.raw`V_{Rd,c} = \max(\frac{0{,}18}{\gamma_C} \cdot k \cdot (100 \cdot \rho_l \cdot f_{ck})^{1/3}; v_{min}) \cdot b_w \cdot d`,
      podstawienie: N
        ? String.raw`(\max(\frac{0{,}18}{${tex(gammaC, 2)}} \cdot ${tex(k, 3)} \cdot (100 \cdot ${tex(rho, 5)} \cdot ${tex(fck)})^{1/3}; ${tex(vmin, 3)}) + (${tex(zPodluzna, 3)})) \cdot ${tex(b)} \cdot ${tex(d)} \cdot 10^{-3}`
        : String.raw`\max(\frac{0{,}18}{${tex(gammaC, 2)}} \cdot ${tex(k, 3)} \cdot (100 \cdot ${tex(rho, 5)} \cdot ${tex(fck)})^{1/3}; ${tex(vmin, 3)}) \cdot ${tex(b)} \cdot ${tex(d)} \cdot 10^{-3}`,
    },
  );

  return VRdc;
}

const naKratownice = ({ VEd, VEdNaStrzemiona = VEd }: Pick<SilyPrzekroju, 'VEd' | 'VEdNaStrzemiona'>): SilaNaKratownice =>
  ({ naStrzemiona: Math.abs(VEdNaStrzemiona), naBeton: Math.abs(VEd) });

interface WykorzystaniePrzyCot1 {
  strzemion: number | 'doDobrania';
  polowaBetonu: number;
}

const cotRownegoWykorzystania = ({ strzemion, polowaBetonu }: WykorzystaniePrzyCot1): number =>
  (strzemion === 'doDobrania' ? 1 / Math.tan(0.5 * Math.asin(Math.min(1, 2 * polowaBetonu))) : Math.sqrt(Math.max(0, strzemion / polowaBetonu - 1)));

export const cotKratownicy = (model: Model, wykorzystanie: WykorzystaniePrzyCot1, najwyzej = Infinity): number =>
  wGranicach(model, Math.min(cotRownegoWykorzystania(wykorzystanie), najwyzej));

const wGranicach = ({ projekt: { parametry: p } }: Model, cot: number): number =>
  p.cotTheta ?? Math.min(Math.max(cot, p.cotThetaMin), p.cotThetaMax);

/**
 * Największy cot θ, przy którym krzyżulce jeszcze przenoszą siłę, więc strzemion trzeba najmniej. null = nie przeniosą jej przy żadnym dozwolonym.
 * @param VRdmax45 nośność krzyżulców przy cot θ = 1, największa możliwa
 */
export function najwiekszyCot(model: Model, VEd: number, VRdmax45: number): number | null {
  const nacisk = VEd / VRdmax45;
  const cot = cotKratownicy(model, { strzemion: 'doDobrania', polowaBetonu: nacisk / 2 });

  return nacisk * (cot + 1 / cot) > 2 + 1e-9 ? null : cot;
}

/**
 * Kąt krzyżulców. Większy cot θ odciąża strzemiona, a dociąża beton i pręty podłużne.
 * Najkorzystniejszy zrównuje wykorzystanie strzemion z wykorzystaniem betonu. Przy skręcaniu nie może też
 * przeciążyć prętów podłużnych, z których zginanie zajęło już część.
 *
 * Gdy w granicach istnieje kąt, przy którym kratownica przenosi wszystkie siły, to ten dobór go znajdzie.
 */
function dobierzKat(model: Model, sekcja: Sekcja, strona: Strona, z: number, sily: SilyPrzekroju, slad?: Krok[]): number {
  const s = sekcja.strzemiona!;
  const { bw } = model.geometria;
  const { parametry: p } = model.projekt;

  if (p.cotTheta !== null) {
    slad?.push({
      symbol: String.raw`\cot\theta`, punkt: '6.2.3(2)', jednostka: '', wynik: p.cotTheta,
      opis: 'Pochylenie krzyżulców narzucone w ustawieniach projektu.',
      wzor: String.raw`\cot\theta = const`, podstawienie: tex(p.cotTheta, 3),
    });

    return p.cotTheta;
  }

  const nuFcd = ni(model) * fcd(model);
  const fyw = fywd(model);
  const TEd = Math.abs(sily.TEd) * 1e6;
  const rura = TEd > 0 ? przekrojZastepczy(model, sekcja) : null;
  const { naStrzemiona, naBeton } = naKratownice(sily);

  const wykorzystanieOdV = (naStrzemionaKN: number, naBetonKN: number) =>
    ({ strzemion: (naStrzemionaKN * 1e3) / ((s.Asw / s.rozstaw) * z * fyw), polowaBetonu: (naBetonKN * 1e3) / (bw * z * nuFcd) });

  let cot: number;
  let wynik: number;

  if (!rura || rura.Ak === 0) {
    const odV = naBeton > 0 ? wykorzystanieOdV(naStrzemiona, naBeton) : wykorzystanieOdV(1, 1);
    const pelnaWieksza = naBeton > naStrzemiona * (1 + 1e-9);
    cot = cotRownegoWykorzystania(odV);
    wynik = cotKratownicy(model, odV);
    slad?.push({
      symbol: String.raw`\cot\theta^*`, punkt: '6.2.3(3) (6.8), (6.9)', jednostka: '', wynik: cot,
      opis: `Pochylenie, przy którym strzemiona i beton są wykorzystane tak samo.${pelnaWieksza ? ' Strzemiona przenoszą siłę z odległości d od lica, a beton pełną siłę przy podporze.' : ' Wtedy nośność na ścinanie jest największa.'}`,
      wzor: String.raw`\cot\theta^* = \sqrt{\max(0; ${pelnaWieksza ? String.raw`\frac{V_{Ed,d}}{V_{Ed}} \cdot ` : ''}\frac{b_w \cdot s \cdot \nu \cdot f_{cd}}{A_{sw} \cdot f_{ywd}} - 1)}`,
      podstawienie: String.raw`\sqrt{\max(0; ${pelnaWieksza ? String.raw`\frac{${tex(naStrzemiona, 2)}}{${tex(naBeton, 2)}} \cdot ` : ''}\frac{${tex(bw)} \cdot ${tex(s.rozstaw)} \cdot ${tex(nuFcd, 3)}}{${tex(s.Asw, 2)} \cdot ${tex(fyw)}} - 1)}`,
    });
  } else {
    const obieScianki = (V: number) => 2 * silaWSciance(rura.rury[0]!, V, sily.TEd);
    const odV = rura.lity ? wykorzystanieOdV(naStrzemiona, naBeton) : wykorzystanieOdV(obieScianki(naStrzemiona), obieScianki(naBeton));
    const betonuOdT = TEd / (nuFcd * rura.oporBetonu);

    const razem = rura.lity ? { strzemion: odV.strzemion + TEd / (rura.oporStrzemion * fyw), polowaBetonu: odV.polowaBetonu + betonuOdT }
      : { strzemion: odV.strzemion, polowaBetonu: Math.max(odV.polowaBetonu, betonuOdT) };

    const zBetonu = cotRownegoWykorzystania(razem);
    const zPretow = granicaZPretow(model, sekcja, strona, sily, razem.strzemion, rura);
    cot = Math.min(zBetonu, zPretow);
    wynik = cotKratownicy(model, razem, zPretow);
    slad?.push({
      symbol: String.raw`\cot\theta^*`, punkt: '6.3.2(2), 6.2.3(3)', jednostka: '', wynik: cot,
      opis: 'Pochylenie wspólne dla ścinania i skręcania. Pierwsza liczba zrównuje wykorzystanie strzemion i betonu, druga pilnuje prętów podłużnych.',
      wzor: String.raw`\cot\theta^* = \min(\cot\theta_{beton}; \cot\theta_{prety})`,
      podstawienie: String.raw`\min(${tex(zBetonu, 3)}; ${tex(zPretow, 3)})`,
    });
  }

  slad?.push({
    symbol: String.raw`\cot\theta`, punkt: '6.2.3(2), NA.2.5', jednostka: '', wynik,
    opis: 'Przyjęte pochylenie krzyżulców, w granicach dopuszczonych przez załącznik krajowy.',
    wzor: String.raw`\cot\theta = \min(\max(\cot\theta^*; \cot\theta_{min}); \cot\theta_{max})`,
    podstawienie: String.raw`\min(\max(${tex(cot, 3)}; ${tex(p.cotThetaMin, 2)}); ${tex(p.cotThetaMax, 2)})`,
  });

  return wynik;
}

/** Największy cot θ, przy którym pręty podłużne jeszcze przeniosą skręcanie. `strzemion` to wykorzystanie strzemion przy cot θ = 1. */
export function granicaZPretow(
  model: Model, sekcja: Sekcja, strona: Strona, sily: Pick<SilyPrzekroju, 'MEd' | 'TEd' | 'MRd'>, strzemion: number, rura: Pick<PrzekrojZastepczy, 'uk' | 'Ak'>,
): number {
  const TEd = Math.abs(sily.TEd) * 1e6;
  const fy = fyd(model);

  return Math.min(...(['dol', 'gora'] as const).map((pas) => {
    const wolne = pas === strona && sily.MEd !== 0
      ? Math.max(0, 1 - Math.abs(sily.MEd) / (sily.MRd ?? nosnoscZginania(model, sekcja, strona).MRd)) : 1;

    const pretow = (TEd * rura.uk) / (4 * rura.Ak * fy);

    return Math.sqrt((strzemion * wolne * polePasa(model, sekcja, pas)) / pretow);
  }));
}

/** Kąt, przy którym belka przeniesie najwięcej samego skręcania. Wielkość momentu na niego nie wpływa. */
export function katSamegoSkrecania(model: Model, sekcja: Sekcja): number {
  if (!sekcja.strzemiona) return wGranicach(model, 1);
  // Ramię sił liczy się tylko w skrzynce, gdzie skręcanie działa w ściance jak siła poprzeczna.
  const { h, otwor } = model.geometria;
  const z = otwor ? wysokoscRury(przekrojZastepczy(model, sekcja).rury[0]!) : 0.9 * h;

  return dobierzKat(model, sekcja, 'dol', z, { VEd: 0, MEd: 0, TEd: 1 });
}

/** Miejsce, w którym część półki po jednej stronie środnika może się od niego oderwać. */
export interface StykPolki {
  strona: Strona;
  rodzaj: 'sciskana' | 'rozciagana';
  /** Grubość półki przy środniku, mm. */
  hf: number;
  /** Część siły podłużnej półki, która przechodzi przez styk: szerokości (ściskanie) albo pola prętów (rozciąganie). */
  zaStykiem: number;
  calosc: number;
}

/**
 * Najbardziej obciążony styk każdej półki, gdy rozciągana jest podana strona. W półce ściskanej siła rozkłada się równo na szerokość,
 * a w rozciąganej płynie w prętach, więc liczą się te, które leżą poza środnikiem.
 */
export function stykiPolek(model: Model, sekcja: Sekcja, rozciagana: Strona): StykPolki[] {
  return pracujacy(model, sekcja, rozciagana).polki.flatMap(({ strona, y0, y1, b, wysiegi }): StykPolki[] => {
    const wspolne = { strona, hf: y1 - y0 };

    if (strona !== rozciagana) return [{ ...wspolne, rodzaj: 'sciskana', zaStykiem: Math.max(...wysiegi), calosc: b }];
    const zaStykiem = pretyZaStykiem(model, sekcja, strona);

    return zaStykiem > 0 ? [{ ...wspolne, rodzaj: 'rozciagana', zaStykiem, calosc: polePretow(model, sekcja, strona) }] : [];
  });
}

/** Największe pole głównych prętów po jednej stronie któregoś środnika, mm². Pręt między ściankami skrzynki należy do bliższej. */
function pretyZaStykiem(model: Model, sekcja: Sekcja, strona: Strona): number {
  const { srodniki } = model.geometria;
  const pola = srodniki.map(() => ({ lewo: 0, prawo: 0 }));

  for (const p of sekcja.prety) {
    if (polozeniePreta(model, p) !== strona) continue;
    const doLica = srodniki.map((s) => Math.max(0, Math.abs(p.z - s.z) - s.b / 2));
    const najblizej = Math.min(...doLica);

    if (najblizej === 0) continue;
    const bliskie = doLica.flatMap((d, i) => (d - najblizej < 1e-6 ? [i] : []));

    for (const i of bliskie) pola[i]![p.z < srodniki[i]!.z ? 'lewo' : 'prawo'] += p.As / bliskie.length;
  }

  return Math.max(...pola.flatMap((q) => [q.lewo, q.prawo]));
}

export interface SilyStyku {
  /** kN. */
  VEd: number;
  /** Ramię sił, mm. */
  z: number;
  /** Domyślnie styk półki ściskanej. */
  styk?: StykPolki;
  /** Co skręcanie dokłada w półce: naprężenie, MPa, i zbrojenie poprzeczne, mm²/mm. */
  skrecanie?: { v: number; AsNaS: number };
}

export interface PolaczeniePolki {
  /** Podłużne naprężenie ścinające między półką a środnikiem, razem ze skręcaniem skrzynki, MPa. */
  vEd: number;
  /** Do tej wartości dodatkowe zbrojenie półki nie jest potrzebne, 6.2.4(6), MPa. */
  prog: number;
  /** Największe naprężenie, które przeniosą krzyżulce w półce (przy 45°), MPa. */
  vRdmax: number;
  /** Potrzebne zbrojenie poprzeczne półki, mm²/mm. 0 poniżej progu i bez skręcania. */
  AsfNaS: number;
  /** Tyle potrzeba w warstwie, którą rozciąga też zginanie płyty, 6.2.4(5), mm²/mm. null = zginania płyty nie podano. */
  zeZginaniem: number | null;
}

/**
 * Ścinanie między półką a środnikiem, 6.2.4. Przyrost siły w półce bierzemy z siły poprzecznej w tym samym miejscu: ΔF/Δx = V/z. Norma pozwala
 * uśrednić go na odcinku do połowy drogi od największego momentu do zera, a średnia nigdy nie jest większa od tego, co wychodzi tutaj.
 * W półce ściskanej przypada na nią cała siła ściskająca, co jest po bezpiecznej stronie, gdy oś obojętna leży w środniku.
 */
export function polaczeniePolki(model: Model, { VEd, z, styk, skrecanie }: SilyStyku, slad?: Krok[]): PolaczeniePolki | null {
  const [pierwsza] = model.geometria.polki;

  if (!pierwsza) return null;

  const { rodzaj, hf, zaStykiem, calosc } = styk
    ?? { rodzaj: 'sciskana', hf: pierwsza.y1 - pierwsza.y0, zaStykiem: Math.max(...pierwsza.wysiegi), calosc: pierwsza.b };

  const sciskana = rodzaj === 'sciskana';
  const vV = (zaStykiem / calosc) * ((Math.abs(VEd) * 1e3) / (z * hf));
  slad?.push({
    symbol: 'v_{Ed}', punkt: '6.2.4(3) (6.20)', jednostka: 'MPa', wynik: vV,
    opis: sciskana
      ? 'Naprężenie, z którym jedna strona półki chce się oderwać od środnika, gdy siła ściskająca przechodzi ze środnika do półki.'
      : 'Naprężenie, z którym jedna strona półki chce się oderwać od środnika. Przechodzi tędy siła do prętów, które leżą w półce poza środnikiem.',
    wzor: sciskana
      ? String.raw`v_{Ed} = \frac{b_{wsp}}{b_f} \cdot \frac{V_{Ed}}{z \cdot h_f}`
      : String.raw`v_{Ed} = \frac{A_{s,wsp}}{A_s} \cdot \frac{V_{Ed}}{z \cdot h_f}`,
    podstawienie: String.raw`\frac{${tex(zaStykiem)}}{${tex(calosc)}} \cdot \frac{${tex(Math.abs(VEd), 2)} \cdot 10^{3}}{${tex(z)} \cdot ${tex(hf)}}`,
  });
  const vEd = vV + (skrecanie?.v ?? 0);

  if (skrecanie && skrecanie.v > 0) {
    slad?.push({
      symbol: 'v_{Ed,V+T}', punkt: '6.2.4, 6.3.2(1)', jednostka: 'MPa', wynik: vEd,
      opis: 'To samo naprężenie razem z przepływem od skręcania. Po jednej stronie ścianki oba się dodają, po drugiej odejmują.',
      wzor: String.raw`v_{Ed,V+T} = v_{Ed} + \frac{T_{Ed}}{2 \cdot A_k \cdot h_f}`, podstawienie: `${tex(vV, 3)} + ${tex(skrecanie.v, 3)}`,
    });
  }

  const nu = ni(model, slad);
  const fc = fcd(model, slad);
  const vRdmax = 0.5 * nu * fc;
  const fct = fctd(model, slad);
  const prog = 0.4 * fct;
  slad?.push({
    symbol: 'v_{Rd,max}', punkt: '6.2.4(4) (6.22)', jednostka: 'MPa', wynik: vRdmax,
    opis: 'Największe naprężenie, które przeniosą ukośne krzyżulce w półce, nachylone pod 45°.',
    wzor: String.raw`v_{Rd,max} = 0{,}5 \cdot \nu \cdot f_{cd}`,
    podstawienie: String.raw`0{,}5 \cdot ${tex(nu, 3)} \cdot ${tex(fc, 2)}`,
  }, {
    symbol: String.raw`0{,}4 \cdot f_{ctd}`, punkt: '6.2.4(6)', jednostka: 'MPa', wynik: prog,
    opis: 'Do tego naprężenia półka trzyma się środnika bez dodatkowych prętów poprzecznych.',
    wzor: String.raw`v_{Ed} \le 0{,}4 \cdot f_{ctd}`, podstawienie: String.raw`0{,}4 \cdot ${tex(fct, 3)}`,
  });

  let odScinania = 0;

  if (vEd > prog) {
    // Najmniej prętów daje największy cot θ_f, przy którym krzyżulce jeszcze wytrzymują: do 2 w półce ściskanej i do 1,25 w rozciąganej.
    const cotF = Math.min(sciskana ? 2 : 1.25, 1 / Math.tan(0.5 * Math.asin(Math.min(1, vEd / vRdmax))));
    const fy = fyd(model, slad);
    odScinania = (vV * hf) / (fy * cotF);
    slad?.push({
      symbol: 'A_{sf}/s_f', punkt: '6.2.4(4) (6.21)', jednostka: 'mm²/mm', wynik: odScinania,
      opis: 'Potrzebne pręty poprzeczne w półce na każdy milimetr belki.',
      wzor: String.raw`\frac{A_{sf}}{s_f} = \frac{v_{Ed} \cdot h_f}{f_{yd} \cdot \cot\theta_f}`,
      podstawienie: String.raw`\frac{${tex(vV, 3)} \cdot ${tex(hf)}}{${tex(fy)} \cdot ${tex(cotF, 3)}}`,
    });
  }

  const AsfNaS = odScinania + (skrecanie?.AsNaS ?? 0);

  if (skrecanie && skrecanie.AsNaS > 0) {
    slad?.push({
      symbol: String.raw`\sum A_{sf}/s_f`, punkt: '6.2.4(4), 6.3.2(2)', jednostka: 'mm²/mm', wynik: AsfNaS,
      opis: 'Te same pręty przenoszą też skręcanie, więc obie potrzeby się dodają.',
      wzor: String.raw`\sum \frac{A_{sf}}{s_f} = \frac{A_{sf,V}}{s_f} + \frac{A_{sf,T}}{s_f}`, podstawienie: `${tex(odScinania, 4)} + ${tex(skrecanie.AsNaS, 4)}`,
    });
  }

  const { polki } = model.projekt.zbrojenie;

  if (polki?.zginaniePlyty === undefined) return { vEd, prog, vRdmax, AsfNaS, zeZginaniem: null };
  const naZginanie = polki.zginaniePlyty / 10;
  // Skręcanie rozkłada się na wszystkie ramiona, a zginanie bierze jedno.
  const odSkrecania = (skrecanie?.AsNaS ?? 0) / ramionaPolki(polki);
  const zeZginaniem = naZginanie + odScinania / 2 + odSkrecania;
  slad?.push({
    symbol: String.raw`A_{sf,g}/s_f`, punkt: '6.2.4(5)', jednostka: 'mm²/mm', wynik: zeZginaniem,
    opis: 'Pręty, które płyta ma na własne zginanie, trzymają też półkę. Potrzeba ich tyle, ile na zginanie, i do tego połowy prętów na ścinanie.',
    wzor: String.raw`\frac{A_{sf,g}}{s_f} = A_{s,pl} + \frac{1}{2} \cdot \frac{A_{sf}}{s_f}`,
    podstawienie: `${tex(naZginanie, 4)} + \\frac{1}{2} \\cdot ${tex(odScinania, 4)}${odSkrecania > 0 ? ` + ${tex(odSkrecania, 4)}` : ''}`,
  });

  return { vEd, prog, vRdmax, AsfNaS, zeZginaniem };
}

/** Tyle warstw prętów przechodzi przez styk półki ze środnikiem. */
export const ramionaPolki = ({ zamkniete }: ZbrojeniePolek): 1 | 2 => (zamkniete ? 2 : 1);
