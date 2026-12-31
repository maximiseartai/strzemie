export interface DrganiaStropu {
  prawieStaleMm: number;
  publiczny: boolean;
}

const G_MM_S2 = 9810;

export const NAJMNIEJ_HZ = 5;

export const DLUZSZE_NIZ_M = 12;

export const BEZ_SPRAWDZANIA_MM = 10;

export const czestotliwoscHz = (prawieStaleMm: number): number => (Math.PI / 2) * Math.sqrt((5 * G_MM_S2) / (384 * prawieStaleMm));

export const trzebaSprawdzic = ({ prawieStaleMm, publiczny }: DrganiaStropu, dlugoscM: number): boolean => publiczny && dlugoscM > DLUZSZE_NIZ_M && prawieStaleMm > BEZ_SPRAWDZANIA_MM;
