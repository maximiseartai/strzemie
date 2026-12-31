import { jestKluczem } from '@strzemie/silnik/krotki';

type RuchRysunku = 'x' | 'y' | 'wokolZ';

export function wPlaszczyznie(ruch: string, slowa: Readonly<Record<RuchRysunku, string>>): string {
  if (!jestKluczem(slowa, ruch)) throw new Error(`Ruch ${ruch} nie leży w płaszczyźnie rysunku.`);

  return slowa[ruch];
}
