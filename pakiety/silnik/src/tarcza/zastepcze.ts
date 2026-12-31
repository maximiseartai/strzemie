import { element } from '../krotki.ts';
import { Liczba, podstaw, wpisz } from '../liczba.ts';
import type { Model } from '../model.ts';
import { polePretow, wysokoscUzyteczna, type Strona } from '../sgn/wspolne.ts';
import { alfaPrawa, odpowiedz } from '../sgu/odpowiedz.ts';
import { odksztalcenie } from '../sgu/rownowaga.ts';
import type { PrawoMaterialu } from '../sgu/stan-przekroju.ts';
import type { Przypadek } from '../statyka/belka.ts';
import type { Krok, Obwiednia, Tablica } from '../wyniki.ts';
import { krokProporcji, krokRamienia } from './kroki.ts';
import { miejsceRamienia, PracaTarcz } from './tarcze.ts';

const RAMIE_PRZEKROJU = 0.9;

type Mnoznik = (i: number, strona: Strona) => number;

const pomnozony = (M: Tablica, mnoznik: Mnoznik): Tablica => M.map((v, i) => v * mnoznik(i, v < 0 ? 'gora' : 'dol'));

const sekcjaStacji = (model: Model, i: number) => {
  const sekcja = model.sekcje[element(model.sekcjaStacji, i)];

  if (!sekcja) throw new RangeError(`Stacja ${i} nie ma sekcji.`);

  return sekcja;
};

export const mnoznikNosnosci = (model: Model, praca: PracaTarcz): Mnoznik => (i, strona) => Math.max(1, (RAMIE_PRZEKROJU * wysokoscUzyteczna(model, sekcjaStacji(model, i), strona)) / praca.ramie(i, strona));

export const mnoznikPonadRozpietosc = (model: Model, praca: PracaTarcz): Mnoznik => (i, strona) => Math.max(1, wysokoscUzyteczna(model, sekcjaStacji(model, i), strona) / (praca.wStacji(i)?.czesc.naPrzeslo ?? Infinity));

export interface ObwiedniaZPrzypadkami {
  readonly obwiednia: Obwiednia;
  readonly przypadki: readonly Przypadek[];
}

export function zastepczeSily(model: Model, sily: ObwiedniaZPrzypadkami): ObwiedniaZPrzypadkami {
  const praca = PracaTarcz.belki(model);

  if (!praca) return sily;
  const mnoznik = mnoznikNosnosci(model, praca);
  const wiekszy: Mnoznik = (i) => Math.max(mnoznik(i, 'dol'), mnoznik(i, 'gora'));
  const { Mmin, Mmax } = praca.sciagi(sily.obwiednia, sily.obwiednia);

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
  const d = wysokoscUzyteczna(model, sekcjaStacji(model, i), strona);
  slad.push(krokProporcji(model, tarcza), ramie, {
    symbol: 'k_t', punkt: '5.3.1(3), 6.5.3(1)', jednostka: '', wynik: mnoznikNosnosci(model, praca)(i, strona), opis: 'Tyle razy mocniej ciągną pręty w tarczy niż w belce, więc przez tyle mnoży się moment przed sprawdzeniem przekroju.',
    wzor: String.raw`k_t = \max(1; \frac{0{,}9 \cdot d}{z_t})`, ...podstaw`\max(1; \frac{${wpisz(Liczba.zNormy(RAMIE_PRZEKROJU, { norma: 'EC2-1-1:2008', punkt: '6.2.3(1)' }), 1)} \cdot ${wpisz(Liczba.zRachunku('Wysokość użyteczna', d, 'mm', [Liczba.dane(model.projekt).przekroj.h, Liczba.dane(model.projekt).zbrojenie.otulina]))}}{${wpisz(Liczba.zKroku(ramie))}})`,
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
  const { prety } = Liczba.dane(model.projekt).zbrojenie;

  const naprezenie: Krok = {
    symbol: String.raw`\sigma_t`, punkt: '6.5.3(1)', jednostka: 'MPa', wynik: As > 0 ? (1e6 * Math.abs(pelny.wynik)) / (ramie.wynik * As) : 0, opis: 'Naprężenie w prętach ściągu, który przenosi ten moment na ramieniu tarczy.',
    wzor: String.raw`\sigma_t = \frac{|M|}{z_t \cdot A_{s1}}`, ...podstaw`\frac{${wpisz(Liczba.zKroku(pelny), 2)} \cdot 10^{6}}{${wpisz(Liczba.zKroku(ramie))} \cdot ${wpisz(Liczba.zRachunku('Pole prętów ściągu', As, 'mm²', prety.flatMap((g, k) => (model.projekt.zbrojenie.prety[k]?.polozenie === strona ? [g.liczba, g.srednica] : []))), 0)}}`,
  };

  slad.push(krokProporcji(model, tarcza), ramie, naprezenie, {
    symbol: 'M_t', punkt: '5.3.1(3), 6.5.3(1)', jednostka: 'kNm', wynik: M, opis: 'Moment, przy którym pręty w zwykłym przekroju z rysą miałyby takie samo naprężenie jak w ściągu. Od niego liczą się dalej naprężenia i rysy.',
    wzor: String.raw`M_t = M \cdot \frac{\sigma_t}{\sigma_{s}(M)}`, ...podstaw`${wpisz(Liczba.zKroku(pelny), 2)} \cdot ${wpisz(Liczba.zRachunku('Naprężenie w ściągu względem przekroju z rysą', pelny.wynik === 0 ? 1 : M / pelny.wynik, '', [Liczba.zKroku(naprezenie)]), 3)}`,
  });

  return true;
}
