import type { Dokument, ZrodloLiczby } from '@strzemie/silnik';
import { Liczba, OPIS_UZYTKOWANIA } from '@strzemie/silnik';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import type { Uklad } from '@strzemie/uklady';
import { poleDanej } from './pole-danej.ts';
import { zWielkiej } from './wielka-litera.ts';

interface DanaRamy {
  readonly nazwa: string;
  readonly wartosc: string;
  readonly prety?: readonly string[];
}

interface DanaZPolem extends DanaRamy {
  readonly pole: string;
}

type Sciezka = readonly string[];

const WYMIENIAMY = 3;

const jestJednaBelka = ({ prety }: Uklad): boolean => prety.length === 1;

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

const jestUzytkowaniem = (napis: string): napis is keyof typeof OPIS_UZYTKOWANIA => Object.hasOwn(OPIS_UZYTKOWANIA, napis);

function danaStropu(u: Uklad, sciezka: Sciezka, z: ZrodloLiczby): DanaRamy | null {
  const [, nr, zeStropu, , pole, i] = sciezka;
  const o = u.obciazenia[Number(nr)];

  if (zeStropu !== 'zeStropu' || o?.rodzaj !== 'liniowe' || !o.zeStropu) return null;
  const { nazwa, wartosc } = zPola(sciezka, z);

  if (pole === 'warstwy') return { nazwa: `Warstwa „${o.zeStropu.strop.warstwy[Number(i)]?.nazwa ?? ''}”, ${nazwa}`, wartosc };

  if (pole === 'uzytkowanie') return { nazwa: 'Sposób użytkowania', wartosc: jestUzytkowaniem(wartosc) ? OPIS_UZYTKOWANIA[wartosc].nazwa : wartosc };

  return { nazwa: pole === 'rozklad' && jestJednaBelka(u) ? 'Rozstaw belek' : zWielkiej(nazwa), wartosc };
}

const SLOWAMI = new Map([['nikt', 'nic'], ['plyta', 'płyta'], ['gornyPas', 'górny pas'], ['os', 'oś belki'], ['walcowane', 'dla walcowanych'], ['ogolna', 'ogólna']]);

function danaElementu(u: Uklad, sciezka: Sciezka, z: ZrodloLiczby): DanaRamy {
  const [, nr, pole, lista, i] = sciezka;
  const { nazwa, wartosc } = zPola(sciezka, z);
  const element = u.elementy?.[Number(nr)];

  if (element?.rodzaj === 'belka') return { nazwa: `Pręty elementu ${element.prety.join('–')}`, wartosc: element.zbrojenie.prety.map((g) => `${g.liczba}\u202f⌀\u202f${zapisKrotko(g.srednica, 0)}`).join(', ') };

  if (element?.rodzaj !== 'belkaStalowa') return { nazwa: `Element ${element?.id ?? ''}, ${nazwa}`, wartosc };

  if (pole === 'oparcie') return { nazwa: 'Szerokość oparcia', wartosc: z instanceof Liczba ? zJednostka(z.wartosc, 'mm') : wartosc };

  if (lista !== 'czescDlugosci' || !(z instanceof Liczba)) return { nazwa: zWielkiej(nazwa), wartosc: SLOWAMI.get(wartosc) ?? wartosc };
  const dlugosc = element.prety.reduce((suma, id) => suma + dlugoscPreta(u, id), 0);

  return { nazwa: `Belka poprzeczna ${Number(i) + 1}`, wartosc: zJednostka(z.wartosc * dlugosc, 'm') };
}

function daneObciazenia(u: Uklad, sciezka: Sciezka, z: ZrodloLiczby): DanaRamy | null {
  const [, nr, pole] = sciezka;
  const o = u.obciazenia[Number(nr)];

  if (!o) return null;
  const zeStropu = danaStropu(u, sciezka, z);

  if (zeStropu) return zeStropu;
  const { nazwa, wartosc } = zPola(sciezka, z);
  const gdzie = 'prety' in o ? ktorePrety(u, o.prety, NA_PRETACH) : 'wezel' in o ? `w węźle ${o.wezel}` : '';
  const nazwaObciazenia = `„${o.nazwa ?? u.przypadki.find((p) => p.id === o.przypadek)?.nazwa ?? o.przypadek}”`;
  const czyje = `${nazwaObciazenia} ${gdzie}`;

  if (o.rodzaj === 'liniowe' && o.q1 === o.q2 && (pole === 'q1' || pole === 'q2')) return { nazwa: nazwaObciazenia, wartosc, prety: o.prety };

  if (o.rodzaj === 'liniowe' && pole === 'x2' && Math.abs(o.x2 - o.prety.reduce((suma, id) => suma + dlugoscPreta(u, id), 0)) < 1e-6) return null;

  return { nazwa: `${czyje}, ${nazwa}`, wartosc };
}

function danaRamy(u: Uklad, sciezka: Sciezka, z: ZrodloLiczby): DanaRamy | null {
  const [grupa, nr, pole] = sciezka;
  const { nazwa, wartosc } = zPola(sciezka, z);

  if (grupa === 'wezly') return pole === 'x' || pole === 'y' || pole === 'z' ? { nazwa: jestJednaBelka(u) ? 'Rozpiętość' : 'Wymiary ramy', wartosc: wymiaryRamy(u) } : { nazwa: `Węzeł ${u.wezly[Number(nr)]?.id ?? ''}, ${nazwa}`, wartosc };

  if (grupa === 'obciazenia') return daneObciazenia(u, sciezka, z);

  if (grupa === 'materialy') return { nazwa: `${jestJednaBelka(u) ? 'Materiał belki' : 'Materiał ramy'}, ${nazwa}`, wartosc };

  if (grupa === 'elementy') return danaElementu(u, sciezka, z);

  if (grupa !== 'przekroje') return { nazwa: `Rama, ${nazwa}`, wartosc };
  const przekroj = u.przekroje[Number(nr)];
  const prety = ktorePrety(u, u.prety.flatMap((p) => (p.przekroj === przekroj?.id ? [p.id] : [])), PRETOW);

  if (przekroj?.rodzaj === 'wlasny' && przekroj.nazwa !== undefined) return { nazwa: jestJednaBelka(u) ? 'Profil' : `Profil ${prety}`, wartosc: przekroj.nazwa };

  return przekroj?.rodzaj === 'ksztalt' && przekroj.ksztalt.ksztalt === 'prostokat'
    ? { nazwa: `Przekrój ${prety}`, wartosc: `${zapisKrotko(przekroj.ksztalt.b, 0)} × ${zapisKrotko(przekroj.ksztalt.h, 0)}\u202fmm` } : { nazwa: `Przekrój ${prety}, ${nazwa}`, wartosc };
}

export function daneRamy(u: Uklad, zrodla: readonly (readonly [Sciezka, ZrodloLiczby])[]): readonly DanaZPolem[] {
  const dane = new Map<string, DanaZPolem>();

  for (const [sciezka, z] of zrodla) {
    const nowa = danaRamy(u, sciezka, z);

    if (!nowa) continue;
    const klucz = `${nowa.nazwa}/${nowa.wartosc}`;
    const prety = [...new Set([...(dane.get(klucz)?.prety ?? []), ...(nowa.prety ?? [])])];
    dane.set(klucz, { ...nowa, pole: sciezka.join('.'), ...(prety.length > 0 && { prety }) });
  }

  return [...dane.values()].map(({ nazwa, wartosc, prety, pole }) => ({ nazwa: prety && !jestJednaBelka(u) ? `${nazwa} ${ktorePrety(u, prety, NA_PRETACH)}` : nazwa, wartosc, pole }));
}
