import type { LiterySztywnosci } from './zapis.ts';
import type { Figura, Mnozenie } from './figury.ts';
import { czteryCyfry, tex4 } from './zapis.ts';

export interface Linijka {
  tex: string;
  tekst: string;
}

const UDZIAL_POLA: Record<Figura['rodzaj'], Linijka | null> = {
  prostokat: null,
  trojkat: { tex: String.raw`\tfrac{1}{2}`, tekst: '1/2' },
  parabola: { tex: String.raw`\tfrac{2}{3}`, tekst: '2/3' },
  szescienna: { tex: String.raw`\tfrac{1}{4}`, tekst: '1/4' },
};

const LITERY: readonly (readonly [RegExp, string])[] = [
  [/\\text\{([^{}]*)\}/g, '$1'], [/\\bar\{([^{}]*)\}/g, '$1'], [/\\delta/g, 'δ'], [/\\Delta/g, 'Δ'], [/\\varphi/g, 'φ'], [/[_^{}\\]/g, ''],
];

const bezTexa = (tex: string): string => LITERY.reduce((s, [wzor, na]) => s.replaceAll(wzor, na), tex);

function skladnik({ rodzaj, wysokosc, podstawa, rzedna }: Figura, krotnosc: number): Linijka {
  const udzial = UDZIAL_POLA[rodzaj];
  const liczby = [wysokosc, podstawa, rzedna].map(Math.abs);
  const naJednaSztywnosc = Math.abs(krotnosc - 1) < 1e-6;
  const tex = [...(udzial ? [udzial.tex] : []), ...liczby.map(tex4)].join(String.raw` \cdot `);
  const tekst = [...(udzial ? [udzial.tekst] : []), ...liczby.map(czteryCyfry)].join(' · ');

  return naJednaSztywnosc ? { tex, tekst } : { tex: String.raw`${tex} : ${tex4(krotnosc)}`, tekst: `${tekst} : ${czteryCyfry(krotnosc)}` };
}

export function linijkaMnozenia({ figury, odcinki, suma }: Mnozenie, EI: number, litery: LiterySztywnosci, symbol: string): Linijka {
  const skladniki = figury.map((f, i) => {
    const { tex, tekst } = skladnik(f, odcinki[f.odcinek]!.sztywnosc / EI);
    const [minus, plus] = i === 0 ? ['-', ''] : ['- ', '+ '];
    const znak = f.wklad < 0 ? minus : plus;

    return { tex: `${znak}{${tex}}`, tekst: `${znak}${tekst}` };
  });

  return {
    tex: String.raw`${symbol} = \tfrac{1}{${litery}}\,[\,${skladniki.map((s) => s.tex).join(' ')}\,] = \frac{${tex4(suma * EI)}}{${litery}}`,
    tekst: `${bezTexa(symbol)} = (${skladniki.map((s) => s.tekst).join(' ')}) / ${litery} = ${czteryCyfry(suma * EI)} / ${litery}`,
  };
}
