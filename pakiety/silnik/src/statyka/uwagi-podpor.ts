/** Co trzeba powiedzieć o podporach i przegubach, zanim ktoś uwierzy w wynik: czego program przy nich nie sprawdza i co przyjął. */
import { oparta, RODZAJE_PRZEGUBOW, rodzajPrzegubu, trzyma, zamocowana, type Wiez } from '../podpory.ts';
import { spietaWzdluz } from '../przekroj/kierunek.ts';
import { pl } from '../sgn/wspolne.ts';
import type { Model } from '../model.ts';
import type { Obwiednia, Uwaga } from '../wyniki.ts';
import { zaokraglijX } from '../model.ts';
import { czesciWzdluz } from './niezmiennosc.ts';

const sprezysta = (w: Wiez): boolean => typeof w === 'object';
const wieksze = (a: Float64Array, b: Float64Array, i: number): number => Math.max(Math.abs(a[i]!), Math.abs(b[i]!));

export function uwagiPodpor(model: Model, sgn: Obwiednia): Uwaga[] {
  const { projekt, przestrzen, x } = model;
  const { podpory, przeguby = [] } = projekt.belka;
  const uwagi: Uwaga[] = [];

  // Siłę wzdłuż przy braku oparcia wykrywa statyka. Tutaj belka jest obciążona tylko w poprzek, więc wynik jest poprawny.
  const luzna = czesciWzdluz(projekt.belka).find((c) => !c.trzymana);
  if (luzna) {
    const cala = luzna.od === 0 && luzna.do === zaokraglijX(projekt.belka.dlugosc);
    uwagi.push({
      poziom: 'ostrzezenie', pole: 'belka.podpory',
      tresc: `${cala ? 'Belki' : `Części belki od ${pl(luzna.od, 2)} do ${pl(luzna.do, 2)} m`} nic nie trzyma wzdłuż, więc układ jest geometrycznie zmienny. Siły w poprzek belki są policzone dobrze, ale pierwsze popchnięcie ją przesunie. Zmień jedną podporę na nieprzesuwną.`,
    });
  }
  if (spietaWzdluz(projekt) && !projekt.obciazenia.some((o) => o.rodzaj === 'temperatura' && (o.rownomierna ?? 0) !== 0)) {
    uwagi.push({
      poziom: 'informacja', pole: 'belka.podpory',
      tresc: 'Dwie podpory trzymają belkę wzdłuż, więc skurcz i ochłodzenie będą ją rozciągać. Program tej siły sam nie dolicza (2.3.3). Zmień jedną podporę na przesuwną albo dodaj obciążenie temperaturą.',
    });
  }

  podpory.forEach((p, i) => {
    const pole = `belka.podpory.${i}`;
    if (!trzyma(p.wiezy.pion) && p.osiadanie !== 0) uwagi.push({ poziom: 'informacja', pole, tresc: `Podpora ${p.id} nie trzyma belki w pionie, więc jej osiadanie niczego nie zmienia.` });
    if (zamocowana(p) && !trzyma(p.wiezy.pion)) {
      uwagi.push({ poziom: 'informacja', pole, tresc: `Podpora ${p.id} to łyżwa: trzyma sam moment, a w pionie puszcza. Tak liczy się połowę symetrycznej belki. W budynku takiej podpory zwykle nie ma.` });
    }
    if (!oparta(p) && !zamocowana(p)) uwagi.push({ poziom: 'informacja', pole, tresc: `Podpora ${p.id} nie podpiera belki ani w pionie, ani na obrót, więc nie zmienia zginania.` });
    if (sprezysta(p.wiezy.obrot)) uwagi.push({ poziom: 'informacja', pole, tresc: `Moment na podporze ${p.id} zależy od podanej sztywności na obrót. Popękany słup jest nawet dwa razy bardziej podatny niż cały, więc sprawdź też mniejszą wartość.` });
    if (przestrzen?.bok && !p.wBok && (sprezysta(p.wiezy.pion) || sprezysta(p.wiezy.obrot))) {
      uwagi.push({ poziom: 'informacja', pole, tresc: `W bok program przyjął dla podpory ${p.id} taką samą sztywność jak w pionie. Jeśli jest inna, podaj ją osobno.` });
    }
  });

  przeguby.forEach((g, nr) => {
    const pole = `belka.przeguby.${nr}`;
    const { pion, wzdluz, obrot } = g.zwalnia;
    const gdzie = `w x = ${pl(g.x, 2)} m`;
    const i = x.findIndex((v) => v >= g.x - 1e-6);
    const nadPodpora = podpory.some((p) => zaokraglijX(p.x) === zaokraglijX(g.x));
    if (pion) {
      uwagi.push({ poziom: 'informacja', pole, tresc: `${obrot ? 'Przecięcie' : RODZAJE_PRZEGUBOW.lyzwa.nazwa} ${gdzie} nie przekazuje siły poprzecznej. To schemat do zadań i linii wpływu. W prawdziwej belce takie miejsce trzeba podeprzeć po obu stronach.` });
      return;
    }
    if (!obrot) {
      uwagi.push({ poziom: 'informacja', pole, tresc: `${wzdluz && rodzajPrzegubu(g) ? RODZAJE_PRZEGUBOW.teleskop.nazwa : 'Połączenie'} ${gdzie} przenosi moment i siłę poprzeczną, a wzdłuż się przesuwa. W żelbecie to trudny szczegół, na przykład trzpienie w tulejach. Program go nie sprawdza.` });
      return;
    }
    const V = nadPodpora ? null : wieksze(sgn.Vmin, sgn.Vmax, i);
    uwagi.push({
      poziom: 'ostrzezenie', pole,
      tresc: `Program liczy belkę po obu stronach przegubu ${gdzie}, ale nie samo połączenie.${V === null ? '' : ` Przechodzi przez nie siła do ${pl(V, 1)} kN.`} ${V === null ? 'Sprawdź oparcie obu końców na podporze (10.9.5).' : 'Krótkie wsporniki, na których leżą obie części, i ich zbrojenie policz osobno metodą kratownicową (10.9.4.6), a podkładkę według 10.9.5.'}`,
    });
    if (sgn.Tmax[i]! > 1e-6 || sgn.Tmin[i]! < -1e-6) uwagi.push({ poziom: 'informacja', pole, tresc: `Program zakłada, że przegub ${gdzie} przenosi skręcanie z jednej części na drugą.` });
    const przechodza = projekt.zbrojenie.prety.some((q) => q.odX < g.x - 1e-6 && q.doX > g.x + 1e-6);
    if (przechodza) uwagi.push({ poziom: 'informacja', pole: 'zbrojenie.prety', tresc: `Pręty przechodzą przez przegub ${gdzie}, a belka jest tam przecięta. Zakończ je po obu jego stronach, wtedy wykaz stali poda dobre długości.` });
  });
  return uwagi;
}
