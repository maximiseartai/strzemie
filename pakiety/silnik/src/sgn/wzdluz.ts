/**
 * Części nośności wspólne dla belki zginanej w pionie i dla belki zginanej w dwóch płaszczyznach: przesunięcie wykresu momentów,
 * zbrojenie minimalne pod ulgę (6.31) i styki półek ze środnikiem.
 */
import type { Model, Sekcja } from '../model.ts';
import { poleKola } from '../przekroj/prety.ts';
import type { Analiza, Obwiednia, Sprawdzenie, Tablica } from '../wyniki.ts';
import { minimumPodluzne, minimumStrzemion } from './konstrukcja.ts';
import type { SilaPoprzeczna } from './przypodporze.ts';
import { polaczeniePolki, ramionaPolki, stykiPolek, type NosnoscScinania, type PolaczeniePolki, type SilyStyku, type StykPolki } from './scinanie.ts';
import { nosnoscSkrecania, type NosnoscSkrecania } from './skrecanie.ts';
import { fyd, pl, sprawdzenie, stosunek, type Strona } from './wspolne.ts';

export const sekcjaW = (model: Model, i: number): Sekcja => model.sekcje[model.sekcjaStacji[i]!]!;

/** To, czego potrzebują styki półek: siły wzdłuż belki. */
export interface SilyBelki {
  model: Model;
  skreca: boolean;
  sila: SilaPoprzeczna;
  TEd: Tablica;
  /** Momenty przesunięte o największe możliwe a_l. */
  wstepne: Analiza['sgnPrzesunieta'];
}

/** Najbardziej niekorzystny moment w odległości a_l w obie strony, 9.2.1.3(2). Nie przekracza największego momentu na belce. */
export function przesun(x: Tablica, { Mmin, Mmax }: Pick<Obwiednia, 'Mmin' | 'Mmax'>, al: (i: number) => number): Analiza['sgnPrzesunieta'] {
  const n = x.length;
  const wynik = { Mmin: Mmin.slice(), Mmax: Mmax.slice() };
  const pomiedzy = (t: Tablica, a: number, b: number, v: number) =>
    t[a]! + ((t[b]! - t[a]!) * (v - x[a]!)) / (x[b]! - x[a]!);
  for (let i = 0; i < n; i++) {
    const zasieg = al(i) / 1000;
    let min = Mmin[i]!;
    let max = Mmax[i]!;
    for (const krok of [-1, 1]) {
      const cel = x[i]! + krok * zasieg;
      let k = i + krok;
      for (; k >= 0 && k < n && (x[k]! - cel) * krok <= 0; k += krok) {
        min = Math.min(min, Mmin[k]!);
        max = Math.max(max, Mmax[k]!);
      }
      if (k >= 0 && k < n && x[k] !== x[k - krok]) {
        min = Math.min(min, pomiedzy(Mmin, k - krok, k, cel));
        max = Math.max(max, pomiedzy(Mmax, k - krok, k, cel));
      }
    }
    wynik.Mmin[i] = min;
    wynik.Mmax[i] = max;
  }
  return wynik;
}

export const wDol10 = (mm: number): number => Math.floor(mm / 10) * 10;
export const NAZWA: Record<Strona, string> = { dol: 'dolne', gora: 'górne' };
export const wMiejscu = (model: Model, i: number): string => `x = ${pl(model.x[i]!, 2)} m`;
export const zapas = (wytezenie: number): string => `Zapas ${pl((1 - wytezenie) * 100)}%.`;

// --- Strzemiona, które trzymają pręty ściskane, 9.2.1.2(3) ---

/** Rzadziej niż co tyle średnic strzemię nie trzyma pręta ściskanego. */
const SREDNIC = 15;

/** Rozstawy, przy których strzemiona zaczynają trzymać kolejne pręty sekcji, mm, od największego. Puste, gdy trzymają już wszystkie. */
export function rozstawyTrzymajace({ strzemiona: s, prety }: Sekcja): number[] {
  return s ? [...new Set(prety.filter((p) => s.rozstaw > SREDNIC * p.srednica).map((p) => wDol10(SREDNIC * p.srednica)))].sort((a, b) => b - a) : [];
}

/** Zagęszczenie strzemion, po którym zginanie mieści się na całej belce. */
export interface Zageszczenie<T> {
  /** Największy rozstaw, który wystarcza, mm. */
  rozstaw: number;
  /** Czy trzeba zagęścić więcej niż jedną strefę. */
  kilkaStref: boolean;
  wynik: T;
}

/**
 * Pręty ściskane, których strzemiona nie trzymają, nie liczą się wcale, więc nośność spada skokiem. Zanim program każe powiększyć przekrój, liczy
 * więc zginanie jeszcze raz ze strzemionami zagęszczonymi tam, gdzie brakuje nośności. null = strzemiona trzymają wszystkie pręty albo to nie wystarcza.
 */
export function zageszczenie<T extends { zginanie: Tablica }>(model: Model, wytezenia: Tablica, policz: (gestsza: Model) => T): Zageszczenie<T> | null {
  const strefy = new Set<number>();
  const rozstawy = new Set<number>();
  for (const nr of new Set([...model.sekcjaStacji].filter((_, i) => !(wytezenia[i]! <= 1)))) {
    const sekcja = model.sekcje[nr]!;
    for (const rozstaw of rozstawyTrzymajace(sekcja)) {
      strefy.add(sekcja.strzemiona!.indeksStrefy);
      rozstawy.add(rozstaw);
    }
  }
  for (const rozstaw of [...rozstawy].sort((a, b) => b - a)) {
    const wynik = policz(zRozstawem(model, strefy, rozstaw));
    if (wynik.zginanie.every((u) => u <= 1)) return { rozstaw, kilkaStref: strefy.size > 1, wynik };
  }
  return null;
}

/** Ta sama belka, w której podane strefy mają strzemiona co najwyżej co `rozstaw`. */
function zRozstawem(model: Model, strefy: ReadonlySet<number>, rozstaw: number): Model {
  const { projekt } = model;
  const gesciej = <S extends { rozstaw: number }>(s: S): S => ({ ...s, rozstaw: Math.min(s.rozstaw, rozstaw) });
  return {
    ...model,
    projekt: { ...projekt, zbrojenie: { ...projekt.zbrojenie, strzemiona: projekt.zbrojenie.strzemiona.map((s, nr) => (strefy.has(nr) ? gesciej(s) : s)) } },
    sekcje: model.sekcje.map((s) => (s.strzemiona && strefy.has(s.strzemiona.indeksStrefy) ? { ...s, strzemiona: gesciej(s.strzemiona) } : s)),
  };
}

/** @param coDaje koniec zdania: o ile rośnie nośność albo maleje wykorzystanie */
export const radaZageszczenia = (wx: string, strona: Strona, jest: number, { rozstaw, kilkaStref }: Zageszczenie<unknown>, coDaje: string): string =>
  `W ${wx} pręty ${NAZWA[strona]} nie pomagają ściskanemu betonowi, bo strzemiona są rzadsze niż co ${SREDNIC} ich średnic (9.2.1.2(3)). Zagęść strzemiona ${kilkaStref
    ? `do najwyżej ${pl(rozstaw)} mm wszędzie, gdzie brakuje nośności` : `z ${pl(jest)} do najwyżej ${pl(rozstaw)} mm`}, a ${coDaje}.`;

/**
 * Wzór (6.31) i nośność samego betonu wolno zastosować tylko tam, gdzie jest zbrojenie minimalne. Zwraca, czego do niego brakuje.
 * null = niczego.
 */
export function brakDoMinimum(model: Model, i: number, strona: Strona): string | null {
  const sekcja = sekcjaW(model, i);
  const s = minimumStrzemion(model, sekcja);
  const p = minimumPodluzne(model, sekcja, strona);
  const braki = [
    ...(s.rho === 0 ? ['nie ma strzemion'] : s.rho < s.min ? [`strzemion jest ${pl(s.rho * 100, 3)}% przy najmniejszych dozwolonych ${pl(s.min * 100, 3)}%`] : []),
    ...(p.As < p.min ? [`prętów po stronie rozciąganej jest ${pl(p.As / 100, 2)} cm² zamiast co najmniej ${pl(p.min / 100, 2)} cm²`] : []),
  ];
  return braki.length > 0 ? braki.join(', a ') : null;
}

/** Wynik oparty na samym betonie nie może wyglądać jak zwykłe „spełnione”, gdy brakuje zbrojenia, od którego zależy. */
export function zMinimum(s: Sprawdzenie, brak: string | null): Sprawdzenie {
  if (!brak || s.status === 'przekroczone') return s;
  return {
    ...s, status: 'blisko',
    opis: `${s.opis} Ten wynik liczy na sam beton, a wzór (6.31) pozwala na to tylko przy zbrojeniu minimalnym. Tu ${brak}. Uzupełnij je, bo inaczej warunek nie jest spełniony.`,
  };
}

export interface NajgorszyStyk {
  styk: StykPolki;
  x: number;
  sily: SilyStyku;
  wynik: PolaczeniePolki;
  /** Wykorzystanie betonu w styku i prętów poprzecznych. Bez podanych prętów `zbrojenia` jest zerem, a potrzebę opisuje uwaga. */
  betonu: number;
  zbrojenia: number;
}

/** Pręty poprzeczne półek, które przechodzą przez styk, mm²/mm. null = projekt ich nie podaje. */
export function zbrojenieStyku({ projekt: { zbrojenie: { polki } } }: Model): number | null {
  return polki && (ramionaPolki(polki) * poleKola(polki.srednica)) / polki.rozstaw;
}

/** Potrzeba i to, co jest, w warunku prętów, który jest bliżej granicy: sam styk (6.21) albo styk razem ze zginaniem płyty, 6.2.4(5). */
function warunekPretow(model: Model, { AsfNaS, zeZginaniem }: PolaczeniePolki): { potrzeba: number; jest: number; zeZginaniem: boolean } | null {
  const { polki } = model.projekt.zbrojenie;
  const wszystkie = zbrojenieStyku(model);
  if (!polki || wszystkie === null) return null;
  const warstwa = wszystkie / ramionaPolki(polki);
  return zeZginaniem !== null && stosunek(zeZginaniem, warstwa) > stosunek(AsfNaS, wszystkie)
    ? { potrzeba: zeZginaniem, jest: warstwa, zeZginaniem: true } : { potrzeba: AsfNaS, jest: wszystkie, zeZginaniem: false };
}

/** Miejsce, w którym każda półka jest najmocniej ścinana na styku ze środnikiem, osobno dla półki ściskanej i rozciąganej. */
export function stykiWzdluz({ model, sila, wstepne, TEd, skreca }: SilyBelki, scinania: NosnoscScinania[]): NajgorszyStyk[] {
  if (model.geometria.polki.length === 0) return [];
  const gotowe = new Map<string, StykPolki[]>();
  const najgorsze = new Map<string, { i: number; v: number; styk: StykPolki; sily: SilyStyku }>();
  const fy = fyd(model);
  // Skręcanie sięga półek w skrzynce i wtedy, gdy półki mają własne zamknięte strzemiona.
  const zeSkrecaniem = skreca && (model.geometria.otwor !== null || model.projekt.zbrojenie.polki?.zamkniete === true);
  scinania.forEach((v, i) => {
    const M = v.strona === 'dol' ? wstepne.Mmax[i]! : -wstepne.Mmin[i]!;
    if (v.d === 0 || M <= 0) return;
    const klucz = `${model.sekcjaStacji[i]}/${v.strona}`;
    let styki = gotowe.get(klucz);
    if (!styki) gotowe.set(klucz, (styki = stykiPolek(model, sekcjaW(model, i), v.strona)));
    if (styki.length === 0) return;
    // Przyrost siły w półce liczy się od samej podpory, 6.2.4(3). Ulga z 6.2.1(8), siła w odległości d od lica, dotyczy tylko środnika.
    const [VEd, z] = [sila.pelna[i]!, 0.9 * v.d];
    const t = zeSkrecaniem && TEd[i]! > 0 ? nosnoscSkrecania(model, sekcjaW(model, i), v.cotTheta) : null;
    for (const styk of styki) {
      const skrecanie = t && skrecaniePolki(t, styk, TEd[i]!, v.cotTheta, fy);
      const napr = (VEd / z) * (styk.zaStykiem / styk.calosc / styk.hf) + (skrecanie?.v ?? 0) + (skrecanie?.AsNaS ?? 0) * (fy / styk.hf);
      const id = `${styk.strona}/${styk.rodzaj}`;
      const dotad = najgorsze.get(id);
      if (!dotad || napr > dotad.v) najgorsze.set(id, { i, v: napr, styk, sily: { VEd, z, styk, ...(skrecanie ? { skrecanie } : {}) } });
    }
  });
  return [...najgorsze.values()].map(({ i, styk, sily }): NajgorszyStyk => {
    const wynik = polaczeniePolki(model, sily)!;
    const w = warunekPretow(model, wynik);
    return { styk, x: model.x[i]!, sily, wynik, betonu: stosunek(wynik.vEd, wynik.vRdmax), zbrojenia: w === null ? 0 : stosunek(w.potrzeba, w.jest) };
  });
}

/**
 * Co skręcanie dokłada w półce. W skrzynce płyta jest ścianką rury, więc przepływ przechodzi przez styk w całości.
 * W przekroju otwartym półka jest osobną rurą: jej dwie warstwy niosą przepływ w przeciwne strony, więc w styku się znoszą,
 * ale każda warstwa potrzebuje własnych prętów.
 */
export function skrecaniePolki(t: NosnoscSkrecania, styk: StykPolki, TEd: number, cotTheta: number, fy: number): SilyStyku['skrecanie'] | null {
  const i = t.lity ? t.rury.findIndex((r) => r.czesc === styk.strona) : 0;
  if (i < 0) return null;
  const przeplyw = (TEd * 1e6 * t.udzialy[i]!) / (2 * t.rury[i]!.Ak);
  return t.lity
    ? { v: 0, AsNaS: (2 * przeplyw) / (fy * cotTheta) }
    : { v: przeplyw / styk.hf, AsNaS: przeplyw / (fy * cotTheta) };
}

export const najgorszyStyk = (styki: NajgorszyStyk[]): NajgorszyStyk | null =>
  styki.reduce<NajgorszyStyk | null>((a, b) => (!a || Math.max(b.betonu, b.zbrojenia) > Math.max(a.betonu, a.zbrojenia) ? b : a), null);

export const naMetr = (AsNaS: number): string => `${pl(AsNaS * 10, 2)} cm² na każdy metr belki`;

export function sprawdzPolke({ model }: Pick<SilyBelki, 'model'>, { styk, x, wynik, betonu, zbrojenia }: NajgorszyStyk): Sprawdzenie {
  const opis = { id: 'polkaISrodnik', nazwa: 'Połączenie półki ze środnikiem', grupa: 'nosnosc', warunek: 'max', x } as const;
  const jedna = model.geometria.polki.length === 1 && styk.rodzaj === 'sciskana';
  const polka = jedna ? 'Półka' : `Półka ${styk.strona === 'dol' ? 'dolna' : 'górna'}`;
  // Bez tego zdania „spełnione” znaczyłoby więcej, niż program policzył.
  const pominiete = model.projekt.zbrojenie.polki?.zginaniePlyty === undefined ? ' Zginanie płyty w poprzek belki nie jest tu doliczone, 6.2.4(5).' : '';
  if (zbrojenia > betonu) {
    const { potrzeba, jest, zeZginaniem } = warunekPretow(model, wynik)!;
    return sprawdzenie({
      ...opis, punkt: zeZginaniem ? '6.2.4(5) (6.21)' : '6.2.4 (6.21)', jednostka: 'cm²/m', wartosc: potrzeba * 10, granica: jest * 10,
      opis: zeZginaniem ? {
        dobrze: `Pręty poprzeczne przenoszą zginanie płyty i trzymają półkę przy środniku. ${zapas(zbrojenia)}`,
        zle: `Prętów poprzecznych jest za mało na zginanie płyty i trzymanie półki naraz. W jednej warstwie potrzeba ${naMetr(potrzeba)}, a jest ${pl(jest * 10, 2)} cm². Zagęść je albo użyj grubszych.`,
      } : {
        dobrze: `${polka} trzyma się środnika dzięki prętom poprzecznym. ${zapas(zbrojenia)}${pominiete}`,
        zle: `${polka} oderwie się od środnika, bo ma za mało prętów poprzecznych. Potrzeba ${naMetr(potrzeba)}, a jest ${pl(jest * 10, 2)} cm². Zagęść je albo użyj grubszych.${pominiete}`,
      },
    });
  }
  return sprawdzenie({
    ...opis, punkt: '6.2.4 (6.22)', jednostka: 'MPa', wartosc: wynik.vEd, granica: wynik.vRdmax,
    opis: {
      dobrze: `${wynik.AsfNaS === 0 ? `${polka} trzyma się środnika bez dodatkowych prętów poprzecznych.`
        : zbrojenia > 0 ? `${polka} trzyma się środnika dzięki prętom poprzecznym. ${zapas(betonu)}`
          : `${polka} utrzyma się przy środniku, jeśli dostanie pręty poprzeczne: ${naMetr(wynik.AsfNaS)}.`}${pominiete}`,
      zle: 'Beton między półką a środnikiem się miażdży. Zwiększ grubość półki, wysokość belki albo klasę betonu.',
    },
  });
}
