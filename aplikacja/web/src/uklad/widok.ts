/** Skąd patrzy kamera na konstrukcję i kiedy podjeżdża. W trakcie rysowania obraz stoi, a rusza się dopiero wtedy, gdy coś przestało się mieścić. */
import { useUklad } from '../stan/uklad.ts';
import type { IdWidoku } from '../scena/kadr.ts';
import { caloscSieMiesci, gdyDojedzie, nieCzekajNaDojazd, obrazUstawionyRecznie, patrzZ, poleRysunku, rysujNaObrazie, stanObraz, ustawNoweMiejsce, ustawObraz, useKamera, wrocDoCalosci } from '../kamera/ekran.ts';
import type { Ogladane, Okno } from '../kamera/prawo.ts';
import { katyKamery, KIERUNKI_KAMERY, rzut } from '../kamera/rzut.ts';
import { samRygiel } from '@strzemie/edycja/uklad';
import { naroznikiOsi } from './osie.ts';
import { razemZKopia } from './kopia.ts';
import { ogladanyUklad } from './rozmieszczenie.ts';
import { rysowanie, ustaw } from './stan.ts';
import { widoczny } from './wynik.ts';
import { rzedna } from './Nakladka.tsx';

const NA_NASTEPNY_PRET = 0.75;

const ZA_BLISKO_BRZEGU = 0.08;

/** Obraz stoi przy pręcie, który przed chwilą był otwarty jak belka, więc odjeżdża od niego, zamiast przeskoczyć. */
let przyPrecie = false;

function odjedzOdPreta(): boolean {
  const byl = przyPrecie;
  przyPrecie = false;

  return byl;
}

let okno: Okno = { szer: 800, wys: 600, lewo: 0, prawo: 0, dol: 0 };

let waski = false;

let ostatnia: { klucz: readonly unknown[]; rzecz: Ogladane } | null = null;

function rzeczNaEkranie(): Ogladane | null {
  const otwarty = useUklad.getState().uklad;

  if (!otwarty) return null;
  const uklad = razemZKopia(otwarty);
  const { otwierany, wykres, pokaz, narzedzie, osie } = rysowanie();
  const rysuje = narzedzie === 'pret';
  const klucz = [uklad, otwierany, wykres, pokaz, waski, rysuje, osie];

  if (ostatnia && klucz.every((v, i) => v === ostatnia!.klucz[i])) return ostatnia.rzecz;
  // Wykres zakrywa linie wymiarowe, więc kadr nie trzyma dla nich miejsca.
  const rzecz = otwierany === null ? ogladanyUklad(widoczny(uklad), { waski, nalozone: wykres ? rzedna(uklad, waski) + 24 : 0, zWymiarami: wykres === null, rysuje, zOsiami: naroznikiOsi(osie) }) : ogladanyUklad(samRygiel(uklad, otwierany), { waski, nalozone: 0, zWymiarami: true });
  ostatnia = { klucz, rzecz };

  return rzecz;
}

const strona = () => {
  const { widok } = rysowanie();

  return katyKamery(widok ? KIERUNKI_KAMERY[widok] : useKamera.getState());
};

export function ustawMiejsce(nowe: Okno, naWaskim: boolean, { pierwszyRaz, krawedzWReku }: { pierwszyRaz: boolean; krawedzWReku: boolean }): void {
  okno = nowe;
  waski = naWaskim;
  const rzecz = rzeczNaEkranie();

  if (!rzecz) return;

  if (pierwszyRaz && odjedzOdPreta()) {
    ustawObraz(okno, rzecz, { plynnie: true });

    return patrzZ(strona());
  }

  if (pierwszyRaz) {
    ustawObraz(okno, rzecz, { krawedzWReku: true });

    return stanObraz(strona());
  }

  // Zmiana wysokości paska w trakcie rysowania nie może ruszyć obrazu, w który ktoś właśnie celuje.
  const celuje = rysowanie().narzedzie === 'pret';
  ustawNoweMiejsce(okno, rzecz, { krawedzWReku, obrazStoi: celuje });

  if (celuje) podjedzGdyTrzeba();
}

export function odswiezObraz(): void {
  const rzecz = rzeczNaEkranie();

  if (rzecz) ustawObraz(okno, rzecz, { obrazStoi: true });
}

/** Cała konstrukcja z tej strony, z której ktoś na nią patrzy. */
export function pokazCalosc(odRazu = false): void {
  // Obraz właśnie podjeżdża do pręta, który za chwilę otworzy się jak belka.
  if (!useUklad.getState().uklad || rysowanie().otwierany !== null) return;
  odswiezObraz();
  (odRazu ? stanObraz : patrzZ)(strona());
}

export function patrz(widok: IdWidoku): void {
  ustaw({ widok });
  pokazCalosc();
}

function piszePrzyBrzegu(): boolean {
  const { narzedzie, od } = rysowanie();

  if (narzedzie !== 'pret' || !od) return false;
  const [x, y] = rzut(useKamera.getState())(od);
  const p = poleRysunku();
  const luz = ZA_BLISKO_BRZEGU * Math.min(p.x1 - p.x0, p.y1 - p.y0);

  return x < p.x0 + luz || x > p.x1 - luz || y < p.y0 + luz || y > p.y1 - luz;
}

export function podjedzGdyTrzeba(): void {
  const { uklad } = useUklad.getState();

  if (!uklad || rysowanie().otwierany !== null) return;
  odswiezObraz();

  const zaczynaPierwszy = uklad.prety.length === 0 && rysowanie().od !== null && rysowanie().kopia === null;

  if (piszePrzyBrzegu() || (!zaczynaPierwszy && !obrazUstawionyRecznie() && !caloscSieMiesci())) wrocDoCalosci();
}

export function wezPioro(wReku: boolean, miesciSieNaKartce: boolean): void {
  rysujNaObrazie(!wReku ? null : miesciSieNaKartce ? 1 : NA_NASTEPNY_PRET);

  if (!wReku) podjedzGdyTrzeba();
}

/** Sam pręt na środku, zanim otworzy się jak belka. */
export function podjedzDoPreta(potem: () => void): void {
  const rzecz = rzeczNaEkranie();

  if (!rzecz) return potem();
  przyPrecie = true;
  ustawObraz(okno, rzecz, { plynnie: true });
  wrocDoCalosci();
  gdyDojedzie(potem);
}

export function zaniechajPodjazdu(): void {
  przyPrecie = false;
  nieCzekajNaDojazd();
  ustaw({ otwierany: null });
  pokazCalosc();
}
