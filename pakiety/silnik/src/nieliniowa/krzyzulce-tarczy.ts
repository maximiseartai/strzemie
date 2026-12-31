import { szerokoscKrzyzulca, wytrzymaloscKrzyzulca } from '../kratownica/index.ts';
import { element } from '../krotki.ts';
import type { Model } from '../model.ts';
import { szerokoscOparcia } from '../sgn/oparcie-przekroju.ts';
import { fcd } from '../sgn/wspolne.ts';
import type { StanScinania } from '../sgu/kratownica.ts';
import { krzyzulceTarcz, wysokoscWezla, type Nachylony } from '../tarcza/krzyzulec.ts';
import { PracaTarcz } from '../tarcza/tarcze.ts';
import type { SilyWewnetrzne } from '../wyniki.ts';

type LiczScinanie = (sily: SilyWewnetrzne, nosnoscM: (stacja: number) => number) => StanScinania;

function nosnosc(model: Model, { koniec: { podpora, znak }, sin, cot }: Nachylony): number {
  if (podpora.szerokosc === 0) return Infinity;
  const pasmo = szerokoscKrzyzulca({ docisk: podpora.szerokosc, wysokosc: wysokoscWezla(model, podpora, znak) }, { sin, cos: cot * sin });

  return sin * pasmo * szerokoscOparcia(model.geometria) * wytrzymaloscKrzyzulca({ fck: model.beton.fck, fcd: fcd(model) }, 'rozciagany');
}

export function zKrzyzulcamiNormy(model: Model, licz: LiczScinanie): LiczScinanie {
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
