import { czyPozar } from '@strzemie/silnik';
import { opisaneWarstwy, type Element, type Teczka } from '@strzemie/strop';
import { dlaCzytelnika } from '../notka/dla-czytelnika.ts';
import { slupWStropie } from '../stopa/slup-nad-stopa.ts';
import { autor, czytelnik, type Luka, type LukiPozycji } from './koniec.tsx';
import { lukiZakresu, type OpisStropu, type PozycjaOpisu } from './tresc.ts';
import { wstepneStropu } from './wstepne.ts';

export const RYSUNKI_CALOSCI = autor('Rysunki zbrojenia i zbiorczy wykaz stali: Drukuj, Rysunki zbrojenia.');

export const RYSUNEK_ELEMENTU = autor('Rysunek zbrojenia i wykaz stali: Drukuj, Rysunek zbrojenia.');

export const PRZEKROCZONY = autor('Najpierw popraw ten element: co najmniej jeden warunek jest przekroczony.');

const warstwyJednaLiczba = ({ elementy }: Teczka): boolean =>
  elementy.some((e) => e.rodzaj === 'plyta' && e.plyta.obciazenia.some((o) => o.dzialanie === 'G' && !(o.rodzaj === 'liniowe' && opisaneWarstwy(o))));

function oWymiarach(o: OpisStropu): Luka[] {
  const bez = o.pozycje.filter((p) => !wstepneStropu(o, p)).map((p) => `poz. ${p.nr}`);

  return bez.length > 0 ? [autor(`Skąd wzięły się wymiary, zanim policzono nośność: ${bez.join(', ')}.`)] : [];
}

function zalozenia(o: OpisStropu): Luka[] {
  const { t } = o;

  return [
    { dlaAutora: 'Opis obiektu: do czego służy, gdzie stoi, gdzie ma dylatacje i co przejmuje wiatr.', dlaCzytelnika: 'Obliczenia nie obejmują sił poziomych i stateczności całego budynku. Przyjęto, że góra słupa się nie przesuwa.' },
    ...oWymiarach(o),
    ...(t.ustawienia.odpornosc === undefined ? [{ dlaAutora: 'Odporność ogniowa. Wybierz klasę REI w danych stropu, jeśli projekt jej wymaga.', dlaCzytelnika: 'Nośności w pożarze nie sprawdzono.' }] : []),
    ...(warstwyJednaLiczba(t) ? [autor('Warstwy podłogi. Ich ciężar wpisano jedną liczbą, więc pokaż grubości i ciężary, z których wynika.')] : []),
    RYSUNKI_CALOSCI,
  ];
}

function elementu(t: Teczka, e: Element): Luka[] {
  switch (e.rodzaj) {
    case 'plyta': return [{ dlaAutora: 'Zakłady prętów są na rysunku w jednym miejscu. Przesuń je na zmianę.', dlaCzytelnika: 'Zakłady prętów przyjęto w jednym miejscu, bez rozsunięcia na zmianę.' }];
    case 'belka': return t.polaczenia.some((p) => p.do.element === e.id && p.do.x !== undefined) ? [{ dlaAutora: 'Skręcanie, gdy elementy dochodzą tylko z jednej strony albo mają różne rozpiętości.', dlaCzytelnika: 'Nie policzono skręcania od elementów, które dochodzą tylko z jednej strony albo mają różne rozpiętości.' }] : [];
    case 'slup': return e.slup.obciazenia.length === 0 ? [{ dlaAutora: 'Siły z wyższych kondygnacji i z dachu, jeśli są. Ten słup niesie tylko jeden strop.', dlaCzytelnika: 'Słup niesie tylko ten jeden strop, bez wyższych kondygnacji i dachu.' }] : [];
    case 'stopa': return e.stopa.ustawienia?.grunt ? [] : [{ dlaAutora: 'Opór gruntu. Wpisz wynik z badań podłoża, bo program przyjął 250 kPa.', dlaCzytelnika: 'Opór gruntu przyjęto równy 250 kPa, bez badań podłoża.' }];
    default: return e satisfies never;
  }
}

function zPretamiWStopie({ t, sily, pozycje }: OpisStropu, { element: e, sztuka }: PozycjaOpisu): boolean {
  const stopy = pozycje.filter((q) => q.element.rodzaj === 'stopa' && (q.element.id === e.id || t.polaczenia.some((p) => p.z.element === e.id && p.do.element === q.element.id)));

  return stopy.some((q) => slupWStropie(t, sily, q.element.id, q.element.id === e.id ? sztuka : q.sztuka) !== null);
}

const doPoprawienia = (p: PozycjaOpisu): Luka[] => {
  if (p.stan === 'bezPretow') return [{ dlaAutora: 'Pręty. Nikt ich jeszcze nie dobrał, więc nośności nie ma.', dlaCzytelnika: 'Nośności nie sprawdzono, bo zbrojenie nie jest dobrane.' }];

  return p.zle ? [PRZEKROCZONY] : [];
};

function dlaObu(tekst: string): Luka[] {
  const naKartce = dlaCzytelnika(tekst);

  return naKartce === '' ? [autor(tekst)] : [autor(tekst), czytelnik(naKartce)];
}

export const pytaniaOPozar = (sprawdzenia: PozycjaOpisu['sprawdzenia']): Luka[] => sprawdzenia.filter((s) => czyPozar(s.id) && s.przyjete !== undefined).flatMap((s) => dlaObu(s.opis));

const pozaTabela = ({ zebrane }: PozycjaOpisu): Luka[] =>
  (zebrane.pozaTabela.length > 0 ? [czytelnik(`Tabela zebrania obciążeń nie sumuje: ${zebrane.pozaTabela.join(', ')}. Obliczenia je uwzględniają.`)] : []);

export function lukiStropu(o: OpisStropu, wybrane: ReadonlySet<string>): LukiPozycji[] {
  const { t, pozycje, nieliczone } = o;

  return [
    { tytul: 'Założenia', luki: zalozenia(o) },
    ...pozycje.filter((p) => wybrane.has(p.element.id)).map((p) => ({ tytul: `Poz. ${p.nr}. ${p.nazwa}`, luki: [...doPoprawienia(p), ...pytaniaOPozar(p.sprawdzenia), ...pozaTabela(p), ...lukiZakresu(p.rachunek, zPretamiWStopie(o, p)), ...elementu(t, p.element)] })),
    ...nieliczone.map((q) => ({ tytul: q.nazwa, luki: dlaObu(q.powod) })),
  ];
}
