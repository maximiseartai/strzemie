import { oparcieWPlycie } from '../oparcie.ts';
import { pl } from '../zapis.ts';
import type { RysunekZbrojenia } from '../wykaz/arkusz.ts';
import type { Punkt2 } from '../wykaz/dxf.ts';
import { rysunekPlyty, type PasmoPretow } from '../wykaz/rzut.ts';
import type { SpisStali } from '../wykaz/spis.ts';
import type { WynikPlyty } from './analizuj.ts';
import { wykazPlyty, type PozycjaPlyty, type RolaPreta, type WykazPlyty } from './wykaz.ts';

const razem = (pozycje: readonly PozycjaPlyty[], co: 'liczba' | 'dlugoscRazem' | 'masa'): number => pozycje.reduce((s, p) => s + p[co], 0);

export function spisPlyty({ pozycje, sumy, masa, gatunek }: WykazPlyty): SpisStali & { readonly role: ReadonlyMap<number, RolaPreta> } {
  const wedlugNumeru = [...Map.groupBy(pozycje, (p) => p.nr)];

  return {
    masa, sumy: sumy.map((s) => ({ ...s, gatunek })), role: new Map(pozycje.map((p) => [p.nr, p.rola])),
    pozycje: wedlugNumeru.map(([nr, takie]) => ({ rodzaj: 'pret', nr, srednica: takie[0]!.srednica, gatunek, dlugosc: takie[0]!.dlugosc, ksztalt: takie[0]!.ksztalt, liczba: razem(takie, 'liczba'), dlugoscRazem: razem(takie, 'dlugoscRazem'), masa: razem(takie, 'masa') })),
  };
}

const NA_ROZDZIELCZYCH = 2;

function pasma({ nr, rola, od, do: dokad, rozstaw, liczba, dlugosc, srednica }: PozycjaPlyty, szerokosc: number, otulina: number, wczesniej: number): PasmoPretow {
  if (rola === 'dolny' || rola === 'gorny') return { nr, kierunek: 'x', od: od * 1000, do: dokad * 1000, pierwszy: otulina + srednica / 2, ostatni: szerokosc - otulina - srednica / 2, rozstaw, liczba };
  const poczatek = wczesniej > 0 ? szerokosc - otulina - dlugosc : otulina;

  return { nr, kierunek: 'y', od: poczatek, do: poczatek + dlugosc, pierwszy: od * 1000 + NA_ROZDZIELCZYCH * srednica, ostatni: dokad * 1000 - NA_ROZDZIELCZYCH * srednica, rozstaw, liczba };
}

export function rysunekPasma({ plyta }: Extract<WynikPlyty, { ok: true }>, wykaz: WykazPlyty): RysunekZbrojenia {
  const { belka, zbrojenie: { otulina }, materialy, grubosc, nazwa } = plyta;
  const W = wykaz.szerokosc * 1000;
  const podparcia = belka.podpory.map((s) => oparcieWPlycie(plyta, s).krawedzie_m.map((x) => x * 1000));
  const [x0, x1] = [Math.min(0, ...podparcia.flat()), Math.max(belka.dlugosc * 1000, ...podparcia.flat())];

  const warstwa = (id: 'dol' | 'gora', role: readonly PozycjaPlyty['rola'][]): PasmoPretow[] => { const swoje = wykaz.pozycje.filter((p) => role.includes(p.rola));

    return swoje.map((p, i) => pasma(p, W, otulina, swoje.slice(0, i).filter((q) => q.rola === p.rola).length)); };

  const naBok = W > x1 - x0;
  const naRzucie = (wzdluz: number, wPoprzek: number): Punkt2 => (naBok ? [wPoprzek, wzdluz] : [wzdluz, wPoprzek]);
  const obrocone = (lista: readonly PasmoPretow[]): PasmoPretow[] => (naBok ? lista.map((p) => ({ ...p, kierunek: p.kierunek === 'x' ? 'y' : 'x' })) : [...lista]);
  const [wzdluz, wPoprzek] = [[x0, ...belka.podpory.map((s) => s.x * 1000), x1], [0, W]];

  return rysunekPlyty({
    nazwa, spis: spisPlyty(wykaz), otwory: [], slupy: [],
    materialy: `Beton ${materialy.beton}, stal ${wykaz.gatunek}, otulina ${pl(otulina)} mm, grubość ${pl(grubosc)} mm`,
    obrys: [naRzucie(x0, 0), naRzucie(x1, 0), naRzucie(x1, W), naRzucie(x0, W)],
    podpory: podparcia.flatMap((krawedzie) => [...new Set(krawedzie)].flatMap((x) => (x > x0 + 1 && x < x1 - 1 ? [[naRzucie(x, 0), naRzucie(x, W)] as const] : []))),
    osie: naBok ? { x: wPoprzek!, y: wzdluz! } : { x: wzdluz!, y: wPoprzek! },
    warstwy: [{ id: 'dol', nazwa: 'Pręty dolne', pasma: obrocone(warstwa('dol', ['dolny', 'rozdzielczyDolny'])) }, { id: 'gora', nazwa: 'Pręty górne', pasma: obrocone(warstwa('gora', ['gorny', 'rozdzielczyGorny'])) }],
    uwagi: [...wykaz.uwagi, 'Pręty dłuższe niż 12 m są podzielone, a zakład jest już w ich długości. Na budowie daje się zakłady na zmianę.'],
  });
}

export const rysunekPlytyStropu = (w: Extract<WynikPlyty, { ok: true }>, szerokosc: number): RysunekZbrojenia => rysunekPasma(w, wykazPlyty(w, szerokosc));
