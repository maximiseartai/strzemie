import { arkuszDxf, rysunekDxf } from '@strzemie/silnik';
import type { Format } from '../prety/arkusz.ts';
import type { TrescKartki } from '../prety/OknoKartek.tsx';
import { kartkiBelki } from '../prety/Wydruk.tsx';
import { kartkiRysunku } from './index.tsx';
import type { ElementKompletu, Komplet } from './komplet.ts';
import { ileKartekZbiorczych, kartkiZbiorcze, uwagiKompletu, type NaArkuszach } from './Zbiorcze.tsx';

const kartkiElementu = ({ rysunek: r }: ElementKompletu, format: Format): readonly TrescKartki[] => (r.rodzaj === 'belka' ? kartkiBelki(r.belka, { format }) : kartkiRysunku(r.rysunek, format)).kartki;

const zSztukami = ({ nazwa, sztuk }: ElementKompletu): string => (sztuk > 1 ? `${nazwa}, ${sztuk} szt.` : nazwa);

export function kartkiKompletu(komplet: Komplet, format: Format): TrescKartki[] {
  const { obiekt, elementy } = komplet;
  const rysunki = elementy.map((element) => ({ element, kartki: kartkiElementu(element, format).map((k) => ({ ...k, obiekt, nazwa: zSztukami(element) })) }));
  let nastepna = ileKartekZbiorczych(elementy.length, uwagiKompletu(komplet), format) + 1;

  const naArkuszach = rysunki.map(({ element, kartki: { length: ile } }): NaArkuszach => {
    const od = nastepna;
    nastepna += ile;

    return { element, od, ile };
  });

  return [...kartkiZbiorcze(komplet, naArkuszach, format), ...rysunki.flatMap(({ kartki }) => kartki)];
}

export const dxfElementu = ({ rysunek: r }: ElementKompletu): string => (r.rodzaj === 'belka' ? rysunekDxf(r.belka.wynik.model.projekt, r.belka.wynik, r.belka.slupy) : arkuszDxf(r.rysunek));
