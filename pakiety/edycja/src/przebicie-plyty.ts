import type { Plyta, Przebicie, PrzebicieWMiejscu, Punkt } from '@strzemie/powierzchnie';
import type { Sprawdzenie } from '@strzemie/silnik';
import { sprawdzenie, zeZrodlem } from '@strzemie/silnik/wspolne';
import { liczba, wykorzystanie, zJednostka } from './format.ts';

export const idPrzebicia = ({ co }: Pick<PrzebicieWMiejscu, 'co'>): string => (co.rodzaj === 'slup' ? co.podpora.id : co.obciazenie.id);

export const miejscePrzebicia = ({ co }: Pick<PrzebicieWMiejscu, 'co'>): Punkt => (co.rodzaj === 'slup' ? co.podpora : co.obciazenie);

export function nazwaPrzebicia(p: Pick<Plyta, 'podpory' | 'obciazenia'>, m: Pick<PrzebicieWMiejscu, 'co'>): string {
  if (m.co.rodzaj === 'slup') return `Słup ${p.podpory.findIndex((v) => v.id === idPrzebicia(m)) + 1}`;
  const sily = p.obciazenia.filter((o) => o.rodzaj === 'sila');

  return m.co.obciazenie.nazwa ?? (sily.length > 1 ? `Siła ${sily.findIndex((o) => o.id === idPrzebicia(m)) + 1}` : 'Siła');
}

const KSZTALT_RAMION = 'pionowych ramion';

function pretyNaPrzebicie({ wynik: { zbrojenie } }: Przebicie): string | null {
  if (zbrojenie.rodzaj !== 'dobrane') return null;
  const { prety: { obwody, srMm, pierwszyMm, srednicaMm } } = zbrojenie;
  const ramion = obwody.map((o) => o.ramion);
  const [ostatni, poczatek] = [ramion.at(-1), ramion.slice(0, -1).join(', ')];

  return `Obwodów z prętami jest ${ramion.length}, pierwszy ${zJednostka(pierwszyMm, 'wymiar')} od lica, następne co ${zJednostka(srMm, 'wymiar')}. Mają kolejno ${poczatek} i ${ostatni} ${KSZTALT_RAMION} ⌀${liczba(srednicaMm, 'wymiar')}.`;
}

const POWOD = {
  'beton przy licu': 'Beton miażdży się przy samym polu, na którym siła stoi, i pręty tego nie zmienią.',
  'granica normy': 'Z prętami na przebicie wolno liczyć najwyżej półtora raza więcej niż bez nich, a to nie wystarczy.',
  'mala plyta': 'Obwód w odległości 2d wychodzi z płyty albo zasłaniają go otwory, więc prętów na przebicie nie ma gdzie postawić.',
  'cienka plyta': 'W płycie cieńszej niż 200 mm pręty na przebicie się nie zakotwią, 9.3.2(1).',
} as const;

const gruboscZamiastPretow = ({ gruboscBezPretowMm }: Przebicie, czyBezPretow: boolean): string =>
  (gruboscBezPretowMm === null ? 'Sama grubość tego nie załatwi, potrzebne jest większe pole.' : `${czyBezPretow ? 'Bez takich prętów wystarczy' : 'Wystarczy'} płyta o grubości ${zJednostka(gruboscBezPretowMm, 'wymiar')}.`);

export const przyjetePole = ({ dobranySladMm }: PrzebicieWMiejscu): string | null =>
  (dobranySladMm === null ? null : `Siła stoi w punkcie, więc program przyjął najmniejsze pole, na którym beton się pod nią nie zmiażdży: ${liczba(dobranySladMm, 'wymiar')} × ${zJednostka(dobranySladMm, 'wymiar')}. Podaj prawdziwe, a wykorzystanie zmaleje.`);

export const nieWytrzyma = ({ wykorzystanie: w }: PrzebicieWMiejscu): boolean => w > 1;

export function coZPrzebiciem(m: PrzebicieWMiejscu): string {
  if (m.rodzaj === 'docisk') return `Siła stoi wprost na podporze, więc płyty nie przebija. ${nieWytrzyma(m) ? 'Beton pod nią się jednak zmiażdży, potrzebne jest większe pole.' : 'Beton pod nią wytrzyma nacisk.'}`;
  const { wynik: { zbrojenie } } = m;

  switch (zbrojenie.rodzaj) {
    case 'niepotrzebne': return 'Beton wytrzyma bez prętów na przebicie.';
    case 'dobrane': return `Sam beton nie wystarczy, potrzebne są pręty na przebicie. ${pretyNaPrzebicie(m)} ${gruboscZamiastPretow(m, true)}`;
    case 'niewystarczy': return `Płyta zostanie przebita, wykorzystanie to ${wykorzystanie(m.wykorzystanie)}. ${POWOD[zbrojenie.powod]} ${gruboscZamiastPretow(m, false)}`;
    default: return zbrojenie satisfies never;
  }
}

function porownanie(m: PrzebicieWMiejscu): Pick<Sprawdzenie, 'punkt' | 'wartosc' | 'granica'> {
  if (m.rodzaj === 'docisk') return { punkt: '6.7(2)', wartosc: m.sigma, granica: m.fcd };
  const { wynik: { vEd, vEd0, przyLicu, nosnosc: { vRdMax }, zbrojenie }, wykorzystanie: w } = m;

  if (w === przyLicu) return { punkt: '6.4.5(3)', wartosc: vEd0, granica: vRdMax };

  return { punkt: zbrojenie.rodzaj === 'dobrane' ? '6.4.5(1)' : '6.4.4(1)', wartosc: vEd, granica: vEd / w };
}

export function sprawdzeniePrzebicia(p: Plyta, m: PrzebicieWMiejscu): Sprawdzenie {
  const opis = [coZPrzebiciem(m), przyjetePole(m)].filter((s) => s !== null).join(' ');

  return zeZrodlem('EC2-1-1:2008', sprawdzenie({
    id: `przebicie-${idPrzebicia(m)}`, nazwa: `${m.rodzaj === 'docisk' ? 'Docisk' : 'Przebicie'}, ${nazwaPrzebicia(p, m)}`, grupa: 'nosnosc', warunek: 'max', jednostka: 'MPa', x: null, wytezenie: m.wykorzystanie, opis: { dobrze: opis, zle: opis }, ...porownanie(m),
  }));
}

export const wgWykorzystania = (przebicie: readonly PrzebicieWMiejscu[]): PrzebicieWMiejscu[] => przebicie.toSorted((a, b) => b.wykorzystanie - a.wykorzystanie);
