import { Liczba, liczbyW, nieDecyduje, podstaw, takze, wpisz, zrodlaKroku, type ZrodloLiczby } from '../wspolne.ts';
import type { Model } from '../model.ts';
import type { Projekt } from '../schemat.ts';
import { danePrzekroju, przebuduj } from '../sgn/miejsce.ts';
import { przekrojWStacji } from '../sgn/stan-ukosny-liczby.ts';
import { najgorszyUklad, rozloz, rozpisz, tyleSamo } from '../sgn/skutek-obciazen.ts';
import { skutekWStacji } from '../sgn/skutek-w-stacji.ts';
import type { Strona } from '../sgn/wspolne.ts';
import { zBetonu } from '../sgn/zrodla.ts';
import type { Przypadek } from '../statyka/belka.ts';
import type { Krok } from '../wyniki.ts';
import { LiczbyZPrzeliczenia } from '../z-przeliczenia.ts';
import { skladoweKrzywizny } from './krzywizna.ts';
import { naprezeniaUzytkowe } from './naprezenia.ts';
import { odpowiedz } from './odpowiedz.ts';
import { historiaRys } from './pola.ts';
import { mnoznikPelzania } from './reologia.ts';
import { krokPelzaniaMocnego, modulBetonu, type KrokiReologii } from './reologia-kroki.ts';

const OPISY = {
  alfaE: ['Ile razy stal jest sztywniejsza od betonu', ''],
  xI: ['Oś obojętna przekroju niezarysowanego', 'mm'],
  II: ['Bezwładność przekroju niezarysowanego', 'cm⁴'],
  fctm: ['Naprężenie, przy którym beton pęka', 'MPa'],
  I0: ['Bezwładność w chwili pękania', 'cm⁴'],
  y0: ['Odległość osi od krawędzi rozciąganej w chwili pękania', 'mm'],
  Mcr: ['Moment rysujący', 'kNm'],
  xII: ['Oś obojętna przekroju przez rysę', 'mm'],
  III: ['Bezwładność przekroju przez rysę', 'cm⁴'],
  Mrys: ['Największy moment w historii', 'kNm'],
  zeta: ['Udział przekroju zarysowanego', ''],
  kI: ['Krzywizna przekroju niezarysowanego', '1/km'],
  kII: ['Krzywizna przekroju przez rysę', '1/km'],
  kappa: ['Krzywizna średnia', '1/km'],
  kSigma: ['Ściskanie betonu względem jego wytrzymałości', ''],
} as const;

type Wielkosc = keyof typeof OPISY;

const KLUCZE = ['alfaE', 'xI', 'II', 'fctm', 'I0', 'y0', 'Mcr', 'xII', 'III', 'Mrys', 'zeta', 'kI', 'kII', 'kappa', 'kSigma'] as const satisfies readonly Wielkosc[];

const ZETA = { norma: 'EC2-1-1:2008', punkt: '7.4.3(3) (7.19)' } as const;

interface Stan {
  readonly model: Model;
  readonly alfaE: number;
  readonly M_kNm: number;
  readonly dawne_kNm: readonly number[];
  readonly epsCs: number;
  readonly phi: number | null;
}

export interface OpisywanaKrzywizna {
  readonly model: Model;
  readonly przypadki: readonly Przypadek[];
  readonly i: number;
  readonly M: Liczba;
  readonly dawne_kNm: readonly number[];
  readonly alfaE: number;
  readonly epsCs: number;
  readonly beta: number;
  readonly nieliniowe: boolean;
  readonly reologia: KrokiReologii;
}

function policz({ model, alfaE: zwykla, M_kNm, dawne_kNm, epsCs, phi }: Stan, miejsce: ReturnType<typeof przekrojWStacji>, beta: number): Readonly<Record<Wielkosc, number>> {
  const { sekcja } = miejsce(model);
  const strona: Strona = M_kNm < 0 ? 'gora' : 'dol';
  const przy = (alfa: number, s: Strona) => odpowiedz(model, sekcja, s, { rodzaj: 'liniowe', alfaE: alfa });
  const moment = Math.abs(M_kNm) * 1e6;
  const { Mrys, zarysowany } = historiaRys(przy(zwykla, strona), moment, dawne_kNm, (s) => przy(zwykla, s).Mcr);
  const mocny = phi === null ? null : pelzanieMocnoSciskanego(model, { sekcja, M_kNm, zarysowany, phi });
  const alfaE = mocny?.alfaE ?? zwykla;
  const o = przy(alfaE, strona);
  const punkt = o.wRysie(moment);
  const { k1, k2, z, srednia } = skladoweKrzywizny(o, punkt, { beta, Mrys, epsCs });
  const { h } = o.przekroj;

  return {
    alfaE, xI: h - o.fazaI.yc, II: o.fazaI.I / 1e4, fctm: (o.Mcr * o.wChwiliRysy.yc) / o.wChwiliRysy.I, I0: o.wChwiliRysy.I / 1e4, y0: o.wChwiliRysy.yc, Mcr: o.Mcr / 1e6,
    xII: h - punkt.eps0 / punkt.kappa, III: punkt.M / (o.Ec * punkt.kappa) / 1e4, Mrys: Mrys / 1e6, zeta: z, kI: k1 * 1e6, kII: k2 * 1e6, kappa: srednia * 1e6, kSigma: mocny?.kSigma ?? 0,
  };
}

function najwiekszyMoment({ model, przypadki, i, M, dawne_kNm }: OpisywanaKrzywizna, Mrys_kNm: number): Liczba {
  if (tyleSamo(Mrys_kNm, Math.abs(M.wartosc))) return M;
  const belka = { model, przypadki, stan: 'charakterystyczna' } as const;
  const skutek = skutekWStacji(belka, i, 'M');

  const zrodla = [1, -1].flatMap((znak): readonly ZrodloLiczby[] => {
    const rozlozony = rozloz(belka, skutek, najgorszyUklad(belka, { ...skutek, wModelu: (m) => (p) => znak * skutek.wModelu(m)(p) }));
    const rozpisany = dawne_kNm.some((dawny) => tyleSamo(dawny, rozlozony.razem)) ? rozpisz(belka, rozlozony) : null;

    return (tyleSamo(Math.abs(rozlozony.razem), Mrys_kNm) && rozpisany && zrodlaKroku(podstaw`${rozpisany}`)) || [];
  });

  return Liczba.zRachunku('Największy moment od obciążeń z pełną wartością', Mrys_kNm, 'kNm', () => zrodla);
}

export function krokiKrzywizny(r: OpisywanaKrzywizna, slad: Krok[]): Liczba {
  const { model, i, M, dawne_kNm, alfaE, epsCs, beta, nieliniowe, reologia } = r;
  const { projekt } = model;
  const { belka } = Liczba.dane(projekt);
  const miejsce = przekrojWStacji(model, i);
  const teraz: Stan = { model, alfaE, M_kNm: M.wartosc, dawne_kNm, epsCs, phi: nieliniowe ? reologia.phi.wartosc : null };
  const wytrzymalosc = zBetonu(model, 'Średnia wytrzymałość betonu na rozciąganie', (b) => b.fctm, 'MPa');
  const zBetonem = (zmiana: Partial<Model['beton']>): Stan => ({ ...teraz, model: { ...model, beton: { ...model.beton, ...zmiana } } });
  const najwiekszy = najwiekszyMoment(r, policz(teraz, miejsce, beta).Mrys);

  const l = new LiczbyZPrzeliczenia<Wielkosc, Stan, Projekt>({
    opisy: OPISY, klucze: KLUCZE, teraz, dokument: projekt, policz: (stan) => policz(stan, miejsce, beta),
    kandydaci: [...danePrzekroju(projekt), ...liczbyW(belka)], zDokumentu: (p) => ({ ...teraz, model: przebuduj(model, p) }),
    wejscia: [
      { zrodlo: M, razy: (ile) => ({ ...teraz, M_kNm: M.wartosc * ile }) }, { zrodlo: reologia.EcEff, razy: (ile) => ({ ...teraz, alfaE: alfaE / ile }) },
      { zrodlo: reologia.epsCs, razy: (ile) => ({ ...teraz, epsCs: epsCs * ile }) }, { zrodlo: wytrzymalosc, razy: (ile) => zBetonem({ fctm: model.beton.fctm * ile }) },
      { zrodlo: modulBetonu(model, model.beton), razy: (ile) => zBetonem({ Ecm: model.beton.Ecm * ile }) },
      ...(nieliniowe ? [{ zrodlo: reologia.phi, razy: (ile: number) => ({ ...teraz, phi: reologia.phi.wartosc * ile }) }] : []),
      ...(najwiekszy === M ? [] : [{ zrodlo: najwiekszy, razy: (ile: number) => ({ ...teraz, dawne_kNm: dawne_kNm.map((dawny) => dawny * ile) }) }]),
    ],
  });

  const Mcr: Krok = {
    symbol: 'M_{cr}', punkt: '7.4.3(3)', jednostka: 'kNm', wynik: l.wartosc('Mcr'),
    opis: 'Moment rysujący: przy nim naprężenie na krawędzi rozciąganej osiąga wytrzymałość betonu na rozciąganie. Beton pęka zaraz po obciążeniu, więc przekrój liczymy tu bez pełzania.',
    wzor: String.raw`M_{cr} = \frac{f_{ctm} \cdot I_{I,0}}{h - x_{I,0}}`, ...podstaw`\frac{${wpisz(wytrzymalosc, 2)} \cdot ${wpisz(l.liczba('I0'), 0)} \cdot 10^4}{${l.liczba('y0')}} \cdot 10^{-6}`,
  };

  const zeta: Krok = {
    symbol: String.raw`\zeta`, punkt: '7.4.3(3) (7.19)', jednostka: '', wynik: l.wartosc('zeta'),
    opis: l.wartosc('zeta') === 0 ? 'Moment jest mniejszy od rysującego, więc przekrój pracuje cały.' : 'Ta część krzywizny pochodzi z przekroju zarysowanego, reszta z betonu, który między rysami jest jeszcze cały.',
    wzor: String.raw`\zeta = 1 - \beta \cdot \left(\frac{M_{cr}}{M}\right)^2`,
    ...(l.wartosc('zeta') === 0 ? podstaw`${wpisz(Liczba.przyjeta('Moment jest mniejszy od rysującego, więc rysy nie ma', 0, ''), 0)}`
      : podstaw`1 - ${Liczba.zNormy(beta, ZETA)} \cdot \left(\frac{${Liczba.zKroku(Mcr)}}{${wpisz(najwiekszy, 1, najwiekszy.wartosc < 0 ? -1 : 1)}}\right)^2`),
  };

  const udzial = wpisz(Liczba.zKroku(zeta), 3);
  const zRysy = l.wartosc('zeta') === 0 ? nieDecyduje(l.liczba('kII'), 3) : wpisz(l.liczba('kII'), 3);

  const kappa: Krok = {
    symbol: String.raw`\kappa`, punkt: '7.4.3(3) (7.18)', jednostka: '1/km', wynik: l.wartosc('kappa'), opis: 'Średnia krzywizna w najbardziej wygiętym miejscu, razem ze skurczem.',
    wzor: String.raw`\kappa = \zeta \cdot \kappa_{II} + (1-\zeta) \cdot \kappa_I`, ...podstaw`${udzial} \cdot ${zRysy} + (1 - ${udzial}) \cdot ${wpisz(l.liczba('kI'), 3)}`,
  };

  if (nieliniowe) slad.push(krokPelzaniaMocnego(reologia.phi, l.liczba('kSigma')));

  slad.push({
    symbol: 'I_I', punkt: '7.4.3(3)', jednostka: 'cm⁴', wynik: l.wartosc('II'), opis: 'Moment bezwładności przekroju niezarysowanego. Stal zamieniamy na równoważną ilość betonu.',
    wzor: String.raw`I_I = I_c + \sum (\alpha_e - 1) \cdot A_{s} \cdot (y_s - y_I)^2`, ...podstaw`x_I = ${l.liczba('xI')}\ \mathrm{mm},\quad \alpha_e = ${wpisz(l.liczba('alfaE'), 2)}${takze([l.liczba('II')])}`,
  }, Mcr, {
    symbol: 'I_{II}', punkt: '7.4.3(3)', jednostka: 'cm⁴', wynik: l.wartosc('III'), opis: 'Moment bezwładności przekroju przez rysę: ściskany beton (I_cc) i pręty, bez betonu rozciąganego.',
    wzor: String.raw`I_{II} = I_{cc} + \sum \alpha_e \cdot A_{s} \cdot (y_s - y_{II})^2`, ...podstaw`x_{II} = ${l.liczba('xII')}\ \mathrm{mm}${takze([l.liczba('III')])}`,
  }, zeta, kappa);

  return Liczba.zKroku(kappa);
}

export const pelzanieMocnoSciskanego = (model: Model, stan: { readonly sekcja: Model['sekcje'][number]; readonly M_kNm: number; readonly zarysowany: boolean; readonly phi: number }) => {
  const kSigma = naprezeniaUzytkowe(model, stan.sekcja, stan.M_kNm, model.stal.Es / model.beton.Ecm, stan.zarysowany).sigmaC / model.beton.fck;

  return { kSigma, alfaE: (model.stal.Es * (1 + stan.phi * mnoznikPelzania(kSigma))) / model.beton28.Ecm };
};
