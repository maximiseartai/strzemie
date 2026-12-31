/** Kiedy obraz podjeżdża. W trakcie ciągnięcia stoi pod ręką, a po puszczeniu całość znowu mieści się w wolnym miejscu. */
import type { Powierzchnia } from '@strzemie/powierzchnie';
import { usePowierzchnia } from '../stan/powierzchnia.ts';
import type { IdWidoku } from '../scena/kadr.ts';
import { patrzZ, stanObraz, ustawNoweMiejsce, ustawObraz, useKamera, wyrownajObraz } from '../kamera/ekran.ts';
import type { Ogladane, Okno } from '../kamera/prawo.ts';
import { katyKamery, KIERUNKI_KAMERY } from '../kamera/rzut.ts';
import { ogladanaPowierzchnia } from './kadr.ts';
import { ekran, ustaw } from './stan.ts';

let okno: Okno = { szer: 800, wys: 600, lewo: 0, prawo: 0, dol: 0 };

let telefon = false;

/** Z czego się zaczyna: ścianę widać na wprost, a płytę z ukosa, bo dopiero wtedy widać, że się ugina. */
export const widokStartowy = (praca: 'tarcza' | 'plyta', pustaKartka: boolean): IdWidoku => (praca === 'tarcza' ? 'bok' : pustaKartka ? 'gora' : 'start');

let ostatnia: { p: Powierzchnia; telefon: boolean; rzecz: Ogladane } | null = null;

function rzeczNaEkranie(): Ogladane | null {
  const { powierzchnia: p } = usePowierzchnia.getState();

  if (!p) return null;

  if (ostatnia?.p !== p || ostatnia.telefon !== telefon) ostatnia = { p, telefon, rzecz: ogladanaPowierzchnia(p, telefon) };

  return ostatnia.rzecz;
}

const strona = () => {
  const { widok } = ekran();

  return katyKamery(widok ? KIERUNKI_KAMERY[widok] : useKamera.getState());
};

export function ustawMiejsce(nowe: Okno, naTelefonie: boolean, { pierwszyRaz, krawedzWReku }: { pierwszyRaz: boolean; krawedzWReku: boolean }): void {
  okno = nowe;
  telefon = naTelefonie;
  const rzecz = rzeczNaEkranie();

  if (!rzecz) return;
  ustawNoweMiejsce(okno, rzecz, { krawedzWReku: krawedzWReku || pierwszyRaz });

  if (pierwszyRaz) stanObraz(strona());
}

export function odswiezObraz(wReku: boolean): void {
  const rzecz = rzeczNaEkranie();

  if (!rzecz) return;
  ustawObraz(okno, rzecz, { obrazStoi: true });

  if (!wReku) wyrownajObraz();
}

export function pokazCalosc(odRazu = false): void {
  const rzecz = rzeczNaEkranie();

  if (!rzecz) return;
  ustawObraz(okno, rzecz, { obrazStoi: true });
  (odRazu ? stanObraz : patrzZ)(strona());
}

export function patrz(widok: IdWidoku): void {
  ustaw({ widok });
  pokazCalosc();
}
