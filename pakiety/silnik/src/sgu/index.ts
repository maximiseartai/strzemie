/** Sprawdzenia stanów granicznych użytkowalności wg rozdziału 7 PN-EN 1992-1-1 z polskim załącznikiem krajowym. */
import type { Model } from '../model.ts';
import { indeksNajwiekszego, nieDotyczy, pl, sprawdzenie, tex, type Strona } from '../sgn/wspolne.ts';
import type { Krok, PolaStanu, Sprawdzenie, Tablica } from '../wyniki.ts';
import { krzywiznaSrednia } from './krzywizna.ts';
import { K_NAPREZEN, naprezeniaUzytkowe } from './naprezenia.ts';
import { odpowiedz } from './odpowiedz.ts';
import { warunkiStanu } from './pola.ts';
import { dlugotrwale } from './reologia.ts';
import { odksztalcenie } from './rownowaga.ts';
import { geometriaRys, szerokoscRysy, W_MAX_PL, zbrojenieMinimalne } from './rysy.ts';
import { smuklosc, ugieciaPrzesel, type UgieciePrzesla } from './ugiecia.ts';

export { krzywiznaTemperatury, polaStanu, prawoStanu, type Opcje as OpcjePol } from './pola.ts';
export { naprezeniaStyczne, type SilyPrzekroju } from './naprezenia-styczne.ts';
export { stanPrzekroju, type PrawoMaterialu, type StanZginania } from './stan-przekroju.ts';

export interface WynikSgu {
  sprawdzenia: Sprawdzenie[];
  wytezenia: { rysa: Tablica; ugiecie: Tablica };
}

/** Sprawdzenie, które potrafi się policzyć także z zapisem kroków. Notka i tabela wyników korzystają z tej samej funkcji. */
interface Zadanie {
  id: string;
  wykonaj(slad?: Krok[]): Sprawdzenie;
}

/**
 * @param charakterystyczne pola z `polaStanu(..., 'charakterystyczna')`
 * @param quasiStale pola z `polaStanu(..., 'quasiStala', { Mrys: charakterystyczne.sily.M })`
 */
export function sprawdzeniaSgu(model: Model, charakterystyczne: PolaStanu, quasiStale: PolaStanu): WynikSgu {
  const { wMax } = model.projekt.parametry;
  const ugiecia = ugieciaPrzesel(model, quasiStale.ugiecie);
  return {
    sprawdzenia: zadania(model, charakterystyczne, quasiStale, ugiecia.przesla).map((z) => z.wykonaj()),
    wytezenia: { rysa: quasiStale.rysa.map((w) => w / wMax), ugiecie: ugiecia.wykorzystanie },
  };
}

/** Kroki obliczeń jednego sprawdzenia. Pusta lista, gdy takiego nie ma. */
export function sladSgu(model: Model, charakterystyczne: PolaStanu, quasiStale: PolaStanu, id: string): Krok[] {
  const slad: Krok[] = [];
  const { przesla } = ugieciaPrzesel(model, quasiStale.ugiecie);
  zadania(model, charakterystyczne, quasiStale, przesla).find((z) => z.id === id)?.wykonaj(slad);
  return slad;
}

function zadania(model: Model, char: PolaStanu, quasi: PolaStanu, przesla: UgieciePrzesla[]): Zadanie[] {
  return [
    ...naprezenia(model, char, quasi),
    rysa(model, quasi),
    ...zbrojenieNaRysy(model, char),
    ...przesla.flatMap((p) => [ugiecie(model, char, quasi, p), smukloscPrzesla(model, char, p)]),
  ];
}

const grupa = 'uzytkowalnosc' as const;
const sekcjaW = (model: Model, stacja: number) => model.sekcje[model.sekcjaStacji[stacja]!]!;
const sciskanie = (p: PolaStanu): Tablica => p.sigmaBetonuGora.map((g, i) => Math.max(0, -g, -p.sigmaBetonuDol[i]!));

function naprezenia(model: Model, char: PolaStanu, quasi: PolaStanu): Zadanie[] {
  const { beton: { fck }, stal: { fyk, Es }, beton: { Ecm } } = model;
  const { ekspozycja } = model.projekt.srodowisko;
  const { k1, k2, k3 } = K_NAPREZEN;
  const { alfaE } = dlugotrwale(model);
  const wStacji = (pola: PolaStanu, i: number, alfa: number, slad?: Krok[]) =>
    naprezeniaUzytkowe(model, sekcjaW(model, i), pola.sily.M[i]!, alfa, pola.zarysowany[i] === 1, slad);

  const betonChar: Zadanie = {
    id: 'sgu-beton-charakterystyczna',
    wykonaj(slad) {
      const dane = { id: this.id, nazwa: 'Ściskanie betonu', grupa, punkt: '7.2(2), NA.2.6', warunek: 'max' as const, jednostka: 'MPa' };
      if (!/^X[DS]/.test(ekspozycja)) {
        return nieDotyczy({ ...dane, opis: `Warunek chroni przed rysami wzdłuż prętów w klasach XD, XF i XS. Klasa ${ekspozycja} go nie wymaga.` });
      }
      const i = indeksNajwiekszego(sciskanie(char));
      return sprawdzenie({
        ...dane, x: model.x[i]!, wartosc: wStacji(char, i, Es / Ecm, slad).sigmaC, granica: k1 * fck,
        opis: {
          dobrze: 'Beton nie popęka wzdłuż prętów od zbyt dużego ściskania.',
          zle: 'Beton może popękać wzdłuż prętów i wpuścić chlorki do stali. Zwiększ wysokość przekroju albo klasę betonu.',
        },
      });
    },
  };
  const betonQuasi: Zadanie = {
    id: 'sgu-beton-quasi-stala',
    wykonaj(slad) {
      const i = indeksNajwiekszego(sciskanie(quasi));
      return sprawdzenie({
        id: this.id, nazwa: 'Ściskanie betonu a pełzanie', grupa, punkt: '7.2(3)', warunek: 'max', jednostka: 'MPa',
        x: model.x[i]!, wartosc: wStacji(quasi, i, Es / Ecm, slad).sigmaC, granica: k2 * fck,
        opis: {
          dobrze: 'Beton pełza proporcjonalnie do obciążenia, więc ugięcie jest policzone poprawnie.',
          zle: 'Beton jest tak ściśnięty, że pełza szybciej, niż zakłada obliczenie, więc ugięcie będzie większe od podanego. Zwiększ wysokość przekroju albo klasę betonu.',
        },
      });
    },
  };
  const stal: Zadanie = {
    id: 'sgu-stal',
    wykonaj(slad) {
      const najwieksze = Float64Array.from(char.sily.M, (_, i) => char.sigmaPretow.reduce((m, t) => (t[i]! > m ? t[i]! : m), 0));
      const i = indeksNajwiekszego(najwieksze);
      return sprawdzenie({
        id: this.id, nazwa: 'Naprężenie w prętach', grupa, punkt: '7.2(5)', warunek: 'max', jednostka: 'MPa',
        x: model.x[i]!, wartosc: wStacji(char, i, alfaE, slad).sigmaS, granica: k3 * fyk,
        opis: {
          dobrze: 'Pręty pracują sprężyście, więc rysy zamkną się po odciążeniu. Wartość uwzględnia pełzanie betonu.',
          zle: 'Pręty mogą się trwale wydłużyć i zostawić szerokie rysy. Dodaj pręty rozciągane albo zwiększ wysokość przekroju.',
        },
      });
    },
  };
  return [betonChar, betonQuasi, stal];
}

function rysa(model: Model, quasi: PolaStanu): Zadanie {
  return {
    id: 'sgu-rysa',
    wykonaj(slad) {
      const { wMax } = model.projekt.parametry;
      const { ekspozycja } = model.projekt.srodowisko;
      const dane = { id: this.id, nazwa: 'Szerokość rysy', grupa, punkt: '7.3.4 (7.8), tabl. 7.1N', warunek: 'max' as const, jednostka: 'mm' };
      const i = indeksNajwiekszego(quasi.rysa);
      if (quasi.zarysowany[i] !== 1) {
        return sprawdzenie({
          ...dane, x: null, wartosc: 0, granica: wMax,
          opis: { dobrze: 'Belka nie pęka, bo moment jest mniejszy od rysującego.', zle: '' },
        });
      }
      const { prawo, kt } = warunkiStanu(model, 'quasiStala');
      const M = quasi.sily.M[i]!;
      const strona: Strona = M < 0 ? 'gora' : 'dol';
      const o = odpowiedz(model, sekcjaW(model, i), strona, prawo);
      if (slad) naprezeniaUzytkowe(model, sekcjaW(model, i), M, o.alfaE, true, slad);
      const punkt = o.wRysie(Math.abs(M) * 1e6);
      const { w } = szerokoscRysy(geometriaRys(model, sekcjaW(model, i), strona), punkt.eps0 / punkt.kappa, (y) => odksztalcenie(punkt, y), kt, slad);
      const tablicowa = W_MAX_PL[ekspozycja];
      const skad = wMax === tablicowa ? '' : ` Dla klasy ${ekspozycja} norma dopuszcza ${pl(tablicowa, 1)} mm.`;
      return sprawdzenie({
        ...dane, x: model.x[i]!, wartosc: w, granica: wMax,
        opis: {
          dobrze: `Rysy są na tyle wąskie, że stal jest chroniona.${skad}`,
          zle: `Rysy są za szerokie. Daj więcej cieńszych prętów o tym samym polu albo zwiększ zbrojenie.${skad}`,
        },
      });
    },
  };
}

function zbrojenieNaRysy(model: Model, char: PolaStanu): Zadanie[] {
  const strony: { strona: Strona; znak: number; gdzie: string }[] = [
    { strona: 'dol', znak: 1, gdzie: 'dołem' }, { strona: 'gora', znak: -1, gdzie: 'górą' },
  ];
  const Mmax = char.sily.M.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return strony.flatMap(({ strona, znak, gdzie }): Zadanie[] => {
    const i = indeksNajwiekszego(char.sily.M.map((v) => znak * v));
    // Moment na poziomie zaokrągleń nie robi z tej strony strefy rozciąganej.
    if (znak * char.sily.M[i]! <= 1e-6 * Mmax) return [];
    return [{
      id: `sgu-as-min-${strona}`,
      wykonaj(slad) {
        const { AsMin, As } = zbrojenieMinimalne(model, sekcjaW(model, i), strona, slad);
        return sprawdzenie({
          id: this.id, nazwa: `Zbrojenie na rysy ${gdzie}`, grupa, punkt: '7.3.2 (7.1)', warunek: 'min', jednostka: 'mm²',
          x: model.x[i]!, wartosc: As, granica: AsMin,
          opis: {
            dobrze: 'Pręty przejmą siłę z pękającego betonu, więc zamiast jednej szerokiej rysy powstanie wiele wąskich.',
            zle: `Prętów jest za mało, żeby przejąć siłę z pękającego betonu. Dodaj ${gdzie} co najmniej ${pl(AsMin - As)} mm² stali.`,
          },
        });
      },
    }];
  });
}

const nazwaPrzesla = ({ odcinek: { rodzaj }, numer }: UgieciePrzesla): string =>
  (rodzaj === 'przeslo' ? `przęsło ${numer}` : rodzaj === 'wspornikLewy' ? 'lewy wspornik' : 'prawy wspornik');

function ugiecie(model: Model, char: PolaStanu, quasi: PolaStanu, p: UgieciePrzesla): Zadanie {
  return {
    id: `sgu-ugiecie-${p.numer}`,
    wykonaj(slad) {
      const w = Math.abs(p.w);
      if (slad) {
        const { alfaE, epsCs } = dlugotrwale(model, slad);
        const { prawo, beta } = warunkiStanu(model, 'quasiStala');
        const i = stacjaNajwiekszegoMomentu(quasi.sily.M, p);
        const M = quasi.sily.M[i]!;
        const o = odpowiedz(model, sekcjaW(model, i), M < 0 ? 'gora' : 'dol', prawo);
        const moment = Math.abs(M) * 1e6;
        const Mrys = Math.max(moment, Math.abs(char.sily.M[i]!) * 1e6);
        if (moment > 0) krzywiznaSrednia(o, o.wRysie(moment), { beta, Mrys, epsCs }, slad);
        const n = model.projekt.parametry.ugiecieGraniczne;
        slad.push({
          symbol: 'f', punkt: '7.4.3(7)', jednostka: 'mm', wynik: w,
          opis: `Ugięcie to podwójna całka z krzywizny po długości belki. Program liczy ją w ${model.x.length} miejscach i mierzy od linii łączącej podpory.`,
          wzor: String.raw`f = \iint \kappa(x)\,dx^2`, podstawienie: String.raw`\alpha_e = ${tex(alfaE, 2)},\ \varepsilon_{cs} = ${tex(epsCs * 1000, 3)}\ ‰`,
        }, {
          symbol: 'f_{lim}', punkt: '7.4.1(4)', jednostka: 'mm', wynik: p.granica,
          opis: p.odcinek.rodzaj === 'przeslo' ? 'Ugięcie dopuszczalne.' : 'Ugięcie dopuszczalne. Wspornik porównujemy z podwójną długością, bo wygina się jak połowa przęsła.',
          wzor: String.raw`f_{lim} = \frac{L}{${tex(n, 0)}}`, podstawienie: String.raw`\frac{${tex(p.L * 1000, 0)}}{${tex(n, 0)}}`,
        });
      }
      return sprawdzenie({
        id: this.id, nazwa: `Ugięcie, ${nazwaPrzesla(p)}`, grupa, punkt: '7.4.3, 7.4.1(4)', warunek: 'max', jednostka: 'mm',
        x: model.x[p.stacja]!, wartosc: w, granica: p.granica,
        opis: {
          dobrze: `Belka wygnie się ${p.w < 0 ? 'w górę ' : ''}o ${pl(w, 1)} mm, licząc po latach razem z pełzaniem i skurczem.`,
          zle: 'Belka wygnie się za mocno. Najwięcej daje większa wysokość przekroju, potem więcej prętów rozciąganych.',
        },
      });
    },
  };
}

function smukloscPrzesla(model: Model, char: PolaStanu, p: UgieciePrzesla): Zadanie {
  return {
    id: `sgu-smuklosc-${p.numer}`,
    wykonaj(slad) {
      const i = stacjaNajwiekszegoMomentu(char.sily.M, p);
      const M = char.sily.M[i]!;
      const { sigmaS } = naprezeniaUzytkowe(model, sekcjaW(model, i), M, dlugotrwale(model).alfaE, true);
      const s = smuklosc(model, p, i, M, sigmaS, slad);
      const dane = { id: this.id, nazwa: `Smukłość L/d, ${nazwaPrzesla(p)}`, grupa, punkt: '7.4.2 (7.16)', warunek: 'max' as const, jednostka: '' };
      if (!s) return nieDotyczy({ ...dane, opis: 'Metody nie da się użyć, bo po stronie rozciąganej nie ma prętów albo belka nie jest zginana.' });
      const { LdoD: wartosc, graniczna: granica } = s;
      return {
        ...dane, wartosc, granica, wytezenie: wartosc / granica, x: model.x[i]!, status: 'nieDotyczy',
        opis: `Tylko informacja, bo ugięcie jest policzone dokładnie. ${wartosc <= granica
          ? 'Metoda uproszczona też by je przyjęła.' : 'Sama metoda uproszczona kazałaby policzyć ugięcie, co program zrobił.'}`,
      };
    },
  };
}

/** W przęśle miarodajny jest moment, który wygina je w dół, a na wsporniku największy z obu znaków. */
function stacjaNajwiekszegoMomentu(M: Tablica, { odcinek: { od, do: do_, rodzaj } }: UgieciePrzesla): number {
  const waga = (i: number) => (rodzaj === 'przeslo' ? M[i]! : Math.abs(M[i]!));
  let k = od;
  for (let i = od; i <= do_; i++) if (waga(i) > waga(k)) k = i;
  return k;
}
