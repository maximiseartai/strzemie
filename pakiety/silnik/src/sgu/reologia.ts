/** Pełzanie i skurcz wg 3.1.4 i załącznika B PN-EN 1992-1-1. Czas w dniach, `Infinity` = wartość końcowa. */
import { DOMYSLNE } from '../domyslne.ts';
import type { Model } from '../model.ts';
import type { KlasaCementu } from '../schemat.ts';
import { pl, tex } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';

/** Wykładnik (B.9) i współczynniki skurczu (B.12). */
const CEMENT: Record<KlasaCementu, { alfa: number; ds1: number; ds2: number }> = {
  S: { alfa: -1, ds1: 3, ds2: 0.13 },
  N: { alfa: 0, ds1: 4, ds2: 0.12 },
  R: { alfa: 1, ds1: 6, ds2: 0.11 },
};

interface Otoczenie {
  /** Wilgotność względna, %. */
  RH: number;
  /** Miarodajny wymiar przekroju 2Ac/u, mm. */
  h0: number;
  cement?: KlasaCementu;
  t?: number;
}

export interface Pelzanie {
  phi: number;
  phi0: number;
  phiRH: number;
  betaFcm: number;
  betaT0: number;
  betaH: number;
  betaC: number;
}

export function pelzanie({ fcm, t0, RH, h0, cement = 'N', t = Infinity }: Otoczenie & { fcm: number; t0: number }, slad?: Krok[]): Pelzanie {
  const wiek = Math.max(t0 * (9 / (2 + t0 ** 1.2) + 1) ** CEMENT[cement].alfa, 0.5);
  // Poprawki (B.8c) dotyczą tylko betonu o fcm > 35 MPa.
  const a = fcm > 35 ? 35 / fcm : 1;
  const [a1, a2, a3] = [a ** 0.7, a ** 0.2, a ** 0.5];
  const phiRH = (1 + ((1 - RH / 100) / (0.1 * Math.cbrt(h0))) * a1) * a2;
  const betaFcm = 16.8 / Math.sqrt(fcm);
  const betaT0 = 1 / (0.1 + wiek ** 0.2);
  const phi0 = phiRH * betaFcm * betaT0;
  const betaH = Math.min(1.5 * (1 + (0.012 * RH) ** 18) * h0 + 250 * a3, 1500 * a3);
  const betaC = t === Infinity ? 1 : ((t - t0) / (betaH + t - t0)) ** 0.3;
  const phi = phi0 * betaC;
  slad?.push({
    symbol: String.raw`\varphi(\infty,t_0)`, punkt: 'B.1 (B.1), (B.2)', jednostka: '', wynik: phi,
    opis: `Współczynnik pełzania mówi, ile razy odkształcenie betonu urośnie z czasem ponad to, które pojawia się od razu. Beton obciążony po ${pl(t0)} dniach w otoczeniu o wilgotności ${pl(RH)}%.`,
    wzor: String.raw`\varphi = \varphi_{RH} \cdot \frac{16{,}8}{\sqrt{f_{cm}}} \cdot \frac{1}{0{,}1 + t_0^{0{,}20}}`,
    podstawienie: String.raw`${tex(phiRH, 3)} \cdot \frac{16{,}8}{\sqrt{${tex(fcm)}}} \cdot \frac{1}{0{,}1 + ${tex(wiek)}^{0{,}20}}`,
  });
  return { phi, phi0, phiRH, betaFcm, betaT0, betaH, betaC };
}

/** Tablica 3.3. Między wierszami liniowo. */
const KH = [[100, 1], [200, 0.85], [300, 0.75], [500, 0.7]] as const;

function wspolczynnikKh(h0: number): number {
  if (h0 <= KH[0][0]) return KH[0][1];
  for (let i = 1; i < KH.length; i++) {
    const [h1, k1] = KH[i]!;
    const [h, k] = KH[i - 1]!;
    if (h0 <= h1) return k + ((k1 - k) * (h0 - h)) / (h1 - h);
  }
  return KH[KH.length - 1]![1];
}

/** Odkształcenia bezwymiarowe, dodatnie = skrócenie. */
export interface Skurcz {
  epsCd0: number;
  kh: number;
  /** Od wysychania. */
  epsCd: number;
  /** Autogeniczny, z hydratacji cementu. */
  epsCa: number;
  epsCs: number;
}

/** @param ts wiek betonu na końcu pielęgnacji. Na wartość końcową nie wpływa. */
export function skurcz({ fck, RH, h0, cement = 'N', t = Infinity, ts = 3 }: Otoczenie & { fck: number; ts?: number }, slad?: Krok[]): Skurcz {
  const { ds1, ds2 } = CEMENT[cement];
  const betaRH = 1.55 * (1 - (RH / 100) ** 3);
  const epsCd0 = 0.85 * (220 + 110 * ds1) * Math.exp((-ds2 * (fck + 8)) / 10) * 1e-6 * betaRH;
  const kh = wspolczynnikKh(h0);
  const betaDs = t === Infinity ? 1 : (t - ts) / (t - ts + 0.04 * Math.sqrt(h0 ** 3));
  const betaAs = 1 - Math.exp(-0.2 * Math.sqrt(t));
  const epsCd = betaDs * kh * epsCd0;
  const epsCa = betaAs * 2.5 * (fck - 10) * 1e-6;
  const epsCs = epsCd + epsCa;
  slad?.push({
    symbol: String.raw`\varepsilon_{cs}`, punkt: '3.1.4(6) (3.8)', jednostka: '‰', wynik: epsCs * 1000,
    opis: 'Końcowy skurcz: beton skraca się od wysychania i od wiązania cementu. Pręty mu w tym przeszkadzają, więc belka się wygina nawet bez obciążenia.',
    wzor: String.raw`\varepsilon_{cs} = k_h \cdot \varepsilon_{cd,0} + 2{,}5 \cdot (f_{ck} - 10) \cdot 10^{-3}`,
    podstawienie: String.raw`${tex(kh, 3)} \cdot ${tex(epsCd0 * 1000, 3)} + 2{,}5 \cdot (${tex(fck)} - 10) \cdot 10^{-3}`,
  });
  return { epsCd0, kh, epsCd, epsCa, epsCs };
}

export interface Dlugotrwale {
  phi: number;
  epsCs: number;
  /** Es / Ec,eff z modułem (7.20). */
  alfaE: number;
}

/** Do tej części f_ck(t₀) beton pełza proporcjonalnie do naprężenia, 3.1.4(4) i 7.2(3). */
export const GRANICA_PELZANIA = 0.45;

/**
 * Ile razy szybciej pełza beton ściśnięty do `kSigma` = σ_c / f_ck(t₀), (3.7). Większego naprężenia niż f_ck beton nie przeniesie,
 * więc w belce przeciążonej mnożnik dalej nie rośnie. Taka belka nie przechodzi już zginania.
 */
export const mnoznikPelzania = (kSigma: number): number =>
  (kSigma <= GRANICA_PELZANIA ? 1 : Math.exp(1.5 * (Math.min(kSigma, 1) - GRANICA_PELZANIA)));

/** Końcowe pełzanie i skurcz belki z projektu. Wzory biorą własności betonu po 28 dniach, a jego wiek wchodzi przez t₀. */
export function dlugotrwale({ projekt: { srodowisko, materialy }, beton28: beton, stal, geometria }: Model, slad?: Krok[]): Dlugotrwale {
  const h0 = (2 * geometria.A) / geometria.uWysychania;
  const RH = srodowisko.wilgotnosc;
  const cement = materialy.cement ?? DOMYSLNE.cement;
  const { phi } = pelzanie({ fcm: beton.fcm, t0: srodowisko.wiekObciazenia, RH, h0, cement }, slad);
  const EcEff = beton.Ecm / (1 + phi);
  slad?.push({
    symbol: 'E_{c,eff}', punkt: '7.4.3(5) (7.20)', jednostka: 'MPa', wynik: EcEff,
    opis: 'Zastępczy moduł betonu. Pełzający beton zachowuje się tak, jakby był bardziej miękki.',
    wzor: String.raw`E_{c,eff} = \frac{E_{cm}}{1 + \varphi(\infty,t_0)}`,
    podstawienie: String.raw`\frac{${tex(beton.Ecm, 0)}}{1 + ${tex(phi, 2)}}`,
  });
  const { epsCs } = skurcz({ fck: beton.fck, RH, h0, cement }, slad);
  return { phi, epsCs, alfaE: stal.Es / EcEff };
}
