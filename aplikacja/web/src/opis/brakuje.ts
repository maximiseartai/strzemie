import { czyPozar } from '@strzemie/silnik';
import { opisaneWarstwy, type Element, type Teczka } from '@strzemie/strop';
import { slupWStropie } from '../stopa/slup-nad-stopa.ts';
import type { DoDopisania } from './koniec.tsx';
import { zakresSlowami, type OpisStropu, type PozycjaOpisu } from './tresc.ts';
import { wstepneStropu } from './wstepne.ts';

export const RYSUNEK_BELKI = 'Rysunek zbrojenia i wykaz stali. Otwórz ten element i wybierz Drukuj, Rozrysowanie prętów.';

export const RYSUNEK_ELEMENTU = 'Rysunek zbrojenia i wykaz stali. Otwórz ten element i wybierz Drukuj, Rysunek zbrojenia.';

const warstwyJednaLiczba = ({ elementy }: Teczka): boolean =>
  elementy.some((e) => e.rodzaj === 'plyta' && e.plyta.obciazenia.some((o) => o.dzialanie === 'G' && !(o.rodzaj === 'liniowe' && opisaneWarstwy(o))));

function oWymiarach(o: OpisStropu): string[] {
  const bez = o.pozycje.filter((p) => !wstepneStropu(o, p)).map((p) => `poz. ${p.nr}`);

  return bez.length > 0 ? [`Skąd wzięły się wymiary, zanim policzono nośność: ${bez.join(', ')}.`] : [];
}

function zalozenia(o: OpisStropu): string[] {
  const { t } = o;

  return [
    'Opis obiektu: do czego służy, gdzie stoi, gdzie ma dylatacje i co przejmuje wiatr. Program przyjmuje, że góra słupa się nie przesuwa.',
    ...oWymiarach(o),
    ...(t.ustawienia.odpornosc === undefined ? ['Odporność ogniowa. Nie wybrano klasy REI, więc żadna pozycja nie jest sprawdzona w pożarze.'] : []),
    ...(warstwyJednaLiczba(t) ? ['Warstwy podłogi. Ich ciężar wpisano jedną liczbą, więc pokaż grubości i ciężary, z których wynika.'] : []),
  ];
}

function elementu(t: Teczka, e: Element): string[] {
  switch (e.rodzaj) {
    case 'plyta': return [
      RYSUNEK_ELEMENTU, 'Miejsca zakładów na zmianę. Program daje wszystkie w jednym miejscu.',
    ];
    case 'belka': return [
      ...(t.polaczenia.some((p) => p.do.element === e.id && p.do.x !== undefined) ? ['Skręcanie, gdy elementy dochodzą tylko z jednej strony albo mają różne rozpiętości.'] : []),
      RYSUNEK_BELKI,
    ];
    case 'slup': return [...(e.slup.obciazenia.length === 0 ? ['Siły z wyższych kondygnacji i z dachu. Ten słup niesie tylko jeden strop.'] : []), RYSUNEK_ELEMENTU];
    case 'stopa': return [
      ...(e.stopa.ustawienia?.grunt ? [] : ['Opór gruntu. Program przyjął 250 kPa, a prawdziwa wartość jest w badaniach podłoża.']),
      RYSUNEK_ELEMENTU,
    ];
    default: return e satisfies never;
  }
}

function zPretamiWStopie({ t, sily, pozycje }: OpisStropu, { element: e, sztuka }: PozycjaOpisu): boolean {
  const stopy = pozycje.filter((q) => q.element.rodzaj === 'stopa' && (q.element.id === e.id || t.polaczenia.some((p) => p.z.element === e.id && p.do.element === q.element.id)));

  return stopy.some((q) => slupWStropie(t, sily, q.element.id, q.element.id === e.id ? sztuka : q.sztuka) !== null);
}

const doPoprawienia = (p: PozycjaOpisu): string[] => {
  if (p.stan === 'bezPretow') return ['Pręty. Nikt ich jeszcze nie dobrał, więc nośności nie ma.'];

  return p.zle ? ['Najpierw popraw ten element: co najmniej jeden warunek jest przekroczony.'] : [];
};

const pytania = ({ sprawdzenia }: PozycjaOpisu): string[] => sprawdzenia.filter((s) => czyPozar(s.id) && s.przyjete !== undefined).map((s) => s.opis);

const pozaTabela = ({ zebrane }: PozycjaOpisu): string[] =>
  (zebrane.pozaTabela.length > 0 ? [`Obciążenia, których tabela nie sumuje: ${zebrane.pozaTabela.join(', ')}. W obliczeniach są.`] : []);

export function doDopisania(o: OpisStropu, wybrane: ReadonlySet<string>): DoDopisania[] {
  const { t, pozycje, nieliczone } = o;

  return [
    { tytul: 'Założenia', punkty: zalozenia(o) },
    ...pozycje.filter((p) => wybrane.has(p.element.id)).map((p) => ({ tytul: `Poz. ${p.nr}. ${p.nazwa}`, punkty: [...doPoprawienia(p), ...pytania(p), ...pozaTabela(p), ...zakresSlowami(p.rachunek, zPretamiWStopie(o, p)), ...elementu(t, p.element)] })),
    ...nieliczone.map((q) => ({ tytul: q.nazwa, punkty: [q.powod] })),
  ];
}
