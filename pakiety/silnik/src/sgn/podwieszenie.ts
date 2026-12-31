export const PUNKT_PODWIESZENIA = '6.2.1(9), 9.2.5';

export const zasiegPodwieszenia_m = (h: number, szerokoscZebra_mm = 0): number => Math.min(szerokoscZebra_mm / 2 + h / 3, h / 2) / 1000;
