import type { Punkt } from '@strzemie/edycja/uklad';
import { wychyleniePasa, type PunktPostaci, type WychyleniePasa } from '@strzemie/stal';
import type { BelkaStalowaUkladu } from '@strzemie/uklady';

export const POWIEKSZENIE_UGIECIA = 10;

const NAJWIEKSZY_OBROT = Math.PI / 3;

const NAJDALEJ_WYSOKOSCI = 1.2;

const STOI_NAJWYZEJ = 0.6;

export interface PrzekrojBelki {
  x: number;
  wDol: number;
  wBok: number;
  obrot: number;
  naprezenieDoFy: number;
}

export interface KsztaltBelki {
  L: number;
  h: number;
  b: number;
  przekroje: readonly PrzekrojBelki[];
  pas: WychyleniePasa | null;
}

const MM = 1000;

const PRZEKROJOW = 48;

const ugieciePrzyPrzegubach = (t: number): number => (16 / 5) * (t - 2 * t ** 3 + t ** 4);

const momentWzgledny = (t: number): number => 4 * t * (1 - t);

export function najdalejNaRysunku(postac: readonly PunktPostaci[], h: number): number {
  const najwiekszyObrot = Math.max(...postac.map(({ fi }) => Math.abs(fi) * MM));

  return Math.min(NAJDALEJ_WYSOKOSCI * h, NAJWIEKSZY_OBROT / najwiekszyObrot);
}

export function amplitudaNaRysunku(pas: WychyleniePasa, najdalej: number, wReku: boolean): number {
  const granica = STOI_NAJWYZEJ * najdalej;

  if (pas.rodzaj === 'ucieka') return wReku ? granica : najdalej;
  const wprost = (POWIEKSZENIE_UGIECIA * pas.wBokMm) / MM;

  return wprost / (1 + wprost / granica);
}

const gornyPas = ({ u, fi }: PunktPostaci, h: number): number => u + (fi * MM * h) / 2;

function doPatrzacego(postac: readonly PunktPostaci[], h: number): readonly PunktPostaci[] {
  const najwiekszy = postac.map((q) => gornyPas(q, h)).reduce((a, b) => (Math.abs(b) > Math.abs(a) + 1e-6 ? b : a), 0);

  return najwiekszy >= 0 ? postac : postac.map(({ x, u, fi }) => ({ x, u: -u, fi: -fi }));
}

export function ksztaltBelki({ belka, wynik }: Pick<BelkaStalowaUkladu, 'belka' | 'wynik'>, wReku = false): KsztaltBelki {
  const { rozpietoscM: L, przekroj } = belka;
  const [h, b] = [przekroj.h / MM, przekroj.b / MM];
  const { zwichrzenie } = wynik;
  const pas = zwichrzenie && wychyleniePasa(belka, zwichrzenie);
  const postac = zwichrzenie ? doPatrzacego(zwichrzenie.postac, h) : null;
  const amplituda = pas && postac ? amplitudaNaRysunku(pas, najdalejNaRysunku(postac, h), wReku) : 0;
  const ugiecie = (POWIEKSZENIE_UGIECIA * wynik.ugiecieMm) / MM;
  const wSrodku = (wynik.MEdKNm * 1e6) / przekroj.WelY / wynik.fy;
  const ile = postac ? postac.length - 1 : PRZEKROJOW;

  const przekroje = Array.from({ length: ile + 1 }, (_, i): PrzekrojBelki => {
    const t = i / ile;
    const q = postac?.[i];
    const obrot = q ? amplituda * q.fi * MM : 0;

    return { x: t * L, wDol: ugiecie * ugieciePrzyPrzegubach(t), wBok: q ? amplituda * gornyPas(q, h) - (h / 2) * Math.sin(obrot) : 0, obrot, naprezenieDoFy: wSrodku * momentWzgledny(t) };
  });

  return { L, h, b, przekroje, pas };
}

export const bezObciazenia = ({ przekroje }: Pick<KsztaltBelki, 'przekroje'>): PrzekrojBelki[] => przekroje.map(({ x }) => ({ x, wDol: 0, wBok: 0, obrot: 0, naprezenieDoFy: 0 }));

export const wPrzekroju = ({ x, wDol, wBok, obrot }: PrzekrojBelki, wBokOdOsi: number, nadOsia: number): Punkt => ({
  x, y: nadOsia * Math.cos(obrot) - wBokOdOsi * Math.sin(obrot) - wDol, z: wBok + wBokOdOsi * Math.cos(obrot) + nadOsia * Math.sin(obrot),
});

export const wierzchPasa = ({ h, b }: Pick<KsztaltBelki, 'h' | 'b'>, { wDol, obrot }: PrzekrojBelki): number => (h / 2) * Math.cos(obrot) + (b / 2) * Math.abs(Math.sin(obrot)) - wDol;

export function przekrojW({ przekroje, L }: Pick<KsztaltBelki, 'przekroje' | 'L'>, x: number): PrzekrojBelki {
  const miejsce = Math.min(Math.max(x / L, 0), 1) * (przekroje.length - 1);
  const [i, t] = [Math.min(Math.floor(miejsce), przekroje.length - 2), miejsce - Math.min(Math.floor(miejsce), przekroje.length - 2)];
  const [a, b] = [przekroje[i]!, przekroje[i + 1]!];
  const w = (k: keyof PrzekrojBelki) => a[k] + (b[k] - a[k]) * t;

  return { x: w('x'), wDol: w('wDol'), wBok: w('wBok'), obrot: w('obrot'), naprezenieDoFy: w('naprezenieDoFy') };
}
