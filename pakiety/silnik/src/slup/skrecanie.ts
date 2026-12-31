import type { Plaszczyzna } from '../przekroj/kierunek.ts';
import { poleKola } from '../przekroj/prety.ts';
import type { MaterialyGraniczne } from '../przekroj/ukosnie.ts';
import { wspolczynnikiMaterialow } from '../sgn/sytuacje.ts';
import { stosunek } from '../sprawdzenie.ts';
import type { DaneSlupa, ZestawSil } from './dane.ts';
import { najwiekszaSila, nosnoscPrzySile } from './nosnosc.ts';
import type { GeometriaSlupa } from './przekroj.ts';
import { alfaKrzyzulcow, type ScinanieSlupa } from './scinanie.ts';

export interface RuraSlupa {
  cOsi: number;
  tef: number;
  Ak: number;
  uk: number;
}

export interface NajgorszyPrzekroj {
  co: 'sila' | 'moment';
  skutek: number;
  nosnosc: number;
  wytezenie: number;
}

export interface KratownicaSlupa {
  cotTheta: number;
  TRdmax: number;
  TRds: number;
  silaPodluzna: number;
  krzyzulce: number;
  strzemiona: number;
  prety: NajgorszyPrzekroj;
  wytezenie: number;
}

export interface SkrecanieSlupa {
  TEd: number;
  rura: RuraSlupa;
  fctd: number;
  ulgaPrzyRozciaganiu: number;
  TRdc: number;
  rysa: number;
  kratownica: KratownicaSlupa;
  wytezenie: number;
}

type WektorMomentu = Readonly<Record<Plaszczyzna, number>>;

export interface ZginanieSlupa {
  momenty: readonly WektorMomentu[];
  scinanie: Readonly<Record<Plaszczyzna, ScinanieSlupa>>;
}

interface Slup {
  dane: DaneSlupa;
  g: GeometriaSlupa;
  m: MaterialyGraniczne;
}

const KROKI_POLOWIENIA = 10;

export function ruraSlupa({ h, b, A, u, prety }: GeometriaSlupa, { ksztalt }: DaneSlupa['przekroj']): RuraSlupa {
  const najblizej = (f: (p: GeometriaSlupa['prety'][number]) => number): number => Math.min(...prety.map(f));

  const cOsi = ksztalt === 'kolo' ? najblizej((p) => h / 2 - Math.hypot(p.y - h / 2, p.z))
    : Math.max(najblizej((p) => p.y), najblizej((p) => h - p.y), najblizej((p) => b / 2 - p.z), najblizej((p) => b / 2 + p.z));

  const tef = Math.max(A / u, 2 * cOsi);
  const [szerokosc, wysokosc] = [Math.max(0, b - tef), Math.max(0, h - tef)];

  return { cOsi, tef, ...(ksztalt === 'kolo' ? { Ak: poleKola(szerokosc), uk: Math.PI * szerokosc } : { Ak: szerokosc * wysokosc, uk: 2 * (szerokosc + wysokosc) }) };
}

function przekrojPrzySile({ g, m }: Slup, N: number, momenty: readonly WektorMomentu[]): NajgorszyPrzekroj {
  if (!Number.isFinite(N)) return { co: 'sila', skutek: Math.abs(N), nosnosc: 0, wytezenie: Infinity };
  const [skutek, nosnosc] = [Math.abs(N), najwiekszaSila(g, m, N >= 0 ? 'sciskanie' : 'rozciaganie')];

  const zginanie = momenty.map(({ pion, bok }): NajgorszyPrzekroj => {
    const M = Math.hypot(pion, bok);
    const MRd = Number.isFinite(M) && M > 0 ? nosnoscPrzySile(g, m, N, pion, bok).MRd : 0;

    return { co: 'moment', skutek: M, nosnosc: MRd, wytezenie: M === Infinity ? Infinity : stosunek(M, MRd) };
  });

  return zginanie.reduce((a, b) => (b.wytezenie > a.wytezenie ? b : a), { co: 'sila', skutek, nosnosc, wytezenie: stosunek(skutek, nosnosc) });
}

export function skrecanieSlupa(slup: Slup, { N, T, sytuacja }: Pick<ZestawSil, 'N' | 'T' | 'sytuacja'>, { momenty, scinanie: { pion, bok } }: ZginanieSlupa): SkrecanieSlupa | null {
  const TEd = Math.abs(T);

  if (TEd === 0) return null;
  const { dane: { parametry: p, beton: { fck, fctk005 }, stalStrzemion, przekroj, zbrojenie: { strzemiona: s } }, g, m: { fcd } } = slup;
  const { gammaC, gammaS } = wspolczynnikiMaterialow(p, sytuacja);
  const rura = ruraSlupa(g, przekroj);
  const fctd = (p.alfaCT * fctk005) / gammaC;
  const sigma = (N * 1e3) / g.A;
  const ulgaPrzyRozciaganiu = Math.sqrt(Math.max(0, Math.min(1, 1 + sigma / fctd)));
  const TRdc = (2 * rura.Ak * rura.tef * fctd * ulgaPrzyRozciaganiu) / 1e6;
  const rysa = stosunek(TEd, TRdc) + stosunek(pion.VEd, pion.VRdc) + stosunek(bok.VEd, bok.VRdc);

  const naKrzyzulce = [pion, bok].reduce((suma, q) => suma + stosunek(q.VEd, q.VRdmax * (q.cotTheta + 1 / q.cotTheta)), 0);
  const [naPionowe, naPoziome] = [stosunek(pion.VEd, pion.VRds / pion.cotTheta), stosunek(bok.VEd, bok.VRds / bok.cotTheta)];
  const naStrzemiona = przekroj.ksztalt === 'kolo' ? Math.hypot(naPionowe, naPoziome) : Math.max(naPionowe, naPoziome);
  const ramie = poleKola(s.srednica) / s.rozstaw;
  const oporKrzyzulcow = 2 * alfaKrzyzulcow(sigma, fcd) * 0.6 * (1 - fck / 250) * fcd * rura.Ak * rura.tef;

  const przyKacie = (cotTheta: number): KratownicaSlupa => {
    const TRdmax = oporKrzyzulcow / (cotTheta + 1 / cotTheta) / 1e6;
    const TRds = (2 * rura.Ak * ramie * (stalStrzemion.fyk / gammaS) * cotTheta) / 1e6;
    const silaPodluzna = rura.Ak === 0 ? Infinity : (TEd * 1e3 * rura.uk * cotTheta) / (2 * rura.Ak);
    const krzyzulce = stosunek(TEd, TRdmax) + naKrzyzulce * (cotTheta + 1 / cotTheta);
    const strzemiona = stosunek(TEd, TRds) + naStrzemiona / cotTheta;
    const prety = przekrojPrzySile(slup, N - silaPodluzna, momenty);

    return { cotTheta, TRdmax, TRds, silaPodluzna, krzyzulce, strzemiona, prety, wytezenie: Math.max(krzyzulce, strzemiona, prety.wytezenie) };
  };

  let [stromo, plasko] = [p.cotTheta ?? p.cotThetaMin, p.cotTheta ?? p.cotThetaMax];
  let kratownica = [stromo, plasko].map(przyKacie).reduce((a, b) => (b.wytezenie < a.wytezenie ? b : a));

  for (let i = 0; i < KROKI_POLOWIENIA && stromo < plasko; i++) {
    const srodek = przyKacie((stromo + plasko) / 2);

    if (srodek.wytezenie < kratownica.wytezenie) kratownica = srodek;

    if (srodek.strzemiona > Math.max(srodek.krzyzulce, srodek.prety.wytezenie)) stromo = srodek.cotTheta;
    else plasko = srodek.cotTheta;
  }

  return { TEd, rura, fctd, ulgaPrzyRozciaganiu, TRdc, rysa, kratownica, wytezenie: Math.min(rysa, kratownica.wytezenie) };
}
