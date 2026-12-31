import type { ParametryKombinacji } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import type { KombinacjaRamy, OpisPrzypadku, RamaWKombinacjach } from './rama.ts';
import { silyPodluzne, skrajneN } from './statyka/podzial.ts';
import type { SilaPodluzna } from './statyka/pret-sciskany.ts';
import { statecznoscModelu } from './statyka/wyboczenie.ts';

type Policzona = Pick<RamaWKombinacjach, 'rama' | 'opis' | 'parametry'>;

const NAJDALSZA_UTRATA_STATECZNOSCI = 1e4;

const LICZ_WSZYSTKO_DOKLADNIE = 1e-6;

const WYSTARCZY_DO_WYTEZENIA = 1e-7;

export interface MnoznikRamy {
  readonly ostrozny: number | null;
  readonly dokladny: (k: Pick<KombinacjaRamy, 'mnozniki'>) => number | null;
  readonly stoiPrzy: (k: Pick<KombinacjaRamy, 'mnozniki'>, mnoznik: number) => boolean;
}

const najwiekszyMnoznik = ({ gammaGsup, gammaGinf, gammaQ }: ParametryKombinacji, { zrodlo: { dzialanie } }: OpisPrzypadku): number => Math.max(1, gammaGsup, gammaGinf, dzialanie === 'G' ? 0 : gammaQ);

const zZasiegu = (mnoznik: number | null | undefined): number | null => (mnoznik === null || mnoznik === undefined || mnoznik > NAJDALSZA_UTRATA_STATECZNOSCI ? null : mnoznik);

function najmocniejSciskajace(granice: readonly Float64Array[], wPrzypadkach: readonly (readonly SilaPodluzna[])[], mnozniki: readonly number[]): SilaPodluzna[] {
  return granice.map((g, nr) => {
    const suma = new Float64Array(3 * (g.length - 1));

    for (let j = 0; j < g.length - 1; j++) {
      const przedzial = Float64Array.of(0, (g[j + 1] ?? 0) - (g[j] ?? 0));

      suma[3 * j] = wPrzypadkach.reduce((razem, sily, k) => {
        const { min, max } = skrajneN(przedzial, wymagane(sily[nr], `siły pręta ${nr}`).subarray(3 * j, 3 * j + 3));
        const mnoznik = mnozniki[k] ?? 0;

        return razem + Math.min(0, mnoznik * min, mnoznik * max);
      }, 0);
    }

    return suma;
  });
}

function przygotuj({ rama, opis, parametry }: Policzona): MnoznikRamy {
  const { model, obciazenia: { granice }, przedzialy, stany } = rama;
  const wPrzypadkach = stany.map((stan) => silyPodluzne(granice, przedzialy, stan.W));
  const przySilach = statecznoscModelu(model, granice);
  const najwieksze = opis.map((o) => (o.zwrot ?? 1) * najwiekszyMnoznik(parametry, o));
  const znaleziony = przySilach(najmocniejSciskajace(granice, wPrzypadkach, najwieksze)).mnoznik(0, WYSTARCZY_DO_WYTEZENIA);
  const ostrozny = zZasiegu(znaleziony === 'nieDaSie' ? LICZ_WSZYSTKO_DOKLADNIE : znaleziony?.mnoznik);
  const uklady = new Map<string, ReturnType<typeof przySilach>>();
  const policzone = new Map<string, number | null>();

  const wKombinacji = (mnozniki: readonly number[]): SilaPodluzna[] => granice.map((_, nr) => {
    const suma = new Float64Array(wymagane(wPrzypadkach[0]?.[nr], `siły pręta ${nr}`).length);

    for (const [k, c] of mnozniki.entries()) {
      const sily = c === 0 ? null : wPrzypadkach[k]?.[nr];

      if (sily) for (let i = 0; i < suma.length; i++) suma[i] = (suma[i] ?? 0) + c * (sily[i] ?? 0);
    }

    return suma;
  });

  const uklad = (klucz: string, mnozniki: readonly number[]): ReturnType<typeof przySilach> => {
    const jest = uklady.get(klucz) ?? przySilach(wKombinacji(mnozniki));
    uklady.clear();
    uklady.set(klucz, jest);

    return jest;
  };

  return {
    ostrozny,
    stoiPrzy: ({ mnozniki }, mnoznik) => {
      const klucz = mnozniki.join();
      const znany = policzone.get(klucz);

      return znany === undefined ? uklad(klucz, mnozniki).postacieZa(mnoznik) === 0 : znany === null || znany >= mnoznik;
    },
    dokladny: ({ mnozniki }) => {
      const klucz = mnozniki.join();
      const znany = policzone.get(klucz);

      if (znany !== undefined) return znany;
      const nowy = uklad(klucz, mnozniki).mnoznik((ostrozny ?? 0) * (1 - WYSTARCZY_DO_WYTEZENIA), WYSTARCZY_DO_WYTEZENIA);
      const wynik = zZasiegu(nowy === 'nieDaSie' ? null : nowy?.mnoznik);
      policzone.set(klucz, wynik);

      return wynik;
    },
  };
}

const ramy = new WeakMap<RamaWKombinacjach['rama'], MnoznikRamy>();

export function mnoznikRamy(r: Policzona): MnoznikRamy {
  const jest = ramy.get(r.rama) ?? przygotuj(r);
  ramy.set(r.rama, jest);

  return jest;
}

const ZLOTY_PODZIAL = (Math.sqrt(5) - 1) / 2;

const wagaMiejsca = (nr: number): number => 1 + ((nr * ZLOTY_PODZIAL) % 1);

export function odciskStatecznosci({ rama: { model, obciazenia: { granice }, przedzialy, stany } }: Pick<Policzona, 'rama'>, { mnozniki }: Pick<KombinacjaRamy, 'mnozniki'>): number {
  const wPrzypadkach = stany.map((stan) => silyPodluzne(granice, przedzialy, stan.W));
  const sily = granice.flatMap((_, nr) => Array.from(wPrzypadkach[0]?.[nr] ?? [], (__, i) => mnozniki.reduce((suma, c, k) => suma + c * (wPrzypadkach[k]?.[nr]?.[i] ?? 0), 0)));
  const najwieksza = Math.max(1, ...sily.map(Math.abs));
  const wPrzestrzeni = model.ruchy.every(Boolean);
  const sztywnosci = model.prety.flatMap(({ L, podatnosc: { c11, c12, c22, s, sBok }, cechy: { EA, GJ } }) => [L, c11, s, EA, ...(wPrzestrzeni ? [c12, c22, sBok, GJ] : [])]).map((v) => (v === 0 || !Number.isFinite(v) ? 0 : Math.log(Math.abs(v))));

  return [...sily.map((N) => N / najwieksza), ...sztywnosci].reduce((suma, v, nr) => suma + wagaMiejsca(nr) * v, 0);
}
