import { stosunek } from '@strzemie/silnik/wspolne';
import type { PrzekrojStalowy } from './przekroj-stalowy.ts';
import { nosnoscPodSila, type DociskanySrodnik, type NosnoscPodSila } from './sila-skupiona.ts';
import { KN, przedzialW, silaW, silySkupione, MM, type ZestawSilPreta } from './sily-preta.ts';

export type Oparcie = { szerokoscMm: number } | 'zebra';

export const OPARCIE_BEZ_DANYCH = { szerokoscMm: 100 } as const satisfies Oparcie;

export interface DociskPreta {
  zestaw: number;
  xM: number;
  silaN: number;
  nadPodpora: boolean;
  srodnik: DociskanySrodnik;
  srodnikow: number;
  nosnosc: NosnoscPodSila;
  FRdN: number;
  eta1: number;
  eta2: number;
  wytezenie: number;
}

const RAZEM_Z_MOMENTEM = 1.4;

const CZESC_MOMENTU = 0.8;

const NAPRAWDE_N = 1;

type Sciskany = Pick<DociskanySrodnik, 'hw' | 'tw' | 'bf' | 'tf'> & { srodnikow: number };

function sciskanySrodnik(p: PrzekrojStalowy): Sciskany | null {
  switch (p.rodzaj) {
    case 'dwuteownik':
    case 'ceownik': return { hw: p.h - 2 * p.tf, tw: p.tw, bf: p.b, tf: p.tf, srodnikow: 1 };
    case 'ruraProstokatna': return { hw: p.h - 2 * p.t, tw: p.t, bf: p.b / 2, tf: p.t, srodnikow: 2 };
    case 'ruraOkragla':
    case 'katownik':
    case 'pelny':
    case 'podany': return null;
    default: return p satisfies never;
  }
}

interface Sila {
  xM: number;
  silaN: number;
  szerokoscMm: number;
  nadPodpora: boolean;
  miejsce: DociskanySrodnik['miejsce'];
}

export function dociskiZestawu(p: PrzekrojStalowy, fy: number, { zestaw, nr, oparcie }: { zestaw: ZestawSilPreta; nr: number; oparcie: Oparcie }): DociskPreta[] {
  const s = sciskanySrodnik(p);

  if (!s || oparcie === 'zebra') return [];
  const { srodnikow, ...wymiary } = s;

  const sily: Sila[] = [
    ...silySkupione(zestaw).map(({ x, P }): Sila => ({ xM: x / MM, silaN: Math.abs(P), szerokoscMm: oparcie.szerokoscMm, nadPodpora: false, miejsce: 'przeslo' })),
    ...(zestaw.podpory ?? []).map(({ xM, reakcjaKN, szerokoscMm, naKoncu }): Sila => ({ xM, silaN: Math.abs(reakcjaKN) * KN, szerokoscMm: szerokoscMm ?? oparcie.szerokoscMm, nadPodpora: true, miejsce: naKoncu ? { odKonca: 0 } : 'przeslo' })),
  ];

  return sily.flatMap(({ xM, silaN, szerokoscMm, nadPodpora, miejsce }) => {
    if (silaN <= NAPRAWDE_N) return [];
    const srodnik = { ...wymiary, fy, docisk: Math.min(szerokoscMm, wymiary.hw), miejsce };
    const nosnosc = nosnoscPodSila(srodnik);
    const FRdN = srodnikow * nosnosc.FRdN;
    const [eta1, eta2] = [stosunek(Math.abs(silaW(przedzialW(zestaw, xM * MM), 'My', xM * MM)), p.WelY * fy), stosunek(silaN, FRdN)];

    return [{ zestaw: nr, xM, silaN, nadPodpora, srodnik, srodnikow, nosnosc, FRdN, eta1, eta2, wytezenie: Math.max(eta2, (eta2 + CZESC_MOMENTU * eta1) / RAZEM_Z_MOMENTEM) }];
  });
}
