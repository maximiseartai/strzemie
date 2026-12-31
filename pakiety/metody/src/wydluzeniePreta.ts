export interface WydluzeniePreta {
  poleCm2: number;
  naprezenieMPa: number;
  wydluzenieMm: number;
}

export function wydluzeniePretaOkraglego({ NkN, dlugoscM, srednicaMm, EGPa }: { NkN: number; dlugoscM: number; srednicaMm: number; EGPa: number }): WydluzeniePreta {
  const poleCm2 = (Math.PI * srednicaMm ** 2) / 400;
  const naprezenieMPa = (10 * NkN) / poleCm2;

  return { poleCm2, naprezenieMPa, wydluzenieMm: (naprezenieMPa * dlugoscM) / EGPa };
}
