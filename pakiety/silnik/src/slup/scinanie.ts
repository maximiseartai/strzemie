/**
 * Ścinanie słupa, 6.2: sam beton ściśnięty siłą podłużną, a gdy to za mało, kratownica ze strzemion. Osobno na wysokości i na szerokości przekroju.
 * Strzemiona liczą się z rozstawem ze środka słupa i z dwoma ramionami. Spinki tylko dokładają, więc ich nie wliczamy.
 */
import type { Plaszczyzna } from '../przekroj/kierunek.ts';
import { poleKola } from '../przekroj/prety.ts';
import { wspolczynnikiMaterialow } from '../sgn/sytuacje.ts';
import { tex } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';
import type { DaneSlupa, ZestawSil } from './dane.ts';
import type { GeometriaSlupa } from './przekroj.ts';

export interface ScinanieSlupa {
  /** Największa siła poprzeczna na wysokości słupa, kN, bez znaku. */
  VEd: number;
  /** Sam beton, (6.2), strzemiona, (6.8), i krzyżulce, (6.9), kN. */
  VRdc: number;
  VRds: number;
  VRdmax: number;
  VRd: number;
  cotTheta: number;
  /** Szerokość i wysokość użyteczna, mm. */
  b: number;
  d: number;
}

export const alfaKrzyzulcow = (sigma: number, fcd: number): number => Math.min(1, Math.max(0, 2.5 * (1 - sigma / fcd)));

/** Przy momencie, który zmienia się po prostej, siła poprzeczna wynika z samych momentów na końcach. */
const silaPoprzeczna = ({ l }: DaneSlupa, z: ZestawSil, kierunek: Plaszczyzna): number => Math.abs(z.V?.[kierunek] ?? (z[kierunek].koniec - z[kierunek].poczatek) / l);

/** @param strona którą stronę rozciąga moment: 1 = `dol` albo `przod` */
export function scinanieSlupa(dane: DaneSlupa, g: GeometriaSlupa, zestaw: ZestawSil, kierunek: Plaszczyzna, strona: 1 | -1, slad?: Krok[]): ScinanieSlupa {
  const { parametry: p, beton: { fck }, stalStrzemion, zbrojenie: { strzemiona }, przekroj } = dane;
  const { gammaC, gammaS } = wspolczynnikiMaterialow(p, zestaw.sytuacja);
  const VEd = silaPoprzeczna(dane, zestaw, kierunek);
  const kolo = przekroj.ksztalt === 'kolo';
  const wymiar = kierunek === 'pion' ? g.h : g.b;
  // Moment dodatni rozciąga `dol`, który leży pod środkiem, a w bok `przod`, który leży nad nim.
  const odSrodka = (q: GeometriaSlupa['prety'][number]) => strona * (kierunek === 'pion' ? g.h / 2 - q.y : q.z);
  const rozciagane = g.prety.filter((q) => odSrodka(q) > 1e-6);
  const Asl = rozciagane.reduce((s, q) => s + q.As, 0);
  const ramie = rozciagane.reduce((s, q) => s + q.As * odSrodka(q), 0) / Asl;
  const d = wymiar / 2 + ramie;
  // W kole najwęziej jest na poziomie rozciąganych prętów, a norma bierze najmniejszą szerokość między pasami.
  const b = kolo ? 2 * Math.sqrt((wymiar / 2) ** 2 - ramie ** 2) : kierunek === 'pion' ? g.b : g.h;

  const fcd = (p.alfaCC * fck) / gammaC;
  const sigma = (zestaw.N * 1e3) / g.A;
  const sigmaCp = Math.min(sigma, 0.2 * fcd);
  const k = Math.min(2, 1 + Math.sqrt(200 / d));
  const rho = Math.min(0.02, Asl / (b * d));
  const vmin = 0.035 * k ** 1.5 * Math.sqrt(fck);
  const VRdc = (Math.max(0, Math.max((0.18 / gammaC) * k * Math.cbrt(100 * rho * fck), vmin) + 0.15 * sigmaCp) * b * d) / 1e3;

  const z = 0.9 * d;
  const fywd = stalStrzemion.fyk / gammaS;
  const Asw = 2 * poleKola(strzemiona.srednica);
  // Okrągłe strzemię przecina rysę pod różnym kątem, a średnio daje w kierunku siły π/4 swojej nośności.
  const naCot = ((Asw / strzemiona.rozstaw) * z * fywd * (kolo ? Math.PI / 4 : 1)) / 1e3;
  const nu = 0.6 * (1 - fck / 250);
  const alfaCw = alfaKrzyzulcow(sigma, fcd);
  const krzyzulce = (alfaCw * b * z * nu * fcd) / 1e3;
  const cotTheta = p.cotTheta ?? Math.min(Math.max(Math.sqrt(Math.max(0, krzyzulce / naCot - 1)), p.cotThetaMin), p.cotThetaMax);
  const VRds = naCot * cotTheta;
  const VRdmax = krzyzulce / (cotTheta + 1 / cotTheta);
  const VRd = Math.max(VRdc, Math.min(VRds, VRdmax));

  const os = kierunek === 'pion' ? 'z' : 'y';
  slad?.push({
    symbol: `V_{Ed,${os}}`, nazwa: 'Siła poprzeczna', punkt: '6.2.1', jednostka: 'kN', wynik: VEd, opis: 'Największa na wysokości słupa, z pierwszego rzędu.',
    ...(zestaw[kierunek].miedzy ? { wzor: String.raw`\max |V(x)|`, podstawienie: tex(VEd) } : { wzor: String.raw`\frac{|M_2 - M_1|}{l}`, podstawienie: String.raw`\frac{|${tex(zestaw[kierunek].koniec, 2)} - ${zestaw[kierunek].poczatek < 0 ? `(${tex(zestaw[kierunek].poczatek, 2)})` : tex(zestaw[kierunek].poczatek, 2)}|}{${tex(dane.l, 2)}}` }),
  }, {
    symbol: 'd', nazwa: 'Wysokość użyteczna', punkt: '6.2.2(1)', jednostka: 'mm', wynik: d, opis: `Do środka prętów po stronie rozciąganej. Mają razem ${tex(Asl / 100, 2).replace('{,}', ',')} cm².`,
    wzor: String.raw`d = \frac{h}{2} + \frac{\sum A_{si} \cdot y_i}{\sum A_{si}}`, podstawienie: String.raw`\frac{${tex(wymiar, 0)}}{2} + ${tex(ramie)}`,
  }, {
    symbol: String.raw`\sigma_{cp}`, nazwa: 'Docisk od siły podłużnej', punkt: '6.2.2(1)', jednostka: 'MPa', wynik: sigmaCp, opis: 'Ściśnięty beton trudniej ściąć. Norma pozwala liczyć najwyżej 0,2 wytrzymałości.',
    wzor: String.raw`\sigma_{cp} = \min\left(\frac{N_{Ed}}{A_c}; 0{,}2 \cdot f_{cd}\right)`, podstawienie: String.raw`\min\left(\frac{${tex(zestaw.N)} \cdot 10^3}{${tex(g.A, 0)}}; 0{,}2 \cdot ${tex(fcd, 2)}\right)`,
  }, {
    symbol: 'V_{Rd,c}', nazwa: 'Nośność samego betonu', punkt: '6.2.2(1) (6.2.a), (6.2.b)', jednostka: 'kN', wynik: VRdc, opis: VEd <= VRdc ? 'Beton przenosi tę siłę bez pomocy strzemion.' : 'To za mało, więc resztę muszą przenieść strzemiona.',
    wzor: String.raw`V_{Rd,c} = \left(\max\left(\frac{0{,}18}{\gamma_C} \cdot k \cdot (100 \cdot \rho_l \cdot f_{ck})^{1/3}; v_{min}\right) + 0{,}15 \cdot \sigma_{cp}\right) \cdot b_w \cdot d`,
    podstawienie: String.raw`\left(\max\left(\frac{0{,}18}{${tex(gammaC, 2)}} \cdot ${tex(k, 3)} \cdot (100 \cdot ${tex(rho, 5)} \cdot ${tex(fck, 0)})^{1/3}; ${tex(vmin, 3)}\right) + 0{,}15 \cdot ${tex(sigmaCp, 2)}\right) \cdot ${tex(b, 0)} \cdot ${tex(d)} \cdot 10^{-3}`,
  });
  if (VEd > VRdc) slad?.push({
    symbol: 'V_{Rd,s}', nazwa: 'Nośność strzemion', punkt: '6.2.3(3) (6.8)', jednostka: 'kN', wynik: VRds, opis: `Dwa ramiona, z rozstawem ze środka słupa.${kolo ? ' Okrągłe strzemię działa średnio na π/4.' : ''}`,
    wzor: String.raw`V_{Rd,s} = \frac{A_{sw}}{s} \cdot 0{,}9 \cdot d \cdot f_{ywd} \cdot \cot\theta${kolo ? String.raw` \cdot \frac{\pi}{4}` : ''}`,
    podstawienie: String.raw`\frac{${tex(Asw)}}{${tex(strzemiona.rozstaw, 0)}} \cdot 0{,}9 \cdot ${tex(d)} \cdot ${tex(fywd)} \cdot ${tex(cotTheta, 3)}${kolo ? String.raw` \cdot \frac{\pi}{4}` : ''} \cdot 10^{-3}`,
  }, {
    symbol: 'V_{Rd,max}', nazwa: 'Nośność krzyżulców', punkt: '6.2.3(3) (6.9)', jednostka: 'kN', wynik: VRdmax, opis: 'Przy tej sile miażdży się beton między ukośnymi rysami. Gęstsze strzemiona już tu nie pomogą.',
    wzor: String.raw`V_{Rd,max} = \frac{\alpha_{cw} \cdot b_w \cdot 0{,}9 \cdot d \cdot \nu \cdot f_{cd}}{\cot\theta + \tan\theta}`,
    podstawienie: String.raw`\frac{${tex(alfaCw, 3)} \cdot ${tex(b, 0)} \cdot 0{,}9 \cdot ${tex(d)} \cdot ${tex(nu, 3)} \cdot ${tex(fcd, 2)}}{${tex(cotTheta, 3)} + \frac{1}{${tex(cotTheta, 3)}}} \cdot 10^{-3}`,
  });
  return { VEd, VRdc, VRds, VRdmax, VRd, cotTheta, b, d };
}
