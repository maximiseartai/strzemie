import { element } from '../krotki.ts';
import { Liczba, podstaw, wpisz } from '../liczba.ts';
import type { Model } from '../model.ts';
import { fyd, polePretow, wysokoscUzyteczna, type Strona } from '../sgn/wspolne.ts';
import { nosnoscZginania } from '../sgn/zginanie.ts';
import { zeSladu } from '../sgn/zrodla.ts';
import { alfaPrawa, odpowiedz } from '../sgu/odpowiedz.ts';
import { odksztalcenie } from '../sgu/rownowaga.ts';
import type { PrawoMaterialu } from '../sgu/stan-przekroju.ts';
import type { Przypadek } from '../statyka/belka.ts';
import type { Krok, Obwiednia, Tablica } from '../wyniki.ts';
import { krokProporcji, krokRamienia } from './kroki.ts';
import { miejsceRamienia, PracaTarcz } from './tarcze.ts';

const BEZ_SCIAGU = 1e6;

type Mnoznik = (i: number, strona: Strona) => number;

const pomnozony = (M: Tablica, mnoznik: Mnoznik): Tablica => M.map((v, i) => v * mnoznik(i, v < 0 ? 'gora' : 'dol'));

const sekcjaStacji = (model: Model, i: number) => {
  const sekcja = model.sekcje[element(model.sekcjaStacji, i)];

  if (!sekcja) throw new RangeError(`Stacja ${i} nie ma sekcji.`);

  return sekcja;
};

const pretyStrony = (model: Model, strona: Strona): Liczba[] => Liczba.dane(model.projekt).zbrojenie.prety.flatMap((g, k) => (model.projekt.zbrojenie.prety[k]?.polozenie === strona ? [g.liczba, g.srednica] : []));

interface NosnosciPrzekroju {
  readonly przekroju: number;
  readonly sila: number;
}

function nosnosciPrzekrojow(model: Model): (i: number, strona: Strona) => NosnosciPrzekroju {
  const gotowe = new Map<string, NosnosciPrzekroju>();

  return (i, strona) => {
    const klucz = `${element(model.sekcjaStacji, i)}/${strona}`;
    const sekcja = sekcjaStacji(model, i);
    const wynik = gotowe.get(klucz) ?? { przekroju: nosnoscZginania(model, sekcja, strona).MRd, sila: (polePretow(model, sekcja, strona) * fyd(model)) / 1000 };
    gotowe.set(klucz, wynik);

    return wynik;
  };
}

export function mnoznikNosnosci(model: Model, praca: PracaTarcz): Mnoznik {
  const nosnosci = nosnosciPrzekrojow(model);

  return (i, strona) => {
    const { przekroju, sila } = nosnosci(i, strona);
    const wTarczy = praca.wStacji(i);

    if (!wTarczy || przekroju === 0) return 1;

    return sila > 0 ? Math.max(1, (1000 * przekroju) / (sila * praca.ramie(i, strona))) : BEZ_SCIAGU;
  };
}

export const mnoznikPonadRozpietosc = (model: Model, praca: PracaTarcz): Mnoznik => (i, strona) => Math.max(1, wysokoscUzyteczna(model, sekcjaStacji(model, i), strona) / (praca.wStacji(i)?.czesc.naPrzeslo ?? Infinity));

export interface ObwiedniaZPrzypadkami {
  readonly obwiednia: Obwiednia;
  readonly przypadki: readonly Przypadek[];
}

export function zastepczeSily(model: Model, sily: ObwiedniaZPrzypadkami): ObwiedniaZPrzypadkami {
  const praca = PracaTarcz.belki(model);

  if (!praca) return sily;
  const mnoznik = mnoznikNosnosci(model, praca);
  const { Mmin, Mmax } = praca.sciagi(sily.obwiednia, sily.obwiednia);
  const skala = Math.max(...Mmax, ...Mmin.map(Math.abs)) * 1e-9;
  const wiekszy: Mnoznik = (i) => Math.max(1, element(Mmax, i) > skala ? mnoznik(i, 'dol') : 1, element(Mmin, i) < -skala ? mnoznik(i, 'gora') : 1);

  return {
    obwiednia: { ...sily.obwiednia, Mmin: pomnozony(Mmin, mnoznik), Mmax: pomnozony(Mmax, mnoznik) },
    przypadki: sily.przypadki.map((p) => ({ ...p, sily: { ...p.sily, M: pomnozony(p.sily.M, wiekszy) } })),
  };
}

export function opiszOslabienie(model: Model, { i, strona, symbol, MRd }: { readonly i: number; readonly strona: Strona; readonly symbol: string; readonly MRd: number }, slad: Krok[]): void {
  const przekroju = slad.findLast((k) => k.symbol === symbol);

  if (!przekroju || przekroju.wynik <= MRd * (1 + 1e-9)) return;
  opiszZastepczy(model, i, slad, strona);
  const mnoznik = slad.at(-1);

  if (mnoznik?.symbol !== 'k_t') return;
  slad.push({ symbol: `${symbol.slice(0, -1)},t}`, punkt: '5.3.1(3), 6.5.3(1)', jednostka: 'kNm', wynik: MRd, opis: 'Nośność ściągu w tarczy: ta sama siła w prętach, ale na krótszym ramieniu.', wzor: String.raw`\frac{${symbol}}{k_t}`, ...podstaw`\frac{${wpisz(Liczba.zKroku(przekroju), 2)}}{${wpisz(Liczba.zKroku(mnoznik), 3)}}` });
}

export function opiszZastepczy(model: Model, i: number, slad: Krok[], podana?: Strona): void {
  const praca = PracaTarcz.belki(model);
  const tarcza = praca?.wStacji(i);

  if (!praca || !tarcza) return;
  const strona: Strona = podana ?? (praca.ramie(i, 'dol') < praca.ramie(i, 'gora') ? 'dol' : 'gora');
  const ramie = krokRamienia(model, miejsceRamienia(tarcza, i, strona));
  const sekcja = sekcjaStacji(model, i);
  const As = polePretow(model, sekcja, strona);
  const { zbrojenie, przekroj } = Liczba.dane(model.projekt);
  fyd(model, slad);

  slad.push(krokProporcji(model, tarcza), ramie, {
    symbol: 'k_t', punkt: '5.3.1(3), 6.5.3(1)', jednostka: '', wynik: mnoznikNosnosci(model, praca)(i, strona), opis: 'Tyle razy więcej przeniósłby zwykły przekrój z tymi prętami niż ściąg tarczy, więc przez tyle mnoży się moment przed sprawdzeniem przekroju.',
    wzor: String.raw`k_t = \max(1; \frac{M_{Rd,przekroju}}{A_{s1} \cdot f_{yd} \cdot z_t})`,
    ...podstaw`\max(1; \frac{${wpisz(Liczba.zRachunku('Nośność zwykłego przekroju', nosnoscZginania(model, sekcja, strona).MRd, 'kNm', [przekroj.h, zbrojenie.otulina]), 2)} \cdot 10^{6}}{${wpisz(Liczba.zRachunku('Pole prętów ściągu', As, 'mm²', pretyStrony(model, strona)), 0)} \cdot ${wpisz(zeSladu(slad, 'f_{yd}'))} \cdot ${wpisz(Liczba.zKroku(ramie))}})`,
  });
}

function mnoznikNaprezen(model: Model, praca: PracaTarcz, prawo: PrawoMaterialu): Mnoznik {
  const policzone = new Map<string, number>();

  const naprezenieOdJednostki = (i: number, strona: Strona): number => {
    const sekcja = sekcjaStacji(model, i);
    const o = odpowiedz(model, sekcja, strona, prawo);
    const M = o.Mcr;
    const p = o.wRysie(M);
    const odKrawedzi = model.geometria.h - wysokoscUzyteczna(model, sekcja, strona);

    return (odksztalcenie(p, odKrawedzi) * model.stal.Es * polePretow(model, sekcja, strona)) / M;
  };

  return (i, strona) => {
    const klucz = `${element(model.sekcjaStacji, i)}/${strona}`;
    const wPrzekroju = policzone.get(klucz) ?? naprezenieOdJednostki(i, strona);
    policzone.set(klucz, wPrzekroju);
    const wSciagu = 1 / praca.ramie(i, strona);

    return wPrzekroju > 0 ? Math.max(1, wSciagu / wPrzekroju) : 1;
  };
}

export interface MomentyPrzekrojow {
  readonly min: Tablica;
  readonly max: Tablica;
}

export function zastepczeUzytkowe<M extends MomentyPrzekrojow>(model: Model, prawo: PrawoMaterialu, momenty: M): M {
  const praca = PracaTarcz.belki(model);

  if (!praca || alfaPrawa(model, prawo) <= 0) return momenty;
  const mnoznik = mnoznikNaprezen(model, praca, prawo);

  return { ...momenty, min: pomnozony(momenty.min, mnoznik), max: pomnozony(momenty.max, mnoznik) };
}

export function opiszZastepczyUzytkowy(model: Model, { i, M, pelny }: { readonly i: number; readonly M: number; readonly pelny: Krok }, slad: Krok[]): boolean {
  const praca = PracaTarcz.belki(model);
  const tarcza = praca?.wStacji(i);

  if (!tarcza) return false;
  const strona: Strona = M < 0 ? 'gora' : 'dol';
  const ramie = krokRamienia(model, miejsceRamienia(tarcza, i, strona));
  const As = polePretow(model, sekcjaStacji(model, i), strona);

  const naprezenie: Krok = {
    symbol: String.raw`\sigma_t`, punkt: '6.5.3(1)', jednostka: 'MPa', wynik: As > 0 ? (1e6 * Math.abs(pelny.wynik)) / (ramie.wynik * As) : 0, opis: 'Naprężenie w prętach ściągu, który przenosi ten moment na ramieniu tarczy.',
    wzor: String.raw`\sigma_t = \frac{|M|}{z_t \cdot A_{s1}}`, ...podstaw`\frac{${wpisz(Liczba.zKroku(pelny), 2)} \cdot 10^{6}}{${wpisz(Liczba.zKroku(ramie))} \cdot ${wpisz(Liczba.zRachunku('Pole prętów ściągu', As, 'mm²', pretyStrony(model, strona)), 0)}}`,
  };

  slad.push(krokProporcji(model, tarcza), ramie, naprezenie, {
    symbol: 'M_t', punkt: '5.3.1(3), 6.5.3(1)', jednostka: 'kNm', wynik: M, opis: 'Moment, przy którym pręty w zwykłym przekroju z rysą miałyby takie samo naprężenie jak w ściągu. Od niego liczą się dalej naprężenia i rysy.',
    wzor: String.raw`M_t = M \cdot \frac{\sigma_t}{\sigma_{s}(M)}`, ...podstaw`${wpisz(Liczba.zKroku(pelny), 2)} \cdot ${wpisz(Liczba.zRachunku('Naprężenie w ściągu względem przekroju z rysą', pelny.wynik === 0 ? 1 : M / pelny.wynik, '', [Liczba.zKroku(naprezenie)]), 3)}`,
  });

  return true;
}
