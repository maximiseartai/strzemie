import { czyPozar } from '@strzemie/silnik';
import type { Element, Teczka } from '@strzemie/strop';
import type { DoDopisania } from './koniec.tsx';
import { zakresSlowami, type OpisStropu, type PozycjaOpisu } from './tresc.ts';

export const RYSUNEK_BELKI = 'Rysunek zbrojenia i wykaz stali. Są w programie po otwarciu tego elementu: Drukuj, a potem Rozrysowanie prętów.';

export const RYSUNEK_SLUPA = 'Rysunek zbrojenia słupa i wykaz stali.';

export const RYSUNEK_STOPY = 'Rysunek zbrojenia stopy i wykaz stali.';

const warstwyJednaLiczba = ({ elementy }: Teczka): boolean =>
  elementy.some((e) => e.rodzaj === 'plyta' && e.plyta.obciazenia.some((o) => o.dzialanie === 'G' && !(o.rodzaj === 'liniowe' && o.zeStropu)));

function zalozenia(t: Teczka): string[] {
  return [
    'Opis obiektu: do czego służy, gdzie stoi, gdzie ma dylatacje i co przejmuje wiatr. Program przyjmuje, że góra słupa się nie przesuwa.',
    'Skąd wzięły się wymiary, zanim policzono nośność: z rozpiętości i z momentu wstępnego.',
    ...(t.ustawienia.odpornosc === undefined ? ['Odporność ogniowa. Nie wybrano klasy REI, więc żadna pozycja nie jest sprawdzona w pożarze.'] : []),
    ...(warstwyJednaLiczba(t) ? ['Warstwy podłogi. Ich ciężar wpisano jedną liczbą, więc pokaż grubości i ciężary, z których wynika.'] : []),
  ];
}

function elementu(t: Teczka, e: Element): string[] {
  switch (e.rodzaj) {
    case 'plyta': return [
      'Rysunek zbrojenia płyty w rzucie, z miejscami zakładów na zmianę. W opisie jest przekrój wzdłuż pasma i wykaz stali.',
    ];
    case 'belka': return [
      ...(t.polaczenia.some((p) => p.do.element === e.id && p.do.x !== undefined) ? ['Skręcanie, gdy elementy dochodzą tylko z jednej strony albo mają różne rozpiętości.'] : []),
      RYSUNEK_BELKI,
    ];
    case 'slup': return [...(e.slup.obciazenia.length === 0 ? ['Siły z wyższych kondygnacji i z dachu. Ten słup niesie tylko jeden strop.'] : []), RYSUNEK_SLUPA];
    case 'stopa': return [
      ...(e.stopa.ustawienia?.grunt ? [] : ['Opór gruntu. Program przyjął 250 kPa, a prawdziwa wartość jest w badaniach podłoża.']),
      RYSUNEK_STOPY,
    ];
    default: return e satisfies never;
  }
}

const doPoprawienia = (p: PozycjaOpisu): string[] => {
  if (p.stan === 'bezPretow') return ['Pręty. Nikt ich jeszcze nie dobrał, więc nośności nie ma.'];

  return p.zle ? ['Najpierw popraw ten element: co najmniej jeden warunek jest przekroczony.'] : [];
};

const pytania = ({ sprawdzenia }: PozycjaOpisu): string[] => sprawdzenia.filter((s) => czyPozar(s.id) && s.przyjete !== undefined).map((s) => s.opis);

const pozaTabela = ({ zebrane }: PozycjaOpisu): string[] =>
  (zebrane.pozaTabela.length > 0 ? [`Obciążenia, których tabela nie sumuje: ${zebrane.pozaTabela.join(', ')}. W obliczeniach są.`] : []);

export function doDopisania({ t, pozycje, nieliczone }: OpisStropu, wybrane: ReadonlySet<string>): DoDopisania[] {
  return [
    { tytul: 'Założenia', punkty: zalozenia(t) },
    ...pozycje.filter((p) => wybrane.has(p.element.id)).map((p) => ({ tytul: `Poz. ${p.nr}. ${p.nazwa}`, punkty: [...doPoprawienia(p), ...pytania(p), ...pozaTabela(p), ...zakresSlowami(p.rachunek), ...elementu(t, p.element)] })),
    ...nieliczone.map((q) => ({ tytul: q.nazwa, punkty: [q.powod] })),
  ];
}
