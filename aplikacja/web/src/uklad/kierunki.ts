import type { Uklad } from '@strzemie/uklady';
import { rzut, type Kamera, type Px } from '../kamera/rzut.ts';
import { konce, linie, miedzy, odleglosc, OSIE, pret, type Os, type Punkt } from '@strzemie/edycja/uklad';

export interface Wzgledem {
  jak: 'rownolegle' | 'prostopadle';
  pret: string;
}

export interface NaKierunku {
  miejsce: Punkt;
  wzgledem: Wzgledem;
  odKursora: number;
}

const ROWNE = 1e-3;

const BLISKO_LINII_PX = 8;

const roznica = (a: Punkt, b: Punkt): Punkt => ({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });

const iloczyn = (a: Punkt, b: Punkt): number => a.x * b.x + a.y * b.y + a.z * b.z;

const jednostkowy = (v: Punkt): Punkt => {
  const L = Math.hypot(v.x, v.y, v.z) || 1;

  return { x: v.x / L, y: v.y / L, z: v.z / L };
};

const wzdluzOsi = (d: Punkt): boolean => OSIE.filter((os) => Math.abs(d[os]) > ROWNE).length < 2;

const wPlaszczyznie = (d: Punkt, os: Os): boolean => Math.abs(d[os]) < ROWNE;

const obrocony = (d: Punkt, os: Os): Punkt => (os === 'z' ? { x: -d.y, y: d.x, z: 0 } : os === 'y' ? { x: -d.z, y: 0, z: d.x } : { x: 0, y: -d.z, z: d.y });

export function ukosneWzgledem(u: Uklad, od: Punkt, dokad: Punkt): Wzgledem | null {
  const d = jednostkowy(roznica(od, dokad));

  if (odleglosc(od, dokad) < ROWNE || wzdluzOsi(d)) return null;

  let prostopadly: Wzgledem | null = null;

  for (const p of u.prety) {
    const c = Math.abs(iloczyn(d, jednostkowy(roznica(...konce(u, p)))));

    if (c > 1 - ROWNE ** 2) return { jak: 'rownolegle', pret: p.id };

    if (c < ROWNE && !prostopadly) prostopadly = { jak: 'prostopadle', pret: p.id };
  }

  return prostopadly;
}

export function spodekProstopadlej(u: Uklad, od: Punkt, id: string): number | null {
  const [a, b] = konce(u, pret(u, id));
  const ab = roznica(a, b);
  const t = iloczyn(roznica(a, od), ab) / iloczyn(ab, ab);

  return t > ROWNE && t < 1 - ROWNE && odleglosc(miedzy(a, b, t), od) > ROWNE ? t : null;
}

const przesuniety = (od: Punkt, d: Punkt, t: number): Punkt => ({ x: od.x + d.x * t, y: od.y + d.y * t, z: od.z + d.z * t });

const okragly = ({ x, y, z }: Punkt): Punkt => ({ x: Math.round(x * 1000) / 1000 + 0, y: Math.round(y * 1000) / 1000 + 0, z: Math.round(z * 1000) / 1000 + 0 });

export function naKierunkuPreta(u: Uklad, k: Kamera, gdzie: Px, { od, naPlaszczyznie, os, krok }: { od: Punkt; naPlaszczyznie: Punkt; os: Os; krok: number }): NaKierunku | null {
  const E = rzut(k);
  let naj: NaKierunku | null = null;

  for (const p of u.prety) {
    const wzdluz = jednostkowy(roznica(...konce(u, p)));

    if (!wPlaszczyznie(wzdluz, os) || wzdluzOsi(wzdluz)) continue;

    for (const [jak, d] of [['rownolegle', wzdluz], ['prostopadle', obrocony(wzdluz, os)]] as const) {
      const t = iloczyn(roznica(od, naPlaszczyznie), d);
      const [x, y] = E(przesuniety(od, d, t));
      const odKursora = Math.hypot(x - gdzie[0], y - gdzie[1]);

      if (odKursora > BLISKO_LINII_PX || Math.abs(t) < krok / 2 || (naj && naj.odKursora <= odKursora)) continue;

      naj = { miejsce: okragly(przesuniety(od, d, naOkraglej(u, { od, d, t, os, krok, pxNaMetr: k.s }))), wzgledem: { jak, pret: p.id }, odKursora };
    }
  }

  return naj;
}

function naOkraglej(u: Uklad, { od, d, t, os, krok, pxNaMetr }: { od: Punkt; d: Punkt; t: number; os: Os; krok: number; pxNaMetr: number }): number {
  const osie = OSIE.filter((q) => q !== os && Math.abs(d[q]) > ROWNE);

  for (const q of osie) for (const v of linie(u, q)) {
    const przeciecie = (v - od[q]) / d[q];

    if (Math.abs(przeciecie - t) * pxNaMetr < BLISKO_LINII_PX && Math.abs(przeciecie) > ROWNE) return przeciecie;
  }

  const glowna = osie.toSorted((a, b) => Math.abs(d[b]) - Math.abs(d[a]))[0]!;
  const cel = Math.round((od[glowna] + d[glowna] * t) / krok) * krok;

  return Math.abs(cel - od[glowna]) > ROWNE ? (cel - od[glowna]) / d[glowna] : t;
}
