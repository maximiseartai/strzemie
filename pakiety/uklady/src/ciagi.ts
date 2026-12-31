import type { Pret, Uklad, Wezel } from './schemat.ts';

type Rysunek = Pick<Uklad, 'wezly' | 'prety' | 'laczniki'>;

type Koniec = 'od' | 'do';

const ODCHYLKA_OD_PROSTEJ_M = 2e-3;

const NIZEJ_O_M = 0.01;

const jestSztywny = (koniec: Pret['koniecOd']): boolean => Object.values(koniec ?? {}).every((w) => w === 'zablokowany');

const cosTrzyma = ({ podpora }: Wezel): boolean => podpora !== undefined && Object.values(podpora.wiezy).some((w) => w !== 'wolny');

const drugiKoniec = (p: Pret, wezel: string): string => (p.od === wezel ? p.do : p.od);

const wektor = (a: Wezel, b: Wezel) => [b.x - a.x, b.y - a.y, b.z - a.z] as const;

const iloczyn = (a: readonly number[], b: readonly number[]): number => a.reduce((s, v, i) => s + v * b[i]!, 0);

function lezyNaProstej(a: Wezel, srodek: Wezel, b: Wezel): boolean {
  const [calosc, doSrodka] = [wektor(a, b), wektor(a, srodek)];
  const L2 = iloczyn(calosc, calosc);
  const t = iloczyn(calosc, doSrodka) / L2;
  const odchylka = Math.hypot(...doSrodka.map((v, i) => v - t * calosc[i]!));

  return t > 0 && t < 1 && odchylka < ODCHYLKA_OD_PROSTEJ_M;
}

function policzCiagi({ wezly, prety, laczniki = [] }: Rysunek): ReadonlyMap<string, readonly string[]> {
  const wezel = new Map(wezly.map((w) => [w.id, w]));
  const wWezle = new Map<string, Pret[]>();

  for (const p of prety) for (const w of [p.od, p.do]) wWezle.set(w, [...(wWezle.get(w) ?? []), p]);
  const zLacznikiem = new Set(laczniki.flatMap((l) => [l.a, l.b]));

  const podpartyWSrodku = (p: Pret, q: Pret, w: Wezel): boolean => {
    const inne = wWezle.get(w.id)!.filter((r) => r !== p && r !== q);
    const [dx, dy, dz] = wektor(wezel.get(p.od)!, w);
    const lezacy = Math.abs(dy) <= Math.hypot(dx, dz);

    return lezacy ? inne.some((r) => wezel.get(drugiKoniec(r, w.id))!.y < w.y - NIZEJ_O_M) : inne.length > 0;
  };

  const biegnieDalej = (p: Pret, q: Pret): boolean => {
    const w = wezel.get(p.do)!;

    return p.do === q.od && !p.praca && !q.praca && p.przekroj === q.przekroj && p.material === q.material && (p.obrot ?? 0) === (q.obrot ?? 0)
      && jestSztywny(p.koniecDo) && jestSztywny(q.koniecOd) && !cosTrzyma(w) && !zLacznikiem.has(w.id)
      && lezyNaProstej(wezel.get(p.od)!, w, wezel.get(q.do)!) && !podpartyWSrodku(p, q, w);
  };

  const sasiad = (p: Pret, koniec: Koniec): Pret | undefined =>
    wWezle.get(p[koniec])!.find((q) => q !== p && (koniec === 'do' ? biegnieDalej(p, q) : biegnieDalej(q, p)));

  const wynik = new Map<string, readonly string[]>();

  for (const p of prety) {
    if (wynik.has(p.id)) continue;
    const ciag = [p];

    for (let q = sasiad(p, 'od'); q && !ciag.includes(q); q = sasiad(q, 'od')) ciag.unshift(q);

    for (let q = sasiad(p, 'do'); q && !ciag.includes(q); q = sasiad(q, 'do')) ciag.push(q);
    const ids = ciag.map((q) => q.id);

    for (const id of ids) wynik.set(id, ids);
  }

  return wynik;
}

const pamiec = new WeakMap<Uklad['prety'], { wezly: Uklad['wezly']; laczniki: Uklad['laczniki']; ciagi: ReadonlyMap<string, readonly string[]> }>();

export function ciagiPretow(u: Rysunek): ReadonlyMap<string, readonly string[]> {
  const jest = pamiec.get(u.prety);

  if (jest && jest.wezly === u.wezly && jest.laczniki === u.laczniki) return jest.ciagi;
  const ciagi = policzCiagi(u);
  pamiec.set(u.prety, { wezly: u.wezly, laczniki: u.laczniki, ciagi });

  return ciagi;
}

export const ciagPreta = (u: Rysunek, idPreta: string): readonly string[] => ciagiPretow(u).get(idPreta) ?? [idPreta];
