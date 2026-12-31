import { osiePodpory, wiersz, type ObciazenieUkladu, type PodporaWezla, type PrzypadekUkladu, type Ruch, type Uklad, type Wektor, type Wezel } from '@strzemie/uklady';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import { nowyId, uporzadkuj, wezel } from './uklad.ts';

export type Osiadanie = Extract<ObciazenieUkladu, { rodzaj: 'osiadanie' }>;

export interface Dodane {
  u: Uklad;
  id: string;
}

interface OpisRuchu {
  os: 0 | 1 | 2;
  nazwa: string;
  przyObroconej?: string;
  znak: 1 | -1;
  jednostka: 'mm' | 'mrad';
  naStart: number;
  slowem: readonly [dodatni: string, ujemny: string];
}

export const RUCHY_PODPORY: Record<Ruch, OpisRuchu> = {
  y: { os: 1, nazwa: 'W dół', przyObroconej: 'W głąb podłoża', znak: -1, jednostka: 'mm', naStart: 10, slowem: ['w dół', 'w górę'] },
  x: { os: 0, nazwa: 'W prawo', przyObroconej: 'Wzdłuż podłoża', znak: 1, jednostka: 'mm', naStart: 10, slowem: ['w prawo', 'w lewo'] },
  wokolZ: { os: 2, nazwa: 'Obrót z zegarem', znak: -1, jednostka: 'mrad', naStart: 2, slowem: ['z zegarem', 'przeciw zegarowi'] },
  z: { os: 2, nazwa: 'W głąb', znak: -1, jednostka: 'mm', naStart: 10, slowem: ['w głąb', 'ku sobie'] },
  wokolX: { os: 0, nazwa: 'Obrót wokół osi X', znak: 1, jednostka: 'mrad', naStart: 2, slowem: ['wokół osi X', 'wokół osi X'] },
  wokolY: { os: 1, nazwa: 'Obrót wokół osi Y', znak: 1, jednostka: 'mrad', naStart: 2, slowem: ['wokół osi Y', 'wokół osi Y'] },
};

const KOLEJNO = Object.keys(RUCHY_PODPORY) as Ruch[];

export const NAZWA_SCHEMATU_OSIADAN = 'Osiadanie podpór';

export const trzymaneRuchy = (u: Pick<Uklad, 'ruchy'>, podpora: PodporaWezla | undefined): Ruch[] =>
  podpora ? KOLEJNO.filter((r) => podpora.wiezy[r] !== 'wolny' && (u.ruchy === undefined || u.ruchy.includes(r))) : [];

export const jestSchematemOsiadan = (u: Pick<Uklad, 'obciazenia'>, p: PrzypadekUkladu): boolean => {
  const swoje = u.obciazenia.filter((o) => o.przypadek === p.id);

  return p.dzialanie === 'G' && !p.ciezarWlasny && swoje.length > 0 && swoje.every((o) => o.rodzaj === 'osiadanie');
};

function naOsiadania(u: Uklad, schemat: string | undefined): Dodane {
  const osiadan = u.przypadki.filter((p) => jestSchematemOsiadan(u, p));
  const jest = osiadan.find((p) => p.id === schemat) ?? osiadan[0];

  if (jest) return { u, id: jest.id };
  const id = nowyId(u.przypadki, 'osiadanie-');

  return { u: { ...u, przypadki: [...u.przypadki, { id, nazwa: NAZWA_SCHEMATU_OSIADAN, dzialanie: 'G' }] }, id };
}

export function dodajOsiadanie(u0: Uklad, idWezla: string, schemat?: string): Dodane {
  const [pierwszy = 'y'] = trzymaneRuchy(u0, wezel(u0, idWezla).podpora);
  const { u, id: przypadek } = naOsiadania(u0, schemat);
  const gotowe = u.obciazenia.find((o) => o.rodzaj === 'osiadanie' && o.przypadek === przypadek && o.wezel === idWezla);

  if (gotowe) return { u, id: gotowe.id };
  const { znak, naStart } = RUCHY_PODPORY[pierwszy];
  const id = nowyId(u.obciazenia, 'os');
  const nowe: Osiadanie = { id, przypadek, rodzaj: 'osiadanie', wezel: idWezla, ruch: { [pierwszy]: znak * naStart } };

  return { u: uporzadkuj({ ...u, obciazenia: [...u.obciazenia, nowe] }), id };
}

export interface RuchNaRysunku {
  ruch: Ruch;
  tekst: string;
  slowem: string;
  kierunek: Wektor;
}

const jestObrot = (r: Ruch): boolean => RUCHY_PODPORY[r].jednostka === 'mrad';

const NAJMNIEJSZY = 1e-9;

export function ruchyOsiadania(o: Osiadanie, w: Pick<Wezel, 'podpora'>): RuchNaRysunku[] {
  const osie = w.podpora ? osiePodpory(w.podpora) : null;

  return KOLEJNO.flatMap((r): RuchNaRysunku[] => {
    const v = o.ruch[r] ?? 0;

    if (Math.abs(v) < NAJMNIEJSZY) return [];
    const { os: nr, znak, jednostka, slowem } = RUCHY_PODPORY[r];
    const os: Wektor = osie ? wiersz(osie, nr) : [Number(nr === 0), Number(nr === 1), Number(nr === 2)];
    const z = Math.sign(v);
    const tekst = `${zapisKrotko(Math.abs(v))}\u202f${jednostka}`;

    return [{ ruch: r, tekst, slowem: `${tekst} ${slowem[z * znak > 0 ? 0 : 1]}`, kierunek: [z * os[0], z * os[1], z * os[2]] }];
  });
}

export const strzalkaOsiadania = ({ ruch }: RuchNaRysunku): 'prosta' | 'luk' | null => (!jestObrot(ruch) ? 'prosta' : ruch === 'wokolZ' ? 'luk' : null);
