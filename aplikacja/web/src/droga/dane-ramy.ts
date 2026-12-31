import type { Dokument, ZrodloLiczby } from '@strzemie/silnik';
import { Liczba } from '@strzemie/silnik';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import type { Uklad } from '@strzemie/uklady';
import { poleDanej } from './pole-danej.ts';

interface DanaRamy {
  readonly nazwa: string;
  readonly wartosc: string;
  readonly prety?: readonly string[];
}

type Sciezka = readonly string[];

const WYMIENIAMY = 3;

export const jestRama = (dokument: Dokument): dokument is Uklad => 'rodzaj' in dokument && dokument.rodzaj === 'uklad';

const zJednostka = (v: number, jednostka: string, miejsca = 2): string => `${zapisKrotko(v, miejsca)}${jednostka === '' ? '' : `\u202f${jednostka}`}`;

function wymiaryRamy({ wezly }: Uklad): string {
  const wymiary = (['x', 'y', 'z'] as const).flatMap((os) => {
    const wymiar = Math.max(...wezly.map((w) => w[os])) - Math.min(...wezly.map((w) => w[os]));

    return wymiar > 0 ? [zapisKrotko(wymiar, 2)] : [];
  });

  return `${wymiary.join(' × ')}\u202fm`;
}

interface OdmianaPreta {
  readonly jeden: string;
  readonly wiele: string;
  readonly wszystkie: string;
}

const NA_PRETACH: OdmianaPreta = { jeden: 'na pręcie', wiele: 'na prętach', wszystkie: 'na wszystkich prętach' };

const PRETOW: OdmianaPreta = { jeden: 'pręta', wiele: 'prętów', wszystkie: 'wszystkich prętów' };

function ktorePrety(u: Uklad, prety: readonly string[], slowo: OdmianaPreta): string {
  const [pierwszy, ...reszta] = prety;

  if (pierwszy === undefined || prety.length === u.prety.length) return slowo.wszystkie;

  return reszta.length === 0 ? `${slowo.jeden} ${pierwszy}` : `${slowo.wiele} ${prety.slice(0, WYMIENIAMY).join(', ')}${prety.length > WYMIENIAMY ? ' i dalszych' : ''}`;
}

function dlugoscPreta({ prety, wezly }: Uklad, id: string | undefined): number {
  const pret = prety.find((p) => p.id === id);
  const [a, b] = [wezly.find((w) => w.id === pret?.od), wezly.find((w) => w.id === pret?.do)];

  return a && b ? Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) : Number.NaN;
}

const zPola = (sciezka: Sciezka, z: ZrodloLiczby): DanaRamy => {
  const pole = poleDanej(sciezka);

  return { nazwa: pole?.nazwa ?? sciezka.join('.'), wartosc: z instanceof Liczba ? zJednostka(z.wartosc, pole?.jednostka ?? '') : z.wartosc };
};

function daneObciazenia(u: Uklad, sciezka: Sciezka, z: ZrodloLiczby): DanaRamy | null {
  const [, nr, pole] = sciezka;
  const o = u.obciazenia[Number(nr)];

  if (!o) return null;
  const { nazwa, wartosc } = zPola(sciezka, z);
  const gdzie = 'prety' in o ? ktorePrety(u, o.prety, NA_PRETACH) : 'wezel' in o ? `w węźle ${o.wezel}` : '';
  const nazwaObciazenia = `„${o.nazwa ?? u.przypadki.find((p) => p.id === o.przypadek)?.nazwa ?? o.przypadek}”`;
  const czyje = `${nazwaObciazenia} ${gdzie}`;

  if (o.rodzaj === 'liniowe' && o.q1 === o.q2 && (pole === 'q1' || pole === 'q2')) return { nazwa: nazwaObciazenia, wartosc, prety: o.prety };

  if (o.rodzaj === 'liniowe' && pole === 'x2' && Math.abs(o.x2 - o.prety.reduce((suma, id) => suma + dlugoscPreta(u, id), 0)) < 1e-6) return null;

  return { nazwa: `${czyje}, ${nazwa}`, wartosc };
}

function danaElementu(element: NonNullable<Uklad['elementy']>[number] | undefined, pole: DanaRamy): DanaRamy {
  if (element?.rodzaj !== 'belka') return { nazwa: `Element ${element?.id ?? ''}, ${pole.nazwa}`, wartosc: pole.wartosc };

  return { nazwa: `Pręty elementu ${element.prety.join('–')}`, wartosc: element.zbrojenie.prety.map((g) => `${g.liczba}\u202f⌀\u202f${zapisKrotko(g.srednica, 0)}`).join(', ') };
}

function danaRamy(u: Uklad, sciezka: Sciezka, z: ZrodloLiczby): DanaRamy | null {
  const [grupa, nr, pole] = sciezka;
  const { nazwa, wartosc } = zPola(sciezka, z);

  if (grupa === 'wezly') return pole === 'x' || pole === 'y' || pole === 'z' ? { nazwa: 'Wymiary ramy', wartosc: wymiaryRamy(u) } : { nazwa: `Węzeł ${u.wezly[Number(nr)]?.id ?? ''}, ${nazwa}`, wartosc };

  if (grupa === 'obciazenia') return daneObciazenia(u, sciezka, z);

  if (grupa === 'materialy') return { nazwa: `Materiał ramy, ${nazwa}`, wartosc };

  if (grupa === 'elementy') return danaElementu(u.elementy?.[Number(nr)], { nazwa, wartosc });

  if (grupa !== 'przekroje') return { nazwa: `Rama, ${nazwa}`, wartosc };
  const przekroj = u.przekroje[Number(nr)];
  const prety = ktorePrety(u, u.prety.flatMap((p) => (p.przekroj === przekroj?.id ? [p.id] : [])), PRETOW);

  return przekroj?.rodzaj === 'ksztalt' && przekroj.ksztalt.ksztalt === 'prostokat'
    ? { nazwa: `Przekrój ${prety}`, wartosc: `${zapisKrotko(przekroj.ksztalt.b, 0)} × ${zapisKrotko(przekroj.ksztalt.h, 0)}\u202fmm` } : { nazwa: `Przekrój ${prety}, ${nazwa}`, wartosc };
}

export function daneRamy(u: Uklad, zrodla: readonly (readonly [Sciezka, ZrodloLiczby])[]): readonly DanaRamy[] {
  const dane = new Map<string, DanaRamy>();

  for (const [sciezka, z] of zrodla) {
    const nowa = danaRamy(u, sciezka, z);

    if (!nowa) continue;
    const klucz = `${nowa.nazwa}/${nowa.wartosc}`;
    const prety = [...new Set([...(dane.get(klucz)?.prety ?? []), ...(nowa.prety ?? [])])];
    dane.set(klucz, prety.length > 0 ? { ...nowa, prety } : nowa);
  }

  return [...dane.values()].map(({ nazwa, wartosc, prety }) => ({ nazwa: prety ? `${nazwa} ${ktorePrety(u, prety, NA_PRETACH)}` : nazwa, wartosc }));
}
