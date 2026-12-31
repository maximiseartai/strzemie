import { coZmienia, liczbyW } from '../co-zmienia.ts';
import { czlon, Liczba, nieDecyduje, podstaw, Wybor, wpisz, type Podstawione, type ZrodloLiczby } from '../liczba.ts';
import type { Plaszczyzna } from '../przekroj/kierunek.ts';
import { przypadkiPodstawowe, type Przypadek } from '../statyka/belka.ts';
import { ramaPrzypadkow } from '../statyka/zrodla-ramy.ts';
import { obwiedniaSgn } from '../statyka/kombinacje.ts';
import type { Model } from '../model.ts';
import type { Krok } from '../wyniki.ts';
import { jestZPrawej, kotwica, przebuduj, stacjaW } from './miejsce.ts';
import { A, B, C, smukloscW, type MimosrodyPlaszczyzny } from './sciskanie.ts';
import { tyleSamo, type ObciazonaBelka } from './skutek-obciazen.ts';
import { sciskanieBelki } from './ukosnie.ts';
import { fyd, tex } from './wspolne.ts';

const NORMA = { norma: 'EC2-1-1:2008' } as const;

const OPISY = {
  l0: ['Długość wyboczeniowa', 'm'],
  promien: ['Promień bezwładności przekroju', 'mm'],
  n: ['Względna siła ściskająca', ''],
  Kr: ['Poprawka krzywizny od siły ściskającej', ''],
  Kfi: ['Poprawka krzywizny od pełzania', ''],
  d: ['Wysokość użyteczna do drugiego rzędu', 'mm'],
  ksztalt: ['Część największego ugięcia w tym miejscu', ''],
  ei: ['Odchyłka wykonania w tym miejscu', 'm'],
  e0: ['Najmniejszy mimośród', 'm'],
} as const;

type WielkoscSciskania = keyof typeof OPISY;

const KLUCZE: readonly WielkoscSciskania[] = Object.keys(OPISY).filter((k): k is WielkoscSciskania => k in OPISY);

const NIE_ZALEZY_OD_DANYCH: Partial<Record<WielkoscSciskania, readonly [wartosc: number, zrodlo: Liczba]>> = {
  Kr: [1, Liczba.zNormy(1, { ...NORMA, punkt: '5.8.8.3(3) (5.36)' })],
  Kfi: [1, Liczba.zNormy(1, { ...NORMA, punkt: '5.8.8.3(4) (5.37)' })],
  ksztalt: [1, Liczba.przyjeta('Tu ugięcie jest największe', 1, '')],
  e0: [0.02, Liczba.zNormy(0.02, { ...NORMA, punkt: '6.1(4)', jednostka: 'm' })],
};

const GDZIE: Record<Plaszczyzna, string> = { pion: 'w pionie', bok: 'w bok' };

const OS: Record<Plaszczyzna, 'y' | 'z'> = { pion: 'y', bok: 'z' };

function wielkosci(p: MimosrodyPlaszczyzny | null | undefined, i: number): Readonly<Record<WielkoscSciskania, number>> | null {
  const ei = p?.ei[i];

  if (!p || ei === undefined) return null;
  const s = smukloscW(p, i);

  return { l0: s.l0, promien: (s.l0 * 1000) / s.lambda, n: s.n, Kr: s.Kr, Kfi: s.Kfi, d: s.d, ksztalt: ei / s.ei, ei, e0: p.e0 };
}

export interface SciskanaPlaszczyzna {
  readonly belka: ObciazonaBelka;
  readonly mimosrody: MimosrodyPlaszczyzny;
  readonly plaszczyzna: Plaszczyzna;
  readonly i: number;
  readonly N: Liczba;
  readonly najwiekszeSciskanie: Liczba;
}

type Wez = (wielkosc: WielkoscSciskania) => Liczba;

function zeZrodlami({ belka: { model, przypadki }, mimosrody, plaszczyzna, i, najwiekszeSciskanie }: SciskanaPlaszczyzna): Wez {
  const rama = ramaPrzypadkow(przypadki);
  let znalezione: readonly (readonly ZrodloLiczby[])[] | null = null;
  const teraz = wielkosci(mimosrody, i);
  const { materialy } = Liczba.dane(model.projekt);

  const [gdzie, zPrawej] = [kotwica(model, model.x[i] ?? Number.NaN), jestZPrawej(model, i)];

  const dlaModelu = (m: Model, znane: readonly Przypadek[] | null = rama && przypadki): readonly number[] => {
    const nowe = znane ? { ok: true as const, wartosc: znane } : przypadkiPodstawowe(m);
    const po = nowe.ok ? wielkosci(sciskanieBelki(m, nowe.wartosc, obwiedniaSgn(m, nowe.wartosc))?.[plaszczyzna], stacjaW(m, gdzie.wModelu(m), zPrawej)) : null;

    return KLUCZE.map((klucz) => po?.[klucz] ?? Number.NaN);
  };

  const szukaj = () => (znalezione ??= coZmienia(model.projekt, liczbyW(Liczba.dane(model.projekt)), (p) => dlaModelu(przebuduj(model, p))));

  return (wielkosc) => {
    const wartosc = teraz?.[wielkosc] ?? Number.NaN;
    const stala = NIE_ZALEZY_OD_DANYCH[wielkosc];

    if (stala?.[0] === wartosc) return stala[1];
    const [nazwa, jednostka] = OPISY[wielkosc];
    const nr = KLUCZE.indexOf(wielkosc);
    const wybory = wielkosc === 'n' || wielkosc === 'Kfi' || wielkosc === 'Kr' ? [Wybor.zPola(materialy, 'beton')] : [];

    return Liczba.zRachunku(nazwa, wartosc, jednostka, () => [
      ...(rama && (wielkosc === 'n' || wielkosc === 'Kr') ? [najwiekszeSciskanie] : []), ...(szukaj()[nr] ?? []), ...wybory,
      ...(rama && wielkosc === 'Kfi' ? rama.coZmienia(null, (p, nowe) => dlaModelu(przebuduj(model, p), nowe)[nr] ?? Number.NaN) : []),
    ]);
  };
}

export interface MomentPrzyModelu {
  readonly odObciazen: Liczba;
  readonly calkowity_kNm: number;
}

function razem(wez: Wez, N: Liczba, M2: Liczba | null, { odObciazen, calkowity_kNm }: MomentPrzyModelu): Podstawione & Pick<Krok, 'wzor'> {
  const [ei, e0] = [wez('ei'), wez('e0')];
  const drugi = M2 ?? Liczba.przyjeta('Smukłość jest mniejsza od granicznej, więc drugiego rzędu nie trzeba liczyć', 0, 'kNm');
  const moment = wpisz(odObciazen, 2, odObciazen.wartosc < 0 ? -1 : 1);
  const ujemny = calkowity_kNm < 0;
  const [zUgieciem_kNm, zOdchylka_kNm, najmniej_kNm] = [Math.abs(odObciazen.wartosc) + drugi.wartosc, -N.wartosc * ei.wartosc, -N.wartosc * e0.wartosc];

  if (tyleSamo(Math.abs(calkowity_kNm), zUgieciem_kNm) && !tyleSamo(zOdchylka_kNm, 0)) return ujemny ? { wzor: '-(|M_{Ed}| + M_2)', ...podstaw`-(${moment} + ${wpisz(drugi, 2)})` } : { wzor: '|M_{Ed}| + M_2', ...podstaw`${moment} + ${wpisz(drugi, 2)}` };
  const [suma, najmniejszy] = [czlon`${moment} + ${wpisz(N, 2, -1)} \cdot ${wpisz(ei, 4)} + ${wpisz(drugi, 2)}`, czlon`${wpisz(N, 2, -1)} \cdot ${wpisz(e0, 4)}`];
  const wzor = String.raw`\max(|M_{Ed}| + N_{Ed} \cdot e_i + M_2; N_{Ed} \cdot e_0)`;
  const wiekszy = zUgieciem_kNm + zOdchylka_kNm >= najmniej_kNm ? czlon`\max(${suma}; ${nieDecyduje(najmniejszy)})` : czlon`\max(${nieDecyduje(suma)}; ${najmniejszy})`;

  return ujemny ? { wzor: `-${wzor}`, ...podstaw`-${wiekszy}` } : { wzor, ...podstaw`${wiekszy}` };
}

export function opiszMimosrody(sciskana: SciskanaPlaszczyzna, moment: MomentPrzyModelu, slad: Krok[], fydKrok: Liczba): Liczba {
  const { belka: { model }, mimosrody, plaszczyzna, i, N } = sciskana;
  const wez = zeZrodlami(sciskana);
  const s = smukloscW(mimosrody, i);
  const os = OS[plaszczyzna];
  const l0 = wez('l0');

  slad.push({
    symbol: String.raw`\lambda_${os}`, punkt: '5.8.3.2(1) (5.14)', jednostka: '', wynik: s.lambda,
    opis: `Smukłość przy wyginaniu ${GDZIE[plaszczyzna]}: długość ${tex(s.l0, 2).replace('{,}', ',')} m, na której ściskana belka mogłaby się wygiąć, względem promienia bezwładności.`,
    wzor: String.raw`\lambda = \frac{l_0}{i}`, ...podstaw`\frac{${wpisz(l0, 0, 1000)}}{${wez('promien')}}`,
  }, {
    symbol: String.raw`\lambda_{lim,${os}}`, punkt: '5.8.3.1(1) (5.13N)', jednostka: '', wynik: s.granica,
    opis: s.e2 > 0 ? 'Smukłość jest większa od granicznej, więc trzeba doliczyć moment, który siła wywołuje na ugiętej belce.' : 'Smukłość jest mniejsza od granicznej, więc wpływ ugięcia na moment wolno pominąć.',
    wzor: String.raw`\lambda_{lim} = \frac{20 \cdot A \cdot B \cdot C}{\sqrt{n}}`,
    ...podstaw`\frac{20 \cdot ${zPunktu(A)} \cdot ${zPunktu(B)} \cdot ${zPunktu(C)}}{\sqrt{${wpisz(wez('n'), 4)}}}`,
  });

  const e2 = mimosrody.e2[i] ?? 0;

  const M2: Krok | null = e2 > 0 ? {
    symbol: String.raw`M_{2,${os}}`, punkt: '5.8.8.2(3) (5.33), 5.8.8.3 (5.34)', jednostka: 'kNm', wynik: -N.wartosc * e2,
    opis: `Moment drugiego rzędu ${GDZIE[plaszczyzna]}: siła podłużna razy ugięcie, przy którym pręty zaczynają płynąć.`,
    wzor: String.raw`M_2 = N_{Ed} \cdot K_r \cdot K_\varphi \cdot \frac{\varepsilon_{yd}}{0{,}45 \cdot d} \cdot \frac{l_0^2}{10} \cdot f(x)`,
    ...podstaw`${wpisz(N, 2, -1)} \cdot ${wpisz(wez('Kr'), 3)} \cdot ${wpisz(wez('Kfi'), 3)} \cdot \frac{${wpisz(Liczba.zRachunku('Odkształcenie, przy którym pręty zaczynają płynąć', (fyd(model) / model.stal.Es) * 1e3, '‰', [fydKrok]), 3)}}{${wpisz(Liczba.zNormy(0.45, { ...NORMA, punkt: '5.8.8.3(1) (5.34)' }), 2)} \cdot ${wez('d')}} \cdot \frac{${wpisz(l0, 2)}^2}{10} \cdot ${wpisz(wez('ksztalt'), 3)}`,
  } : null;

  if (M2) slad.push(M2);

  if (tyleSamo(moment.calkowity_kNm, moment.odObciazen.wartosc)) return moment.odObciazen;

  const calkowity: Krok = {
    symbol: `M_{Ed,${os},razem}`, punkt: '5.2(7), 5.8.8.2(1) (5.31), 6.1(4)', jednostka: 'kNm', wynik: moment.calkowity_kNm,
    opis: `Moment ${GDZIE[plaszczyzna]} razem z odchyłką wykonania i drugim rzędem, nie mniejszy niż od najmniejszego mimośrodu ${tex(mimosrody.e0 * 1000, 0)} mm.`,
    ...razem(wez, N, M2 && Liczba.zKroku(M2), moment),
  };

  slad.push(calkowity);

  return Liczba.zKroku(calkowity);
}

const zPunktu = (wspolczynnik: number): Liczba => Liczba.zNormy(wspolczynnik, { ...NORMA, punkt: '5.8.3.1(1)' });
