import type { DaneStopy, Grunt } from './dane.ts';
import { GRUNTY, type ProfilGruntu, type RodzajGruntu, type WarstwaGruntu } from './profil.ts';

export const CIEZAR_WODY = 9.81;

export type WarstwaPodloza = Omit<WarstwaGruntu, 'rodzaj' | 'ciezarPodWoda'> & {
  readonly rodzaj: RodzajGruntu | null;
  readonly nazwa: string;
  readonly spoista: boolean;
  readonly ciezarPodWoda: number;
};

export interface OdcinekPodloza {
  readonly od: number;
  readonly ciezar: number;
  readonly calkowite: number;
  readonly woda: number;
  readonly przyrostWody: number;
}

export interface Podloze {
  readonly warstwy: readonly WarstwaPodloza[];
  readonly odcinki: readonly OdcinekPodloza[];
}

type OdcinekWody = Pick<OdcinekPodloza, 'od' | 'woda' | 'przyrostWody'> & { readonly mokry: boolean };

const suchy = (od: number): OdcinekWody => ({ od, woda: 0, przyrostWody: 0, mokry: false });

type Parametry = Extract<Grunt, { rodzaj: 'parametry' }>;

const NA_GRANICY = 1e-9;

const warstwa = (nazwa: string, strop: number, dane: Pick<WarstwaGruntu, 'ciezar' | 'fi' | 'c' | 'cu'>): WarstwaPodloza => ({
  ...dane, rodzaj: null, nazwa, strop, spoista: dane.c > 0 || dane.cu !== undefined, ciezarPodWoda: Math.max(0, dane.ciezar - CIEZAR_WODY),
});

function zParametrow(grunt: Parametry, glebokosc: number): WarstwaPodloza[] {
  const { ciezar, ciezarPod = ciezar, fi, c, cu, slabsza } = grunt;
  const nosna = { fi, c, cu };
  const obok = warstwa('Grunt obok stopy', 0, { ...nosna, ciezar });
  const podStopa = warstwa('Grunt pod stopą', glebokosc, { ...nosna, ciezar: ciezarPod });

  if (slabsza === undefined) return [obok, podStopa];

  const glebiej = warstwa('Słabsza warstwa', slabsza.strop, slabsza);

  return slabsza.strop > glebokosc + NA_GRANICY ? [obok, podStopa, glebiej] : [obok, glebiej];
}

const zProfilu = ({ warstwy }: ProfilGruntu): WarstwaPodloza[] => warstwy.map((podana) => ({
  ...podana, nazwa: GRUNTY[podana.rodzaj].nazwa, spoista: GRUNTY[podana.rodzaj].spoisty, ciezarPodWoda: podana.ciezarPodWoda ?? Math.max(0, podana.ciezar - CIEZAR_WODY),
}));

function wodaPodCisnieniem(od: number, dokad: number, swobodna: number, ustabilizowana: number): OdcinekWody[] {
  const uGory = CIEZAR_WODY * Math.max(0, od - swobodna);
  const uDolu = CIEZAR_WODY * Math.max(0, dokad - ustabilizowana);
  const poczatek = uGory > 0 ? od : Math.min(dokad, Math.max(od, Math.min(swobodna, ustabilizowana)));
  const sucho = poczatek > od + NA_GRANICY ? [suchy(od)] : [];

  return poczatek < dokad - NA_GRANICY ? [...sucho, { od: poczatek, woda: uGory, przyrostWody: (uDolu - uGory) / (dokad - poczatek), mokry: true }] : sucho;
}

function wodaSwobodna(od: number, dokad: number, swobodna: number): OdcinekWody[] {
  if (swobodna >= dokad - NA_GRANICY) return [suchy(od)];

  const mokro = { od: Math.max(od, swobodna), woda: CIEZAR_WODY * Math.max(0, od - swobodna), przyrostWody: CIEZAR_WODY, mokry: true };

  return swobodna > od + NA_GRANICY ? [suchy(od), mokro] : [mokro];
}

export function zlozPodloze(warstwy: readonly WarstwaPodloza[], woda = Infinity): Podloze {
  const odcinki: OdcinekPodloza[] = [];
  let swobodna = woda;
  let calkowite = 0;

  for (const [nr, { strop, ciezar, ciezarPodWoda }] of warstwy.entries()) {
    const nizsza = warstwy[nr + 1];
    const dokad = nizsza?.strop ?? Infinity;
    const napieta = nizsza?.wodaUstabilizowana;
    const wWarstwie = napieta === undefined ? wodaSwobodna(strop, dokad, swobodna) : wodaPodCisnieniem(strop, dokad, swobodna, napieta);

    for (const [i, { mokry, ...odcinek }] of wWarstwie.entries()) {
      const waga = mokry ? ciezarPodWoda + CIEZAR_WODY : ciezar;

      odcinki.push({ ...odcinek, ciezar: waga, calkowite });
      calkowite += waga * ((wWarstwie[i + 1]?.od ?? dokad) - odcinek.od);
    }

    swobodna = napieta ?? swobodna;
  }

  return { warstwy, odcinki };
}

const zapamietane = new WeakMap<Grunt, { readonly glebokosc: number; readonly podloze: Podloze }>();

export function podlozeStopy({ grunt, stopa: { glebokosc } }: { readonly grunt: Grunt; readonly stopa: Pick<DaneStopy['stopa'], 'glebokosc'> }): Podloze | null {
  if (grunt.rodzaj === 'opor') return null;

  const poprzednie = zapamietane.get(grunt);

  if (poprzednie?.glebokosc === glebokosc) return poprzednie.podloze;

  const podloze = zlozPodloze(grunt.rodzaj === 'parametry' ? zParametrow(grunt, glebokosc) : zProfilu(grunt), grunt.woda);

  zapamietane.set(grunt, { glebokosc, podloze });

  return podloze;
}

const wOdcinku = ({ odcinki }: Podloze, z: number): OdcinekPodloza => odcinki.findLast(({ od }) => od <= z + NA_GRANICY) ?? odcinki[0]!;

export function naprezenieCalkowite(podloze: Podloze, z: number): number {
  const { od, calkowite, ciezar } = wOdcinku(podloze, z);

  return calkowite + ciezar * (z - od);
}

export function cisnienieWody(podloze: Podloze, z: number): number {
  const { od, woda, przyrostWody } = wOdcinku(podloze, z);

  return woda + przyrostWody * (z - od);
}

export const naprezenieEfektywne = (podloze: Podloze, z: number): number => naprezenieCalkowite(podloze, z) - cisnienieWody(podloze, z);

export const numerWarstwyPod = ({ warstwy }: { readonly warstwy: readonly Pick<WarstwaPodloza, 'strop'>[] }, z: number): number => Math.max(0, warstwy.findLastIndex(({ strop }) => strop <= z + NA_GRANICY));

export function czesciNadkladu({ odcinki }: Podloze, z: number): { readonly ciezar: number; readonly h: number }[] {
  return odcinki.flatMap(({ od, ciezar }, i) => {
    const h = Math.min(z, odcinki[i + 1]?.od ?? Infinity) - od;

    return h > NA_GRANICY ? [{ ciezar, h }] : [];
  });
}
