import { stosunek } from '@strzemie/silnik/wspolne';
import type { Klasa } from './klasa.ts';
import type { PrzekrojStalowy } from './przekroj-stalowy.ts';
import { jestZamkniety, plastycznieZSila } from './zasady-przekroju.ts';

export interface WspolczynnikiMomentu {
  Cmy: number;
  Cmz: number;
  CmLT: number;
}

export interface ElementSciskanyIZginany {
  przekroj: PrzekrojStalowy;
  klasa: Klasa;
  sily: { N: number; My: number; Mz: number };
  nosnosci: { NRd: number; MyRd: number; MzRd: number };
  chi: { y: number; z: number; LT: number };
  lambda: { y: number; z: number; LT0: number };
  krytyczne: { Ny: number; Nz: number; NT: number };
  C1: number;
}

export interface Interakcja {
  kyy: number;
  kyz: number;
  kzy: number;
  kzz: number;
  wzgledemY: number;
  wzgledemZ: number;
  wytezenie: number;
}

type Mnozniki = Pick<Interakcja, 'kyy' | 'kyz' | 'kzy' | 'kzz'>;

function wytezenia({ sily: { N, My, Mz }, nosnosci: { NRd, MyRd, MzRd }, chi }: ElementSciskanyIZginany, k: Mnozniki): Interakcja {
  const [my, mz] = [stosunek(My, chi.LT * MyRd), stosunek(Mz, MzRd)];
  const wzgledemY = stosunek(N, chi.y * NRd) + (my === 0 ? 0 : k.kyy * my) + (mz === 0 ? 0 : k.kyz * mz);
  const wzgledemZ = stosunek(N, chi.z * NRd) + (my === 0 ? 0 : k.kzy * my) + (mz === 0 ? 0 : k.kzz * mz);

  return { ...k, wzgledemY, wzgledemZ, wytezenie: Math.max(wzgledemY, wzgledemZ) };
}

const PODATNY_OD = 0.4;

export function metodaDruga(e: ElementSciskanyIZginany, { Cmy, Cmz, CmLT }: WspolczynnikiMomentu): Interakcja {
  const { przekroj, sily: { N }, nosnosci: { NRd }, chi, lambda, klasa } = e;
  const zamkniety = jestZamkniety(przekroj);
  const [ny, nz] = [stosunek(N, chi.y * NRd), stosunek(N, chi.z * NRd)];

  if (klasa > 2) {
    const kyy = Math.min(Cmy * (1 + 0.6 * lambda.y * ny), Cmy * (1 + 0.6 * ny));
    const kzz = Math.min(Cmz * (1 + 0.6 * lambda.z * nz), Cmz * (1 + 0.6 * nz));

    return wytezenia(e, { kyy, kzz, kyz: kzz, kzy: zamkniety ? 0.8 * kyy : Math.max(1 - (0.05 * lambda.z * nz) / (CmLT - 0.25), 1 - (0.05 * nz) / (CmLT - 0.25)) });
  }

  const kyy = Math.min(Cmy * (1 + (lambda.y - 0.2) * ny), Cmy * (1 + 0.8 * ny));

  if (zamkniety) {
    const kzz = Math.min(Cmz * (1 + (lambda.z - 0.2) * nz), Cmz * (1 + 0.8 * nz));

    return wytezenia(e, { kyy, kzz, kyz: 0.6 * kzz, kzy: 0.6 * kyy });
  }

  const kzz = Math.min(Cmz * (1 + (2 * lambda.z - 0.6) * nz), Cmz * (1 + 1.4 * nz));
  const zeWzoru = (1 - (0.1 * lambda.z * nz) / (CmLT - 0.25));
  const kzy = lambda.z < PODATNY_OD ? Math.min(0.6 + lambda.z, zeWzoru) : Math.max(zeWzoru, 1 - (0.1 * nz) / (CmLT - 0.25));

  return wytezenia(e, { kyy, kzz, kyz: 0.6 * kzz, kzy });
}

export interface MetodaPierwsza extends Interakcja {
  Cmy: number;
  Cmz: number;
  CmLT: number;
  Cyy: number;
  Cyz: number;
  Czy: number;
  Czz: number;
}

export function metodaPierwsza(e: ElementSciskanyIZginany, { Cmy0, Cmz0 }: { Cmy0: number; Cmz0: number }): MetodaPierwsza | null {
  const { przekroj: p, sily: { N, My, Mz }, nosnosci: { NRd, MyRd, MzRd }, chi, lambda, krytyczne: { Ny, Nz, NT }, C1, klasa } = e;

  if (!plastycznieZSila(p) || N >= Math.min(Ny, Nz, NT)) return null;
  const [mi1y, mi1z] = [1 - N / Ny, 1 - N / Nz];
  const [miY, miZ] = [mi1y / (1 - (chi.y * N) / Ny), mi1z / (1 - (chi.z * N) / Nz)];
  const [wy, wz] = [Math.min(1.5, p.WplY / p.WelY), Math.min(1.5, p.WplZ / p.WelZ)];
  const npl = N / NRd;
  const aLT = Math.max(0, 1 - p.It / p.Iy);
  const wolnyOdSkrecania = Math.max(0, mi1z * (1 - N / NT)) ** 0.25;
  const zeSkrecaniem = lambda.LT0 > 0.2 * Math.sqrt(C1) * wolnyOdSkrecania;
  const pierwiastek = N > 0 ? Math.sqrt((My * p.A) / (N * p.WelY)) * aLT : Infinity;
  const Cmy = zeSkrecaniem ? Cmy0 + (1 - Cmy0) * (pierwiastek === Infinity ? 1 : pierwiastek / (1 + pierwiastek)) : Cmy0;
  const CmLT = zeSkrecaniem ? Math.max(1, (Cmy ** 2 * aLT) / Math.sqrt(mi1z * (1 - N / NT))) : 1;
  const Cmz = Cmz0;
  const [sprezystyY, sprezystyZ] = [(Cmy * CmLT) / mi1y, Cmz / mi1z];

  if (klasa > 2) return { ...wytezenia(e, { kyy: miY * sprezystyY, kyz: miY * sprezystyZ, kzy: miZ * sprezystyY, kzz: miZ * sprezystyZ }), Cmy, Cmz, CmLT, Cyy: 1, Cyz: 1, Czy: 1, Czz: 1 };
  const najwieksza = Math.max(lambda.y, lambda.z);
  const [my, mz] = [My / (chi.LT * MyRd), Mz / MzRd];
  const L0 = lambda.LT0;
  const bLT = 0.5 * aLT * L0 ** 2 * my * mz;
  const cLT = (10 * aLT * L0 ** 2 * my) / (5 + lambda.z ** 4) / Cmy;
  const dLT = ((2 * aLT * L0 * my) / (0.1 + lambda.z ** 4) / Cmy) * (mz / Cmz);
  const eLT = (1.7 * aLT * L0 * my) / (0.1 + lambda.z ** 4) / Cmy;
  const naJednaOs = (w: number, Cm: number): number => 2 - (1.6 / w) * Cm ** 2 * (najwieksza + najwieksza ** 2);
  const naDruga = (w: number, Cm: number): number => 2 - (14 * Cm ** 2 * najwieksza ** 2) / w ** 5;
  const Cyy = Math.max(p.WelY / p.WplY, 1 + (wy - 1) * (naJednaOs(wy, Cmy) * npl - bLT));
  const Cyz = Math.max(0.6 * Math.sqrt(wz / wy) * (p.WelZ / p.WplZ), 1 + (wz - 1) * (naDruga(wz, Cmz) * npl - cLT));
  const Czy = Math.max(0.6 * Math.sqrt(wy / wz) * (p.WelY / p.WplY), 1 + (wy - 1) * (naDruga(wy, Cmy) * npl - dLT));
  const Czz = Math.max(p.WelZ / p.WplZ, 1 + (wz - 1) * (naJednaOs(wz, Cmz) - eLT) * npl);

  return {
    ...wytezenia(e, { kyy: (miY * sprezystyY) / Cyy, kyz: ((miY * sprezystyZ) / Cyz) * 0.6 * Math.sqrt(wz / wy), kzy: ((miZ * sprezystyY) / Czy) * 0.6 * Math.sqrt(wy / wz), kzz: (miZ * sprezystyZ) / Czz }),
    Cmy, Cmz, CmLT, Cyy, Cyz, Czy, Czz,
  };
}
