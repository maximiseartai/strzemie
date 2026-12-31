import type { IdPomylki } from './pomylki.ts';
import { wyraznieMniej, type SkutekPomylki, type Werdykt } from './skutek.ts';

type StalyWerdykt = Exclude<Werdykt, 'bezOstrzezenia'>;

const OGOLNE: Record<StalyWerdykt, string> = {
  nieUniesie: 'Nie uniesie tego, co ma nieść według projektu.',
  raczejNieUniesie: 'Raczej nie uniesie tego, co ma nieść według projektu.',
  dopokiNiePeknie: 'Będzie stać, dopóki beton nie pęknie. Potem spadnie od razu, bo rysy nie ma co zszyć.',
  nieWiadomo: 'Nie wiadomo, czy uniesie to, co ma nieść według projektu. Cały zapas zniknął.',
  osobnePrzesla: 'Pęknie nad podporą i zacznie pracować jak osobne belki. Raczej nie spadnie, ale mocno się ugnie.',
  szerokaRysa: 'Nie spadnie, ale otworzy się szeroka rysa.',
  uniesieMniej: 'Uniesie wyraźnie mniej. Zanim pęknie, ostrzeże rysami i ugięciem.',
  szerszeRysy: 'Uniesie prawie tyle samo, ale rysy będą wyraźnie szersze.',
  prawieNic: 'Prawie nic się nie zmieni.',
};

const WLASNE: Record<IdPomylki, Partial<Record<StalyWerdykt, string>>> = {
  gorneNaDole: {
    nieUniesie: 'Nie uniesie tego, co ma nieść według projektu. Pręty leżą tam, gdzie belka jest ściskana, a po stronie rozciąganej prawie ich nie ma.',
    raczejNieUniesie: 'Raczej nie uniesie tego, co ma nieść według projektu. Pręty leżą tam, gdzie belka jest ściskana.',
    szerokaRysa: 'Nie spadnie, bo przęsła przejmą część pracy, ale nad podporą otworzy się szeroka rysa.',
  },
  coDrugieStrzemie: {
    prawieNic: 'Prawie nic się nie zmieni. Zanim ta belka pęknie, pręty popłyną, więc ostrzeże rysami i ugięciem.',
  },
  zgubionyPret: {
    prawieNic: 'Prawie nic się nie zmieni. Pozostałe pręty wystarczą.',
  },
  pretyOsiadly: {
    uniesieMniej: 'Uniesie wyraźnie mniej, bo w niskiej belce liczy się każdy centymetr. Zanim pęknie, ostrzeże.',
  },
  slabszyBeton: {
    prawieNic: 'Prawie nic się nie zmieni. O sile tej belki decydują pręty, a nie beton.',
  },
};

const TAKZE_BEZ_POMYLKI = 0.1;

const ZDANIE_BEZ_OBIETNICY: Partial<Record<StalyWerdykt, string>> = { uniesieMniej: 'Uniesie wyraźnie mniej.', szerszeRysy: 'Uniesie prawie tyle samo, ale rysy będą wyraźnie szersze.', prawieNic: 'Prawie nic się nie zmieni.' };

const SAMA_SIEBIE = 'Nie uniesie nawet własnego ciężaru. Spadnie, gdy tylko zabraknie szalunku.';

const OKRAGLO = 5;

const PRZYPADKOW = 10;

const procent = (mnoznik: number): number => OKRAGLO * Math.round((100 * mnoznik) / OKRAGLO);

const malaLitera = (zdanie: string): string => zdanie.charAt(0).toLowerCase() + zdanie.slice(1);

function bezOstrzezenia({ przed, po }: SkutekPomylki): string {
  const ile = Math.round(PRZYPADKOW * po.rozklad.bezOstrzezenia);
  const uniesie = wyraznieMniej(przed.rozklad, po.rozklad) ? 'Uniesie wyraźnie mniej i' : 'Uniesie prawie tyle samo, ale';

  return `${uniesie} ${ile === PRZYPADKOW ? 'prawie zawsze' : `w ${ile} ${ile === 1 ? 'przypadku' : 'przypadkach'} na ${PRZYPADKOW}`} pęknie bez ostrzeżenia.`;
}

export function zdanieSkutku(skutek: SkutekPomylki): string {
  const { pomylka, werdykt, po } = skutek;

  if (po.rozklad.mediana === 0) return SAMA_SIEBIE;

  if (werdykt === 'bezOstrzezenia') return bezOstrzezenia(skutek);

  if (po.rozklad.bezOstrzezenia >= TAKZE_BEZ_POMYLKI && ZDANIE_BEZ_OBIETNICY[werdykt]) return `${ZDANIE_BEZ_OBIETNICY[werdykt]} Bez ostrzeżenia może pęknąć także belka z projektu.`;

  return WLASNE[pomylka][werdykt] ?? OGOLNE[werdykt];
}

export function zdanieLiczby({ przed, po: { rozklad, zakres, miarka: { wMiarce, powody } } }: SkutekPomylki): string {
  const bezPomylki = procent(przed.rozklad.mediana);

  if (rozklad.mediana === 0) return `Bez pomyłki pęka dopiero przy około ${bezPomylki}% obciążenia z projektu.`;

  const [od, dokad] = [procent(zakres[0]), procent(zakres[1])];

  if (!wMiarce) return `Pęknie gdzieś między ${od} a ${dokad}% obciążenia z projektu, a bez pomyłki przy około ${bezPomylki}%. Zakres jest szeroki, bo ${malaLitera(powody[0]!)}`;

  return `Pęknie przy około ${procent(rozklad.mediana)}% obciążenia z projektu, w 9 przypadkach na 10 między ${od} a ${dokad}%. Bez pomyłki przy około ${bezPomylki}%.`;
}
