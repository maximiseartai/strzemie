import { stosunek } from '@strzemie/silnik/wspolne';
import { GAMMA_M0 } from './gatunki.ts';
import { klasaPrzySile, SAMO_SCISKANIE, type KlasaZSila } from './klasa.ts';
import { nosnoscScinaniaN, poleScinania, wysokoscSrodnika } from './nosnosc.ts';
import { poleWspolpracujace } from './pole-wspolpracujace.ts';
import type { PrzekrojDwuteowy } from './przekroj.ts';

export interface SilyWPrzekroju {
  N: number;
  Vz: number;
  Vy: number;
  My: number;
  Mz: number;
  swobodne: number;
  spaczeniowe: number;
  bimoment: number;
}

export interface WytezenieScinania {
  VRd: number;
  poSkrecaniu: number;
  wytezenie: number;
  rho: number;
}

export interface WytezeniePrzekroju {
  klasa: KlasaZSila;
  Aeff: number;
  n: number;
  NRd: number;
  samaSila: { NRd: number; wytezenie: number };
  scinanieZ: WytezenieScinania;
  scinanieY: WytezenieScinania;
  skrecanie: { swobodne: number; spaczeniowe: number; granica: number; wytezenie: number };
  MyRd: number;
  MzRd: number;
  MzZeSpaczeniem: number;
  MNyRd: number;
  MNzRd: number;
  beta: number;
  sumaNaprezen: number;
  zginanieY: number;
  zginanieZ: number;
  lacznie: number;
}

const NA_ROZKLAD_W_PASIE = 1.25;

const NAJMNIEJ_ZOSTAJE = 1e-3;

const rhoScinania = (V: number, VRd: number): number => (V <= 0.5 * VRd ? 0 : Math.min(1, (2 * V / VRd - 1) ** 2));

const zostaje = (czesc: number): number => Math.max(NAJMNIEJ_ZOSTAJE, czesc);

function scinanie(V: number, { bezSkrecania, poSkrecaniu }: { bezSkrecania: number; poSkrecaniu: number }): WytezenieScinania {
  const VRd = bezSkrecania * poSkrecaniu;

  return { VRd, poSkrecaniu, wytezenie: stosunek(V, VRd), rho: rhoScinania(V, VRd) };
}

export const poleScinaniaWBok = (p: PrzekrojDwuteowy): number => p.A - wysokoscSrodnika(p) * p.tw;

export const momentZeSpaczenia = ({ h, tf }: Pick<PrzekrojDwuteowy, 'h' | 'tf'>, bimoment: number): number => (2 * Math.abs(bimoment)) / (h - tf);

function naprezeniaSkrecania({ h, b, tf, tw, It, Iw }: PrzekrojDwuteowy, { swobodne, spaczeniowe }: SilyWPrzekroju) {
  const wPasie = (Math.abs(swobodne) * tf) / It;

  return { wPasie, wSrodniku: (Math.abs(swobodne) * tw) / It, odSpaczenia: (Math.abs(spaczeniowe) * b ** 2 * (h - tf)) / (16 * Iw) };
}

export const poleNaSile = (p: PrzekrojDwuteowy, fy: number, sciskajacaN: number): number => (klasaPrzySile(p, fy, { ...SAMO_SCISKANIE, sciskajacaN }).klasa === 4 ? poleWspolpracujace(p, fy).Aeff : p.A);

const zeSkrecaniem = (naprezenie: number, granica: number): number => Math.sqrt(1 - Math.min(naprezenie, granica) / (NA_ROZKLAD_W_PASIE * granica));

export function wytezeniePrzekroju(p: PrzekrojDwuteowy, fy: number, s: SilyWPrzekroju): WytezeniePrzekroju {
  const [My, Mz] = [Math.abs(s.My), Math.abs(s.Mz)];
  const klasa = klasaPrzySile(p, fy, { sciskajacaN: -s.N, zginaWPionie: My > 0, zginaWBok: Mz > 0 || s.bimoment !== 0 });
  const Aeff = klasa.klasa === 4 && s.N < 0 ? poleWspolpracujace(p, fy).Aeff : p.A;
  const granica = fy / Math.sqrt(3) / GAMMA_M0;
  const tau = naprezeniaSkrecania(p, s);
  const scinanieZ = scinanie(Math.abs(s.Vz), { bezSkrecania: nosnoscScinaniaN(p, fy), poSkrecaniu: zeSkrecaniem(tau.wSrodniku, granica) });
  const scinanieY = scinanie(Math.abs(s.Vy), { bezSkrecania: poleScinaniaWBok(p) * granica, poSkrecaniu: zostaje(zeSkrecaniem(tau.wPasie, granica) - tau.odSpaczenia / granica) });
  const sprezysty = klasa.klasa > 2;

  const poleSrodnika = wysokoscSrodnika(p) * p.tw;
  const NRd = (Aeff * zostaje(1 - (scinanieZ.rho * poleScinania(p) + scinanieY.rho * 2 * p.b * p.tf) / Aeff) * fy) / GAMMA_M0;
  const oslabiony = (scinanieZ.rho * poleSrodnika ** 2) / (4 * p.tw);
  const pasy = zostaje(1 - scinanieY.rho);
  const MyRd = (Math.min(sprezysty ? p.WelY : p.WplY, p.WplY - oslabiony) * pasy * fy) / GAMMA_M0;
  const MzRd = ((sprezysty ? p.WelZ : p.WplZ) * pasy * fy) / GAMMA_M0;
  const n = stosunek(Math.abs(s.N), NRd);
  const samaNRd = (poleNaSile(p, fy, -s.N) * fy) / GAMMA_M0;
  const a = Math.min(0.5, (p.A - 2 * p.b * p.tf) / p.A);
  const MNyRd = MyRd * Math.min(1, zostaje(1 - n) / (1 - 0.5 * a));
  const MNzRd = MzRd * (n <= a ? 1 : zostaje(1 - (Math.min(1, (n - a) / (1 - a))) ** 2));
  const MzZeSpaczeniem = Mz + momentZeSpaczenia(p, s.bimoment);
  const beta = Math.max(1, 5 * Math.min(1, n));
  const naBimoment = (p.tf * p.b ** 2) / 6;
  const odBimomentu = (Math.abs(s.bimoment) / (p.h - p.tf) / naBimoment) * GAMMA_M0;
  const sumaNaprezen = n + stosunek(My, MyRd) + stosunek(Mz, MzRd) + odBimomentu / fy / pasy;
  const [zginanieY, zginanieZ] = sprezysty ? [stosunek(My, MyRd), stosunek(Mz, MzRd)] : [stosunek(My, MNyRd), stosunek(MzZeSpaczeniem, MNzRd)];
  const naprezenia = tau.wPasie + tau.odSpaczenia;

  return {
    klasa, Aeff, n, NRd, samaSila: { NRd: samaNRd, wytezenie: stosunek(Math.abs(s.N), samaNRd) }, scinanieZ, scinanieY, skrecanie: { swobodne: tau.wPasie, spaczeniowe: tau.odSpaczenia, granica, wytezenie: stosunek(naprezenia, granica) },
    MyRd, MzRd, MzZeSpaczeniem, MNyRd, MNzRd, beta, sumaNaprezen, zginanieY, zginanieZ, lacznie: sprezysty ? sumaNaprezen : Math.max(n, zginanieY, zginanieZ, zginanieY ** 2 + zginanieZ ** beta),
  };
}
