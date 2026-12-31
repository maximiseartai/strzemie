import { Liczba, liczbyW, podstaw, takze, wpisz } from '../wspolne.ts';
import type { Model } from '../model.ts';
import type { Projekt } from '../schemat.ts';
import { danePrzekroju, przebuduj } from '../sgn/miejsce.ts';
import { przekrojWStacji } from '../sgn/stan-ukosny-liczby.ts';
import { zBetonu } from '../sgn/zrodla.ts';
import type { Krok } from '../wyniki.ts';
import { LiczbyZPrzeliczenia } from '../z-przeliczenia.ts';
import { pl } from '../zapis.ts';
import { zeta } from './krzywizna.ts';
import { krokPelzaniaMocnego } from './reologia-kroki.ts';
import { najwiekszeRozciaganie, najwiekszeSciskanie, pelzajacyUkosnie, przekrojUzytkowy } from './przekroj-ukosny.ts';

const OPISY = {
  kappaY: ['Wygięcie w pionie z równowagi sił', '1/km'],
  kappaZ: ['Wygięcie w bok z równowagi sił', '1/km'],
  e0: ['Odkształcenie w środku przekroju', '‰'],
  sigmaCt: ['Największe rozciąganie betonu przed zarysowaniem', 'MPa'],
  epsC: ['Skrócenie najbardziej ściskanego naroża', '‰'],
  epsS: ['Wydłużenie najbardziej rozciąganego pręta', '‰'],
  sigmaC: ['Ściskanie betonu', 'MPa'],
  sigmaS: ['Rozciąganie prętów', 'MPa'],
  rysowanie: ['Ile razy obciążenie przekroczyło wytrzymałość betonu na rozciąganie', ''],
  zeta: ['Udział przekroju zarysowanego', ''],
  pion: ['Średnia krzywizna w pionie', '1/km'],
  bok: ['Średnia krzywizna w bok', '1/km'],
  kSigma: ['Ściskanie betonu względem jego wytrzymałości', ''],
} as const;

type Wielkosc = keyof typeof OPISY;

const KLUCZE = ['kappaY', 'kappaZ', 'e0', 'sigmaCt', 'epsC', 'epsS', 'sigmaC', 'sigmaS', 'rysowanie', 'zeta', 'pion', 'bok', 'kSigma'] as const satisfies readonly Wielkosc[];

interface Sily {
  readonly N: number;
  readonly M: number;
  readonly Mbok: number;
}

interface Stan {
  readonly model: Model;
  readonly alfaE: number;
  readonly sily: Sily;
  readonly epsCs: number;
  readonly dawne: number;
  readonly phi: number;
}

export interface KrzywiznaUkosna {
  readonly model: Model;
  readonly i: number;
  readonly alfaE: number;
  readonly zarysowany: boolean;
  readonly modul: Liczba;
  readonly poLatach?: { readonly epsCs: Liczba; readonly beta: number; readonly phi: Liczba; readonly dawne: number; readonly historia: Liczba };
}

const zero = (powod: string, jednostka: string): Liczba => Liczba.przyjeta(powod, 0, jednostka);

const ostatni = (slad: readonly Krok[], ...symbole: readonly string[]): Liczba | null => {
  const krok = slad.findLast((k) => symbole.includes(k.symbol));

  return krok ? Liczba.zKroku(krok) : null;
};

const ES_MPa = 200_000;

export class KrokiKrzywiznyUkosnej {
  readonly #r: KrzywiznaUkosna;
  readonly #sily: { readonly N: Liczba; readonly M: Liczba; readonly Mbok: Liczba };
  readonly #l: LiczbyZPrzeliczenia<Wielkosc, Stan, Projekt>;

  constructor(r: KrzywiznaUkosna, slad: readonly Krok[]) {
    const { model, i, alfaE, zarysowany, modul, poLatach } = r;
    const { projekt } = model;
    const { belka } = Liczba.dane(projekt);
    const miejsce = przekrojWStacji(model, i);
    this.#r = r;
    this.#sily = { N: ostatni(slad, 'N') ?? zero('Obciążenia nie działają wzdłuż belki', 'kN'), M: ostatni(slad, 'M', String.raw`M_{rys}`) ?? zero('Obciążenia nie zginają belki w pionie', 'kNm'), Mbok: ostatni(slad, 'M_z') ?? zero('Obciążenia nie zginają belki w bok', 'kNm') };
    const { N, M, Mbok } = this.#sily;
    const teraz: Stan = { model, alfaE, sily: { N: N.wartosc, M: M.wartosc, Mbok: Mbok.wartosc }, epsCs: (poLatach?.epsCs.wartosc ?? 0) / 1e3, dawne: poLatach?.dawne ?? 0, phi: poLatach?.phi.wartosc ?? 0 };
    const zSila = (zmiana: Partial<Sily>): Stan => ({ ...teraz, sily: { ...teraz.sily, ...zmiana } });
    const beton = zBetonu(model, 'Średnia wytrzymałość betonu na rozciąganie', (b) => b.fctm, 'MPa');

    const prosto = Liczba.przyjeta('Nic nie wygina belki w bok', 0, '1/km');

    this.#l = new LiczbyZPrzeliczenia({
      gdyStala: { kappaZ: prosto, bok: prosto },
      opisy: OPISY, klucze: KLUCZE, teraz, dokument: projekt, kandydaci: [...danePrzekroju(projekt), ...liczbyW(belka)], zDokumentu: (p) => ({ ...teraz, model: przebuduj(model, p) }),
      wejscia: [
        { zrodlo: M, razy: (ile) => zSila({ M: M.wartosc * ile }) }, { zrodlo: Mbok, razy: (ile) => zSila({ Mbok: Mbok.wartosc * ile }) }, { zrodlo: N, razy: (ile) => zSila({ N: N.wartosc * ile }) },
        { zrodlo: modul, razy: (ile) => ({ ...teraz, alfaE: alfaE / ile }) }, { zrodlo: beton, razy: (ile) => ({ ...teraz, model: { ...model, beton: { ...model.beton, fctm: model.beton.fctm * ile } } }) },
        ...(poLatach ? [{ zrodlo: poLatach.epsCs, razy: (ile: number) => ({ ...teraz, epsCs: teraz.epsCs * ile }) }, { zrodlo: poLatach.historia, razy: (ile: number) => ({ ...teraz, dawne: teraz.dawne * ile }) }, { zrodlo: poLatach.phi, razy: (ile: number) => ({ ...teraz, phi: teraz.phi * ile }) }] : []),
      ],
      policz: ({ model: m, alfaE: alfa, sily, epsCs, dawne, phi }) => {
        const { sekcja } = miejsce(m);
        const o = { N: sily.N * 1e3, M: sily.M * 1e6, Mbok: sily.Mbok * 1e6 };
        const q = przekrojUzytkowy(m, sekcja, { rodzaj: 'liniowe', alfaE: alfa });
        const s = q.stan(o, 0, null, zarysowany);
        const wCzasie = q.stan(o, dawne, s);
        const mocne = m.pelzanieNieliniowe && poLatach ? pelzajacyUkosnie(m, phi)(sekcja, o, wCzasie) : null;
        const pracujacy = mocne?.przekroj ?? q;
        const k = pracujacy.krzywizna(o, mocne ? pracujacy.stan(o, wCzasie.rysowanie, wCzasie, wCzasie.zarysowany) : wCzasie, { beta: poLatach?.beta ?? 1, epsCs });
        const [sigmaC, sigmaS] = [najwiekszeSciskanie(q, s), najwiekszeRozciaganie(q, s)];

        return {
          kappaY: -s.ky * 1e6, kappaZ: s.kz * 1e6, e0: s.e0 * 1e3, sigmaCt: q.rysowanie(o) * m.beton.fctm, epsC: (sigmaC / q.Ec) * 1e3, epsS: (sigmaS / ES_MPa) * 1e3, sigmaC, sigmaS,
          rysowanie: wCzasie.rysowanie, zeta: wCzasie.zarysowany ? zeta(wCzasie.rysowanie, 1, poLatach?.beta ?? 1) : 0, pion: k.pion * 1e6, bok: k.bok * 1e6, kSigma: mocne?.kSigma ?? 0,
        };
      },
    });
  }

  naprezenia(slad: Krok[]): void {
    const { model, alfaE, zarysowany, modul } = this.#r;
    const { N, M, Mbok } = this.#sily;
    const l = this.#l;
    const opis = zarysowany ? 'Przekrój przez rysę, beton pracuje tylko na ściskanie.' : 'Przekrój niezarysowany.';
    const kat = l.wartosc('kappaY') === 0 && l.wartosc('kappaZ') === 0 ? 0 : (Math.atan2(l.wartosc('kappaZ'), l.wartosc('kappaY')) * 180) / Math.PI;
    const Es = Liczba.zNormy(model.stal.Es, { norma: 'EC2-1-1:2008', punkt: '3.2.7(4)', jednostka: 'MPa' });

    slad.push({
      symbol: String.raw`\alpha_e`, punkt: '7.4.3(5)', jednostka: '', wynik: alfaE, opis: 'Ile razy stal jest sztywniejsza od betonu.', wzor: String.raw`\alpha_e = \frac{E_s}{E_{c}}`,
      ...podstaw`\frac{${wpisz(Es, 0)}}{${wpisz(modul, 0)}}`,
    }, {
      symbol: String.raw`\kappa_y`, punkt: '7.2, 6.1(2)', jednostka: '1/km', wynik: l.wartosc('kappaY'),
      opis: `Wygięcie w pionie. ${opis} Przekrój zostaje płaski, więc trzy liczby opisują odkształcenie w każdym jego punkcie.`,
      wzor: String.raw`\int \sigma \, dA = N,\quad -\int \sigma \cdot y \, dA = M_y,\quad \int \sigma \cdot z \, dA = M_z`,
      ...podstaw`N = ${wpisz(N, 2)}\ kN,\ M_y = ${wpisz(M, 2)}\ kNm,\ M_z = ${wpisz(Mbok, 2)}\ kNm${takze([l.liczba('kappaY')])}`,
    });

    if (model.przestrzen?.bok) {
      slad.push({
        symbol: String.raw`\kappa_z`, punkt: '7.2, 6.1(2)', jednostka: '1/km', wynik: l.wartosc('kappaZ'),
        opis: `Wygięcie w bok z tych samych równań. Kierunek wygięcia odchyla się od pionu o ${pl(Math.abs(kat))}°.`, wzor: String.raw`\varepsilon(y,z) = \varepsilon_0 - \kappa_y \cdot y + \kappa_z \cdot z`,
        ...podstaw`\varepsilon_0 = ${wpisz(l.liczba('e0'), 4)}\ ‰${takze([l.liczba('kappaZ')])}`,
      });
    }

    slad.push({
      symbol: String.raw`\sigma_{ct}`, punkt: '7.1(2)', jednostka: 'MPa', wynik: l.wartosc('sigmaCt'),
      opis: `Rozciąganie w najgorszym narożu, zanim beton pęknie. Powyżej ${pl(model.beton.fctm, 2)} MPa pojawia się rysa.`,
      wzor: String.raw`\sigma_{ct} = \max_{naroza}(\frac{N}{A_I} - \frac{M_y}{I_{I,y}} \cdot y + \frac{M_z}{I_{I,z}} \cdot z)`, ...podstaw`${wpisz(l.liczba('sigmaCt'), 3)}`,
    }, {
      symbol: String.raw`\sigma_c`, punkt: '7.2(2)', jednostka: 'MPa', wynik: l.wartosc('sigmaC'), opis: 'Największe ściskanie betonu, w najbardziej ściskanym narożu.',
      wzor: String.raw`\sigma_c = -E_c \cdot \min_{naroza}(\varepsilon)`, ...podstaw`${wpisz(modul, 0)} \cdot ${wpisz(l.liczba('epsC'), 4)} \cdot 10^{-3}`,
    }, {
      symbol: String.raw`\sigma_s`, punkt: '7.2(5)', jednostka: 'MPa', wynik: l.wartosc('sigmaS'),
      opis: 'Rozciąganie w najbardziej rozciąganym pręcie. Pręty jednej warstwy pracują tu różnie, bo oś obojętna jest pochylona.',
      wzor: String.raw`\sigma_s = E_s \cdot \max_{prety}(\varepsilon)`, ...podstaw`${wpisz(Es, 0)} \cdot ${wpisz(l.liczba('epsS'), 4)} \cdot 10^{-3}`,
    });
  }

  srednia(slad: Krok[], wBok: boolean): readonly Liczba[] {
    const l = this.#l;
    const z = l.wartosc('zeta');
    const wzor = String.raw`\kappa = \zeta \cdot \kappa_{II} + (1-\zeta) \cdot \kappa_I`;

    const udzial: Krok = {
      symbol: String.raw`\zeta`, punkt: '7.4.3(3) (7.19)', jednostka: '', wynik: z,
      opis: z === 0 ? 'Beton nigdzie nie pękł, więc przekrój pracuje cały.' : 'Ta część krzywizny pochodzi z przekroju zarysowanego, reszta z betonu, który między rysami jest jeszcze cały.',
      wzor: String.raw`\zeta = 1 - \beta \cdot \left(\frac{f_{ctm}}{\sigma_{ct}}\right)^2`,
      ...(z === 0 ? podstaw`${wpisz(Liczba.przyjeta('Beton nigdzie nie pękł', 0, ''), 0)}` : podstaw`1 - ${Liczba.zNormy(this.#r.poLatach?.beta ?? 1, { norma: 'EC2-1-1:2008', punkt: '7.4.3(3) (7.19)' })} \cdot \left(\frac{1}{${wpisz(l.liczba('rysowanie'), 3)}}\right)^2`),
    };

    const pion: Krok = { symbol: String.raw`\kappa_{pion}`, punkt: '7.4.3(3) (7.18)', jednostka: '1/km', wynik: l.wartosc('pion'), opis: 'Średnia krzywizna w pionie w najbardziej wygiętym miejscu, razem ze skurczem.', wzor, ...podstaw`${wpisz(l.liczba('pion'), 3)}${takze([Liczba.zKroku(udzial)])}` };

    const bok: Krok = {
      symbol: String.raw`\kappa_{bok}`, punkt: '7.4.3(3) (7.18)', jednostka: '1/km', wynik: l.wartosc('bok'),
      opis: 'Średnia krzywizna w bok w tym samym miejscu. Belka ucieka w słabszą stronę, a nie tam, gdzie pcha ją siła.', wzor, ...podstaw`${wpisz(l.liczba('bok'), 3)}${takze([Liczba.zKroku(udzial)])}`,
    };

    const kroki = [pion, ...(wBok ? [bok] : [])];
    const { poLatach } = this.#r;
    slad.push(...(poLatach && l.wartosc('kSigma') > 0 ? [krokPelzaniaMocnego(poLatach.phi, l.liczba('kSigma'))] : []), udzial, ...kroki);

    return kroki.map(Liczba.zKroku);
  }
}
