/** Miary błędu przewidywania. Wszystkie liczą się ze stosunku siły przewidzianej do zmierzonej. */

/** Powtarzalny ciąg liczb od 0 do 1 (mulberry32), żeby każde uruchomienie dało ten sam wynik. */
export function losowe(ziarno: number): () => number {
  let a = ziarno;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const srednia = (v: readonly number[]): number => v.reduce((s, x) => s + x, 0) / v.length;
export const kwantyl = (v: readonly number[], p: number): number => {
  const r = [...v].sort((a, b) => a - b);
  const m = p * (r.length - 1);
  const i = Math.floor(m);
  return r[i]! + (m - i) * ((r[i + 1] ?? r[i]!) - r[i]!);
};

export interface Ocena {
  /** Średni błąd bezwzględny. */
  blad: number;
  /** Średni błąd ze znakiem. Dodatni: model obiecuje za dużo. */
  przesuniecie: number;
  /** Odchylenie standardowe stosunku przez jego średnią. */
  rozrzut: number;
  w5: number;
  w10: number;
  w20: number;
  /** Średni błąd w tych 5% belek, którym model obiecał najwięcej ponad to, co uniosły. */
  niebezpieczne: number;
}

export function ocen(stosunki: readonly number[]): Ocena {
  const bledy = stosunki.map((s) => s - 1);
  const m = srednia(stosunki);
  const w = (prog: number) => bledy.filter((e) => Math.abs(e) <= prog).length / bledy.length;
  const najgorsze = [...bledy].sort((a, b) => b - a).slice(0, Math.max(1, Math.round(0.05 * bledy.length)));
  return {
    blad: srednia(bledy.map(Math.abs)), przesuniecie: m - 1,
    rozrzut: Math.sqrt(srednia(stosunki.map((s) => (s - m) ** 2)) * (stosunki.length / Math.max(1, stosunki.length - 1))) / m,
    w5: w(0.05), w10: w(0.1), w20: w(0.2), niebezpieczne: srednia(najgorsze),
  };
}

const LOSOWAN = 1000;

/** Przedział 95% średniej z losowania całych laboratoriów ze zwracaniem. Belki jednego laboratorium nie są od siebie niezależne. */
export function przedzial(wartosci: readonly number[], laboratoria: readonly string[], ziarno = 1): [number, number] {
  const sumy = [...Map.groupBy(wartosci.keys(), (i) => laboratoria[i]!).values()].map((ii) => ({ n: ii.length, suma: ii.reduce((s, i) => s + wartosci[i]!, 0) }));
  const los = losowe(ziarno);
  const srednie = Array.from({ length: LOSOWAN }, () => {
    let [n, suma] = [0, 0];
    for (let k = 0; k < sumy.length; k++) {
      const s = sumy[Math.floor(los() * sumy.length)]!;
      n += s.n;
      suma += s.suma;
    }
    return suma / n;
  });
  return [kwantyl(srednie, 0.025), kwantyl(srednie, 0.975)];
}

export type Werdykt = 'lepiej' | 'gorzej' | 'bez różnicy';

/** Mniejszą zmianę dają same zaokrąglenia i nikt by jej nie zauważył. */
const NAJMNIEJSZA_ZMIANA = 0.001;

/** Zmiana średniego błędu belka po belce. Liczy się tylko taka, której cały przedział leży po jednej stronie zera. */
export function porownaj(przed: readonly number[], po: readonly number[], laboratoria: readonly string[]): { zmiana: number; od: number; do: number; werdykt: Werdykt } {
  const roznice = po.map((s, i) => Math.abs(s - 1) - Math.abs(przed[i]! - 1));
  const [od, do_] = przedzial(roznice, laboratoria);
  const zmiana = srednia(roznice);
  const pewna = Math.abs(zmiana) >= NAJMNIEJSZA_ZMIANA && od * do_ > 0;
  return { zmiana, od, do: do_, werdykt: !pewna ? 'bez różnicy' : zmiana < 0 ? 'lepiej' : 'gorzej' };
}
