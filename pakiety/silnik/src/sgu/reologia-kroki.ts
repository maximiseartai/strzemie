import { Liczba, liczbyW, nieDecyduje, podstaw, Wybor, wpisz } from '../wspolne.ts';
import type { Model } from '../model.ts';
import { taSama } from '../co-zmienia.ts';
import { przebuduj } from '../sgn/miejsce.ts';
import { zBetonu } from '../sgn/zrodla.ts';
import type { Projekt } from '../schemat.ts';
import type { Krok } from '../wyniki.ts';
import { LiczbyZPrzeliczenia } from '../z-przeliczenia.ts';
import { pl } from '../zapis.ts';
import { dlugotrwale, mnoznikPelzania } from './reologia.ts';

const OPISY = {
  phiRH: ['Wpływ wilgotności i grubości na pełzanie', ''],
  wiek: ['Wiek betonu przy obciążeniu, z poprawką na cement', 'dni'],
  kh: ['Wpływ grubości na skurcz', ''],
  epsCd0: ['Skurcz od wysychania, bez wpływu grubości', '‰'],
} as const;

const PELZANIE = { norma: 'EC2-1-1:2008', punkt: 'B.1 (B.4), (B.5)' } as const;

const SKURCZ = { norma: 'EC2-1-1:2008', punkt: '3.1.4(6) (3.12)' } as const;

export const modulPrzy = (model: Model, alfaE: number): Liczba => (taSama(alfaE, model.stal.Es / model.beton.Ecm) ? modulBetonu(model, model.beton) : krokiReologii(model, []).EcEff);

const NIELINIOWE = { norma: 'EC2-1-1:2008', punkt: '3.1.4(4) (3.7)' } as const;

export function krokPelzaniaMocnego(phi: Liczba, kSigma: Liczba): Krok {
  const k = kSigma.wartosc > 1 ? Liczba.przyjeta('Większego naprężenia niż wytrzymałość beton nie przeniesie', 1, '') : kSigma;

  return {
    symbol: String.raw`\varphi_{nl}`, punkt: '3.1.4(4) (3.7)', jednostka: '', wynik: phi.wartosc * mnoznikPelzania(kSigma.wartosc),
    opis: `Współczynnik pełzania mocno ściśniętego betonu. Powyżej 0,45 wytrzymałości z dnia obciążenia, tu ${pl(kSigma.wartosc, 2)}, odkształcenie rośnie szybciej niż naprężenie.`,
    wzor: String.raw`\varphi_{nl} = \varphi(\infty,t_0) \cdot e^{1{,}5 \cdot (k_\sigma - 0{,}45)},\quad k_\sigma = \frac{\sigma_c}{f_{ck}(t_0)}`,
    ...podstaw`${wpisz(phi, 3)} \cdot ${nieDecyduje(Liczba.przyjeta('Podstawa logarytmu naturalnego', Math.E, ''), 4)}^{${wpisz(Liczba.zNormy(1.5, NIELINIOWE), 1)} \cdot (${wpisz(k, 4)} - ${wpisz(Liczba.zNormy(0.45, NIELINIOWE), 2)})}`,
  };
}

export interface KrokiReologii {
  readonly phi: Liczba;
  readonly EcEff: Liczba;
  readonly epsCs: Liczba;
}

export function modulBetonu({ projekt, beton28 }: Pick<Model, 'projekt' | 'beton28'>, beton: Pick<Model['beton'], 'Ecm'> = beton28): Liczba {
  const { materialy, srodowisko } = Liczba.dane(projekt);

  return Liczba.zNormy(beton.Ecm, { norma: 'EC2-1-1:2008', punkt: 'tabl. 3.1, 3.1.3(2)', jednostka: 'MPa' }, Wybor.zPola(materialy, 'beton'), ...(materialy.rodzajKruszywa === undefined ? [] : [Wybor.zPola(materialy, 'rodzajKruszywa')]), ...(beton.Ecm === beton28.Ecm ? [] : [srodowisko.wiekObciazenia]));
}

export function krokiReologii(model: Model, slad: Krok[]): KrokiReologii {
  const { projekt, beton28 } = model;
  const { materialy, srodowisko, przekroj } = Liczba.dane(projekt);
  const { phi, epsCs, skurcz } = dlugotrwale(model);
  const zCementem = materialy.cement === undefined ? [] : [Wybor.zPola(materialy, 'cement')];
  const klasa = Wybor.zPola(materialy, 'beton');

  const liczby = new LiczbyZPrzeliczenia<keyof typeof OPISY, Model, Projekt>({
    opisy: OPISY, klucze: ['phiRH', 'wiek', 'kh', 'epsCd0'], teraz: model, dokument: projekt, wejscia: [],
    kandydaci: [...liczbyW(przekroj), srodowisko.wilgotnosc, srodowisko.wiekObciazenia], zDokumentu: (p) => przebuduj(model, p),
    zawsze: { phiRH: [klasa], wiek: zCementem, epsCd0: [klasa, ...zCementem] }, gdyStala: { kh: Liczba.zNormy(skurcz.kh, { norma: 'EC2-1-1:2008', punkt: 'tabl. 3.3' }) },
    policz: (m) => {
      const d = dlugotrwale(m);

      return { phiRH: d.pelzanie.phiRH, wiek: d.pelzanie.wiek, kh: d.skurcz.kh, epsCd0: d.skurcz.epsCd0 * 1e3 };
    },
  });

  const krokPhi: Krok = {
    symbol: String.raw`\varphi(\infty,t_0)`, punkt: 'B.1 (B.1), (B.2)', jednostka: '', wynik: phi,
    opis: `Współczynnik pełzania mówi, ile razy odkształcenie betonu urośnie z czasem ponad to, które pojawia się od razu. Beton obciążony po ${pl(projekt.srodowisko.wiekObciazenia)} dniach w otoczeniu o wilgotności ${pl(projekt.srodowisko.wilgotnosc)}%.`,
    wzor: String.raw`\varphi = \varphi_{RH} \cdot \frac{16{,}8}{\sqrt{f_{cm}}} \cdot \frac{1}{0{,}1 + t_0^{0{,}20}}`,
    ...podstaw`${wpisz(liczby.liczba('phiRH'), 3)} \cdot \frac{${wpisz(Liczba.zNormy(16.8, PELZANIE), 1)}}{\sqrt{${zBetonu({ projekt, beton: beton28, beton28 }, 'Średnia wytrzymałość betonu', (b) => b.fcm, 'MPa')}}} \cdot \frac{1}{${wpisz(Liczba.zNormy(0.1, PELZANIE), 1)} + ${wpisz(liczby.liczba('wiek'), 1)}^{${wpisz(Liczba.zNormy(0.2, PELZANIE), 2)}}}`,
  };

  const krokEc: Krok = {
    symbol: 'E_{c,eff}', punkt: '7.4.3(5) (7.20)', jednostka: 'MPa', wynik: beton28.Ecm / (1 + phi),
    opis: 'Zastępczy moduł betonu. Pełzający beton zachowuje się tak, jakby był bardziej miękki.', wzor: String.raw`E_{c,eff} = \frac{E_{cm}}{1 + \varphi(\infty,t_0)}`,
    ...podstaw`\frac{${wpisz(modulBetonu(model), 0)}}{1 + ${wpisz(Liczba.zKroku(krokPhi), 2)}}`,
  };

  const krokSkurczu: Krok = {
    symbol: String.raw`\varepsilon_{cs}`, punkt: '3.1.4(6) (3.8)', jednostka: '‰', wynik: epsCs * 1000,
    opis: 'Końcowy skurcz: beton skraca się od wysychania i od wiązania cementu. Pręty mu w tym przeszkadzają, więc belka się wygina nawet bez obciążenia.',
    wzor: String.raw`\varepsilon_{cs} = k_h \cdot \varepsilon_{cd,0} + 2{,}5 \cdot (f_{ck} - 10) \cdot 10^{-3}`,
    ...podstaw`${wpisz(liczby.liczba('kh'), 3)} \cdot ${wpisz(liczby.liczba('epsCd0'), 3)} + ${wpisz(Liczba.zNormy(2.5, SKURCZ), 1)} \cdot (${zBetonu({ projekt, beton: beton28, beton28 }, 'Wytrzymałość charakterystyczna', (b) => b.fck, 'MPa')} - 10) \cdot 10^{-3}`,
  };

  slad.push(krokPhi, krokEc, krokSkurczu);

  return { phi: Liczba.zKroku(krokPhi), EcEff: Liczba.zKroku(krokEc), epsCs: Liczba.zKroku(krokSkurczu) };
}
