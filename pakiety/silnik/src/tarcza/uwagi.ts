import { wytrzymaloscWezla } from '../kratownica/index.ts';
import type { Model } from '../model.ts';
import { nachodzacePodpory, oparcieWModelu } from '../oparcie.ts';
import type { Podpora } from '../schemat.ts';
import { fcd, pl } from '../sgn/wspolne.ts';
import type { Uwaga } from '../wyniki.ts';
import { tarczeBelki } from './tarcze.ts';

export const zdanieNachodzacych = ({ lewa, prawa }: { readonly lewa: Podpora; readonly prawa: Podpora }): string =>
  `Podpory ${lewa.id} i ${prawa.id} stoją co ${pl(prawa.x - lewa.x, 2)} m, a mają szerokość ${pl(lewa.szerokosc)} i ${pl(prawa.szerokosc)} mm, więc nachodzą na siebie. Rozsuń je albo zostaw jedną szerszą.`;

export function uwagiNachodzacych(model: Model): Uwaga[] {
  const para = nachodzacePodpory(model.projekt.belka.podpory, (s) => oparcieWModelu(model, s));

  return para ? [{ poziom: 'ostrzezenie', pole: 'belka.podpory', tresc: zdanieNachodzacych(para) }] : [];
}

function uwagiSil(model: Model): Uwaga[] {
  const { projekt: { obciazenia, parametry }, geometria: { pasy }, beton: { fck } } = model;
  const tarcze = tarczeBelki(model);
  const szerokosc = pasy.at(-1)?.b1 ?? model.geometria.bw;
  const wytrzymalosc = wytrzymaloscWezla('CCC', { fck, fcd: fcd(model) });

  return obciazenia.flatMap((o, i): Uwaga[] => {
    if (o.rodzaj !== 'sila' || o.P <= 0 || !tarcze.some(({ czesc }) => o.x > czesc.od && o.x < czesc.do)) return [];
    const P = o.P * (o.dzialanie === 'G' ? parametry.gammaGsup : parametry.gammaQ);
    const dlugosc = Math.ceil((1000 * P) / (szerokosc * wytrzymalosc) / 10) * 10;

    return [{ poziom: 'informacja', pole: `obciazenia.${i}`, tresc: `Siła ${pl(o.P)} kN stoi na krótkiej części belki. Musi naciskać na nią na długości co najmniej ${pl(dlugosc)} mm, inaczej zmiażdży beton pod sobą (6.5.4(4), wzór 6.60).` }];
  });
}

export function uwagiTarcz(model: Model): Uwaga[] {
  const tarcze = tarczeBelki(model);

  if (tarcze.length === 0) return [];

  return [{
    poziom: 'informacja', pole: 'belka.podpory',
    tresc: `${tarcze.map((t) => t.nazwa).join(', ')}: krócej niż trzy wysokości belki, więc program liczy tam tarczę, czyli ściąg z prętów, ukośny krzyżulec z betonu, węzły i siatkę przy bokach (5.3.1(3), 6.5, 9.7).`,
  }, ...uwagiSil(model)];
}
