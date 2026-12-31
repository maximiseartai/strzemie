/** Co leży pod kursorem. Liczymy to sami, bo belka ugina się dopiero na karcie graficznej. */
import { Box3, type PerspectiveCamera, Ray, Vector2, Vector3 } from 'three';
import { obrotBelki, type Model } from '@strzemie/silnik';
import type { Zaznaczenie } from '../stan/widok.ts';
import type { StanObrazu } from './most.ts';
import type { Element } from './bryly.ts';
import { KOLUMNY, probka, W_BOK, W_PRZESUWU } from './pola.ts';
import type { PunktOsi, TypStrzemienia } from './zbrojenie.ts';

export type Wskazanie =
  | { rodzaj: 'pret'; grupa: number; nr: number; x: number }
  | { rodzaj: 'strzemie'; strefa: number; numer: number; x: number }
  | { rodzaj: 'beton'; x: number; y: number; z: number; naCieciu: boolean }
  | { rodzaj: 'element'; zaznaczenie: Zaznaczenie; x: number | null };

export interface Strzemiona extends TypStrzemienia {
  /** Numer pierwszego strzemienia tego typu w całej belce. */
  odNumeru: number;
  osie: PunktOsi[][];
}

/** Wszystko, czego potrzeba, żeby trafić w element. */
export interface Cel {
  model: Model;
  obraz: StanObrazu;
  /** Położenie cięcia albo BEZ_CIECIA. */
  ciecie: number;
  strzemiona: readonly Strzemiona[];
  elementy: readonly Element[];
}

/** Z osi przekroju do świata i z powrotem. Belka na spadku dachu jest przechylona, a obliczenia odnoszą się do jej osi. To samo robi `przechyl` w shaderze. */
export function przechyl(model: Model, p: Vector3, zPowrotem = false): Vector3 {
  const kat = obrotBelki(model.projekt);
  if (kat === 0) return p;
  const [c, s] = [Math.cos((kat * Math.PI) / 180), Math.sin((kat * Math.PI) / 180) * (zPowrotem ? -1 : 1)];
  return p.set(p.x, p.y * c + p.z * s, p.z * c - p.y * s);
}

/** Punkt belki po skręceniu i ugięciu albo na kawałku, na którym leży. To samo liczy shader w `odksztalc` i `ruszony`. */
export function odksztalc({ model, obraz: { dane, skala, skret, rozpad } }: Pick<Cel, 'model' | 'obraz'>, p: Vector3, wynik = new Vector3()): Vector3 {
  if (rozpad) return rozpad.punkt(p, wynik);
  const L = model.projekt.belka.dlugosc;
  const yc = model.geometria.yc / 1000;
  const a = skret * probka(dane, L, 0, 3, p.x);
  const [ry, rz] = [(p.y - yc) * Math.cos(a) - p.z * Math.sin(a), (p.y - yc) * Math.sin(a) + p.z * Math.cos(a)];
  const [wBok, pochylenieWBok] = [skala * probka(dane, L, W_BOK, 0, p.x), skala * probka(dane, L, W_BOK, 1, p.x)];
  return przechyl(model, wynik.set(p.x + skala * (probka(dane, L, W_PRZESUWU, 2, p.x) + probka(dane, L, 0, 1, p.x) * ry) - pochylenieWBok * rz, yc + ry - skala * probka(dane, L, 0, 0, p.x), rz + wBok));
}

/** Odwrotność `odksztalc` całej belki, w jej osiach. Pochylenia są małe, więc dwa kroki wystarczają. */
function doBelki({ model, obraz: { dane, skala, skret } }: Cel, p: Vector3, wynik: Vector3): Vector3 {
  const L = model.projekt.belka.dlugosc;
  const yc = model.geometria.yc / 1000;
  let x = p.x;
  let [ry, rz] = [0, 0];
  for (let i = 0; i < 2; i++) {
    ry = p.y - yc + skala * probka(dane, L, 0, 0, x);
    rz = p.z - skala * probka(dane, L, W_BOK, 0, x);
    x = p.x - skala * probka(dane, L, 0, 1, x) * ry + skala * probka(dane, L, W_BOK, 1, x) * rz;
  }
  const a = skret * probka(dane, L, 0, 3, x);
  return wynik.set(x, yc + ry * Math.cos(a) + rz * Math.sin(a), rz * Math.cos(a) - ry * Math.sin(a));
}

const odlegloscOdOdcinka = (py: number, pz: number, a: PunktOsi, b: PunktOsi): number => {
  const [dy, dz] = [b.y - a.y, b.z - a.z];
  const dl = dy * dy + dz * dz;
  const t = dl > 0 ? Math.min(Math.max(((py - a.y) * dy + (pz - a.z) * dz) / dl, 0), 1) : 0;
  return Math.hypot(py - a.y - t * dy, pz - a.z - t * dz);
};

function najblizsze(xs: readonly number[], x: number): number {
  let a = 0;
  let b = xs.length - 1;
  while (b - a > 1) {
    const s = (a + b) >> 1;
    if (xs[s]! <= x) a = s;
    else b = s;
  }
  return x - xs[a]! < xs[b]! - x ? a : b;
}

/** Idzie wzdłuż promienia przez beton i zwraca pierwszy pręt lub strzemię, a gdy ich nie ma, miejsce wejścia w beton. */
export function trafBelke(cel: Cel, zEkranu: Ray, naPiksel: number): Wskazanie | null {
  const { model, ciecie, obraz } = cel;
  // Przechyloną belkę trafiamy w jej własnych osiach: łatwiej obrócić promień niż wszystko, w co może trafić.
  const promien = obrotBelki(model.projekt) === 0 ? zEkranu : new Ray(przechyl(model, zEkranu.origin.clone(), true), przechyl(model, zEkranu.direction.clone(), true));
  if (obraz.rozpad) {
    const x = obraz.rozpad.traf(promien);
    return x === null ? null : { rodzaj: 'beton', x, y: 0, z: 0, naCieciu: false };
  }
  const { kawalki, szerokoscCalkowita } = model.geometria;
  const L = model.projekt.belka.dlugosc;
  const h = model.geometria.h / 1000;
  const bMax = Math.max(-szerokoscCalkowita.od, szerokoscCalkowita.do) / 1000;
  let [zapas, zapasWBok] = [0, 0];
  for (let i = 0; i < KOLUMNY; i++) {
    zapas = Math.max(zapas, Math.abs(obraz.dane[i * 4]!) * obraz.skala);
    zapasWBok = Math.max(zapasWBok, Math.abs(obraz.dane[(W_BOK * KOLUMNY + i) * 4]!) * obraz.skala);
  }
  // Skręcony przekrój wystaje poza swój obrys na boki i w pionie.
  const skrecona = obraz.dane.subarray(0, KOLUMNY * 4).some((v, i) => i % 4 === 3 && Math.abs(v * obraz.skret) > 1e-3) ? 0.2 * Math.hypot(h, bMax) : 0;
  const pudlo = new Box3(new Vector3(-0.2 * h, -zapas - skrecona - 0.01, -bMax - skrecona - zapasWBok), new Vector3(L + 0.2 * h, h + zapas + skrecona, bMax + skrecona + zapasWBok));
  const wejscie = promien.intersectBox(pudlo, new Vector3());
  if (!wejscie) return null;
  const start = promien.origin.distanceTo(wejscie);
  const odwrotny = new Ray(promien.at(start + 4 * (L + h), new Vector3()), promien.direction.clone().negate());
  const wyjscie = odwrotny.intersectBox(pudlo, new Vector3());
  const dlugosc = wyjscie ? promien.origin.distanceTo(wyjscie) - start : 0;
  const kroki = Math.min(Math.max(Math.ceil(dlugosc / 0.003), 40), 2400);

  const grupy = model.projekt.zbrojenie.prety;
  const p = new Vector3();
  const m = new Vector3();
  let beton: Wskazanie | null = null;
  let blisko: { d: number; w: Wskazanie } | null = null;
  let bylPozaCieciem = false;

  for (let i = 0; i <= kroki; i++) {
    const t = start + (dlugosc * i) / kroki;
    doBelki(cel, promien.at(t, p), m);
    const y = m.y * 1000;
    const wPrzekroju = m.x >= 0 && m.x <= L && kawalki.some((q) => {
      const t = (y - q.y0) / (q.y1 - q.y0);
      const z = m.z * 1000;
      return t >= 0 && t <= 1 && z >= q.dol.od + (q.gora.od - q.dol.od) * t && z <= q.dol.do + (q.gora.do - q.dol.do) * t;
    });
    if (!wPrzekroju) continue;
    if (m.x > ciecie) {
      bylPozaCieciem = true;
      continue;
    }
    if (bylPozaCieciem && !beton) return naPowierzchniCiecia(model, ciecie, y, m.z * 1000);
    beton ??= { rodzaj: 'beton', x: m.x, y, z: m.z * 1000, naCieciu: false };

    const tolerancja = 3 * naPiksel * t;
    const ocen = (d: number, w: Wskazanie): boolean => {
      if (d <= 0) { blisko = { d, w }; return true; }
      if (d <= tolerancja && (!blisko || d < blisko.d)) blisko = { d, w };
      return false;
    };
    for (let g = 0; g < grupy.length; g++) {
      if (m.x < grupy[g]!.odX || m.x > grupy[g]!.doX) continue;
      for (const pret of model.prety[g]!) {
        const d = Math.hypot(y - pret.y, m.z * 1000 - pret.z) - pret.srednica / 2;
        if (ocen(d / 1000, { rodzaj: 'pret', grupa: g, nr: pret.nr, x: m.x })) return blisko!.w;
      }
    }
    for (const s of cel.strzemiona) {
      const k = najblizsze(s.x, m.x);
      const fi = s.srednica / 1000;
      const dx = Math.abs(m.x - s.x[k]!);
      if (dx > fi * (s.osie.length + 0.5) + tolerancja) continue;
      for (const os of s.osie) {
        for (let q = 1; q < os.length; q++) {
          const d = Math.hypot(m.x - s.x[k]! - os[q]!.dx, odlegloscOdOdcinka(m.y, m.z, os[q - 1]!, os[q]!)) - fi / 2;
          if (ocen(d, { rodzaj: 'strzemie', strefa: s.strefa[k]!, numer: s.odNumeru + k, x: s.x[k]! })) return blisko!.w;
        }
      }
    }
  }
  return (blisko as { w: Wskazanie } | null)?.w ?? beton;
}

/** Powierzchnia cięcia jest nieprzezroczysta, więc liczy się tylko to, co na niej widać: koło pręta albo beton. */
function naPowierzchniCiecia(model: Model, x: number, y: number, z: number): Wskazanie {
  const grupy = model.projekt.zbrojenie.prety;
  for (const pret of model.prety.flat()) {
    const { odX, doX } = grupy[pret.indeksGrupy]!;
    if (odX <= x && x <= doX && Math.hypot(y - pret.y, z - pret.z) <= pret.srednica / 2 + 2) {
      return { rodzaj: 'pret', grupa: pret.indeksGrupy, nr: pret.nr, x };
    }
  }
  return { rodzaj: 'beton', x, y, z, naCieciu: true };
}

/** Punkt sceny w pikselach względem lewego górnego rogu obrazu. */
export function naEkran(p: Vector3, kamera: PerspectiveCamera, szer: number, wys: number, wynik = new Vector2()): Vector2 {
  const q = p.clone().project(kamera);
  return wynik.set(((q.x + 1) / 2) * szer, ((1 - q.y) / 2) * wys);
}

export function punktNaObrazie(p: Vector3, kamera: PerspectiveCamera, szer: number, wys: number) {
  const { x, y } = naEkran(p, kamera, szer, wys);

  return { x, y };
}

const odOdcinka = (p: Vector2, a: Vector2, b: Vector2): number => {
  const ab = b.clone().sub(a);
  const t = Math.min(Math.max(p.clone().sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-9), 0), 1);
  return p.distanceTo(a.clone().addScaledVector(ab, t));
};

/** Otoczka wypukła punktów na ekranie, łańcuch monotoniczny. */
export function otoczka(punkty: readonly Vector2[]): Vector2[] {
  const p = [...punkty].sort((a, b) => a.x - b.x || a.y - b.y);
  const pol = (kolejnosc: Vector2[]) => {
    const w: Vector2[] = [];
    for (const q of kolejnosc) {
      while (w.length > 1 && w.at(-1)!.clone().sub(w.at(-2)!).cross(q.clone().sub(w.at(-1)!)) <= 0) w.pop();
      w.push(q);
    }
    return w.slice(0, -1);
  };
  return [...pol(p), ...pol(p.toReversed())];
}

function wOtoczce(p: Vector2, o: readonly Vector2[]): boolean {
  return o.length > 2 && o.every((a, i) => o[(i + 1) % o.length]!.clone().sub(a).cross(p.clone().sub(a)) >= 0);
}

/** Obciążenie lub podpora pod kursorem. Zwraca indeks w `elementy` albo -1. */
export function trafElement(cel: Cel, punkt: Vector2, kamera: PerspectiveCamera, szer: number, wys: number, pelne: boolean, tolerancja: number): number {
  let najlepszy = -1;
  let najblizej = tolerancja;
  cel.elementy.forEach((e, i) => {
    if (e.pelny !== pelne) return;
    const ekran = e.punkty.map((p) => naEkran(naBelce(cel, e, p), kamera, szer, wys));
    if (pelne) {
      if (wOtoczce(punkt, otoczka(ekran))) najlepszy = i;
      return;
    }
    for (let k = 1; k < ekran.length; k++) {
      const d = odOdcinka(punkt, ekran[k - 1]!, ekran[k]!);
      if (d < najblizej) {
        najblizej = d;
        najlepszy = i;
      }
    }
  });
  return najlepszy;
}

/** Punkt elementu po przesunięciu razem z belką. */
export function naBelce(cel: Pick<Cel, 'model' | 'obraz'>, e: Pick<Element, 'kx' | 'zaznaczenie'>, p: Vector3): Vector3 {
  // Podpora stoi na podłodze i nie idzie za belką, która z niej spadła.
  if (cel.obraz.rozpad && e.zaznaczenie.rodzaj === 'podpora') return p.clone();
  const zaczep = new Vector3(e.kx ?? p.x, cel.model.geometria.h / 1000, 0);
  if (obrotBelki(cel.model.projekt) !== 0) return odksztalc(cel, zaczep).add(przechyl(cel.model, p.clone().sub(zaczep)));
  return odksztalc(cel, zaczep).sub(zaczep).add(p);
}

/**
 * Miejsce na belce najbliższe promieniowi, m. Służy do przeciągania wzdłuż osi.
 * null, gdy patrzymy niemal wzdłuż belki i ruch myszy nic nie mówi o położeniu.
 */
export function wzdluzBelki(promien: Ray, y: number, z: number): number | null {
  const d = promien.direction;
  if (1 - d.x * d.x < 0.02) return null;
  const r = new Vector3(-promien.origin.x, y - promien.origin.y, z - promien.origin.z);
  const b = d.x;
  return (b * d.dot(r) - r.x) / (1 - b * b);
}
