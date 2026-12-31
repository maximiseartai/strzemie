import { create } from 'zustand';
import { mniejRuchu } from '../stan/zniszczenie.ts';
import { gest } from '../ui/gest.ts';
import { krzywa } from './krzywa.ts';
import { RuchKamery, type Katy, type Ogladane, type Okno, type P2, type Zmiana } from './prawo.ts';
import { RekaKamery, type Trzyma } from './reka.ts';
import { kameraKadru, PUSTA_KARTKA } from './rownolegla.ts';
import type { Kamera } from './rzut.ts';
import { wymagane } from '@strzemie/silnik/krotki';

const PIERWSZA_KLATKA_S = 1 / 60;

const NAJDLUZSZA_KLATKA_S = 0.1;

const ruch = new RuchKamery<Okno>(PUSTA_KARTKA, { szer: 1400, wys: 800, lewo: 0, prawo: 0, dol: 0 });

interface NaEkranie extends Kamera {
  czesc: boolean;
}

const odczyt = (): NaEkranie => ({ ...kameraKadru(ruch.katy, ruch.kadr()), czesc: ruch.czesc });

export const useKamera = create<NaEkranie>(odczyt);

const NIEWIDOCZNE = 1e-7;

const LICZBY = ['az', 'el', 's', 'cx', 'cy'] as const;

const tenSamObraz = (a: NaEkranie, b: NaEkranie): boolean => a.czesc === b.czesc && LICZBY.every((k) => Math.abs(a[k] - b[k]) <= NIEWIDOCZNE * Math.max(1, Math.abs(a[k])));

let klatka = 0;

let ostatnia = 0;

let poDojechaniu: (() => void) | null = null;

function pokazObraz(): void {
  const nowy = odczyt();

  if (!tenSamObraz(useKamera.getState(), nowy)) useKamera.setState(nowy);

  if (!poDojechaniu || !ruch.prawieNaMiejscu) return;
  const zrob = poDojechaniu;
  poDojechaniu = null;
  zrob();
}

function krok(teraz: number): void {
  const dt = ostatnia === 0 ? PIERWSZA_KLATKA_S : Math.min((teraz - ostatnia) / 1000, NAJDLUZSZA_KLATKA_S);
  ostatnia = teraz;
  klatka = 0;
  const trwa = ruch.krok(dt);
  pokazObraz();

  if (trwa) klatka ||= requestAnimationFrame(krok);
  else ostatnia = 0;
}

function ruszaj(): void {
  ruch.bezRuchu = mniejRuchu();

  if (ruch.bezRuchu) ruch.krok(0);
  pokazObraz();

  if (!ruch.bezRuchu) klatka ||= requestAnimationFrame(krok);
}

let element: HTMLElement | null = null;

let rogElementu: P2 | null = null;

let przesuniety: P2 = { x: 0, y: 0 };

let poObrocie: () => void = () => undefined;

let jednymPalcem: () => Trzyma = () => 'obrot';

export const reka = new RekaKamery(ruch, () => wymagane(element, 'obraz na ekranie'), (co) => {
  if (co === 'obrot') poObrocie();
  ruszaj();
}, () => jednymPalcem());

export function podlaczObraz(e: HTMLElement, zdarzenia: { poObrocie: () => void; jednymPalcem?: () => Trzyma }): () => void {
  reka.odloz();
  element = e;
  ruch.rysuj(null);
  poObrocie = zdarzenia.poObrocie;
  jednymPalcem = zdarzenia.jednymPalcem ?? (() => 'obrot');
  const { left, top } = e.getBoundingClientRect();
  przesuniety = rogElementu ? { x: rogElementu.x - left, y: rogElementu.y - top } : { x: 0, y: 0 };
  const styl = getComputedStyle(e);
  ruch.ruchPaska = { czas: Number.parseFloat(styl.getPropertyValue('--czas-okno')) / 1000, krzywa: krzywa(styl.getPropertyValue('--ease-drawer')) };
  const bezKolka = reka.podlaczKolko(e);
  const bezGestu = gest(e);

  return () => {
    const r = e.getBoundingClientRect();
    rogElementu = { x: r.left, y: r.top };
    bezKolka();
    bezGestu?.();
  };
}

export function ustawObraz(okno: Okno, obiekt: Ogladane, zmiana: Zmiana = {}): void {
  ruch.bezRuchu = mniejRuchu();
  ruch.ustaw(okno, obiekt, { ...zmiana, przesuniety });
  przesuniety = { x: 0, y: 0 };
  ruszaj();
}

export function ustawNoweMiejsce(okno: Okno, obiekt: Ogladane, { krawedzWReku = false, obrazStoi = false }: Zmiana = {}): void {
  const { szer, wys } = ruch.okno;
  ustawObraz(okno, obiekt, { krawedzWReku, obrazStoi, plynnie: !krawedzWReku && (szer !== okno.szer || wys !== okno.wys) });
}

export function patrzZ(katy: Katy): void {
  ruch.bezRuchu = mniejRuchu();
  ruch.pokaz(katy);
  ruszaj();
}

export function stanObraz(katy: Katy): void {
  ruch.pokaz(katy, true);
  ruch.dojedz();
  ruszaj();
}

export function wrocDoCalosci(): void {
  ruch.bezRuchu = mniejRuchu();
  ruch.wroc();
  ruszaj();
}

export function wyrownajObraz(): void {
  ruch.bezRuchu = mniejRuchu();
  ruch.wyrownaj();
  ruszaj();
}

export function rysujNaObrazie(zapas: number | null): void {
  ruch.bezRuchu = mniejRuchu();
  ruch.rysuj(zapas);
  ruszaj();
}

export function gdyDojedzie(zrob: () => void): void {
  poDojechaniu = zrob;
  pokazObraz();
}

export function nieCzekajNaDojazd(): void {
  poDojechaniu = null;
}

export const obrazUstawionyRecznie = (): boolean => ruch.ustawionyRecznie || ruch.przyblizenie > 1.06;

export const obrazJedzie = (): boolean => !ruch.prawieNaMiejscu;

export const caloscSieMiesci = (): boolean => ruch.miesciSie();

interface PoleRysunku {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export const poleRysunku = (): PoleRysunku => {
  const { lewo, prawo, dol, szer, wys } = ruch.okno;

  return { x0: lewo, x1: szer - prawo, y0: 0, y1: wys - dol };
};
