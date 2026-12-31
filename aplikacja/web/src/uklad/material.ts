import { cechyMaterialu, type CechyMaterialu, type Material, type Pret, type Uklad } from '@strzemie/uklady';
import { zapisKrotko } from '@strzemie/silnik/zapis';
import { BETON, STAL, tenSamMaterial, ustawMaterial } from './model.ts';

type Wlasny = Extract<Material, { rodzaj: 'wlasny' }>;

export const materialPreta = (u: Uklad, p: Pret): Material | undefined => u.materialy.find((m) => m.id === p.material);

const maKsztaltBetonu = (u: Uklad, p: Pret): boolean => ['ksztalt', 'kolo'].includes(u.przekroje.find((s) => s.id === p.przekroj)!.rodzaj);

export function zwyklyMaterial(u: Uklad, p: Pret): Material {
  return maKsztaltBetonu(u, p) ? (u.materialy.find((m) => m.rodzaj === 'beton') ?? BETON) : STAL;
}

export const jestWlasny = (m: Material): m is Wlasny => m.rodzaj === 'wlasny' && !tenSamMaterial(m, STAL);

const GPA = 1000;

const NA_MILION = 1e6;

export interface PoleMaterialu {
  nazwa: string;
  jednostka: string;
  min: number;
  max: number;
  wartosc: (c: CechyMaterialu) => number;
  zmien: (c: CechyMaterialu, v: number) => CechyMaterialu;
  slowem: (v: string) => string;
}

export const POLA_MATERIALU: readonly PoleMaterialu[] = [
  {
    nazwa: 'Moduł E', jednostka: 'GPa', min: 0.001, max: 2000, wartosc: (c) => c.eMPa / GPA,
    zmien: (c, v) => ({ ...c, eMPa: v * GPA, gMPa: (c.gMPa * v * GPA) / c.eMPa }), slowem: (v) => `E = ${v}\u202fGPa`,
  },
  { nazwa: 'Moduł G', jednostka: 'GPa', min: 0.001, max: 2000, wartosc: (c) => c.gMPa / GPA, zmien: (c, v) => ({ ...c, gMPa: v * GPA }), slowem: (v) => `G = ${v}\u202fGPa` },
  { nazwa: 'Ciężar', jednostka: 'kN/m³', min: 0, max: 300, wartosc: (c) => c.ciezarKNm3, zmien: (c, v) => ({ ...c, ciezarKNm3: v }), slowem: (v) => `ciężar ${v}\u202fkN/m³` },
  { nazwa: 'Rozszerzalność', jednostka: '10⁻⁶/°C', min: 0, max: 200, wartosc: (c) => c.alfaT * NA_MILION, zmien: (c, v) => ({ ...c, alfaT: v / NA_MILION }), slowem: (v) => `α_t = ${v}·10⁻⁶/°C` },
];

export function zmienMaterial(u: Uklad, prety: ReadonlySet<string>, zmien: (c: CechyMaterialu) => CechyMaterialu): Uklad {
  const pierwszy = u.prety.find((p) => prety.has(p.id));
  const m = pierwszy && materialPreta(u, pierwszy);

  if (!m) return u;
  const { eMPa, gMPa, alfaT, ciezarKNm3 } = zmien(cechyMaterialu(m));

  return ustawMaterial(u, prety, { rodzaj: 'wlasny', E: eMPa, G: gMPa, alfaT, ciezar: ciezarKNm3 });
}

export const zZwyklegoMaterialu = (u: Uklad, prety: ReadonlySet<string>): Uklad =>
  u.prety.filter((p) => prety.has(p.id)).reduce((v, p) => ustawMaterial(v, new Set([p.id]), zwyklyMaterial(v, p)), u);

export const nazwaMaterialu = (m: Material | undefined): string => (!m ? '–' : m.rodzaj === 'beton' ? m.beton : m.nazwa || `E = ${zapisKrotko(m.E / GPA)}\u202fGPa`);

export function opisMaterialu(m: Material): string {
  if (!jestWlasny(m)) return nazwaMaterialu(m);
  const cechy = cechyMaterialu(m);

  return POLA_MATERIALU.map(({ wartosc, slowem }) => slowem(zapisKrotko(wartosc(cechy)))).join(', ');
}
