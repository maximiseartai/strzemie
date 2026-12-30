/** Naprężenia, rysy i ugięcia do sprawdzenia i do notki, gdy przekrój zgina się w dwóch płaszczyznach albo ma siłę podłużną. */
import type { Model, Sekcja } from '../model.ts';
import type { Obciazenie } from '../przekroj/ukosnie.ts';
import { pl, tex } from '../sgn/wspolne.ts';
import type { Krok, PolaStanu, SilyWewnetrzne, Tablica } from '../wyniki.ts';
import type { NaprezeniaUzytkowe } from './naprezenia.ts';
import { najwiekszeRozciaganie, najwiekszeSciskanie, przekrojUzytkowy, type PrzekrojUzytkowy, type StanUkosny } from './przekroj-ukosny.ts';
import type { Sciana } from './rysy-ukosne.ts';

/** Siły w stacji w N i Nmm. */
export const obciazenieStacji = ({ N, M, bok }: SilyWewnetrzne, i: number): Obciazenie =>
  ({ N: (N?.[i] ?? 0) * 1e3, M: M[i]! * 1e6, Mbok: (bok?.M[i] ?? 0) * 1e6 });

/** Największe ściskanie betonu w każdej stacji po wszystkich narożach, MPa. @param Ec moduł betonu w tym stanie */
export function sciskanieNarozy(model: Model, { plaszczyzna }: PolaStanu, Ec: number): Tablica {
  const { obrys } = model.geometria;
  return plaszczyzna!.eps0.map((e0, i) => obrys.reduce((m, { y, z }) => Math.max(m, (-(e0 + plaszczyzna!.ky[i]! * y + plaszczyzna!.kz[i]! * z) * Ec) / 1e3), 0));
}

export const NAZWA_SCIANY: Record<Sciana, string> = { dol: 'na spodzie belki', gora: 'na górze belki', przod: 'na przedniej ścianie', tyl: 'na tylnej ścianie' };

/** Naprężenia w narożach i w prętach przy danym stosunku sztywności stali do betonu. */
export function naprezeniaUkosne(
  model: Model, sekcja: Sekcja, o: Obciazenie, alfaE: number, zarysowany: boolean, slad?: Krok[],
): NaprezeniaUzytkowe & { stan: StanUkosny; przekroj: PrzekrojUzytkowy } {
  const q = przekrojUzytkowy(model, sekcja, { rodzaj: 'liniowe', alfaE });
  const stan = q.stan(o, 0, null, zarysowany);
  const wynik = { sigmaC: najwiekszeSciskanie(q, stan), sigmaS: najwiekszeRozciaganie(q, stan), stan, przekroj: q };
  slad?.push({
    symbol: String.raw`\alpha_e`, punkt: '7.4.3(5)', jednostka: '', wynik: alfaE,
    opis: 'Ile razy stal jest sztywniejsza od betonu.',
    wzor: String.raw`\alpha_e = \frac{E_s}{E_{c}}`, podstawienie: String.raw`\frac{${tex(model.stal.Es, 0)}}{${tex(q.Ec, 0)}}`,
  }, ...krokiPlaszczyzny(model, o, stan, q));
  slad?.push({
    symbol: String.raw`\sigma_c`, punkt: '7.2(2)', jednostka: 'MPa', wynik: wynik.sigmaC,
    opis: 'Największe ściskanie betonu, w najbardziej ściskanym narożu.',
    wzor: String.raw`\sigma_c = -E_c \cdot \min_{naroza}(\varepsilon)`, podstawienie: String.raw`${tex(q.Ec, 0)} \cdot ${tex((wynik.sigmaC / q.Ec) * 1e3, 4)} \cdot 10^{-3}`,
  }, {
    symbol: String.raw`\sigma_s`, punkt: '7.2(5)', jednostka: 'MPa', wynik: wynik.sigmaS,
    opis: 'Rozciąganie w najbardziej rozciąganym pręcie. Pręty jednej warstwy pracują tu różnie, bo oś obojętna jest pochylona.',
    wzor: String.raw`\sigma_s = E_s \cdot \max_{prety}(\varepsilon)`, podstawienie: String.raw`${tex(model.stal.Es, 0)} \cdot ${tex((wynik.sigmaS / model.stal.Es) * 1e3, 4)} \cdot 10^{-3}`,
  });
  return wynik;
}

/** Płaszczyzna odkształceń: trzy równania równowagi i trzy liczby, które z nich wychodzą. */
function krokiPlaszczyzny(model: Model, o: Obciazenie, s: StanUkosny, q: PrzekrojUzytkowy): Krok[] {
  const opis = s.zarysowany ? 'Przekrój przez rysę, beton pracuje tylko na ściskanie.' : 'Przekrój niezarysowany.';
  const kat = s.ky === 0 && s.kz === 0 ? 0 : (Math.atan2(s.kz, -s.ky) * 180) / Math.PI;
  return [{
    symbol: String.raw`\kappa_y`, punkt: '7.2, 6.1(2)', jednostka: '1/km', wynik: -s.ky * 1e6,
    opis: `Wygięcie w pionie. ${opis} Przekrój zostaje płaski, więc trzy liczby opisują odkształcenie w każdym jego punkcie.`,
    wzor: String.raw`\int \sigma \, dA = N,\quad -\int \sigma \cdot y \, dA = M_y,\quad \int \sigma \cdot z \, dA = M_z`,
    podstawienie: String.raw`N = ${tex(o.N / 1e3, 2)}\ kN,\ M_y = ${tex(o.M / 1e6, 2)}\ kNm,\ M_z = ${tex(o.Mbok / 1e6, 2)}\ kNm`,
  }, ...(model.przestrzen!.bok ? [{
    symbol: String.raw`\kappa_z`, punkt: '7.2, 6.1(2)', jednostka: '1/km', wynik: s.kz * 1e6,
    opis: `Wygięcie w bok z tych samych równań. Kierunek wygięcia odchyla się od pionu o ${pl(Math.abs(kat))}°.`,
    wzor: String.raw`\varepsilon(y,z) = \varepsilon_0 - \kappa_y \cdot y + \kappa_z \cdot z`,
    podstawienie: String.raw`\varepsilon_0 = ${tex(s.e0 * 1e3, 4)}\ ‰`,
  }] : []), {
    symbol: String.raw`\sigma_{ct}`, punkt: '7.1(2)', jednostka: 'MPa', wynik: q.rysowanie(o) * model.beton.fctm,
    opis: `Rozciąganie w najgorszym narożu, zanim beton pęknie. Powyżej ${tex(model.beton.fctm, 2).replace('{,}', ',')} MPa pojawia się rysa.`,
    wzor: String.raw`\sigma_{ct} = \max_{naroza}(\frac{N}{A_I} - \frac{M_y}{I_{I,y}} \cdot y + \frac{M_z}{I_{I,z}} \cdot z)`, podstawienie: tex(q.rysowanie(o) * model.beton.fctm, 3),
  }];
}
