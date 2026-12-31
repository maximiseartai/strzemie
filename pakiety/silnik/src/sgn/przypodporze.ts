/**
 * Siła poprzeczna przy podporach, 6.2.1(8) i 6.2.2(6). Obciążenie blisko podpory schodzi do niej wprost przez beton,
 * więc strzemiona liczymy na mniejszą siłę niż ta z wykresu. Zmiażdżenie betonu sprawdzamy zawsze na pełną siłę w licu.
 */
import { zaokraglijX, type Model, type StrzemionaSekcji } from '../model.ts';
import { oparcieWModelu } from '../oparcie.ts';
import { niosace, oparta, zamocowana } from '../podpory.ts';
import { poleKola } from '../przekroj/prety.ts';
import { miejscaStrzemion } from '../strzemiona.ts';
import type { Obwiednia, Tablica } from '../wyniki.ts';
import { fywd } from './wspolne.ts';
import type { WolnoBeta } from './zakotwienie-podpory.ts';

export interface SilaPoprzeczna {
  /** Pełna |V_Ed|, a nad podporą wartość z jej lica. Do zmiażdżenia betonu, (6.5) i (6.9). kN. */
  pelna: Tablica;
  /** Bliżej niż d od lica bez obciążenia rozłożonego, 6.2.1(8). kN. */
  wOdleglosciD: Tablica;
  /** Dodatkowo siły skupione bliżej niż 2d od lica pomnożone przez β = a_v/2d, 6.2.2(6). kN. */
  zBeta: Tablica;
  /** Odcinek 0,75·a_v, na którym strzemiona muszą przenieść siłę `zBeta`, (6.19), mm. Nieskończoność = β nie użyto. */
  odcinekBeta: Tablica;
  /** Pole strzemion, które naprawdę stoją na tym odcinku, mm². Przy rzadkich strzemionach bywa ich mniej, niż wychodzi z A_sw/s. */
  strzemionaBeta: Tablica;
}

/**
 * @param dSekcji mniejsza z wysokości użytecznych każdej sekcji, mm
 * @param wolnoBeta czy pręty są zakotwione na tyle, że norma pozwala zmniejszyć siłę. Bez tego zakładamy, że są.
 */
export function silaPrzyPodporach(
  model: Model, { Vmin, Vmax }: Obwiednia, dSekcji: readonly number[], wolnoBeta: WolnoBeta = () => true,
): SilaPoprzeczna {
  const { x: stacje, projekt: { belka } } = model;
  const n = stacje.length;
  // Siła, która schodzi do podpory po lewej, jest dodatnia, a ta do podpory po prawej ujemna. Każdą redukuje inna podpora.
  const doLewej = kierunek(Vmax, 1);
  const doPrawej = kierunek(Vmin, -1);
  const podpory = niosace(belka.podpory);
  const osiePodpor = podpory.map((p) => zaokraglijX(p.x)).sort((a, b) => a - b);
  // Łyżwa nie przekazuje siły poprzecznej, więc wszystko, co stoi przed nią, schodzi do podpory. Tak samo jak na wolnym końcu.
  const lyzwy = [...belka.podpory.filter((p) => !podpory.includes(p) && zamocowana(p)), ...(belka.przeguby ?? []).filter((g) => g.zwalnia.pion)].map((p) => zaokraglijX(p.x));
  const sily = polozeniaSil(model).filter((a) => !osiePodpor.includes(a));
  // Siła zawieszona od dołu idzie do góry strzemionami, a nie wprost do podpory, więc β jej nie dotyczy.
  const odDolu = polozeniaSil({
    projekt: { ...model.projekt, obciazenia: model.projekt.obciazenia.filter((o) => 'poziom' in o && o.poziom === 'dolna_polka') },
  });

  // Potrzebne tylko wtedy, gdy jakaś siła stoi blisko podpory.
  let miejsca: { x: number; Asw: number }[] | undefined;
  /** Środkowe trzy czwarte odcinka `av` od lica, 6.2.3(8). */
  const strzemionaNa = (lico: number, znak: number, av: number): number => {
    miejsca ??= miejscaStrzemion(model).flatMap(({ x, srednica, ramiona }) => x.map((v) => ({ x: v, Asw: model.geometria.srodniki.length * ramiona * poleKola(srednica) })));
    return miejsca.reduce((suma, m) => {
      const odLica = (m.x - lico) * znak;
      return odLica >= 0.125 * av - 1e-9 && odLica <= 0.875 * av + 1e-9 ? suma + m.Asw : suma;
    }, 0);
  };

  for (const podpora of podpory) {
    const os = zaokraglijX(podpora.x);
    const { odOsiDoLica_m } = oparcieWModelu(model, podpora);
    for (const strona of [doLewej, doPrawej]) {
      const { znak, E } = strona;
      const sasiednie = osiePodpor.filter((a) => (a - os) * znak > 0);
      const najblizsza = znak > 0 ? sasiednie[0] : sasiednie.at(-1);
      const lyzwa = lyzwy.filter((a) => (a - os) * znak > 0 && (najblizsza === undefined || (najblizsza - a) * znak > 0)).sort((a, b) => (a - b) * znak)[0];
      const sasiad = lyzwa === undefined ? najblizsza : undefined;
      const koniec = lyzwa ?? (znak > 0 ? belka.dlugosc : 0);
      const zasieg = sasiad === undefined ? Math.abs(koniec - os) : Math.abs(sasiad - os);
      if (zasieg <= 0) continue;

      // Pierwsza stacja po tej stronie osi: z pary podwojonej ta, która patrzy na przęsło.
      let pierwsza = stacje.indexOf(os);
      if (pierwsza < 0) continue;
      if (znak > 0 && stacje[pierwsza + 1] === os) pierwsza++;
      const d = dSekcji[model.sekcjaStacji[pierwsza]!]! / 1000;
      const polowa = Math.min(odOsiDoLica_m, zasieg / 2);
      const strefa = zaokraglijX(Math.min(polowa + d, sasiad === undefined ? zasieg : zasieg / 2));

      const wLicu = wartoscW(stacje, E, zaokraglijX(os + znak * polowa), znak);
      const skoki = sily.flatMap((a) => {
        const odOsi = zaokraglijX((a - os) * znak);
        const av = odOsi - polowa;
        if (odOsi <= 0 || odOsi >= zasieg) return [];
        const i = stacje.indexOf(a);
        const [blizej, dalej] = znak > 0 ? [i, i + 1] : [i + 1, i];
        const P = Math.max(0, E[blizej]! - E[dalej]!);
        const beta = d > 0 && av < 2 * d && P > 0 && !odDolu.includes(a) && wolnoBeta(podpora, znak, odOsi, Math.max(0, wLicu)) ? Math.min(1, Math.max(av, 0.5 * d) / (2 * d)) : 1;
        const avMin = Math.max(av, 0.5 * d);
        return [{
          odOsi, P, ulga: (1 - beta) * P * udzialReakcji(odOsi, zasieg, przegubPoDrugiejStronie(model, sasiad, znak)), odcinek: 750 * avMin,
          strzemiona: beta < 1 ? strzemionaNa(os + znak * polowa, znak, avMin) : Infinity,
        }];
      });
      const wOdleglosciD = wartoscW(stacje, E, zaokraglijX(os + znak * strefa), znak);

      for (let i = pierwsza; i >= 0 && i < n; i += znak) {
        const odOsi = zaokraglijX((stacje[i]! - os) * znak);
        if (odOsi > Math.max(strefa, polowa + 2 * d) || odOsi > zasieg) break;
        if (odOsi < polowa) strona.pelna[i] = wLicu;
        // Stacja w miejscu siły: ta bliżej podpory ma siłę jeszcze przed sobą.
        const blizejPodpory = stacje[i + znak] === stacje[i];
        const przedSoba = skoki.filter((s) => s.odOsi > odOsi || (s.odOsi === odOsi && blizejPodpory));
        if (odOsi < strefa) {
          const sil = przedSoba.reduce((suma, s) => (s.odOsi < strefa ? suma + s.P : suma), 0);
          strona.bezRozlozonego[i] = Math.min(E[i]!, wOdleglosciD + sil);
        }
        strona.zBeta[i] = Math.max(0, strona.bezRozlozonego[i]! - przedSoba.reduce((suma, s) => suma + s.ulga, 0));
        strona.odcinek[i] = przedSoba.reduce((min, s) => (s.ulga > 0 ? Math.min(min, s.odcinek) : min), Infinity);
        strona.strzemiona[i] = przedSoba.reduce((min, s) => (s.ulga > 0 ? Math.min(min, s.strzemiona) : min), Infinity);
      }
    }
  }
  const wieksza = (pole: 'pelna' | 'bezRozlozonego' | 'zBeta') =>
    Float64Array.from(stacje, (_, i) => Math.max(0, doLewej[pole][i]!, doPrawej[pole][i]!));
  return {
    pelna: wieksza('pelna'),
    wOdleglosciD: wieksza('bezRozlozonego'),
    zBeta: wieksza('zBeta'),
    odcinekBeta: Float64Array.from(stacje, (_, i) => Math.min(doLewej.odcinek[i]!, doPrawej.odcinek[i]!)),
    strzemionaBeta: Float64Array.from(stacje, (_, i) => Math.min(doLewej.strzemiona[i]!, doPrawej.strzemiona[i]!)),
  };
}

/**
 * Największa siła w bok w każdej stacji, kN, a nad podporą wartość z jej lica. Zmniejszenie z 6.2.1(8) wymaga podpory po stronie przeciwnej
 * do obciążenia. W bok podpora zwykle trzyma belkę od spodu, więc go nie stosujemy. Dzięki temu obie strony są traktowane tak samo.
 */
export function silaBoczna(model: Model, { Vmin, Vmax }: Pick<Obwiednia, 'Vmin' | 'Vmax'>, podpory: Model['projekt']['belka']['podpory']): Tablica {
  const { x: stacje, projekt: { belka } } = model;
  const V = Float64Array.from(stacje, (_, i) => Math.max(Vmax[i]!, -Vmin[i]!, 0));
  const wynik = V.slice();
  for (const podpora of podpory) {
    const os = zaokraglijX(podpora.x);
    for (const znak of [1, -1] as const) {
      const doKonca = znak > 0 ? belka.dlugosc - os : os;
      if (doKonca <= 0) continue;
      const polowa = Math.min(oparcieWModelu(model, podpora).odOsiDoLica_m, doKonca / 2);
      const wLicu = wartoscW(stacje, V, zaokraglijX(os + znak * polowa), znak);
      stacje.forEach((x, i) => {
        const odOsi = zaokraglijX((x - os) * znak);
        // Nad osią podpory stacja jest podwojona i każda z pary patrzy na inne przęsło.
        const poTejStronie = odOsi > 0 || (odOsi === 0 && (stacje[i + znak] !== x || stacje[i - znak] === undefined));
        if (poTejStronie && odOsi < polowa) wynik[i] = wLicu;
      });
    }
  }
  return wynik;
}

function kierunek(V: Tablica, znak: 1 | -1) {
  const E = V.map((v) => znak * v);
  return { znak, E, pelna: E.slice(), bezRozlozonego: E.slice(), zBeta: E.slice(), odcinek: new Float64Array(E.length).fill(Infinity), strzemiona: new Float64Array(E.length).fill(Infinity) };
}

/** Nośność strzemion między siłą a podporą, (6.19), kN: nie więcej, niż ich tam stoi, i nie więcej niż z A_sw/s. */
export const strzemionaPrzySile = (model: Model, { odcinekBeta, strzemionaBeta }: SilaPoprzeczna, i: number, s: StrzemionaSekcji): number =>
  (Math.min((s.Asw / s.rozstaw) * odcinekBeta[i]!, strzemionaBeta[i]!) * fywd(model)) / 1e3;

/** Siły skupione, które stoją w miejscu. Przy przejeździe pojazdu siła może stać wszędzie, więc β nie stosujemy. */
function polozeniaSil({ projekt }: Pick<Model, 'projekt'>): number[] {
  return [...new Set(projekt.obciazenia.flatMap((o) => {
    if (o.rodzaj === 'sila') return [zaokraglijX(o.x)];
    if (o.rodzaj === 'pojazd' && !o.przejazd) return o.osie.map((os) => zaokraglijX(o.x + os.dx));
    return [];
  }))].filter((a) => a > 0 && a < zaokraglijX(projekt.belka.dlugosc));
}

/** Czy następna podpora na pewno nie utwierdza przęsła: jest przegubem i nie ma za nią kolejnego przęsła. null = wspornik. */
function przegubPoDrugiejStronie({ projekt: { belka } }: Model, sasiad: number | undefined, znak: number): boolean | null {
  if (sasiad === undefined) return null;
  return belka.podpory.every((p) => (zaokraglijX(p.x) - sasiad) * znak < 0 || (zaokraglijX(p.x) === sasiad && oparta(p)));
}

/**
 * Jaka część siły skupionej schodzi do bliższej podpory. Obwiednia zna tylko skok, czyli całą siłę, a β wolno zastosować
 * wyłącznie do tej części. Bierzemy najmniejszą możliwą: utwierdzenie przy bliższej podporze tylko ją zwiększa.
 */
function udzialReakcji(a: number, L: number, przegub: boolean | null): number {
  if (przegub === null) return 1;
  const b = L - a;
  return przegub ? b / L : (b * b * (2 * L + a)) / (2 * L ** 3);
}

/** Wartość wykresu w dowolnym miejscu, a w miejscu skoku ta od strony podpory. */
function wartoscW(stacje: Tablica, E: Tablica, x: number, znak: number): number {
  let i = 1;
  while (i < stacje.length - 1 && (stacje[i]! < x || (znak < 0 && stacje[i + 1] === x))) i++;
  const dx = stacje[i]! - stacje[i - 1]!;
  const t = dx > 0 ? Math.min(1, Math.max(0, (x - stacje[i - 1]!) / dx)) : 1;
  return E[i - 1]! + t * (E[i]! - E[i - 1]!);
}
