import type { GatunekStali } from '../schemat.ts';
import { DLUGOSC_HANDLOWA } from '../sgn/zaklady.ts';
import { wykazStali, type Wykaz } from '../wykaz/pozycje.ts';
import { prosty, type Ksztalt } from '../wykaz/ksztalt.ts';
import { masaPreta } from '../wykaz/spis.ts';
import type { WynikPlyty } from './analizuj.ts';
import { projektPlyty } from './model.ts';
import { zKropka } from '../zapis.ts';

export type RolaPreta = 'dolny' | 'gorny' | 'rozdzielczyDolny' | 'rozdzielczyGorny';

export interface PozycjaPlyty {
  nr: number;
  rola: RolaPreta;
  srednica: number;
  rozstaw: number;
  od: number;
  do: number;
  ramieOd: number;
  ramieDo: number;
  dlugosc: number;
  ksztalt: Ksztalt;
  liczba: number;
  dlugoscRazem: number;
  masa: number;
}

export interface WykazPlyty {
  gatunek: GatunekStali;
  szerokosc: number;
  pozycje: PozycjaPlyty[];
  sumy: { srednica: number; dlugosc: number; masa: number }[];
  masa: number;
  naMetrKwadratowy: number;
  uwagi: string[];
}

type Policzona = Extract<WynikPlyty, { ok: true }>;
type BezNumeru = Omit<PozycjaPlyty, 'nr' | 'dlugoscRazem' | 'masa'>;

const NAJMNIEJSZY_ZAKLAD = { srednic: 15, mm: 200 } as const;

const ilePretow = (odcinek: number, rozstaw: number): number => Math.ceil(odcinek / rozstaw - 1e-9) + 1;

function glowne({ plyta, model, analiza }: Policzona, szerokosc: number): { prety: BezNumeru[]; uwagi: string[] } {
  const jakWBelce = analiza.sprawdzenia.map((s) => (s.id === 'plyta-zakotwienieNaPodporze' ? { ...s, id: 'zakotwienieNaPodporze' } : s));
  const wykaz: Wykaz = wykazStali(projektPlyty(plyta), { ok: true, model, analiza: { ...analiza, sprawdzenia: jakWBelce } });
  const byly = new Set<string>();
  const prety = wykaz.prety.flatMap((p): BezNumeru[] => {
    const klucz = `${p.indeksGrupy}|${zKropka(p.odX, 4)}|${zKropka(p.doX, 4)}`;
    if (byly.has(klucz)) return [];
    byly.add(klucz);
    const g = plyta.zbrojenie.prety[p.indeksGrupy]!;
    const { dlugosc, ksztalt } = wykaz.pozycje.find((q) => q.nr === p.nr)!;
    return [{
      rola: g.polozenie === 'dol' ? 'dolny' : 'gorny', srednica: g.srednica, rozstaw: g.rozstaw, od: p.odX, do: p.doX, ramieOd: Math.abs(p.ramieOd), ramieDo: Math.abs(p.ramieDo),
      dlugosc, ksztalt, liczba: ilePretow(szerokosc * 1000 - 2 * plyta.zbrojenie.otulina - g.srednica, g.rozstaw),
    }];
  });
  return { prety, uwagi: wykaz.uwagi };
}

function rozdzielcze({ plyta }: Policzona, szerokosc: number, prety: readonly BezNumeru[]): BezNumeru[] {
  const { rozdzielcze: { srednica, rozstaw }, otulina } = plyta.zbrojenie;
  const calosc = Math.floor((szerokosc * 1000 - 2 * otulina) / 10) * 10;
  const zaklad = Math.max(NAJMNIEJSZY_ZAKLAD.srednic * srednica, NAJMNIEJSZY_ZAKLAD.mm);
  const handlowy = DLUGOSC_HANDLOWA * 1000;
  const pelnych = calosc <= handlowy ? 0 : Math.ceil((calosc - zaklad) / (handlowy - zaklad)) - 1;
  const ostatni = calosc - pelnych * (handlowy - zaklad);
  return (['dolny', 'gorny'] as const).flatMap((strona): BezNumeru[] => {
    const warstwa = prety.filter((p) => p.rola === strona);
    if (warstwa.length === 0) return [];
    const [od, dokad] = [Math.min(...warstwa.map((p) => p.od)), Math.max(...warstwa.map((p) => p.do))];
    const rzedow = ilePretow((dokad - od) * 1000, rozstaw);
    const wspolne = { rola: strona === 'dolny' ? 'rozdzielczyDolny' : 'rozdzielczyGorny', srednica, rozstaw, od, do: dokad, ramieOd: 0, ramieDo: 0 } as const;
    return [...(pelnych > 0 ? [{ ...wspolne, dlugosc: handlowy, ksztalt: prosty(handlowy, srednica), liczba: rzedow * pelnych }] : []), { ...wspolne, dlugosc: ostatni, ksztalt: prosty(ostatni, srednica), liczba: rzedow }];
  });
}

const jednakowe = ({ rola, srednica, rozstaw, ksztalt }: BezNumeru): string => [rola, srednica, rozstaw, ...ksztalt.odcinki].join('/');

export function wykazPlyty(w: Policzona, szerokosc: number): WykazPlyty {
  const { prety, uwagi } = glowne(w, szerokosc);
  const wszystkie = [...prety, ...rozdzielcze(w, szerokosc, prety)];
  const numery = [...new Set(wszystkie.map(jednakowe))];
  const pozycje = wszystkie.map((p): PozycjaPlyty => ({ ...p, nr: numery.indexOf(jednakowe(p)) + 1, dlugoscRazem: (p.liczba * p.dlugosc) / 1000, masa: p.liczba * masaPreta(p.srednica, p.dlugosc) }));
  const sumy = [...Map.groupBy(pozycje, (p) => p.srednica)].sort(([a], [b]) => a - b)
    .map(([srednica, lista]) => ({ srednica, dlugosc: lista.reduce((s, p) => s + p.dlugoscRazem, 0), masa: lista.reduce((s, p) => s + p.masa, 0) }));
  const masa = pozycje.reduce((s, p) => s + p.masa, 0);
  return { gatunek: w.plyta.materialy.stalPodluzna, szerokosc, pozycje, sumy, masa, naMetrKwadratowy: masa / (szerokosc * w.plyta.belka.dlugosc), uwagi };
}
