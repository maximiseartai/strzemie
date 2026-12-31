import { ugieciaPoLatach, type UgieciePoLatach } from '@strzemie/silnik';
import { zapis } from '@strzemie/silnik/zapis';
import type { Uklad } from '@strzemie/uklady';
import { razNaDokument } from './policzony-raz.ts';
import { daSieOtworzyc, maPrzykladoweZbrojenie, rygielRamy, silyZRamy } from './rygiel.ts';
import { pret } from './uklad.ts';
import { zdaniePasma } from './pasmo-ugiecia.ts';

export interface UgiecieRygla extends UgieciePoLatach {
  readonly zbrojeniePrzykladowe: boolean;
  readonly momentyPoRysach: boolean;
}

function policz(u: Uklad, id: string): UgiecieRygla | null {
  if (!daSieOtworzyc(u, pret(u, id))) return null;

  const { poczatek } = rygielRamy(u, id);
  const sily = silyZRamy(u, id, poczatek);
  const [najwieksze] = (sily.ok ? ugieciaPoLatach(poczatek, sily.przypadki) : null) ?? [];

  return najwieksze ? { ...najwieksze, zbrojeniePrzykladowe: maPrzykladoweZbrojenie(poczatek), momentyPoRysach: sily.ok && sily.przypadki.some((p) => p.poRysach) } : null;
}

const policzone = razNaDokument<Uklad, Map<string, UgiecieRygla | null>>(() => new Map());

export function ugiecieRygla(u: Uklad, id: string): UgiecieRygla | null {
  const wedlugPreta = policzone(u);
  const jest = wedlugPreta.get(id);

  if (jest !== undefined) return jest;

  const nowe = policz(u, id);

  wedlugPreta.set(id, nowe);

  return nowe;
}

export interface WierszGranicy {
  readonly nazwa: string;
  readonly wartosc: string;
  readonly przekroczona: boolean;
}

const zGranica = (mm: number, granicaMm: number): string => `${zapis(mm, 1)} z ${zapis(granicaMm, 1)}\u202Fmm`;

export function wierszeUgieciaRygla({ mm, wGore, granicaMm, mianownik, przyrost }: UgiecieRygla): WierszGranicy[] {
  return [
    { nazwa: `Ugięcie po latach, L/${mianownik}`, wartosc: `${zGranica(mm, granicaMm)}${wGore ? ' w górę' : ''}`, przekroczona: mm > granicaMm },
    ...(przyrost ? [{ nazwa: `Przyrost ugięcia, L/${przyrost.mianownik}`, wartosc: zGranica(przyrost.mm, przyrost.granicaMm), przekroczona: przyrost.podane && przyrost.mm > przyrost.granicaMm }] : []),
  ];
}

export const opisUgieciaRygla = (w: UgiecieRygla): string => `Od obciążeń prawie stałych, z rysami i pełzaniem, od prostej między końcami rygla. Momenty są z ramy ${w.momentyPoRysach ? 'po zarysowaniu' : 'bez rys'}.${w.przyrost ? ' Przyrost liczy się od wykonania ścianek.' : ''} ${zdaniePasma({ ugiecieMm: w.mm, rozpietoscM: w.rozpietoscM, wysokoscM: w.wysokoscM })}`;
