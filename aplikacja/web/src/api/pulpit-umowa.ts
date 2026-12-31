/** Co aplikacja na komputer (`aplikacja/pulpit`) mówi stronie. Same typy, bo czytają je oba projekty. */

/** Pozycje menu aplikacji, które wykonuje strona. */
export type Polecenie =
  | 'nowaBelka' | 'nowaKonstrukcja' | 'projekty' | 'przyklady' | 'zapiszDoPliku' | 'skopiujLink' | 'notka' | 'drukuj' | 'zapiszPdf' | 'cofnij' | 'ponow' | 'dokladnosc' | 'agent';

export type Wiadomosc =
  | { polecenie: Polecenie }
  /** Plik otwarty z systemu albo z menu. */
  | { plik: { nazwa: string; tresc: string } }
  /** Część linku od znaku #. */
  | { link: string }
  /** Okno zaraz się zamknie. Czeka krótko na `zapisane`. */
  | { zamykanie: true };

/** Obiekt `window.pulpit`. W przeglądarce go nie ma. */
export interface Pulpit {
  sluchaj(odbierz: (w: Wiadomosc) => void): void;
  /** Zapisuje do PDF to, co strona ma do druku. Miejsce wybiera się w oknie systemu. */
  zapiszPdf(nazwa: string): void;
  zapisane(): void;
}

declare global {
  interface Window {
    pulpit?: Pulpit;
  }
}
