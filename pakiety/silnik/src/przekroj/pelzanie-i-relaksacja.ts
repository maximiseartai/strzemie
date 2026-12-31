export type CoStoi = 'naprezenie' | 'odksztalcenie';

export interface MaterialLepkosprezysty {
  EMPa: number;
  pelzanieKoncowe: number;
}

export interface StanWCzasie {
  sigmaMPa: number;
  eps: number;
}

export function stanPoCzasie({ EMPa, pelzanieKoncowe }: MaterialLepkosprezysty, sigmaNaPoczatkuMPa: number, coStoi: CoStoi, czasPrzezStala: number): StanWCzasie {
  const epsNaPoczatku = sigmaNaPoczatkuMPa / EMPa;

  if (coStoi === 'naprezenie') return { sigmaMPa: sigmaNaPoczatkuMPa, eps: epsNaPoczatku * (1 + pelzanieKoncowe * (1 - Math.exp(-czasPrzezStala))) };

  const wzrost = 1 + pelzanieKoncowe;

  return { sigmaMPa: (sigmaNaPoczatkuMPa * (1 + pelzanieKoncowe * Math.exp(-czasPrzezStala * wzrost))) / wzrost, eps: epsNaPoczatku };
}

export const stanKoncowy = (m: MaterialLepkosprezysty, sigmaNaPoczatkuMPa: number, coStoi: CoStoi): StanWCzasie => stanPoCzasie(m, sigmaNaPoczatkuMPa, coStoi, Infinity);
