/**
 * Granica przewidywania: o ile różnią się siły niszczące takich samych belek. Tego żaden model nie usunie.
 *
 * Takie same = to samo źródło, a wymiary, stal i ustawienie sił różne najwyżej o 0,5%, beton najwyżej o 3%.
 * Siłę sprowadzamy do średniego betonu grupy, więc różnica wytrzymałości betonu nie wchodzi do rozrzutu badania.
 */
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import type { Belka, IdGrupy } from './dane.ts';
import { plikDanych } from './dane.ts';
import { kwantyl, losowe, ocen, type Ocena } from './ocena.ts';

const TOLERANCJA = 0.005;
const TOLERANCJA_BETONU = 0.03;
const LOSOWAN = 1000;

/** Jak mocno siła niszcząca zależy od betonu: wykładnik przy fc. Ścinanie: (8.27) z EN 1992-1-1:2023, skręcanie: rysujący moment. */
const WPLYW_BETONU: Record<IdGrupy, number> = {
  zginanie: 0.1, scinanieBezStrzemion: 1 / 3, scinanieZeStrzemionami: 1 / 3, skrecanie: 1 / 3, skrecanieSkrzynki: 1 / 3, skrecanieZlozone: 1 / 3,
};

/** Niepewność średniej wytrzymałości z kilku walców razem z różnicą między walcem a belką. */
export const NIEPEWNOSC_BETONU = 0.05;

/** Skąd grupa bierze powtórzenia. Skrzynek i układu M+V+T nikt w tych danych nie powtórzył, więc pożyczają je od przekrojów pełnych. */
const ZASTEPCZA: Partial<Record<IdGrupy, IdGrupy>> = { skrecanieSkrzynki: 'skrecanie', skrecanieZlozone: 'skrecanie' };

/** Belki o małym a/d mają inne zniszczenie, więc ich powtórzenia liczą się tylko tam, gdzie smukłych brakuje. */
const SPOZA_BADAN: Partial<Record<IdGrupy, string>> = { scinanieZeStrzemionami: 'scinanie_ze_strzemionami', skrecanie: 'skrecanie' };

const zPowtorzone = z.object({ grupy: z.array(z.object({ rodzaj: z.string(), seria: z.string(), stosunki: z.array(z.number()), beton: z.array(z.number()) })) });

export interface Granica {
  grup: number;
  belek: number;
  serii: number;
  /** Współczynnik zmienności powtórzonego badania i jego przedział 95%. */
  rozrzut: number;
  od: number;
  do: number;
  /** Co osiągnąłby model, który zna prawdziwą nośność, gdyby porównać go z jednym badaniem. */
  doskonaly: Ocena;
  bladOd: number;
  bladDo: number;
  /** To samo, gdy model zna beton tylko z próbek. */
  bladZBetonem: number;
  zastepcza: IdGrupy | null;
}

interface Powtorzenia { seria: string; odchylki: number[] }

const zblizone = (a: number, b: number, t: number): boolean => Math.abs(a - b) <= t * Math.max(Math.abs(a), Math.abs(b));

function cechy({ badanie: b, grupa }: Belka): number[] {
  return grupa === 'skrecanie' || grupa === 'skrecanieSkrzynki'
    ? [b.b, b.h!, b.sciana_t ?? 0, b.oryginal.x1_m!, b.oryginal.y1_m!, b.As, b.fy, b.Asw!, b.fyw!]
    : [b.b, b.h ?? 0, b.d!, b.schemat.a_mm ?? 0, b.As, b.fy, b.As2 ?? 0, b.Asw ?? 0, b.s ?? 0, b.fyw ?? 0, b.Mu && b.Tu !== null ? b.Mu : 0, b.Tu ?? 0];
}

/** Siła, którą porównujemy, sprowadzona do jednego betonu. Dla zginania moment, bo ramię bywa podane mniej dokładnie. */
function odchylki(sily: readonly number[], beton: readonly number[], wyk: number): number[] {
  const log = sily.map((s, i) => Math.log(s) - wyk * Math.log(beton[i]!));
  const m = log.reduce((a, b) => a + b, 0) / log.length;
  // Średnia z n belek sama się myli, więc odchylenia od niej są za małe o pierwiastek z n/(n-1).
  return log.map((v) => (v - m) * Math.sqrt(log.length / (log.length - 1)));
}

function znajdzPowtorzenia(belki: readonly Belka[], grupa: IdGrupy): Powtorzenia[] {
  const wynik: Powtorzenia[] = [];
  for (const [seria, swoje] of Map.groupBy(belki.filter((b) => b.grupa === grupa), (b) => `${b.badanie.zbior} ${b.badanie.seria}`)) {
    let wolne = swoje;
    while (wolne.length > 0) {
      const wzor = wolne[0]!;
      const cw = cechy(wzor);
      const takie = wolne.filter((b) => zblizone(b.badanie.fc_walec, wzor.badanie.fc_walec, TOLERANCJA_BETONU) && cechy(b).every((c, i) => zblizone(c, cw[i]!, TOLERANCJA)));
      wolne = wolne.filter((b) => !takie.includes(b));
      if (takie.length > 1) {
        wynik.push({ seria, odchylki: odchylki(takie.map(({ badanie: b }) => (b.grupa === 'skrecanie' ? b.Tu! : b.Vu!)), takie.map((b) => b.badanie.fc_walec), WPLYW_BETONU[grupa]) });
      }
    }
  }
  return wynik;
}

/** Odchyłki doskonałego modelu mają taki sam rozkład jak odchyłki powtórzeń, razem z rzadkimi dużymi. */
const doskonaly = (p: readonly Powtorzenia[]): Ocena => ocen(p.flatMap((g) => g.odchylki.map((o) => Math.exp(-o))));

/** Każda grupa ma o jeden stopień swobody mniej niż belek, a odchyłki są już o to poprawione. */
function rozrzut(p: readonly Powtorzenia[]): number {
  const stopnie = p.reduce((s, g) => s + g.odchylki.length - 1, 0);
  return Math.sqrt(p.reduce((s, g) => s + (g.odchylki.reduce((t, o) => t + o * o, 0) * (g.odchylki.length - 1)) / g.odchylki.length, 0) / stopnie);
}

export function granice(belki: readonly Belka[]): Record<IdGrupy, Granica> {
  const obce = zPowtorzone.parse(JSON.parse(readFileSync(plikDanych('powtorzone-badania.json'), 'utf8'))).grupy;
  const policz = (grupa: IdGrupy, zastepcza: IdGrupy | null): Granica => {
    const p = [
      ...znajdzPowtorzenia(belki, grupa),
      ...obce.filter((g) => g.rodzaj === SPOZA_BADAN[grupa]).map((g) => ({ seria: g.seria, odchylki: odchylki(g.stosunki, g.beton, WPLYW_BETONU[grupa]) })),
    ];
    const serie = [...Map.groupBy(p, (g) => g.seria).values()];
    const los = losowe(7);
    const proby = Array.from({ length: LOSOWAN }, () => {
      const wylosowane = serie.flatMap(() => serie[Math.floor(los() * serie.length)]!);
      return { s: rozrzut(wylosowane), blad: doskonaly(wylosowane).blad };
    });
    const [s, d] = [rozrzut(p), doskonaly(p)];
    return {
      grup: p.length, belek: p.reduce((n, g) => n + g.odchylki.length, 0), serii: serie.length, rozrzut: s,
      od: kwantyl(proby.map((x) => x.s), 0.025), do: kwantyl(proby.map((x) => x.s), 0.975), doskonaly: d,
      bladOd: kwantyl(proby.map((x) => x.blad), 0.025), bladDo: kwantyl(proby.map((x) => x.blad), 0.975),
      bladZBetonem: d.blad * Math.hypot(1, (WPLYW_BETONU[grupa] * NIEPEWNOSC_BETONU) / s), zastepcza,
    };
  };
  const wlasne = (g: IdGrupy) => policz(ZASTEPCZA[g] ?? g, ZASTEPCZA[g] ?? null);
  return {
    zginanie: wlasne('zginanie'), scinanieBezStrzemion: wlasne('scinanieBezStrzemion'), scinanieZeStrzemionami: wlasne('scinanieZeStrzemionami'),
    skrecanie: wlasne('skrecanie'), skrecanieSkrzynki: wlasne('skrecanieSkrzynki'), skrecanieZlozone: wlasne('skrecanieZlozone'),
  };
}

/** Warunek końca dla wykonawców: 5% albo 1,15 raza błąd doskonałego modelu, zależnie od tego, co jest osiągalne. */
export const cel = (g: Granica): number => Math.max(0.05, 1.15 * g.doskonaly.blad);
