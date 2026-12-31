import { dociskPodstawy } from '../stopa/docisk.ts';
import type { PunktRzutu } from '../stopa/pole.ts';
import type { Punkt } from './geometria.ts';
import { naLuku, type Kontur, type XY } from './kontur.ts';
import { KROK_LUKU } from './pasma-klockow.ts';
import { stanOdSily, type PrzekrojSprezysty, type StanOdSily } from './rdzen.ts';

export interface StanBezRozciagania {
  stan: StanOdSily;
  udzial: number;
}

const MM_W_M = 1000;

const KPA_W_MPA = 1000;

const ostatniWierzcholek = ({ luk }: Kontur[number]): number => (luk ? Math.ceil(Math.abs(luk.kat) / KROK_LUKU) : 1);

const lamana = (kontur: Kontur): XY[] => kontur.flatMap((k) => Array.from({ length: ostatniWierzcholek(k) }, (_, i) => (k.luk ? naLuku(k.luk, i / ostatniWierzcholek(k)) : k.a)));

const naMetry = ({ y, z }: Punkt): PunktRzutu => ({ L: -z / MM_W_M, B: y / MM_W_M });

const katProstej = (wPrawo: number, wGore: number): number => {
  const kat = (Math.atan2(wPrawo, wGore) * 180) / Math.PI;

  return kat > 90 ? kat - 180 : kat <= -90 ? kat + 180 : kat;
};

export function stanBezRozciagania(p: PrzekrojSprezysty, kontury: readonly Kontur[], SciskanieN: number, punkt: Punkt): StanBezRozciagania | null {
  const obrysy = kontury.map((k) => lamana(k).map(({ x, y }) => naMetry({ y, z: -x })));
  const docisk = dociskPodstawy(obrysy, SciskanieN / 1000, naMetry(punkt));

  if (!docisk) return null;

  if (docisk.udzial === 1) return { stan: stanOdSily(p, -SciskanieN, punkt), udzial: 1 };

  const { p0, L, B } = docisk.plaszczyzna;
  const naciskMPa = (q: Punkt): number => (p0 + L * naMetry(q).L + B * naMetry(q).B) / KPA_W_MPA;
  const sigma = (q: Punkt): number => -Math.max(0, naciskMPa(q)) || 0;
  const naroza = p.otoczka.map((q) => ({ ...q, sigma: sigma(q) }));
  const nachylenie = L ** 2 + B ** 2;
  const odSrodka = (naciskMPa({ y: p.yc, z: p.zc }) * KPA_W_MPA) / nachylenie;

  return {
    udzial: docisk.udzial,
    stan: {
      sigma, naroza,
      os: { punkt: { y: p.yc - B * odSrodka * MM_W_M, z: p.zc + L * odSrodka * MM_W_M }, kat: katProstej(L, B) },
      min: Math.min(...naroza.map((n) => n.sigma)),
      max: Math.max(...naroza.map((n) => n.sigma)),
    },
  };
}
