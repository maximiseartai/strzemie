import { element } from '../krotki.ts';
import type { Model } from '../model.ts';
import { zamocowana } from '../podpory.ts';
import type { Podpora } from '../schemat.ts';
import type { Strona } from '../sgn/wspolne.ts';
import type { Przeslo } from '../statyka/uklad.ts';
import type { Krok, Obwiednia } from '../wyniki.ts';
import { krotkieCzesciModelu, wszystkieCzesciModelu, type CzescBelkiMiedzyPodporami } from './czesci.ts';
import { krokRamienia } from './kroki.ts';
import { ramieTarczy, type Uklad } from './ramie.ts';

export interface KoniecTarczy {
  readonly podpora: Podpora;
  readonly znak: 1 | -1;
  readonly stacja: number;
  readonly uklad: Uklad;
  readonly L: number;
  readonly ciagly: boolean;
}

export interface Tarcza {
  readonly czesc: CzescBelkiMiedzyPodporami;
  readonly uklad: Uklad;
  readonly konce: readonly KoniecTarczy[];
  readonly nazwa: string;
}

type Sasiedzi = readonly [Przeslo | undefined, Przeslo | undefined];

const ukladPrzesla = (ciaglych: number): Uklad => (ciaglych === 0 ? 'jedno' : ciaglych === 1 ? 'skrajne' : 'srodkowe');

function nazwij({ przeslo: { rodzaj, prowadzony } }: CzescBelkiMiedzyPodporami, konce: readonly KoniecTarczy[]): string {
  const podpory = konce.map(({ podpora }) => podpora.id);

  if (prowadzony) return `Przęsło od podpory ${podpory.join('')} do łyżwy`;

  return rodzaj === 'przeslo' ? `Przęsło ${podpory.join('–')}` : `Wspornik za podporą ${podpory.join('')}`;
}

function opisz({ projekt: { belka } }: Model, wszystkie: readonly CzescBelkiMiedzyPodporami[], czesc: CzescBelkiMiedzyPodporami): Tarcza {
  const { przeslo, nr } = czesc;
  const sasiedzi: Sasiedzi = [wszystkie.find((c) => c.nr === nr - 1)?.przeslo, wszystkie.find((c) => c.nr === nr + 1)?.przeslo];
  const wspornik = przeslo.rodzaj !== 'przeslo' && !przeslo.prowadzony;
  const ostatnie = Math.max(...wszystkie.map((c) => c.nr));

  const opisane = ([1, -1] as const).flatMap((znak, k) => {
    const wezel = przeslo.konce[k];
    const podpora = wezel?.podpora === null || wezel === undefined ? undefined : belka.podpory[wezel.podpora];

    if (!wezel || !podpora) return [];
    const obok = sasiedzi[k];
    const ciagly = !wezel.bezMomentu && (zamocowana(podpora) || obok !== undefined);
    const dlugosci = [czesc.naPrzeslo, ...(obok ? [1000 * obok.dlugosc * (obok.rodzaj === 'przeslo' ? 1 : 2)] : [])];
    const pierwszaPosrednia = obok !== undefined && (nr + (k === 0 ? -1 : 1) === 0 || nr + (k === 0 ? -1 : 1) === ostatnie || nr === 0 || nr === ostatnie);

    return [{
      koniec: { ciagly, podpora, znak, stacja: k === 0 ? przeslo.od : przeslo.do, uklad: wspornik ? 'wspornik' : pierwszaPosrednia ? 'skrajne' : 'srodkowe', L: wspornik ? czesc.L : dlugosci.reduce((a, b) => a + b, 0) / dlugosci.length } satisfies KoniecTarczy,
    }];
  });

  const ciaglych = opisane.filter((o) => o.koniec.ciagly).length;
  const konce = opisane.map((o) => o.koniec);

  return { czesc, konce, nazwa: nazwij(czesc, konce), uklad: wspornik ? 'wspornik' : ukladPrzesla(przeslo.prowadzony ? 2 * ciaglych : ciaglych) };
}

export function tarczeBelki(model: Model): Tarcza[] {
  const krotkie = krotkieCzesciModelu(model);

  if (krotkie.length === 0) return [];
  const wszystkie = wszystkieCzesciModelu(model);

  return krotkie.map((czesc) => opisz(model, wszystkie, czesc));
}

type Momenty = Pick<Obwiednia, 'Mmin' | 'Mmax'>;

type SilyTarczy = Pick<Obwiednia, 'Mmin' | 'Mmax' | 'Vmin' | 'Vmax'>;

const wZakresie = ({ czesc: { przeslo } }: Tarcza, i: number): boolean => i >= przeslo.od && i <= przeslo.do;

const stacje = ({ czesc: { przeslo } }: Tarcza): number[] => Array.from({ length: przeslo.do - przeslo.od + 1 }, (_, k) => przeslo.od + k);

const najblizszyKoniec = ({ konce }: Tarcza, i: number): KoniecTarczy | undefined => konce.filter((k) => k.ciagly).toSorted((a, b) => Math.abs(a.stacja - i) - Math.abs(b.stacja - i))[0];

export interface MiejsceTarczy {
  readonly L: number;
  readonly uklad: Uklad;
}

export function miejsceRamienia(tarcza: Tarcza, i: number, strona: Strona): MiejsceTarczy {
  const { czesc, uklad } = tarcza;
  const koniec = najblizszyKoniec(tarcza, i);

  if (uklad === 'wspornik') return { L: czesc.L, uklad };

  return strona === 'dol' || uklad === 'jedno' || !koniec ? { L: czesc.naPrzeslo, uklad } : { L: koniec.L, uklad: koniec.uklad };
}

const silaPrzyKoncu = ({ Vmin, Vmax }: Pick<Obwiednia, 'Vmin' | 'Vmax'>, { stacja }: KoniecTarczy): number => Math.max(Math.abs(element(Vmin, stacja)), Math.abs(element(Vmax, stacja)));

export function odKoncaDoWypadkowej(tarcza: Tarcza, sily: SilyTarczy, koniec: KoniecTarczy): number {
  const { L, naPrzeslo } = tarcza.czesc;
  const V = silaPrzyKoncu(sily, koniec);
  const [najblizej, najdalej] = tarcza.uklad === 'wspornik' ? [L / 2, L] : [naPrzeslo / 4, L];

  if (V <= 1e-9) return najblizej;
  const wPrzesle = tarcza.uklad === 'wspornik' ? 0 : najwiekszyWCzesci(tarcza, (i) => element(sily.Mmax, i));
  const nadPodpora = Math.max(0, -element(sily.Mmin, koniec.stacja));

  return Math.min(Math.max((1000 * (wPrzesle + nadPodpora)) / V, najblizej), najdalej);
}

export const najwiekszyWCzesci = (tarcza: Tarcza, wartosc: (i: number) => number): number => stacje(tarcza).reduce((naj, i) => Math.max(naj, wartosc(i)), 0);

const POZA_MIEJSCEM = 1 - 1e-9;

export class PracaTarcz {
  readonly tarcze: readonly Tarcza[];

  readonly #model: Model;

  private constructor(model: Model, tarcze: readonly Tarcza[]) {
    this.#model = model;
    this.tarcze = tarcze;
  }

  static belki(model: Model): PracaTarcz | null {
    const tarcze = tarczeBelki(model);

    return tarcze.length > 0 ? new PracaTarcz(model, tarcze) : null;
  }

  wStacji(i: number): Tarcza | undefined {
    return this.tarcze.find((t) => wZakresie(t, i));
  }

  ramie(i: number, strona: Strona): number {
    const tarcza = this.wStacji(i);

    return tarcza ? ramieTarczy({ h: this.#model.geometria.h, ...miejsceRamienia(tarcza, i, strona) }) : Infinity;
  }

  krokRamienia(i: number, strona: Strona): Krok | undefined {
    const tarcza = this.wStacji(i);

    return tarcza && krokRamienia(this.#model, miejsceRamienia(tarcza, i, strona));
  }

  silaSciagu(sily: Momenty, i: number): number | null {
    const tarcza = this.wStacji(i);

    return tarcza ? (1000 * najwiekszyWCzesci(tarcza, (j) => element(sily.Mmax, j))) / this.ramie(i, 'dol') : null;
  }

  sciagi(sily: SilyTarczy, przesuniete: Momenty): Momenty {
    const { x } = this.#model;
    const wynik = { Mmin: przesuniete.Mmin.slice(), Mmax: przesuniete.Mmax.slice() };

    for (const tarcza of this.tarcze) {
      const dolem = najwiekszyWCzesci(tarcza, (i) => element(sily.Mmax, i));

      const nadPodporami = tarcza.konce.map((koniec) => ({
        os: element(x, koniec.stacja), sila: element(sily.Mmin, koniec.stacja) / this.ramie(koniec.stacja, 'gora'), zasieg: tarcza.uklad === 'wspornik' ? Infinity : odKoncaDoWypadkowej(tarcza, sily, koniec) / 1000,
      }));

      for (const i of stacje(tarcza)) {
        const zPodpor = nadPodporami.map(({ os, sila, zasieg }) => (Math.abs(element(x, i) - os) <= zasieg + 1e-9 ? sila * this.ramie(i, 'gora') * POZA_MIEJSCEM : 0));
        wynik.Mmax[i] = Math.max(element(sily.Mmax, i), dolem * POZA_MIEJSCEM);
        wynik.Mmin[i] = Math.min(element(sily.Mmin, i), ...zPodpor);
      }
    }

    return wynik;
  }
}
