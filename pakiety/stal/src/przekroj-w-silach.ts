import { stosunek } from '@strzemie/silnik/wspolne';
import { GAMMA_M0 } from './gatunki.ts';
import { klasaPrzySile, SAMO_SCISKANIE, type KlasaZSila } from './klasa.ts';
import { wysokoscSrodnika } from './nosnosc.ts';
import { poleWspolpracujace } from './pole-wspolpracujace.ts';
import type { PrzekrojStalowy } from './przekroj-stalowy.ts';
import type { PrzekrojDwuteowy } from './przekroj.ts';
import { jestZamkniety, naprezeniaSkrecania, naprezenieBimomentu, polaScinania, wskaznikW, zSilaPodluzna, type NaprezeniaSkrecania } from './zasady-przekroju.ts';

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
  alfa: number;
  beta: number;
  odBimomentu: number;
  sumaNaprezen: number;
  zginanieY: number;
  zginanieZ: number;
  lacznie: number;
}

const NA_ROZKLAD_W_PASIE = 1.25;

export const NAJMNIEJ_ZOSTAJE = 1e-3;

const rhoScinania = (V: number, VRd: number): number => (V <= 0.5 * VRd ? 0 : Math.min(1, (2 * V / VRd - 1) ** 2));

const zostaje = (czesc: number): number => Math.max(NAJMNIEJ_ZOSTAJE, czesc);

function scinanie(V: number, { bezSkrecania, poSkrecaniu }: { bezSkrecania: number; poSkrecaniu: number }): WytezenieScinania {
  const VRd = bezSkrecania * poSkrecaniu;

  return { VRd, poSkrecaniu, wytezenie: stosunek(V, VRd), rho: rhoScinania(V, VRd) };
}

export const momentZeSpaczenia = ({ h, tf }: Pick<PrzekrojDwuteowy, 'h' | 'tf'>, bimoment: number): number => (2 * Math.abs(bimoment)) / (h - tf);

export const poleNaSile = (p: PrzekrojStalowy, fy: number, sciskajacaN: number): number => (klasaPrzySile(p, fy, { ...SAMO_SCISKANIE, sciskajacaN }).klasa === 4 ? poleWspolpracujace(p, fy).Aeff : p.A);

function zostajeZeScinania(p: PrzekrojStalowy, { wPasie, wSrodniku, odSpaczenia }: NaprezeniaSkrecania, granica: number): Record<'z' | 'y', number> {
  if (jestZamkniety(p)) return { z: zostaje(1 - wSrodniku / granica), y: zostaje(1 - wPasie / granica) };
  const zeSwobodnego = (naprezenie: number): number => Math.sqrt(1 - Math.min(naprezenie, granica) / (NA_ROZKLAD_W_PASIE * granica));

  return { z: zeSwobodnego(wSrodniku), y: zostaje(zeSwobodnego(wPasie) - odSpaczenia / granica) };
}

function wskaznikPoScinaniu(p: PrzekrojStalowy, W: number, { wZ, wY }: { wZ: number; wY: number }): number {
  if (p.rodzaj !== 'dwuteownik') return W * zostaje(1 - wZ) * zostaje(1 - wY);
  const poleSrodnika = wysokoscSrodnika(p) * p.tw;

  return Math.min(W, p.WplY - (wZ * poleSrodnika ** 2) / (4 * p.tw)) * zostaje(1 - wY);
}

export function wytezeniePrzekroju(p: PrzekrojStalowy, fy: number, s: SilyWPrzekroju): WytezeniePrzekroju {
  const [My, Mz] = [Math.abs(s.My), Math.abs(s.Mz)];
  const klasa = klasaPrzySile(p, fy, { sciskajacaN: -s.N, zginaWPionie: My > 0, zginaWBok: Mz > 0 || s.bimoment !== 0 });
  const Aeff = klasa.klasa === 4 && s.N < 0 ? poleWspolpracujace(p, fy).Aeff : p.A;
  const granica = fy / Math.sqrt(3) / GAMMA_M0;
  const tau = naprezeniaSkrecania(p, s);
  const [pola, poSkrecaniu] = [polaScinania(p), zostajeZeScinania(p, tau, granica)];
  const scinanieZ = scinanie(Math.abs(s.Vz), { bezSkrecania: pola.z * granica, poSkrecaniu: poSkrecaniu.z });
  const scinanieY = scinanie(Math.abs(s.Vy), { bezSkrecania: pola.y * granica, poSkrecaniu: poSkrecaniu.y });
  const sprezysty = klasa.klasa > 2;

  const NRd = (Aeff * zostaje(1 - (scinanieZ.rho * pola.z + scinanieY.rho * pola.y) / Aeff) * fy) / GAMMA_M0;
  const MyRd = (wskaznikPoScinaniu(p, wskaznikW(p, klasa.klasa, { fy, os: 'y' }), { wZ: scinanieZ.rho, wY: scinanieY.rho }) * fy) / GAMMA_M0;
  const naBok = p.rodzaj === 'dwuteownik' ? 1 : zostaje(1 - scinanieZ.rho);
  const MzRd = (wskaznikW(p, klasa.klasa, { fy, os: 'z' }) * naBok * zostaje(1 - scinanieY.rho) * fy) / GAMMA_M0;
  const n = stosunek(Math.abs(s.N), NRd);
  const samaNRd = (poleNaSile(p, fy, -s.N) * fy) / GAMMA_M0;
  const { MNy: MNyRd, MNz: MNzRd, alfa, beta } = zSilaPodluzna(p, { n, MyRd, MzRd, najmniej: NAJMNIEJ_ZOSTAJE });
  const MzZeSpaczeniem = Mz + (p.rodzaj === 'dwuteownik' ? momentZeSpaczenia(p, s.bimoment) : 0);
  const odBimomentu = (naprezenieBimomentu(p, s.bimoment) * GAMMA_M0) / fy / zostaje(1 - scinanieY.rho);
  const sumaNaprezen = n + stosunek(My, MyRd) + stosunek(Mz, MzRd) + odBimomentu;
  const [zginanieY, zginanieZ] = sprezysty ? [stosunek(My, MyRd), stosunek(Mz, MzRd)] : [stosunek(My, MNyRd), stosunek(MzZeSpaczeniem, MNzRd)];
  const naprezenia = tau.wPasie + tau.odSpaczenia;

  return {
    klasa, Aeff, n, NRd, samaSila: { NRd: samaNRd, wytezenie: stosunek(Math.abs(s.N), samaNRd) }, scinanieZ, scinanieY, skrecanie: { swobodne: tau.wPasie, spaczeniowe: tau.odSpaczenia, granica, wytezenie: stosunek(naprezenia, granica) },
    MyRd, MzRd, MzZeSpaczeniem, MNyRd, MNzRd, alfa, beta, odBimomentu, sumaNaprezen, zginanieY, zginanieZ, lacznie: sprezysty ? sumaNaprezen : Math.max(n, zginanieY, zginanieZ, zginanieY ** alfa + zginanieZ ** beta),
  };
}
