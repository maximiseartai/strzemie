import { PARAMETRY_PL } from '../domyslne.ts';
import { Liczba, podstaw, wpisz, type ZrodloLiczby } from '../liczba.ts';
import { betonKlasy, stalGatunku } from '../materialy.ts';
import { poleKola } from '../przekroj/prety.ts';
import { nieDotyczy, pl, sprawdzenie } from '../sgn/wspolne.ts';
import { zakotwieniePelne } from '../wykaz/zaklad.ts';
import type { Krok, Sprawdzenie } from '../wyniki.ts';

import type { DaneSlupa } from './dane.ts';
import type { GeometriaSlupa } from './przekroj.ts';

const CIENKIE_DO = 20;

const NAJRZADZIEJ = 150;

const CZESC_NA_KONCU = 3;

const DOSC_MIEJSCA_NA_BETON = 100;

const STRZEMIONA = [8, 10, 12] as const;

interface PretyNaZakladzie {
  readonly srednica: number;
  readonly dlugosc: number;
  readonly najcienszeStrzemie: number;
  readonly rozstaw: number;
  readonly przyKoncach: number;
}

export interface StrzemionaNaZakladzie {
  readonly srednica: number;
  readonly rozstaw: number;
  readonly rozstawPrzyKoncach: number;
}

const najrzadziej = ({ srednica, dlugosc }: Pick<PretyNaZakladzie, 'srednica' | 'dlugosc'>, strzemie: number): number => {
  if (srednica < CIENKIE_DO) return Infinity;

  const naKoncu = Math.ceil(poleKola(srednica) / (2 * poleKola(strzemie)));

  return Math.min(NAJRZADZIEJ, dlugosc / CZESC_NA_KONCU / Math.max(1, naKoncu - 1));
};

export function strzemionaNaZakladzie({ srednica, dlugosc, najcienszeStrzemie, rozstaw, przyKoncach }: PretyNaZakladzie): StrzemionaNaZakladzie {
  const zeStrzemieniem = (strzemie: number): StrzemionaNaZakladzie => ({ srednica: strzemie, rozstaw: Math.floor(rozstaw / 10 + 1e-9) * 10, rozstawPrzyKoncach: Math.floor(Math.min(przyKoncach, najrzadziej({ srednica, dlugosc }, strzemie)) / 10 + 1e-9) * 10 });

  const mozliwe = [najcienszeStrzemie, ...STRZEMIONA.filter((s) => s > najcienszeStrzemie)].map(zeStrzemieniem);

  return mozliwe.find((s) => s.rozstawPrzyKoncach >= Math.min(DOSC_MIEJSCA_NA_BETON, Math.floor(przyKoncach / 10) * 10)) ?? mozliwe.reduce((_, najgrubsze) => najgrubsze);
}

export const najkrotszyZaklad = (srednica: number): number => zakotwieniePelne({ beton: betonKlasy('C50/60'), stal: stalGatunku('B500SP'), parametry: PARAMETRY_PL }, srednica).zaklad;

export interface ZakladWSlupie {
  readonly srednica: number;
  readonly dlugosc: number;
  readonly polePreta: number;
  readonly strzemionNaKoncu: number;
  readonly poleStrzemion: number;
}

export function zakladWSlupie(dane: DaneSlupa, { prety }: GeometriaSlupa): ZakladWSlupie {
  const { srednica: fiStrzemienia, rozstawPrzyKoncach: s } = dane.zbrojenie.strzemiona;

  const srednica = Math.max(...prety.map((p) => p.srednica));

  const dlugosc = zakotwieniePelne(dane, srednica).zaklad;

  const strzemionNaKoncu = Math.floor(dlugosc / CZESC_NA_KONCU / s) + 1;

  return { srednica, dlugosc, polePreta: poleKola(srednica), strzemionNaKoncu, poleStrzemion: 2 * strzemionNaKoncu * poleKola(fiStrzemienia) };
}

function krokiZakladu(dane: DaneSlupa, z: ZakladWSlupie): Krok[] {
  const { beton, stal, zbrojenie, parametry } = Liczba.dane(dane);

  const { strzemiona, prety } = zbrojenie;

  const srednice: readonly ZrodloLiczby[] = prety.uklad === 'okrag' ? [prety.srednica] : [prety.dol.srednica, prety.gora.srednica, prety.przod.srednica, prety.tyl.srednica];

  const srednica = Liczba.zRachunku('Najgrubszy pręt', z.srednica, 'mm', srednice);

  const zaklad: Krok = {
    symbol: 'l_0', nazwa: 'Zakład przy dole słupa', opis: 'Tyle pręt słupa biegnie obok pręta wypuszczonego z dołu. Wszystkie pręty łączą się w jednym miejscu, więc zakład jest półtora raza dłuższy od zakotwienia.', wynik: z.dlugosc, jednostka: 'mm', punkt: '8.7.3(1) (8.10)',
    wzor: String.raw`l_0 = \alpha_6 \cdot \frac{\phi}{4} \cdot \frac{f_{yd}}{f_{bd}}`,
    ...podstaw`${wpisz(Liczba.zNormy(1.5, { norma: 'EC2-1-1:2008', punkt: 'tabl. 8.3' }), 1)} \cdot \frac{${wpisz(srednica, 0)}}{4} \cdot ${wpisz(Liczba.zRachunku('f_yd przez przyczepność', (4 * z.dlugosc) / (1.5 * z.srednica), '', [stal.fyk, parametry.gammaS, beton.fctk005, parametry.gammaC]), 1)}`,
  };

  const pole: Krok = {
    symbol: String.raw`\sum A_{st}`, nazwa: 'Strzemiona na końcach zakładu', opis: 'Pręty na zakładzie rozpychają beton najmocniej na końcach, więc liczą się strzemiona z pierwszej i ostatniej trzeciej części zakładu.', wynik: z.poleStrzemion, jednostka: 'mm²', punkt: '8.7.4.1(3), rys. 8.9',
    wzor: String.raw`\sum A_{st} = 2 \cdot n \cdot \frac{\pi \cdot \phi_w^2}{4}`,
    ...podstaw`2 \cdot ${wpisz(Liczba.zRachunku('Strzemiona w trzeciej części zakładu', z.strzemionNaKoncu, '', [strzemiona.rozstawPrzyKoncach, Liczba.zKroku(zaklad)]), 0)} \cdot \frac{\pi \cdot ${wpisz(strzemiona.srednica, 0)}^2}{4}`,
  };

  return z.srednica < CIENKIE_DO ? [zaklad] : [zaklad, pole];
}

export function warunkiZakladu(dane: DaneSlupa, g: GeometriaSlupa, slad?: Krok[]): Sprawdzenie[] {
  const z = zakladWSlupie(dane, g);

  const { rozstawPrzyKoncach: s } = dane.zbrojenie.strzemiona;

  slad?.push(...krokiZakladu(dane, z));

  const wspolne = { grupa: 'konstrukcja', x: null } as const;

  const strzemiona = { ...wspolne, id: 'strzemionaZakladu', nazwa: 'Strzemiona na zakładzie', punkt: '8.7.4.1(3)', warunek: 'min', jednostka: 'mm²' } as const;

  return [
    sprawdzenie({
      ...wspolne, id: 'zakladPretowSlupa', nazwa: 'Zakład przy dole słupa', punkt: '8.7.3(1) (8.10)', warunek: 'max', jednostka: 'mm', wartosc: z.dlugosc, granica: dane.l * 1e3,
      opis: { dobrze: `Pręty ⌀${pl(z.srednica)} łączą się z prętami z dołu na ${pl(z.dlugosc)} mm i mieszczą się w słupie.`, zle: `Zakład prętów ⌀${pl(z.srednica)} jest dłuższy niż cały słup. Weź cieńsze pręty.` },
    }),
    z.srednica < CIENKIE_DO
      ? nieDotyczy({ ...strzemiona, opis: `Pręty są cieńsze niż ${CIENKIE_DO} mm, więc wystarczą zwykłe strzemiona słupa, 8.7.4.1(2).` })
      : sprawdzenie({
        ...strzemiona, wartosc: z.poleStrzemion, granica: z.polePreta, wytezenie: Math.max(z.polePreta / z.poleStrzemion, s / NAJRZADZIEJ),
        opis: { dobrze: 'Na końcach zakładu jest dość strzemion, żeby pręty nie rozepchnęły betonu.', zle: s > NAJRZADZIEJ ? `Na zakładzie prętów ⌀${pl(z.srednica)} strzemiona mogą stać najwyżej co ${NAJRZADZIEJ} mm.` : 'Na końcach zakładu jest za mało strzemion. Zagęść je przy dole słupa albo weź grubsze.' },
      }),
  ];
}
