import { szerokoscKrzyzulca, wytrzymaloscWezla } from '../kratownica/index.ts';
import { element } from '../krotki.ts';
import type { Model } from '../model.ts';
import { szerokoscOparcia } from '../sgn/oparcie-przekroju.ts';
import { polePretow, wysokoscUzyteczna } from '../sgn/wspolne.ts';
import type { StanScinania } from '../sgu/kratownica.ts';
import { krzyzulceTarcz, wysokoscWezla, type Nachylony } from '../tarcza/krzyzulec.ts';
import { PracaTarcz } from '../tarcza/tarcze.ts';
import type { SilyWewnetrzne } from '../wyniki.ts';
import { nosnoscKrzyzulca, type PrzekrojScinany } from './scinanie.ts';

type LiczScinanie = (sily: SilyWewnetrzne, nosnoscM: (stacja: number) => number) => StanScinania;

function przekrojTarczy(model: Model, { tarcza, koniec }: Nachylony): PrzekrojScinany | null {
  const { sekcje, sekcjaStacji, geometria: { bw, h }, beton: { fcm }, stal, projekt } = model;
  const sekcja = sekcje[element(sekcjaStacji, koniec.stacja)];

  if (!sekcja) return null;
  const strona = wysokoscUzyteczna(model, sekcja, 'dol') > 0 ? 'dol' : 'gora';
  const d = Math.min(wysokoscUzyteczna(model, sekcja, strona), tarcza.czesc.naPrzeslo);

  return d > 0 ? { bw, h, d, As: polePretow(model, sekcja, strona), fy: stal.fyk, Es: stal.Es, fcm, kruszywo: projekt.materialy.kruszywo, strzemiona: 0, rozstaw: Infinity } : null;
}

function nosnosc(model: Model, n: Nachylony): number {
  const { podpora, znak } = n.koniec;
  const p = przekrojTarczy(model, n);

  if (!p) return Infinity;
  const krzyzulec = nosnoscKrzyzulca(p, n.a, podpora.szerokosc);

  if (podpora.szerokosc === 0) return krzyzulec;
  const wezel = wytrzymaloscWezla('CCT', { fck: model.beton.fck, fcd: model.beton.fcm }) * szerokoscOparcia(model.geometria) * n.sin * szerokoscKrzyzulca({ docisk: podpora.szerokosc, wysokosc: wysokoscWezla(model, podpora, znak) }, { sin: n.sin, cos: n.cot * n.sin });

  return Math.min(krzyzulec, wezel);
}

export function zKrzyzulcamiTarcz(model: Model, licz: LiczScinanie): LiczScinanie {
  const praca = PracaTarcz.belki(model);

  if (!praca) return licz;

  return (sily, nosnoscM) => {
    const stan = licz(sily, nosnoscM);

    for (const n of krzyzulceTarcz(praca, { Mmin: sily.M, Mmax: sily.M, Vmin: sily.V, Vmax: sily.V })) {
      const wykorzystanie = (1000 * n.V) / nosnosc(model, n);
      const os = element(model.x, n.koniec.stacja);
      const { od, do: dokad } = n.tarcza.czesc.przeslo;

      for (let i = od; i <= dokad; i++) {
        if (1000 * Math.abs(element(model.x, i) - os) > n.a || wykorzystanie <= element(stan.kratownica, i)) continue;
        stan.kratownica[i] = wykorzystanie;
        stan.pasma[i] = Math.max(element(stan.pasma, i), wykorzystanie);

        if (wykorzystanie > 1) stan.zarysowanie[i] = Math.max(element(stan.zarysowanie, i), wykorzystanie);
      }
    }

    return stan;
  };
}
