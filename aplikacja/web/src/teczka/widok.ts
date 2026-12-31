/** Skąd patrzy kamera na strop. Miejsce jest zawsze na strop rozsunięty, więc klik w podłogę nie rusza obrazu pod kursorem. */
import type { Teczka } from '@strzemie/strop';
import { useTeczka } from '../stan/teczka.ts';
import type { IdWidoku } from '../scena/kadr.ts';
import { patrzZ, stanObraz, ustawNoweMiejsce, ustawObraz, useKamera, wyrownajObraz } from '../kamera/ekran.ts';
import type { Katy, Marginesy, Okno } from '../kamera/prawo.ts';
import { rownolegle, trojkatyPudla, type OgladaneRownolegle } from '../kamera/rownolegla.ts';
import { katyKamery, rzut as rzutKamery } from '../kamera/rzut.ts';
import { poleTekstu } from '../ui/etykiety.ts';
import { bryly } from './geometria.ts';
import { uchwytGrubosci } from './grubosc.ts';
import { silyStropu, strop, ustaw } from './stan.ts';

let okno: Okno = { szer: 800, wys: 600, lewo: 0, prawo: 0, dol: 0 };

let naRzucie = false;

let naTelefonie = false;

/** Dłuższy bok hali leży na rzucie poziomo, więc strop z podciągami w poprzek jest obrócony. */
export const jestObrocony = (rzut: { x0: number; x1: number; z0: number; z1: number }): boolean => rzut.z1 - rzut.z0 > rzut.x1 - rzut.x0 + 1e-6;

export const kierunek = (id: IdWidoku, obrot: boolean): Katy => {
  const baza = obrot ? -Math.PI / 2 : 0;

  return { gora: { obrot: baza, wzniesienie: Math.PI / 2 }, start: { obrot: baza + (obrot ? 0.6 : -0.6), wzniesienie: 0.42 }, bok: { obrot: baza, wzniesienie: 0 }, przod: { obrot: baza + Math.PI / 2, wzniesienie: 0 } }[id];
};

export const WIDOKI_STROPU: readonly IdWidoku[] = ['start', 'bok', 'przod', 'gora'];

/** Miejsce na opisy wokół rysunku, px. Na rzucie stoją tam osie i wymiary. */
const MARGINESY: Record<'rzut' | 'bryly', { duzy: Marginesy; telefon: Marginesy }> = {
  rzut: { duzy: { lewo: 148, prawo: 48, gora: 104, dol: 48 }, telefon: { lewo: 108, prawo: 28, gora: 76, dol: 20 } },
  bryly: { duzy: { lewo: 72, prawo: 104, gora: 56, dol: 56 }, telefon: { lewo: 36, prawo: 28, gora: 36, dol: 24 } },
};

interface NaEkranie {
  obrot: boolean;
  rzecz: OgladaneRownolegle;
}

export function ogladanyStrop(teczka: Teczka, rzut: boolean, waski: boolean, rozsuniecie: number, telefon = waski): NaEkranie | null {
  const sily = silyStropu(teczka);

  if (!sily.ok || teczka.elementy.length === 0) return null;
  const rozsuniety = bryly(teczka, sily, rzut ? 0 : 1);
  const { naroza, rzut: { x0, x1, z0, z1 } } = rozsuniety;
  const ulozenia = rzut ? [] : [rozsuniety, bryly(teczka, sily, 0)];
  const obrot = jestObrocony({ x0, x1, z0, z1 });
  const { elementy } = bryly(teczka, sily, rzut ? 0 : rozsuniecie);
  const [od, dokad] = [{ x: x0, y: 0, z: z0 }, { x: x1, y: 0, z: z1 }];

  return {
    obrot,
    rzecz: rownolegle({
      punkty: rzut ? [od, dokad] : naroza, czesci: rzut ? trojkatyPudla(od, dokad) : elementy.flatMap((e) => trojkatyPudla(e.od, e.do)),
      marginesy: MARGINESY[rzut ? 'rzut' : 'bryly'][waski ? 'telefon' : 'duzy'],
      znacznik: rzut ? null : { telefon, nadDolemRysunku: 0, widoki: WIDOKI_STROPU.map((id) => kierunek(id, obrot)), napisy: (k) => ulozenia.flatMap((b) => uchwytGrubosci(teczka, b, rzutKamery(k)) ?? []).map((q) => poleTekstu(q.podpis)) },
      naciagniecie: waski ? 10 : 20, najwiecejPxNaMetr: 90, najmniejszyWycinek: 1,
    }),
  };
}

let ostatnia: { klucz: readonly unknown[]; strop: NaEkranie | null } | null = null;

function naEkranie(): NaEkranie | null {
  const { teczka } = useTeczka.getState();
  const waski = okno.szer - okno.lewo - okno.prawo < 600;
  const { rozsuniecie } = strop();
  const klucz = [teczka, naRzucie, waski, naTelefonie, rozsuniecie];

  if (!ostatnia || klucz.some((v, i) => v !== ostatnia!.klucz[i])) ostatnia = { klucz, strop: teczka && ogladanyStrop(teczka, naRzucie, waski, rozsuniecie, naTelefonie) };

  return ostatnia.strop;
}

function strona(obrot: boolean): Katy {
  const { kamera } = strop();

  return naRzucie ? kierunek('gora', obrot) : kamera ? kierunek(kamera, obrot) : katyKamery(useKamera.getState());
}

export function ustawMiejsce(nowe: Okno, { rzut, telefon }: { rzut: boolean; telefon: boolean }, { pierwszyRaz, krawedzWReku }: { pierwszyRaz: boolean; krawedzWReku: boolean }): void {
  const innyWidok = rzut !== naRzucie && !pierwszyRaz;
  okno = nowe;
  naTelefonie = telefon;
  naRzucie = rzut;
  const s = naEkranie();

  if (!s) return;

  if (innyWidok) ustawObraz(okno, s.rzecz, { plynnie: true });
  else ustawNoweMiejsce(okno, s.rzecz, { krawedzWReku: krawedzWReku || pierwszyRaz });

  if (pierwszyRaz) stanObraz(strona(s.obrot));
  else if (innyWidok) patrzZ(strona(s.obrot));
}

export function odswiezObraz(wReku: boolean): void {
  const s = naEkranie();

  if (!s) return;
  ustawObraz(okno, s.rzecz, { obrazStoi: true });

  if (!wReku) wyrownajObraz();
}

export function pokazCalosc(): void {
  const s = naEkranie();

  if (!s) return;
  ustawObraz(okno, s.rzecz, { obrazStoi: true });
  patrzZ(strona(s.obrot));
}

export function patrz(kamera: IdWidoku): void {
  ustaw({ kamera });
  pokazCalosc();
}
