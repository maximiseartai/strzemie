import { coZmienia, liczbyW, poruszone, taSama } from '../co-zmienia.ts';
import { droga, Liczba, Wybor, type ZrodloLiczby } from '../liczba.ts';
import type { Model } from '../model.ts';
import type { Projekt } from '../schemat.ts';
import { opiszStanGraniczny, type MaterialyGraniczne } from '../przekroj/ukosnie.ts';
import { jestZPrawej, kotwica, przebuduj, stacjaW } from './miejsce.ts';
import { przekrojUkosny, stanPrzyWytezeniu, wypadkowy, wytezenieW, type PrzekrojBelki, type Skutek, type ZakresSily } from './ukosnie.ts';
import { sekcjaW } from './wzdluz.ts';
import { zakotwieniaGrup } from './zakotwienie.ts';
import { udzialZakotwienia } from './zginanie.ts';
import { zBetonu } from './zrodla.ts';

export interface PrzekrojPodObciazeniem {
  readonly model: Model;
  readonly miejsce: (model: Model) => PrzekrojBelki;
  readonly materialy: MaterialyGraniczne;
  readonly skutek: Skutek;
  readonly zakresSily: ZakresSily | null;
}

export interface KrokiWejsciowe {
  readonly fcd: Liczba;
  readonly fyd: Liczba;
  readonly M: Liczba;
  readonly Mbok: Liczba | null;
  readonly N: Liczba | null;
  readonly najwiekszeSciskanie: Liczba | null;
}

const OPISY = {
  x: ['Oś obojętna z równowagi sił', 'mm'],
  d1: ['Skrajny pręt od ściskanej krawędzi', 'mm'],
  epsBetonu: ['Odkształcenie ściskanej krawędzi', '‰'],
  epsStali: ['Odkształcenie najdalszego pręta', '‰'],
  Fs: ['Siła w rozciąganych prętach', 'kN'],
  Fc: ['Siła w ściskanej części przekroju', 'kN'],
  As: ['Pole rozciąganych prętów', 'mm²'],
  sigma: ['Naprężenie w rozciąganych prętach', 'MPa'],
  rozciaganieY: ['Środek rozciągania w pionie', 'mm'],
  rozciaganieZ: ['Środek rozciągania w bok', 'mm'],
  sciskanieY: ['Środek ściskania w pionie', 'mm'],
  sciskanieZ: ['Środek ściskania w bok', 'mm'],
  N: ['Siła podłużna w chwili wyczerpania', 'kN'],
  M: ['Moment w pionie w chwili wyczerpania', 'kNm'],
  Mbok: ['Moment w bok w chwili wyczerpania', 'kNm'],
  MRd: ['Nośność odczytana z krzywej', 'kNm'],
} as const;

export type WielkoscStanu = keyof typeof OPISY;

const ZERO = 1e-9;

const WIDAC_ROZNICE = 0.005;

const DLACZEGO_ZERO: Partial<Record<WielkoscStanu, string>> = {
  Mbok: 'Obciążenia nie zginają belki w bok',
  MRd: 'Po rozciąganej stronie nie ma prętów, więc nośności też nie ma',
  rozciaganieZ: 'Rozciągane pręty leżą równo po obu stronach osi',
  sciskanieZ: 'Ściskana część przekroju leży równo po obu stronach osi',
};

type Stan = Readonly<Record<WielkoscStanu, number>>;

const KLUCZE: readonly WielkoscStanu[] = Object.keys(OPISY).filter((k): k is WielkoscStanu => k in OPISY);

export function przekrojWStacji(model: Model, stacja: number): PrzekrojPodObciazeniem['miejsce'] {
  const x = model.x[stacja];

  if (x === undefined) throw new Error(`Belka nie ma stacji ${stacja}.`);
  const [gdzie, zPrawej] = [kotwica(model, x), jestZPrawej(model, stacja)];

  return (m) => {
    const miejsce = gdzie.wModelu(m);

    return { x: miejsce, sekcja: sekcjaW(m, stacjaW(m, miejsce, zPrawej)) };
  };
}

const jest = (wartosc: number | undefined): number => wartosc ?? Number.NaN;

function stanPrzekroju({ model, miejsce, materialy, skutek, zakresSily }: PrzekrojPodObciazeniem): Stan {
  const przekroj = miejsce(model);
  const wytezenie = wytezenieW(model, przekroj, materialy, skutek, zakresSily);
  const stan = stanPrzyWytezeniu(model, przekroj.sekcja, materialy, skutek, wytezenie);
  const opis = stan && opiszStanGraniczny(przekrojUkosny(model, przekroj.sekcja), materialy, stan);

  return {
    x: jest(opis?.x), d1: jest(opis?.d1), epsBetonu: jest(opis?.epsBetonu) * -1e3, epsStali: jest(opis?.epsStali) * 1e3,
    Fs: jest(opis?.Fs) / 1e3, Fc: jest(opis?.Fc) / 1e3, As: jest(opis?.AsRozciagane_mm2), sigma: jest(opis?.Fs) / jest(opis?.AsRozciagane_mm2),
    rozciaganieY: jest(opis?.rozciaganie.y), rozciaganieZ: jest(opis?.rozciaganie.z), sciskanieY: jest(opis?.sciskanie.y), sciskanieZ: jest(opis?.sciskanie.z),
    N: jest(stan?.N) / 1e3, M: jest(stan?.M) / 1e6, Mbok: jest(stan?.Mbok) / 1e6, MRd: wypadkowy(skutek) / wytezenie,
  };
}

const tylkoCzesciowo = ({ model, miejsce }: PrzekrojPodObciazeniem): boolean => {
  const [lbd, { x }] = [zakotwieniaGrup(model), miejsce(model)];

  return model.kawalki.some((kawalki, g) => {
    const dlugosc = lbd[g];
    const udzial = dlugosc === undefined ? 1 : udzialZakotwienia(kawalki, dlugosc, x);

    return udzial > 0 && udzial < 1;
  });
};

function daneNosnosci(r: PrzekrojPodObciazeniem): readonly Liczba[] {
  const { przekroj, zbrojenie, belka, parametry } = Liczba.dane(r.model.projekt);

  return [...liczbyW(przekroj), ...liczbyW(zbrojenie), ...(tylkoCzesciowo(r) ? [...liczbyW(belka), ...liczbyW(parametry)] : [])];
}

const mocniejSciskana = (zakres: ZakresSily | null, razy: number): ZakresSily | null => zakres && { ...zakres, min: zakres.min * razy };

function wejscia({ materialy, skutek, model, zakresSily }: PrzekrojPodObciazeniem, kroki: KrokiWejsciowe): readonly (readonly [ZrodloLiczby, (razy: number) => Partial<PrzekrojPodObciazeniem>])[] {
  const zMaterialow = (zmien: (razy: number) => Partial<MaterialyGraniczne>) => (razy: number) => ({ materialy: { ...materialy, ...zmien(razy) } });
  const zObciazen = (zmien: (razy: number) => Partial<Skutek>) => (razy: number) => ({ skutek: { ...skutek, ...zmien(razy) } });

  return [
    [kroki.fcd, zMaterialow((razy) => ({ fcd: materialy.fcd * razy }))], [kroki.fyd, zMaterialow((razy) => ({ fyd: materialy.fyd * razy }))],
    [zBetonu(model, 'Graniczne odkształcenie betonu', (b) => b.epsCu2 * 1e3, '‰'), zMaterialow((razy) => ({ epsCu2: materialy.epsCu2 * razy }))],
    [zBetonu(model, 'Odkształcenie betonu, od którego naprężenie nie rośnie', (b) => b.epsC2 * 1e3, '‰'), zMaterialow((razy) => ({ epsC2: materialy.epsC2 * razy }))],
    [zBetonu(model, 'Wykładnik paraboli betonu', (b) => b.n, ''), zMaterialow((razy) => ({ n: materialy.n * razy }))],
    ...(kroki.N ? [[kroki.N, (razy: number) => ({ skutek: { ...skutek, N: skutek.N * razy }, zakresSily: kroki.najwiekszeSciskanie ? zakresSily : mocniejSciskana(zakresSily, razy) })] as const] : []),
    ...(kroki.najwiekszeSciskanie ? [[kroki.najwiekszeSciskanie, (razy: number) => ({ zakresSily: mocniejSciskana(zakresSily, razy) })] as const] : []),
    [kroki.M, zObciazen((razy) => ({ M: skutek.M * razy }))],
    ...(kroki.Mbok ? [[kroki.Mbok, zObciazen((razy) => ({ Mbok: skutek.Mbok * razy }))] as const] : []),
  ];
}

export class LiczbyStanu {
  readonly #przekroj: PrzekrojPodObciazeniem;
  readonly #kroki: KrokiWejsciowe;
  readonly #stan: Stan;
  #zrodla: ReadonlyMap<WielkoscStanu, readonly ZrodloLiczby[]> | null = null;

  constructor(przekroj: PrzekrojPodObciazeniem, kroki: KrokiWejsciowe) {
    this.#przekroj = przekroj;
    this.#kroki = kroki;
    this.#stan = stanPrzekroju(przekroj);
  }

  liczba(wielkosc: WielkoscStanu, wartosc = this.#stan[wielkosc]): Liczba {
    const [nazwa, jednostka] = OPISY[wielkosc];
    const powod = Math.abs(wartosc) < ZERO ? DLACZEGO_ZERO[wielkosc] : undefined;

    if (powod) return Liczba.przyjeta(powod, 0, jednostka);

    return Liczba.zRachunku(nazwa, wartosc, jednostka, () => (this.#zrodla ??= this.#znajdz()).get(wielkosc) ?? []);
  }

  jestZObwiedni(nosnosc_kNm: number): boolean { return Math.abs(this.#stan.MRd / nosnosc_kNm - 1) > WIDAC_ROZNICE; }

  nosnosc(nosnosc_kNm: number, wProjekcie: (projekt: Projekt) => number): Liczba {
    const zPunktu = this.liczba('MRd', nosnosc_kNm);

    if (nosnosc_kNm === 0 || taSama(this.#stan.MRd, nosnosc_kNm)) return zPunktu;
    const { projekt } = this.#przekroj.model;

    return Liczba.zRachunku('Nośność przy najgorszych momentach z całego odcinka', nosnosc_kNm, 'kNm', () => {
      const juzSwieca = new Set(droga(zPunktu).dane.map((d) => d.sciezka.join('.')));
      const pozostale = liczbyW(Liczba.dane(projekt)).filter(({ pochodzenie }) => pochodzenie.rodzaj === 'dane' && !juzSwieca.has(pochodzenie.sciezka.join('.')));

      return [this.liczba('MRd'), ...coZmienia(projekt, pozostale, (p) => [wProjekcie(p)]).flat()];
    });
  }

  #znajdz(): ReadonlyMap<WielkoscStanu, readonly ZrodloLiczby[]> {
    const { projekt } = this.#przekroj.model;
    const przed = this.#wartosci({});

    const wDokumencie = coZmienia(projekt, daneNosnosci(this.#przekroj), (p) => this.#wartosci({ model: przebuduj(this.#przekroj.model, p) }));
    const zKrokow = wejscia(this.#przekroj, this.#kroki).map(([zrodlo, zmien]) => ({ zrodlo, inne: poruszone('', 1).map((razy) => this.#wartosci(zmien(razy))) }));
    const klasy = tylkoCzesciowo(this.#przekroj) ? [Wybor.zPola(Liczba.dane(projekt).materialy, 'beton'), Wybor.zPola(Liczba.dane(projekt).materialy, 'stalPodluzna')] : [];

    return new Map(KLUCZE.map((klucz, nr) => [klucz, [
      ...zKrokow.flatMap(({ zrodlo, inne }) => (inne.some((po) => !taSama(przed[nr] ?? Number.NaN, po[nr] ?? Number.NaN)) ? [zrodlo] : [])),
      ...(wDokumencie[nr] ?? []), ...klasy,
    ]]));
  }

  #wartosci(zmiana: Partial<PrzekrojPodObciazeniem>): readonly number[] {
    const stan = stanPrzekroju({ ...this.#przekroj, ...zmiana });

    return KLUCZE.map((klucz) => stan[klucz]);
  }
}
