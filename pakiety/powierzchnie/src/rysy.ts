import { betonKlasy, betonZKruszywem, rysaPasma, stalGatunku, TABELA_ODDZIALYWAN, W_MAX_PL, type Beton, type MomentyPasma, type PasmoZginane, type RysaPasma } from '@strzemie/silnik';
import type { PoliczonaPlyta } from './plyta.ts';
import type { PretyWarstw } from './przebicie.ts';
import { SRODOWISKO_DOMYSLNE, type Plyta, type Powierzchnia, type Punkt } from './schemat.ts';
import { kierunekWarstwy, kombinacjeSgn, KROK_ROZSTAWU, momentyWKombinacjach, NAJGESCIEJ, WARSTWY, wiarygodne, woodArmer, wysokosciUzyteczne, type PretyNaMetr, type Warstwa } from './zbrojenie.ts';

export interface KombinacjeUzytkowe {
  readonly charakterystyczne: readonly (readonly number[])[];
  readonly prawieStale: readonly (readonly number[])[];
}

const bezPowtorzen = (lista: readonly (readonly number[])[]): readonly (readonly number[])[] => [...new Map(lista.map((m) => [m.join(), m])).values()];

export function kombinacjeUzytkowe(p: Powierzchnia): KombinacjeUzytkowe {
  const psi = p.przypadki.map((q) => TABELA_ODDZIALYWAN[q.dzialanie].psi ?? null);
  const obliczeniowe = kombinacjeSgn(p).map(({ mnozniki }) => mnozniki);

  const zamien = (zmienne: (m: number, psi2: number) => number): readonly (readonly number[])[] => bezPowtorzen(obliczeniowe.map((mnozniki) => mnozniki.map((m, i) => {
    const wspolczynniki = psi[i];

    return wspolczynniki ? zmienne(m, wspolczynniki.psi2) : 1;
  })));

  return { charakterystyczne: zamien((m) => m / p.parametry.gammaQ), prawieStale: zamien((m, psi2) => (m > 0 ? psi2 : 0)) };
}

export const srodowiskoPlyty = ({ srodowisko }: Pick<Powierzchnia, 'srodowisko'>): NonNullable<Powierzchnia['srodowisko']> => srodowisko ?? SRODOWISKO_DOMYSLNE;

export const betonPlyty = ({ materialy: { beton, rodzajKruszywa = 'kwarcyt' } }: Pick<Powierzchnia, 'materialy'>): Beton => betonZKruszywem(betonKlasy(beton), rodzajKruszywa);

interface NajwiekszyMoment {
  readonly M: number;
  readonly miejsce: Punkt;
  readonly momenty: readonly [number, number, number];
}

function najwiekszeMomenty(w: PoliczonaPlyta, kombinacje: readonly (readonly number[])[]): Readonly<Record<Warstwa, NajwiekszyMoment>> {
  const { x, y, wierzcholki } = w.siatka;
  const pewne = wiarygodne(w);
  const poczatek: NajwiekszyMoment = { M: 0, miejsce: { x: x[0] ?? 0, y: y[0] ?? 0 }, momenty: [0, 0, 0] };
  const naj = { dolX: poczatek, dolY: poczatek, goraX: poczatek, goraY: poczatek };

  for (const { momenty } of momentyWKombinacjach(w, kombinacje)) for (let i = 0; i < wierzcholki; i++) {
    if (pewne[i] !== 1) continue;
    const [mx = 0, my = 0, mxy = 0] = momenty.subarray(3 * i, 3 * i + 3);
    const wymiarujace = woodArmer(mx, my, mxy);

    for (const k of WARSTWY) if (wymiarujace[k] > naj[k].M) naj[k] = { M: wymiarujace[k], miejsce: { x: x[i] ?? 0, y: y[i] ?? 0 }, momenty: [mx, my, mxy] };
  }

  return naj;
}

const PRZECIWNA = { dolX: 'goraX', dolY: 'goraY', goraX: 'dolX', goraY: 'dolY' } as const satisfies Record<Warstwa, Warstwa>;

const MM2_W_CM2 = 100;

const naMetr = (srednica: number, rozstaw: number): PretyNaMetr => ({ srednica, rozstaw, As: (Math.PI * srednica ** 2 * 1000) / (4 * rozstaw * MM2_W_CM2) });

const ulozone = (q: PretyNaMetr | 'zaGesto' | null, srednica: number): PretyNaMetr | null => (q === 'zaGesto' ? naMetr(srednica, NAJGESCIEJ) : q);

export function pasmoWarstwy(p: Plyta, prety: PretyWarstw, warstwa: Warstwa, swoje: PretyNaMetr): PasmoZginane {
  const { otulina, srednica } = p.zbrojenie;
  const d = wysokosciUzyteczne(p)[kierunekWarstwy(warstwa)];
  const przeciwne = ulozone(prety[PRZECIWNA[warstwa]], srednica);

  return {
    h: p.grubosc, beton: betonPlyty(p), stal: stalGatunku(p.materialy.stal), otoczenie: srodowiskoPlyty(p), przeciwne: przeciwne && { As: MM2_W_CM2 * przeciwne.As, d },
    rozciagane: { As: MM2_W_CM2 * swoje.As, d, fi: swoje.srednica, odstep: swoje.rozstaw, c: p.grubosc - d - swoje.srednica / 2 >= otulina ? p.grubosc - d - swoje.srednica / 2 : otulina },
  };
}

export interface RysaWarstwy {
  readonly warstwa: Warstwa;
  readonly miejsce: Punkt;
  readonly momenty: readonly [number, number, number];
  readonly M: MomentyPasma;
  readonly prety: PretyNaMetr;
  readonly pasmo: PasmoZginane;
  readonly wynik: RysaPasma;
  readonly granica: number;
  readonly wystarczyRozstaw: number | null;
  readonly wykorzystanie: number;
}

export function rysyPlyty(w: PoliczonaPlyta, prety: PretyWarstw): RysaWarstwy[] {
  const p = w.dokument;
  const { charakterystyczne, prawieStale } = kombinacjeUzytkowe(p);
  const [rzadko, stale] = [najwiekszeMomenty(w, charakterystyczne), najwiekszeMomenty(w, prawieStale)];
  const granica = W_MAX_PL[srodowiskoPlyty(p).ekspozycja];

  return WARSTWY.flatMap((warstwa): RysaWarstwy[] => {
    const swoje = ulozone(prety[warstwa], p.zbrojenie.srednica);

    if (!swoje) return [];
    const M = { prawieStaly: stale[warstwa].M, charakterystyczny: rzadko[warstwa].M };
    const pasmo = pasmoWarstwy(p, prety, warstwa, swoje);
    const wynik = rysaPasma(pasmo, M);

    const gesciej = (): number | null => {
      for (let rozstaw = swoje.rozstaw - KROK_ROZSTAWU; rozstaw >= NAJGESCIEJ; rozstaw -= KROK_ROZSTAWU) {
        if (rysaPasma(pasmoWarstwy(p, prety, warstwa, naMetr(swoje.srednica, rozstaw)), M).w <= granica) return rozstaw;
      }

      return null;
    };

    return [{ warstwa, miejsce: stale[warstwa].miejsce, momenty: stale[warstwa].momenty, M, prety: swoje, pasmo, wynik, granica, wystarczyRozstaw: wynik.w > granica ? gesciej() : null, wykorzystanie: wynik.w / granica }];
  });
}
