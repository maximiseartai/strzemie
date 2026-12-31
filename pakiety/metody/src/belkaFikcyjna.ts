import { bezResztek, najwiekszyModul, policzBezOstrzezen, przegubNaKoncu, przedzialyPreta, type ObciazenieUkladu, type Policzony, type PodporaWezla, type Pret, type Rachunek, type Uklad } from '@strzemie/uklady';
import { figuryMomentow, type Figura } from './figury.ts';
import { sztywnoscPorownawcza } from './metodaSil.ts';
import { odPrzyczyn, postawPunkt, wedlugPrzyczyn } from './zadanie.ts';

export interface CiezarWtorny {
  xM: number;
  razyEI: number;
  figura: Pick<Figura, 'rodzaj' | 'wspolczynnik' | 'wysokosc' | 'podstawa'>;
  razySztywnosc: number;
}

export interface SilaZLewej {
  wezel: string;
  xM: number;
  razyEI: number;
}

export interface BelkaFikcyjna {
  EI: number;
  uklad: Uklad;
  rachunek: Rachunek;
  wezel: string;
  xM: number;
  ciezary: CiezarWtorny[];
  reakcjeZLewej: SilaZLewej[];
  momentUtwierdzenia: number;
  poprzecznaRazyEI: number;
  momentRazyEI: number;
}

const WOLNE: PodporaWezla['wiezy'] = { x: 'wolny', y: 'wolny', z: 'wolny', wokolX: 'wolny', wokolY: 'wolny', wokolZ: 'wolny' };

const zGwiazdka = (id: string): string => `${id}*`;

function prostaBelka({ model }: Policzony): boolean {
  const { prety, uklad } = model;

  return prety.every((p, i) => p.osie[0]! > 1 - 1e-9 && (i === 0 || prety[i - 1]!.do === p.od) && p.konce.every((k, os) => k === Infinity || (os % 6 === 5 && k === 0)))
    && uklad.wezly.every(({ podpora }) => !podpora || Object.values(podpora.wiezy).every((v) => v === 'wolny' || v === 'zablokowany'));
}

interface WezelBelki {
  id: string;
  xM: number;
  podparty: boolean;
  utwierdzony: boolean;
  przegub: boolean;
  skrajny: boolean;
}

function wezlyBelki({ model: { prety, uklad } }: Policzony): WezelBelki[] {
  const kolejne = [prety[0]!.od, ...prety.map((p) => p.do)];
  const poczatek = uklad.wezly[kolejne[0]!]!.x;

  return kolejne.map((nr, i) => {
    const { id, x, podpora } = uklad.wezly[nr]!;
    const [lewy, prawy] = [prety[i - 1], prety[i]];

    return {
      id, xM: x - poczatek, podparty: podpora?.wiezy.y === 'zablokowany', utwierdzony: podpora?.wiezy.wokolZ === 'zablokowany', skrajny: !lewy || !prawy,
      przegub: Boolean((lewy && przegubNaKoncu(lewy, 'do')) || (prawy && przegubNaKoncu(prawy, 'od'))),
    };
  });
}

function podporaFikcyjna({ podparty, utwierdzony, przegub, skrajny }: WezelBelki, trzymaPoziomo: boolean): PodporaWezla | undefined {
  const [y, obrot] = skrajny ? [!utwierdzony, !podparty] : [przegub, false];

  return y || trzymaPoziomo ? { wiezy: { ...WOLNE, x: trzymaPoziomo ? 'zablokowany' : 'wolny', y: y ? 'zablokowany' : 'wolny', wokolZ: obrot ? 'zablokowany' : 'wolny' } } : undefined;
}

export function belkaFikcyjna(zadany: Uklad, pret: string, xNaPrecie: number): BelkaFikcyjna | null {
  const { uklad: zPunktem, wezel } = postawPunkt(zadany, { pret, x: xNaPrecie });
  const wynik = policzBezOstrzezen(zPunktem);

  if (!wynik.ok || wynik.wyznaczalnosc.stopien !== 0 || !prostaBelka(wynik)) return null;

  const r = odPrzyczyn(wynik, ['sily']);
  const { prety } = wynik.model;
  const EI = sztywnoscPorownawcza(zPunktem);
  const wezly = wezlyBelki(wynik);
  const drogi = wezly.map((w) => w.xM);

  const calosc = figuryMomentow(r).map(({ pret: nr, odPoczatkuPreta, sztywnosc, figura }): CiezarWtorny => ({
    xM: drogi[nr]! + odPoczatkuPreta, razyEI: (figura.pole * EI) / sztywnosc, razySztywnosc: sztywnosc / EI, figura,
  }));

  const skala = najwiekszyModul(calosc.map((q) => q.razyEI));
  const ciezary = calosc.filter((q) => bezResztek(q.razyEI, skala) !== 0);

  const uklad: Uklad = {
    ...zPunktem, materialy: [], przekroje: [{ id: '1', rodzaj: 'sztywnosc', EI: 1 }], przypadki: [{ id: 'P', nazwa: 'W', dzialanie: 'G' }],
    wezly: wezly.map((w, i) => {
      const podpora = podporaFikcyjna(w, i === 0);

      return { id: zGwiazdka(w.id), x: w.xM, y: 0, z: 0, ...(podpora && { podpora }) };
    }),
    prety: prety.map((p, i): Pret => ({ id: String(i + 1), od: zGwiazdka(wezly[i]!.id), do: zGwiazdka(wezly[i + 1]!.id), przekroj: '1', ...(!wezly[i + 1]!.skrajny && wezly[i + 1]!.podparty && { koniecDo: { obrot: 'wolny' as const } }) })),
    obciazenia: ciezary.map((q, i): ObciazenieUkladu => {
      const nr = Math.min(Math.max(0, drogi.findLastIndex((x) => x <= q.xM + 1e-9)), prety.length - 1);

      return { id: `W${i + 1}`, przypadek: 'P', rodzaj: 'sila', prety: [String(nr + 1)], x: q.xM - drogi[nr]!, P: q.razyEI };
    }),
  };

  const fikcyjny = policzBezOstrzezen(wedlugPrzyczyn(uklad));

  if (!fikcyjny.ok) return null;

  const rachunek = odPrzyczyn(fikcyjny, ['sily']);
  const nrPunktu = wezly.findIndex((w) => w.id === wezel);
  const xM = drogi[nrPunktu]!;
  const przedPunktem = nrPunktu === 0 ? 0 : nrPunktu - 1;

  const naKoncu = (wielkosc: 'M' | 'V'): number => {
    const przedzialy = przedzialyPreta(fikcyjny, rachunek.stan, przedPunktem, wielkosc);
    const q = nrPunktu === 0 ? przedzialy[0]! : przedzialy.at(-1)!;

    return q.a.reduceRight((s, a) => s * (nrPunktu === 0 ? 0 : q.do - q.od) + a, 0);
  };

  const skalaReakcji = najwiekszyModul(rachunek.stan.reakcje);

  const reakcjeZLewej = wezly.slice(0, nrPunktu).flatMap((w, i): SilaZLewej[] => {
    const R = bezResztek(rachunek.stan.reakcje[6 * i + 1]!, skalaReakcji);

    return R === 0 ? [] : [{ wezel: w.id, xM: w.xM, razyEI: R }];
  });

  return { EI, uklad, rachunek, wezel, xM, ciezary, reakcjeZLewej, momentUtwierdzenia: bezResztek(-rachunek.stan.reakcje[5]!, skalaReakcji), poprzecznaRazyEI: naKoncu('V'), momentRazyEI: naKoncu('M') };
}
