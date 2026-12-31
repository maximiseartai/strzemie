/** Jedyne miejsce, w którym strona wie, że działa w aplikacji na komputer: menu, pliki i linki z systemu. W przeglądarce nic się tu nie dzieje. */
import { nowaBelka, otworzOkno, otworzPlik, otworzPrzyklady, skopiujLinkDoBelki, wszystkoNaLiscie, zapisz, zapiszDoPliku } from './zapis.ts';
import { nazwaPliku } from './klient.ts';
import { drukuj, gdyKartkiGotowe } from '../druk/gotowosc.ts';
import { powiadom } from './powiadomienia.tsx';
import type { Polecenie, Pulpit } from './pulpit-umowa.ts';
import { historia } from '../powloka/historia.ts';
import { piszeTekst } from '../powloka/skroty.ts';
import { dokument } from '../stan/dokument.ts';
import { zatwierdzPole } from '../stan/niezatwierdzone.ts';
import { useWidok } from '../stan/widok.ts';
import { wydruk } from '../stan/wydruk.ts';

const PISZE_DALEJ_W_POLU = new Set<Polecenie>(['cofnij', 'ponow']);

const pulpit = (globalThis as { pulpit?: Pulpit }).pulpit;

export const zapiszPdf = pulpit ? (nazwa: string): void => gdyKartkiGotowe(() => pulpit.zapiszPdf(nazwaPliku(nazwa, 'pdf'))) : null;

/** Notka, rozrysowanie prętów i kartki z zadaniem. Tylko te ekrany mają kartki do druku. */
const saKartki = (): boolean => document.querySelector('[role="dialog"] [role="region"][aria-label^="Podgląd"]') !== null;

/** @param otworzNotke notka jest stanem układu, więc otwiera ją on */
export function sluchajPulpitu(otworzNotke: () => void): void {
  /** Bez kartek na ekranie najpierw otwiera notkę, żeby było widać, co pójdzie na papier. */
  const zKartkami = (zrob: () => void): void => {
    if (saKartki()) zrob();
    else if (wydruk() !== null) otworzNotke();
    else powiadom({ tytul: 'Najpierw coś narysuj' });
  };
  /** W polu tekstowym cofa się pisanie, a wszędzie indziej zmiana w projekcie. Tak samo rozdziela to skrót klawiszowy. */
  const wHistorii = (co: 'cofnij' | 'ponow'): void => {
    if (piszeTekst(document.activeElement)) document.execCommand(co === 'cofnij' ? 'undo' : 'redo');
    else historia()[co]();
  };
  const POLECENIA: Record<Polecenie, () => void> = {
    nowaBelka: () => void nowaBelka(),
    nowaKonstrukcja: () => useWidok.setState({ strona: 'nowa' }),
    projekty: otworzOkno,
    przyklady: otworzPrzyklady,
    zapiszDoPliku,
    skopiujLink: () => void skopiujLinkDoBelki(),
    notka: () => zKartkami(() => {}),
    drukuj: () => zKartkami(drukuj),
    zapiszPdf: () => zKartkami(() => zapiszPdf?.(dokument().tresc.nazwa)),
    cofnij: () => wHistorii('cofnij'),
    ponow: () => wHistorii('ponow'),
    dokladnosc: () => useWidok.setState({ strona: 'sprawdzenie' }),
    agent: () => useWidok.setState({ strona: 'agent' }),
  };
  pulpit?.sluchaj((w) => {
    if (!('polecenie' in w) || !PISZE_DALEJ_W_POLU.has(w.polecenie)) zatwierdzPole();

    if ('polecenie' in w) POLECENIA[w.polecenie]();
    else if ('plik' in w) void otworzPlik(new File([w.plik.tresc], w.plik.nazwa));
    else if ('link' in w) location.hash = w.link;
    else void zapisz().finally(() => pulpit.zapisane(wszystkoNaLiscie()));
  });
}
