import { Liczba, podstaw, wpisz, type ZrodloLiczby } from '../liczba.ts';
import { pl } from '../sgn/wspolne.ts';
import type { Krok } from '../wyniki.ts';

import type { DaneSlupa } from './dane.ts';
import type { GeometriaSlupa } from './przekroj.ts';
import { czescDlugotrwala, wzoryRysy, type RysaSlupa, type SkrocenieSlupa } from './uzytkowanie.ts';

interface CzescRachunku {
  readonly nazwa: string;
  readonly kroki: Krok[];
}

const NAZWY = new Map([
  ['h_{c,ef}', 'Pas betonu przy prętach'],
  [String.raw`\rho_{p,eff}`, 'Zbrojenie tego pasa'],
  ['s_{r,max}', 'Największy rozstaw rys'],
  [String.raw`\varepsilon_{sm}-\varepsilon_{cm}`, 'O ile stal wydłuża się bardziej'],
  ['w_k', 'Szerokość rysy'],
]);

const RZADKIE_RYSY = { norma: 'EC2-1-1:2008', punkt: '7.3.4(3) (7.14)' } as const;

const OBROT = { norma: 'EC7-1:2008', punkt: 'zał. H(2)' } as const;

function silyZestawow({ zestawy }: ReturnType<typeof Liczba.dane<DaneSlupa>>, ktore: 'N' | 'pion' | 'bok'): readonly ZrodloLiczby[] {
  return zestawy.map((z) => (ktore === 'N' ? z.N : z[ktore].poczatek));
}

function wymiary({ przekroj }: ReturnType<typeof Liczba.dane<DaneSlupa>>): readonly ZrodloLiczby[] {
  return przekroj.ksztalt === 'kolo' ? [przekroj.srednica] : [przekroj.b, przekroj.h];
}

function modulPoLatach(dane: DaneSlupa, phi: number, nazwa: string): Krok {
  const { beton, beton28, srodowisko } = Liczba.dane(dane);

  const pelzanie = Liczba.zRachunku('Współczynnik pełzania', phi, '', [beton28.fcm, srodowisko.wilgotnosc, srodowisko.wiekObciazenia]);

  return {
    symbol: 'E_{c,eff}', nazwa, opis: phi === 0 ? 'Najszersza rysa wychodzi od razu po obciążeniu, zanim beton zacznie pełzać.' : 'Beton pod stałym obciążeniem pełza, czyli zachowuje się tak, jakby był bardziej miękki.', wynik: dane.beton.Ecm / (1 + phi), jednostka: 'MPa', punkt: '7.4.3(5) (7.20)',
    wzor: String.raw`E_{c,eff} = \frac{E_{cm}}{1 + \varphi}`, ...podstaw`\frac{${wpisz(beton.Ecm, 0)}}{1 + ${wpisz(pelzanie, 2)}}`,
  };
}

function krokiRysy(dane: DaneSlupa, g: GeometriaSlupa, r: RysaSlupa): Krok[] {
  const wpisane = Liczba.dane(dane);

  const { N, pion, bok } = r.sily;

  const sila: Krok = {
    symbol: 'N_{Eqp}', nazwa: 'Siła, która działa stale', opis: `Od obciążeń, które stoją na słupie przez większość czasu. Dodatnia ściska.${dane.zestawy.some((z) => z.prawieStale === null) ? ` Siły w zestawie są obliczeniowe, a na co dzień działa z nich ${pl(100 * czescDlugotrwala(dane), 0)}%.` : ''}`, wynik: N, jednostka: 'kN', punkt: '7.3.1(5)', wzor: 'N_{Eqp}',
    ...podstaw`${wpisz(Liczba.zRachunku('Siła z obciążeń prawie stałych', N, 'kN', silyZestawow(wpisane, 'N')))}`,
  };

  const moment = (os: 'y' | 'z', M: number): Krok => ({
    symbol: `M_{Eqp,${os}}`, nazwa: `Moment, który działa stale, wokół osi ${os}`, opis: 'Razem z imperfekcją i z tym, co dokłada wygięcie słupa.', wynik: Math.abs(M), jednostka: 'kNm', punkt: '7.3.1(5), 5.8.8', wzor: `M_{Eqp,${os}}`,
    ...podstaw`${wpisz(Liczba.zRachunku('Moment z obciążeń prawie stałych', Math.abs(M), 'kNm', silyZestawow(wpisane, os === 'y' ? 'pion' : 'bok')))}`,
  });

  const modul = modulPoLatach(dane, r.phi, 'Zastępczy moduł betonu');

  const momenty = [...(pion === 0 ? [] : [moment('y', pion)]), ...(bok === 0 ? [] : [moment('z', bok)])];

  const naprezenie: Krok = {
    symbol: String.raw`\sigma_s`, nazwa: 'Naprężenie w najbardziej rozciąganym pręcie', opis: r.sciana === null ? 'Ujemne, więc wszystkie pręty są ściskane i rys nie ma.' : 'Z równowagi przekroju, w którym rozciągany beton nie pracuje.', wynik: r.sigmaS, jednostka: 'MPa', punkt: '7.3.4(2)',
    wzor: String.raw`\sigma_s(N_{Eqp}, M_{Eqp})`, ...podstaw`${wpisz(Liczba.zRachunku('Równowaga przekroju z rysą', r.sigmaS, 'MPa', [Liczba.zKroku(sila), Liczba.zKroku(modul), ...momenty.map(Liczba.zKroku), ...wymiary(wpisane)]))}`,
  };

  const wzory = wzoryRysy(dane, g, r).map((k) => ({ ...k, nazwa: k.nazwa ?? NAZWY.get(k.symbol) ?? k.symbol }));

  const os = Liczba.zRachunku('Wysokość rozciąganej części przekroju', r.wysokosc - r.x, 'mm', [Liczba.zKroku(naprezenie)]);

  const bezPretow: Krok = {
    symbol: 'w_k', nazwa: 'Szerokość rysy', opis: 'W rozciąganym pasie przy krawędzi nie ma prętów, więc rysy są tam rzadkie i szerokie.', wynik: (r.wysokosc - r.x) * 1.3 * r.epsKrawedzi, jednostka: 'mm', punkt: RZADKIE_RYSY.punkt,
    wzor: String.raw`w_k = 1{,}3 \cdot (h - x) \cdot \varepsilon_{ct}`, ...podstaw`${wpisz(Liczba.zNormy(1.3, RZADKIE_RYSY), 1)} \cdot ${wpisz(os)} \cdot ${wpisz(Liczba.zRachunku('Wydłużenie na krawędzi', r.epsKrawedzi * 1e3, '‰', [Liczba.zKroku(naprezenie)]), 3)} \cdot 10^{-3}`,
  };

  const zRysa = r.sciana === null || wzory.some((k) => k.symbol === 'w_k') ? wzory : [...wzory, bezPretow];

  const ostatni = zRysa.at(-1);

  const naBoku: Krok[] = ostatni && r.waga < 1 ? [{
    symbol: 'w', nazwa: 'Szerokość rysy na tej ścianie', opis: 'Ta ściana jest rozciągana słabiej niż sąsiednia, więc rysa jest na niej proporcjonalnie węższa.', wynik: r.w, jednostka: 'mm', punkt: '7.3.4(1)',
    wzor: String.raw`w = \frac{\kappa_{sciany}}{\kappa_{max}} \cdot w_k`, ...podstaw`${wpisz(Liczba.zRachunku('Udział ściany w krzywiźnie', r.waga, '', [Liczba.zKroku(naprezenie)]), 2)} \cdot ${wpisz(Liczba.zKroku(ostatni), 3)}`,
  }] : [];

  return [sila, ...momenty, modul, naprezenie, ...zRysa, ...naBoku];
}

function krokiSkrocenia(dane: DaneSlupa, g: GeometriaSlupa, s: SkrocenieSlupa): Krok[] {
  const wpisane = Liczba.dane(dane);

  const { stal, beton28, srodowisko } = wpisane;

  const sila = Liczba.zRachunku('Największa siła, która działa stale', s.N, 'kN', silyZestawow(wpisane, 'N'));

  const modul = modulPoLatach(dane, s.phi, 'Zastępczy moduł betonu');

  const [pole, prety] = [Liczba.zRachunku('Pole betonu', g.A - g.As, 'mm²', wymiary(wpisane)), Liczba.zRachunku('Pole prętów', g.As, 'mm²', wymiary(wpisane))];

  const dlugosc = Liczba.zRachunku('Wysokość słupa', dane.l * 1e3, 'mm', [wpisane.l]);

  const odSily: Krok = {
    symbol: String.raw`\Delta l_N`, nazwa: 'Skrócenie od siły', opis: 'Beton i pręty ściskają się o tyle samo, więc siła dzieli się między nie według sztywności.', wynik: s.odSily, jednostka: 'mm', punkt: '7.4.3(5)', wzor: String.raw`\Delta l_N = \frac{N_{Eqp} \cdot l}{E_{c,eff} \cdot A_c + E_s \cdot A_s}`,
    ...podstaw`\frac{${wpisz(sila)} \cdot 10^3 \cdot ${wpisz(dlugosc, 0)}}{${wpisz(Liczba.zKroku(modul), 0)} \cdot ${wpisz(pole, 0)} + ${wpisz(stal.Es, 0)} \cdot ${wpisz(prety, 0)}}`,
  };

  const skurcz = Liczba.zRachunku('Skurcz betonu', s.epsCs * 1e3, '‰', [beton28.fck, srodowisko.wilgotnosc]);

  const odSkurczu: Krok = {
    symbol: String.raw`\Delta l_{cs}`, nazwa: 'Skrócenie od skurczu', opis: 'Beton kurczy się przy wysychaniu, a pręty mu w tym trochę przeszkadzają.', wynik: s.odSkurczu, jednostka: 'mm', punkt: '3.1.4(6)', wzor: String.raw`\Delta l_{cs} = \varepsilon_{cs} \cdot l \cdot \frac{E_{c,eff} \cdot A_c}{E_{c,eff} \cdot A_c + E_s \cdot A_s}`,
    ...podstaw`${wpisz(skurcz, 3)} \cdot 10^{-3} \cdot ${wpisz(dlugosc, 0)} \cdot \frac{${wpisz(Liczba.zKroku(modul), 0)} \cdot ${wpisz(pole, 0)}}{${wpisz(Liczba.zKroku(modul), 0)} \cdot ${wpisz(pole, 0)} + ${wpisz(stal.Es, 0)} \cdot ${wpisz(prety, 0)}}`,
  };

  return [modul, odSily, odSkurczu, {
    symbol: String.raw`\Delta l`, nazwa: 'Skrócenie po latach', opis: 'Od siły i od skurczu razem.', wynik: s.skrocenie, jednostka: 'mm', punkt: '3.1.4(6)', wzor: String.raw`\Delta l = \Delta l_N + \Delta l_{cs}`, ...podstaw`${wpisz(Liczba.zKroku(odSily), 2)} + ${wpisz(Liczba.zKroku(odSkurczu), 2)}`,
  }, {
    symbol: String.raw`\Delta l_{lim}`, nazwa: 'Ile wolno', opis: 'Norma nie podaje granicy dla skrócenia słupa. Przyjęto obrót 1/500, dopuszczalny przy nierównym osiadaniu, i sąsiednią podporę stojącą nie bliżej niż wysokość słupa.', wynik: s.granica, jednostka: 'mm', punkt: 'EC7, zał. H(2)',
    wzor: String.raw`\Delta l_{lim} = \frac{l}{500}`, ...podstaw`\frac{${wpisz(dlugosc, 0)}}{${wpisz(Liczba.zNormy(500, OBROT), 0)}}`,
  }];
}

export const krokiUzytkowania = (dane: DaneSlupa, g: GeometriaSlupa, rysa: RysaSlupa | null, skrocenie: SkrocenieSlupa): CzescRachunku[] => [
  { nazwa: 'Rysy', kroki: rysa ? krokiRysy(dane, g, rysa) : [] },
  { nazwa: 'Skrócenie', kroki: krokiSkrocenia(dane, g, skrocenie) },
];
