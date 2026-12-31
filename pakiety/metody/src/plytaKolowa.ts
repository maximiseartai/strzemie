import { wymagane } from '@strzemie/silnik/wspolne';
import { ukladRownan } from './lancuch.ts';

export type BrzegPlyty = 'utwierdzony' | 'podparty' | 'swobodny';

export interface PlytaKolowa {
  promienM: number;
  promienOtworuM: number;
  gruboscMm: number;
  EGPa: number;
  nu: number;
  brzegi: { wewnetrzny: BrzegPlyty; zewnetrzny: BrzegPlyty };
  qKNm2: number;
  silaWSrodkuKN: number;
  pierscien: { promienM: number; pKNm: number };
  momentyKNm: { wewnetrzny: number; zewnetrzny: number };
}

export interface StanPlyty {
  ugiecieMm: number;
  MrKNm: number;
  MfiKNm: number;
  QrKNm: number;
}

export type StaleC = readonly [number, number, number, number];

export interface RozwiazaniePlyty {
  sztywnoscKNm: number;
  strefy: { odM: number; doM: number; C: StaleC }[];
  reakcje: { wewnetrzna: number | null; zewnetrzna: number | null };
  obciazenieKN: number;
  stan: (rM: number) => StanPlyty;
}

const staleOd = (x: readonly number[], od: number): StaleC => {
  const [C1, C2, C3, C4] = x.slice(od);

  return [wymagane(C1, 'stała C1'), wymagane(C2, 'stała C2'), wymagane(C3, 'stała C3'), wymagane(C4, 'stała C4')];
};

const razyStala = (C: number, ile: () => number): number => (C === 0 ? 0 : C * ile());

const roznica = (a: readonly number[], b: readonly number[]): number[] => a.map((v, i) => v - wymagane(b[i], 'współczynnik warunku'));

export type WynikPlyty = { ok: true; plyta: RozwiazaniePlyty } | { ok: false; powod: 'bezPodpory' | 'wymiary' };

const KPA_W_GPA = 1e6;

const NAJBLIZEJ_SRODKA = 1e-9;

interface Wielkosci {
  w: number;
  pochodna: number;
  krzywizna: number;
  zmianaLaplasjanu: number;
}

const FUNKCJI = 4;

function funkcje(ro: number, a: number): readonly Wielkosci[] {
  const ln = Math.log(ro);

  return [
    { w: 1, pochodna: 0, krzywizna: 0, zmianaLaplasjanu: 0 },
    { w: ro ** 2, pochodna: (2 * ro) / a, krzywizna: 2 / a ** 2, zmianaLaplasjanu: 0 },
    { w: ln, pochodna: 1 / (a * ro), krzywizna: -1 / (a * ro) ** 2, zmianaLaplasjanu: 0 },
    { w: ro ** 2 * ln, pochodna: (ro * (2 * ln + 1)) / a, krzywizna: (2 * ln + 3) / a ** 2, zmianaLaplasjanu: 4 / (a ** 3 * ro) },
  ];
}

const odRozlozonego = (ro: number, a: number): Wielkosci => ({ w: ro ** 4, pochodna: (4 * ro ** 3) / a, krzywizna: (12 * ro ** 2) / a ** 2, zmianaLaplasjanu: (32 * ro) / a ** 3 });

type Odczyt = (q: Wielkosci, rM: number) => number;

export const sztywnoscPlyty = ({ EGPa, gruboscMm, nu }: Pick<PlytaKolowa, 'EGPa' | 'gruboscMm' | 'nu'>): number => (EGPa * KPA_W_GPA * (gruboscMm / 1000) ** 3) / (12 * (1 - nu ** 2));

function odczyty(D: number, nu: number): Record<'ugiecie' | 'obrot' | 'Mr' | 'Mfi' | 'Qr', Odczyt> {
  return {
    ugiecie: (q) => q.w, obrot: (q) => q.pochodna,
    Mr: (q, r) => -D * (q.krzywizna + (nu * q.pochodna) / r), Mfi: (q, r) => -D * (q.pochodna / r + nu * q.krzywizna), Qr: (q) => -D * q.zmianaLaplasjanu,
  };
}

export function rozwiazPlyte(p: PlytaKolowa): WynikPlyty {
  const { promienM: a, promienOtworuM: b, brzegi, nu, qKNm2, silaWSrodkuKN, pierscien, momentyKNm } = p;
  const pelna = b === 0;

  if (!(b < a) || !(p.gruboscMm > 0)) return { ok: false, powod: 'wymiary' };

  if (brzegi.zewnetrzny === 'swobodny' && (pelna || brzegi.wewnetrzny === 'swobodny')) return { ok: false, powod: 'bezPodpory' };
  const D = sztywnoscPlyty(p);
  const { ugiecie, obrot, Mr, Mfi, Qr } = odczyty(D, nu);
  const c = Math.min(Math.max(pierscien.promienM, b, a * NAJBLIZEJ_SRODKA), a);
  const szczegolne = (qKNm2 * a ** 4) / (64 * D);
  const r = ukladRownan(2 * FUNKCJI);

  const wiersz = (strefa: 0 | 1, rM: number, odczyt: Odczyt): number[] => {
    const wartosci = funkcje(rM / a, a).map((q) => odczyt(q, rM));
    const zera = wartosci.map(() => 0);

    return strefa === 0 ? [...wartosci, ...zera] : [...zera, ...wartosci];
  };

  const odQ = (rM: number, odczyt: Odczyt): number => szczegolne * odczyt(odRozlozonego(rM / a, a), rM);

  const dodaj = (wspolczynniki: readonly number[], prawa: number): void => {
    const skala = Math.max(...wspolczynniki.map(Math.abs)) || 1;
    r.dodaj({ wiersz: Float64Array.from(wspolczynniki, (v) => v / skala), prawa: prawa / skala });
  };

  const naBrzegu = (strefa: 0 | 1, rM: number, brzeg: BrzegPlyty, momentKNm: number): void => {
    const warunki: readonly (readonly [Odczyt, number])[] = { utwierdzony: [[ugiecie, 0], [obrot, 0]] as const, podparty: [[ugiecie, 0], [Mr, momentKNm]] as const, swobodny: [[Mr, momentKNm], [Qr, 0]] as const }[brzeg];

    for (const [odczyt, wartosc] of warunki) dodaj(wiersz(strefa, rM, odczyt), wartosc - odQ(rM, odczyt));
  };

  if (pelna) {
    dodaj([0, 0, 1, 0, 0, 0, 0, 0], 0);
    dodaj([0, 0, 0, 1, 0, 0, 0, 0], (silaWSrodkuKN * a ** 2) / (8 * Math.PI * D));
  } else naBrzegu(0, b, brzegi.wewnetrzny, momentyKNm.wewnetrzny);

  for (const [odczyt, skok] of [[ugiecie, 0], [obrot, 0], [Mr, 0], [Qr, -pierscien.pKNm]] as const) dodaj(roznica(wiersz(1, c, odczyt), wiersz(0, c, odczyt)), skok);
  naBrzegu(1, a, brzegi.zewnetrzny, momentyKNm.zewnetrzny);

  const x = [...r.rozwiazanie()];
  const stale = [staleOd(x, 0), staleOd(x, FUNKCJI)] as const;

  const wMiejscu = (rM: number, strefa: 0 | 1, odczyt: Odczyt): number => funkcje(rM / a, a).reduce((s, q, i) => s + razyStala(wymagane(stale[strefa][i], 'stała rozwiązania'), () => odczyt(q, rM)), odQ(rM, odczyt));

  const stan = (rM: number): StanPlyty => {
    const miejsce = Math.max(rM, a * NAJBLIZEJ_SRODKA);
    const strefa = miejsce <= c ? 0 : 1;

    return { ugiecieMm: 1000 * wMiejscu(miejsce, strefa, ugiecie), MrKNm: wMiejscu(miejsce, strefa, Mr), MfiKNm: wMiejscu(miejsce, strefa, Mfi), QrKNm: rM === 0 && silaWSrodkuKN === 0 ? 0 : wMiejscu(miejsce, strefa, Qr) };
  };

  const jednaStrefa = pierscien.pKNm === 0 || c <= b || c >= a;

  return {
    ok: true,
    plyta: {
      sztywnoscKNm: D, stan,
      strefy: jednaStrefa ? [{ odM: b, doM: a, C: stale[c <= b ? 1 : 0] }] : [{ odM: b, doM: c, C: stale[0] }, { odM: c, doM: a, C: stale[1] }],
      reakcje: { wewnetrzna: pelna || brzegi.wewnetrzny === 'swobodny' ? null : wMiejscu(b, 0, Qr), zewnetrzna: brzegi.zewnetrzny === 'swobodny' ? null : -wMiejscu(a, 1, Qr) },
      obciazenieKN: qKNm2 * Math.PI * (a ** 2 - b ** 2) + (pelna ? silaWSrodkuKN : 0) + pierscien.pKNm * 2 * Math.PI * c,
    },
  };
}
