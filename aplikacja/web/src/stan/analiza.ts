/**
 * Dostęp widoków do wyników. Wynik zależy tylko od projektu, więc pamiętamy go po referencji projektu.
 *
 * TYMCZASOWE: ciało `policz`, `policzPrzekroj` i `policzSlad` to uproszczenie dla belki na dwóch podporach,
 * potrzebne do budowy ekranów przed ukończeniem silnika. Sygnatury hooków są docelowe.
 */
import {
  zbudujModel, type Analiza, type Krok, type Model, type PolaStanu, type Projekt, type Reakcja,
  type StanPrzekroju, type WynikAnalizy, type Wytezenia,
} from '@strzemie/silnik';
import { useProjekt } from './projekt.ts';
import { useWidok } from './widok.ts';

const pamiec = new WeakMap<Projekt, WynikAnalizy>();

export function analizaProjektu(projekt: Projekt): WynikAnalizy {
  let wynik = pamiec.get(projekt);
  if (!wynik) {
    wynik = policz(projekt);
    pamiec.set(projekt, wynik);
  }
  return wynik;
}

export const useAnaliza = (): WynikAnalizy => analizaProjektu(useProjekt((s) => s.projekt));

/** Miejsce pokazywane w przekroju: wskazane, a gdy nic nie wskazano, przypięte lub miarodajne. */
export function useXPrzekroju(): number {
  const wynik = useAnaliza();
  const wskazane = useWidok((s) => s.x ?? s.xPrzypiety);
  const L = useProjekt((s) => s.projekt.belka.dlugosc);
  return Math.min(wskazane ?? (wynik.ok ? wynik.analiza.zapas.x : L / 2), L);
}

export function usePrzekroj(): StanPrzekroju | null {
  const wynik = useAnaliza();
  const x = useXPrzekroju();
  const stan = useWidok((s) => s.stan);
  return wynik.ok ? policzPrzekroj(wynik.model, wynik.analiza, stan, x) : null;
}

export function useSlad(idSprawdzenia: string): Krok[] {
  const wynik = useAnaliza();
  return wynik.ok ? policzSlad(wynik.analiza, idSprawdzenia) : [];
}

// ---------------------------------------------------------------- TYMCZASOWE

function policz(projekt: Projekt): WynikAnalizy {
  const model = zbudujModel(projekt);
  const { x } = model;
  const n = x.length;
  const L = projekt.belka.dlugosc;
  const pole = (f: (i: number) => number) => Float64Array.from({ length: n }, (_, i) => f(i));
  const prawaStrona = (i: number) => i > 0 && x[i] === x[i - 1];
  let RA = 0;
  let RB = 0;
  const V = new Float64Array(n);
  const M = new Float64Array(n);
  const T = new Float64Array(n);
  const sila = (a: number, P: number, e: number) => {
    RA += P * (1 - a / L);
    RB += (P * a) / L;
    for (let i = 0; i < n; i++) {
      const za = x[i]! > a || (x[i] === a && prawaStrona(i));
      V[i]! += P * (1 - a / L) - (za ? P : 0);
      M[i]! += P * (1 - a / L) * x[i]! - (za ? P * (x[i]! - a) : 0);
      T[i]! += ((P * e) / 1000) * (za ? -a / L : 1 - a / L);
    }
  };
  const ciezar = projekt.ciezarWlasny ? (model.geometria.A / 1e6) * projekt.materialy.ciezar : 0;
  for (let k = 0; k < 60; k++) sila(((k + 0.5) * L) / 60, (ciezar * L) / 60, 0);
  for (const o of projekt.obciazenia) {
    if (o.rodzaj === 'sila') sila(o.x, o.P, o.mimosrod);
    if (o.rodzaj === 'liniowe') {
      const d = (o.x2 - o.x1) / 60;
      for (let k = 0; k < 60; k++) sila(o.x1 + (k + 0.5) * d, (o.q1 + ((o.q2 - o.q1) * (k + 0.5)) / 60) * d, o.mimosrod);
    }
  }
  const As = model.prety.map((g) => g.reduce((s, p) => s + p.As, 0));
  const AsDol = projekt.zbrojenie.prety.reduce((s, g, i) => s + (g.polozenie === 'dol' ? As[i]! : 0), 0);
  const d = projekt.przekroj.h - 45;
  const z = 0.9 * d;
  const Mcr = (model.beton.fctm * model.geometria.I) / model.geometria.yc / 1e6;
  const EI = (model.beton.Ecm * model.geometria.I * 0.4) / 1e12;
  const stanBelki = (f: number): PolaStanu => {
    const m = pole((i) => M[i]! * f);
    const krzywizna = pole((i) => m[i]! / EI / 1000);
    const sciskanie = pole((i) => (-2 * m[i]! * 1e6) / (model.geometria.bw * 0.35 * d * z));
    return {
      sily: { M: m, V: pole((i) => V[i]! * f), T: pole((i) => T[i]! * f) },
      krzywizna,
      ugiecie: pole((i) => Math.sin((Math.PI * x[i]!) / L) * (Math.max(...m) / EI / 1000) * L * L * 0.1 * 1000),
      zarysowany: Uint8Array.from(m, (v) => (Math.abs(v) > Mcr ? 1 : 0)),
      sigmaBetonuGora: sciskanie,
      sigmaBetonuDol: pole((i) => (Math.abs(m[i]!) > Mcr ? 0 : -sciskanie[i]!)),
      sigmaPretow: projekt.zbrojenie.prety.map((g) =>
        pole((i) => (x[i]! < g.odX || x[i]! > g.doX ? Number.NaN
          : g.polozenie === 'dol' ? (m[i]! * 1e6) / (z * AsDol) : -0.25 * ((m[i]! * 1e6) / (z * AsDol))))),
      sigmaStrzemion: pole((i) => {
        const s = model.sekcje[model.sekcjaStacji[i]!]!.strzemiona;
        return s ? (Math.abs(V[i]! * f) * 1000 * s.rozstaw) / (s.Asw * z * 2) : Number.NaN;
      }),
      rysa: pole((i) => (Math.abs(m[i]!) > Mcr ? ((m[i]! * 1e6) / (z * AsDol)) * 0.0009 : 0)),
      rozstawRys: pole((i) => (Math.abs(m[i]!) > Mcr ? 180 : 0)),
    };
  };
  const GAMMA = 1.42;
  const MRd = (AsDol * 435 * z) / 1e6;
  const VRds = pole((i) => {
    const s = model.sekcje[model.sekcjaStacji[i]!]!.strzemiona;
    return s ? ((s.Asw / s.rozstaw) * z * 435 * 2) / 1000 : 60;
  });
  const sgn = stanBelki(GAMMA);
  const zginanie = pole((i) => Math.abs(sgn.sily.M[i]!) / MRd);
  const scinanie = pole((i) => Math.abs(sgn.sily.V[i]!) / VRds[i]!);
  const char = stanBelki(1);
  const uMax = Math.max(...char.ugiecie);
  const granica = (L * 1000) / projekt.parametry.ugiecieGraniczne;
  const wytezenia: Wytezenia = {
    zginanie, scinanie,
    skrecanie: pole((i) => Math.abs(sgn.sily.T[i]!) / 35),
    scinanieISkrecanie: pole((i) => scinanie[i]! * 0.4 + Math.abs(sgn.sily.T[i]!) / 50),
    rysa: pole((i) => char.rysa[i]! / projekt.parametry.wMax),
    ugiecie: pole((i) => char.ugiecie[i]! / granica),
    miarodajne: pole((i) => Math.max(zginanie[i]!, scinanie[i]!)),
  };
  const naj = (t: Float64Array) => t.reduce((b, v, i) => (v > t[b]! ? i : b), 0);
  const sprawdzenie = (id: string, nazwa: string, punkt: string, grupa: 'nosnosc' | 'uzytkowalnosc', t: Float64Array, w: number, g: number, j: string) => {
    const i = naj(t);
    const u = t[i]!;
    return {
      id, nazwa, grupa, punkt, wartosc: w, granica: g, warunek: 'max' as const, jednostka: j, wytezenie: u, x: x[i]!,
      status: u > 1 ? ('przekroczone' as const) : u > 0.9 ? ('blisko' as const) : ('spelnione' as const),
      opis: u > 1 ? 'Zwiększ wysokość przekroju albo zbrojenie.' : 'Zapas jest wystarczający.',
    };
  };
  const iz = naj(wytezenia.miarodajne);
  const zero = pole(() => 0);
  const reakcje: Reakcja[] = [RA, RB].map((R, i) => ({
    idPodpory: projekt.belka.podpory[i]?.id ?? '?', x: i * L, R, M: 0, T: 0,
  }));
  const analiza: Analiza = {
    x,
    sgn: { Mmin: zero, Mmax: sgn.sily.M, Vmin: sgn.sily.V, Vmax: sgn.sily.V, Tmin: sgn.sily.T, Tmax: sgn.sily.T },
    sgnPrzesunieta: { Mmin: zero, Mmax: sgn.sily.M },
    stany: { teraz: char, sgn, charakterystyczna: char, quasiStala: stanBelki(0.7) },
    nosnosci: {
      MRdDol: pole(() => MRd), MRdGora: pole(() => MRd * 0.3), VRdc: pole(() => 60), VRds, VRdmax: pole(() => 700), VRd: VRds,
      cotTheta: pole(() => 2), TRdc: pole(() => 18), TRdmax: pole(() => 60), TRd: pole(() => 35),
    },
    wytezenia,
    reakcje: { teraz: reakcje, sgn: reakcje, charakterystyczna: reakcje, quasiStala: reakcje },
    sprawdzenia: [
      sprawdzenie('zginanie', 'Zginanie', '6.1', 'nosnosc', zginanie, Math.max(...sgn.sily.M), MRd, 'kNm'),
      sprawdzenie('scinanie', 'Ścinanie', '6.2.3 (6.8)', 'nosnosc', scinanie, Math.max(...sgn.sily.V), VRds[0]!, 'kN'),
      sprawdzenie('skrecanie', 'Skręcanie', '6.3.2', 'nosnosc', wytezenia.skrecanie, Math.max(...sgn.sily.T), 35, 'kNm'),
      sprawdzenie('scinanieISkrecanie', 'Ścinanie i skręcanie', '6.3.2 (6.29)', 'nosnosc', wytezenia.scinanieISkrecanie, 0.4, 1, ''),
      sprawdzenie('rysa', 'Szerokość rysy', '7.3.4 (7.8)', 'uzytkowalnosc', wytezenia.rysa, Math.max(...char.rysa), projekt.parametry.wMax, 'mm'),
      sprawdzenie('ugiecie', 'Ugięcie', '7.4.3', 'uzytkowalnosc', wytezenia.ugiecie, uMax, granica, 'mm'),
    ],
    zapas: { mnoznik: 1 / wytezenia.miarodajne[iz]!, przyczyna: zginanie[iz]! > scinanie[iz]! ? 'zginanie' : 'scinanie', x: x[iz]! },
    uwagi: [],
  };
  return { ok: true, model, analiza };
}

function policzPrzekroj(model: Model, analiza: Analiza, stan: keyof Analiza['stany'], x: number): StanPrzekroju {
  const pola = analiza.stany[stan];
  const i = Math.max(analiza.x.findIndex((v) => v >= x), 0);
  const h = model.geometria.h;
  const M = pola.sily.M[i]!;
  const yOsi = h - 0.3 * h;
  const eG = (pola.sigmaBetonuGora[i]! / model.beton.Ecm) * 1000;
  const eps = (y: number) => (eG * (y - yOsi)) / (h - yOsi);
  return {
    x, M, zarysowany: pola.zarysowany[i] === 1, yOsi, krzywizna: pola.krzywizna[i]!,
    beton: Array.from({ length: 41 }, (_, k) => {
      const y = (h * k) / 40;
      return { y, epsilon: eps(y), sigma: y > yOsi ? (eps(y) / 1000) * model.beton.Ecm : 0 };
    }),
    prety: model.prety.flat().map((p) => {
      const sigma = pola.sigmaPretow[p.indeksGrupy]![i]!;
      return {
        idGrupy: model.projekt.zbrojenie.prety[p.indeksGrupy]!.id, nr: p.nr, y: p.y, z: p.z, srednica: p.srednica,
        epsilon: sigma / 200, sigma, sila: (sigma * p.As) / 1000, stan: sigma >= 0 ? ('rozciagany' as const) : ('sciskany' as const),
      };
    }),
    silaBetonu: -M / (0.4 * h / 1000), yBetonu: h - 0.1 * h, ramie: 0.9 * (h - 45),
  };
}

function policzSlad(analiza: Analiza, id: string): Krok[] {
  const s = analiza.sprawdzenia.find((v) => v.id === id);
  if (!s) return [];
  return [
    { symbol: 'd', opis: 'Wysokość użyteczna', wzor: 'd = h - a_1', podstawienie: 'd = 500 - 43', wynik: 457, jednostka: 'mm', punkt: '6.1' },
    { symbol: 'z', opis: 'Ramię sił wewnętrznych', wzor: 'z = 0{,}9\\,d', podstawienie: 'z = 0{,}9 \\cdot 457', wynik: 411, jednostka: 'mm', punkt: '6.2.3(1)' },
    { symbol: 'M_{Rd}', opis: 'Nośność', wzor: 'M_{Rd} = A_s\\,f_{yd}\\,z', podstawienie: 'M_{Rd} = 1257 \\cdot 434{,}8 \\cdot 411 \\cdot 10^{-6}', wynik: s.granica, jednostka: s.jednostka, punkt: s.punkt },
    { symbol: '\\eta', opis: 'Wykorzystanie', wzor: '\\eta = \\frac{E_d}{R_d}', podstawienie: `\\eta = \\frac{${s.wartosc.toFixed(1)}}{${s.granica.toFixed(1)}}`, wynik: s.wytezenie, jednostka: '', punkt: s.punkt },
  ];
}
