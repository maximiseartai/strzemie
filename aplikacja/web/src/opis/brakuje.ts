import { czyPozar } from '@strzemie/silnik';
import type { Element, Teczka } from '@strzemie/strop';
import type { DoDopisania } from './koniec.tsx';
import type { OpisStropu, PozycjaOpisu } from './tresc.ts';

export const RYSUNEK_BELKI = 'Rysunek zbrojenia i wykaz stali. Są w programie po otwarciu tego elementu: Drukuj, a potem Rozrysowanie prętów.';

export const O_SLUPIE = ['Zakotwienie prętów słupa w stopie i ich zakład z prętami wypuszczonymi ze stopy.', 'Rysunek zbrojenia słupa i wykaz stali.'] as const;

export const O_STOPIE = ['Osiadanie, według rozdziału 6.6 normy PN-EN 1997-1.', 'Rysunek zbrojenia stopy i wykaz stali.'] as const;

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

const obciazaBelke = (t: Teczka, id: string): boolean => t.polaczenia.some((p) => p.z.element === id && p.do.x !== undefined);

function elementu(t: Teczka, e: Element): string[] {
  switch (e.rodzaj) {
    case 'plyta': return [
      'Rysunek zbrojenia płyty w rzucie, z miejscami zakładów na zmianę. W opisie jest przekrój wzdłuż pasma i wykaz stali.',
      'Pręty górne nad podciągiem, który biegnie wzdłuż pasma, w narożach i przy swobodnej krawędzi (9.3.1.3 i 9.3.1.4).',
      'Ściany działowe i maszyny, które stoją w jednym miejscu. Pasmo płyty jest obciążone tak samo na całej szerokości.',
    ];
    case 'belka': return [
      ...(obciazaBelke(t, e.id) ? ['Ugięcie belki, na której ten element leży. W rachunku jego podpory się nie przesuwają.'] : []),
      ...(t.polaczenia.some((p) => p.do.element === e.id && p.do.x !== undefined) ? ['Skręcanie, gdy elementy dochodzą tylko z jednej strony albo mają różne rozpiętości.'] : []),
      RYSUNEK_BELKI,
    ];
    case 'slup': return [...(e.slup.obciazenia.length === 0 ? ['Siły z wyższych kondygnacji i z dachu. Ten słup niesie tylko jeden strop.'] : []), ...O_SLUPIE];
    case 'stopa': return [
      ...(e.stopa.ustawienia?.grunt ? [] : ['Opór gruntu. Program przyjął 250 kPa, a prawdziwa wartość jest w badaniach podłoża.']),
      ...O_STOPIE,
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
    ...pozycje.filter((p) => wybrane.has(p.element.id)).map((p) => ({ tytul: `Poz. ${p.nr}. ${p.nazwa}`, punkty: [...doPoprawienia(p), ...pytania(p), ...pozaTabela(p), ...elementu(t, p.element)] })),
    ...nieliczone.map((q) => ({ tytul: q.nazwa, punkty: [q.powod] })),
  ];
}
