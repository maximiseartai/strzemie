import { Liczba, podstaw, wpisz } from '../liczba.ts';
import type { Model } from '../model.ts';
import type { Krok } from '../wyniki.ts';
import { BELKA_OD, HEFT_240, RAMIE, ramieTarczy, WSPORNIK, type Uklad } from './ramie.ts';
import type { Tarcza } from './tarcze.ts';

const zZeszytu = (wartosc: number): Liczba => Liczba.przyjeta(HEFT_240, wartosc, '');

const wysokosc = ({ projekt }: Model): Liczba => Liczba.dane(projekt).przekroj.h;

function osiePodpor({ projekt }: Model): Liczba[] {
  const { belka } = Liczba.dane(projekt);

  return [...belka.podpory.map((p) => p.x), belka.dlugosc];
}

export function krokProporcji(model: Model, { czesc, nazwa, uklad }: Tarcza): Krok {
  const h = wpisz(wysokosc(model), 0);
  const wspolne = { punkt: '5.3.1(3)', jednostka: '', wynik: czesc.naPrzeslo / model.geometria.h };
  const meski = uklad === 'wspornik';
  const opis = `${nazwa} jest ${meski ? 'krótszy' : 'krótsze'} niż ${meski ? 'półtorej wysokości' : 'trzy wysokości'} belki, więc działa jak tarcza: beton ściska się ukosem prosto do podpory, a pręty ciągną jak ściąg.`;

  return czesc.naPrzeslo === czesc.L
    ? { ...wspolne, opis, symbol: String.raw`\frac{L}{h}`, wzor: String.raw`\frac{L}{h} < ${BELKA_OD}`, ...podstaw`\frac{${wpisz(Liczba.zRachunku('Rozpiętość', czesc.L, 'mm', osiePodpor(model)), 0)}}{${h}}` }
    : { ...wspolne, opis, symbol: String.raw`\frac{2 \cdot l_k}{h}`, wzor: String.raw`\frac{2 \cdot l_k}{h} < ${BELKA_OD}`, ...podstaw`\frac{2 \cdot ${wpisz(Liczba.zRachunku('Wysięg', czesc.L, 'mm', osiePodpor(model)), 0)}}{${h}}` };
}

export function krokRamienia(model: Model, { L, uklad }: { readonly L: number; readonly uklad: Uklad }): Krok {
  const { h } = model.geometria;
  const dlugosc = wpisz(Liczba.zRachunku(uklad === 'wspornik' ? 'Wysięg' : 'Rozpiętość', L, 'mm', osiePodpor(model)), 0);
  const wysoka = wpisz(wysokosc(model), 0);

  const wspolne = {
    symbol: 'z_t', nazwa: 'Ramię sił w tarczy', punkt: '5.3.1(3)', jednostka: 'mm', wynik: ramieTarczy({ h, L, uklad }),
    opis: 'W tak krótkiej części przekrój nie zostaje płaski, więc ramię jest krótsze niż w belce. Wzór jest z zeszytu 240 DAfStb o belkach-ścianach.',
  };

  if (uklad === 'wspornik') {
    return h >= 2 * L
      ? { ...wspolne, wzor: String.raw`z_t = 0{,}85 \cdot l_k`, ...podstaw`${wpisz(zZeszytu(WSPORNIK.wysoki), 2)} \cdot ${dlugosc}` }
      : { ...wspolne, wzor: String.raw`z_t = 0{,}65 \cdot l_k + 0{,}1 \cdot h`, ...podstaw`${wpisz(zZeszytu(WSPORNIK.zDlugosci), 2)} \cdot ${dlugosc} + ${wpisz(zZeszytu(WSPORNIK.zGrubosci), 1)} \cdot ${wysoka}` };
  }

  const { wysoka: udzialL, smukla: { udzial, odejmowana } } = RAMIE[uklad];

  return h >= L
    ? { ...wspolne, wzor: String.raw`z_t = k \cdot L`, ...podstaw`${wpisz(zZeszytu(udzialL), 2)} \cdot ${dlugosc}` }
    : { ...wspolne, wzor: String.raw`z_t = k_1 \cdot h \cdot (k_2 - \frac{h}{L})`, ...podstaw`${wpisz(zZeszytu(udzial), 1)} \cdot ${wysoka} \cdot (${wpisz(zZeszytu(odejmowana), 1)} - \frac{${wysoka}}{${dlugosc}})` };
}

export interface CalySciag {
  readonly model: Model;
  readonly ramie: number;
  readonly calySciag: number;
  readonly FE: number;
}

export function krokCalegoSciagu({ model, ramie, calySciag, FE }: CalySciag): Krok {
  const z = wpisz(Liczba.zRachunku('Ramię sił w tarczy', ramie, 'mm', [...osiePodpor(model), wysokosc(model)]));
  const M = wpisz(Liczba.zRachunku('Największy moment w tej części belki', (calySciag * ramie) / 1000, 'kNm', osiePodpor(model)), 2);
  const wspolne = { symbol: 'F_{Ed}', punkt: '9.7(3)', jednostka: 'kN', wynik: FE, opis: 'Ta część belki działa jak tarcza, więc pręty dolne ciągną z pełną siłą aż do podpory i całą trzeba tam zakotwić.' };
  const reszta = FE - calySciag;

  return reszta > 1e-6
    ? { ...wspolne, wzor: String.raw`F_{Ed} = \frac{M_{Ed}}{z_t} + F_{dod}`, ...podstaw`\frac{${M} \cdot 10^{3}}{${z}} + ${wpisz(Liczba.zRachunku('Siła od skręcania i rozciągania belki', reszta, 'kN', osiePodpor(model)), 2)}` }
    : { ...wspolne, wzor: String.raw`F_{Ed} = \frac{M_{Ed}}{z_t}`, ...podstaw`\frac{${M} \cdot 10^{3}}{${z}}` };
}
