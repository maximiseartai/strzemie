import { PARAMETRY_LICZONE } from '../dane/parametry-krajowe.ts';
import { kolejnePary } from '../krotki.ts';
import { Liczba, podstaw, wpisz } from '../liczba.ts';
import type { Model, Sekcja } from '../model.ts';
import { poleKola } from '../przekroj/prety.ts';
import { pl, polozeniePreta, sprawdzenie, wGore } from '../sgn/wspolne.ts';
import type { Krok, Sprawdzenie } from '../wyniki.ts';
import { PracaTarcz, type Tarcza } from './tarcze.ts';

const NAJDALEJ = { grubosci: 2, mm: 300 } as const;

type Kierunek = 'pionowe' | 'poziome';

interface PretySiatki {
  readonly tarcza: Tarcza;
  readonly srednica: number;
  readonly odstep: number;
  readonly pole: number;
}

export interface WymaganieSiatki {
  readonly pole: number;
  readonly odstep: number;
}

export const wymaganieSiatki = (grubosc: number): WymaganieSiatki => ({
  pole: Math.max(PARAMETRY_LICZONE.tarczaCzesc.polska * grubosc * 1000, PARAMETRY_LICZONE.tarczaNajmniej.polska), odstep: Math.min(NAJDALEJ.grubosci * grubosc, NAJDALEJ.mm),
});

const naMetr = (srednica: number, odstep: number): number => (srednica > 0 ? (1000 * poleKola(srednica)) / odstep : 0);

function pionowe(tarcza: Tarcza, { strzemiona }: Sekcja): PretySiatki {
  const [srednica, odstep] = strzemiona ? [strzemiona.srednica, strzemiona.rozstaw] : [0, Infinity];

  return { tarcza, srednica, odstep, pole: naMetr(srednica, odstep) };
}

function poziome(model: Model, tarcza: Tarcza, sekcja: Sekcja): PretySiatki {
  const boczne = sekcja.prety.filter((p) => polozeniePreta(model, p) === 'bok');
  const wysokosci = [...new Set(sekcja.prety.map((p) => Math.round(p.y)))].toSorted((a, b) => a - b);
  const odstep = Math.max(...kolejnePary(wysokosci).map(([a, b]) => b - a), wysokosci.length > 1 ? 0 : model.geometria.h);
  const srednica = boczne.length > 0 ? Math.min(...boczne.map((p) => Math.sqrt((4 * p.As) / Math.PI))) : 0;

  return { tarcza, srednica, odstep, pole: naMetr(srednica, odstep) };
}

const wykorzystanie = ({ pole, odstep }: PretySiatki, potrzeba: WymaganieSiatki): number => Math.max(potrzeba.pole / pole, odstep / potrzeba.odstep);

const OPIS = {
  pionowe: { id: 'siatkaPionowa', nazwa: 'Strzemiona w tarczy', czego: 'strzemion' },
  poziome: { id: 'siatkaPozioma', nazwa: 'Pręty boczne w tarczy', czego: 'prętów bocznych' },
} as const satisfies Record<Kierunek, { id: string; nazwa: string; czego: string }>;

export const sprawdzSiatke = (kierunek: Kierunek) => ({ model }: { readonly model: Model }, slad?: Krok[]): Sprawdzenie | null => {
  const praca = PracaTarcz.belki(model);

  if (!praca) return null;
  const grubosc = model.geometria.bw;
  const potrzeba = wymaganieSiatki(grubosc);
  const kandydaci = praca.tarcze.flatMap((t) => model.sekcje.filter((s) => s.odX < t.czesc.do - 1e-6 && s.doX > t.czesc.od + 1e-6).map((s) => (kierunek === 'pionowe' ? pionowe(t, s) : poziome(model, t, s))));
  const [pierwszy, ...reszta] = kandydaci;

  if (!pierwszy) return null;
  const n = reszta.reduce((naj, q) => (wykorzystanie(q, potrzeba) > wykorzystanie(naj, potrzeba) ? q : naj), pierwszy);
  const poleDecyduje = potrzeba.pole / n.pole >= n.odstep / potrzeba.odstep;
  const { czego, ...opis } = OPIS[kierunek];
  const { czesc, nazwa } = n.tarcza;
  const srednicaRady = Math.max(8, Math.round(n.srednica));
  const odstepRady = Math.floor(Math.min(potrzeba.odstep, naMetr(srednicaRady, potrzeba.pole)) / 10) * 10;

  if (slad) {
    const { projekt: dane } = { projekt: Liczba.dane(model.projekt) };
    const szerokosc = wpisz(Liczba.zRachunku('Grubość środnika', grubosc, 'mm', [dane.przekroj.h]), 0);
    slad.push({
      symbol: 'A_{s,dbmin}', punkt: '9.7(1)', jednostka: 'mm²/m', wynik: potrzeba.pole, opis: 'Tyle prętów w każdym kierunku musi być przy każdej bocznej powierzchni, żeby rysy w tarczy były wąskie.', wzor: String.raw`A_{s,dbmin} = \max(0{,}001 \cdot b \cdot 1000; 150)`,
      ...podstaw`\max(${wpisz(Liczba.zNormy(PARAMETRY_LICZONE.tarczaCzesc.polska, { norma: 'EC2-1-1:2008', punkt: '9.7(1)' }), 3)} \cdot ${szerokosc} \cdot 1000; ${wpisz(Liczba.zNormy(PARAMETRY_LICZONE.tarczaNajmniej.polska, { norma: 'EC2-1-1:2008', punkt: '9.7(1)' }), 0)})`,
    }, {
      symbol: 'A_{s,db}', punkt: '9.7(1)', jednostka: 'mm²/m', wynik: n.pole, opis: `Tyle jest ${czego} przy jednej powierzchni.`, wzor: String.raw`A_{s,db} = \frac{\pi \cdot \phi^2}{4} \cdot \frac{1000}{s}`,
      ...podstaw`\frac{\pi \cdot ${wpisz(Liczba.zRachunku('Średnica', n.srednica, 'mm', dane.zbrojenie.prety.map((g) => g.srednica)), 0)}^2}{4} \cdot \frac{1000}{${wpisz(Liczba.zRachunku('Odstęp', Number.isFinite(n.odstep) ? n.odstep : 0, 'mm', dane.zbrojenie.prety.map((g) => g.liczba)), 0)}}`,
    }, {
      symbol: 's_{max}', punkt: '9.7(2)', jednostka: 'mm', wynik: potrzeba.odstep, opis: 'Największy odstęp prętów siatki.', wzor: String.raw`s_{max} = \min(2 \cdot b; 300)`, ...podstaw`\min(2 \cdot ${szerokosc}; ${wpisz(Liczba.zNormy(NAJDALEJ.mm, { norma: 'EC2-1-1:2008', punkt: '9.7(2)' }), 0)})`,
    });
  }

  const rada = kierunek === 'pionowe'
    ? `Daj strzemiona ⌀${pl(srednicaRady)} co najwyżej co ${pl(odstepRady)} mm`
    : `Rozłóż na wysokości przy każdym boku pręty ⌀${pl(srednicaRady)} co najwyżej co ${pl(odstepRady)} mm`;

  return sprawdzenie({
    ...opis, grupa: 'konstrukcja', punkt: '9.7(1), (2)', rosnieZObciazeniem: false, x: (czesc.od + czesc.do) / 2,
    ...(poleDecyduje ? { warunek: 'min', jednostka: 'mm²/m', wartosc: n.pole, granica: potrzeba.pole } : { warunek: 'max', jednostka: 'mm', wartosc: n.odstep, granica: potrzeba.odstep }),
    opis: { dobrze: `${nazwa} jest tarczą i ma przy obu bokach dość ${czego}.`, zle: `${nazwa} jest tarczą, więc przy każdym boku potrzebuje ${wGore(potrzeba.pole / 100, 2)} cm²/m ${czego}. ${rada}.` },
  });
};
