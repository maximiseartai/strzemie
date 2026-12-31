/** Więzi, które w metodzie sił można zdjąć, i układy podstawowe, które z tego powstają. */
import {
  jestKratownica, policzBezOstrzezen, przegubNaKoncu, RUCHY, zdejmijWiez, type Policzony, type Uklad, type WiezUkladu, type WynikUkladu,
} from '@strzemie/uklady';

export const kluczWiezi = (w: WiezUkladu): string => (w.co === 'podpora' ? `${w.wezel}.${w.ruch}` : w.co === 'koniec' ? `${w.pret}.${w.koniec}.${w.ruch}` : `${w.lacznik}.${w.ruch}`);
export const teSame = (a: readonly WiezUkladu[], b: readonly WiezUkladu[]): boolean =>
  a.length === b.length && new Set([...a, ...b].map(kluczWiezi)).size === a.length;

/** Sprężyna, którą ma więź, kN/m albo kNm/rad. null = więź jest sztywna. */
export function sztywnoscWiezi(uklad: Uklad, w: WiezUkladu): number | null {
  const v = w.co === 'podpora' ? uklad.wezly.find((q) => q.id === w.wezel)?.podpora?.wiezy[w.ruch]
    : w.co === 'koniec' ? uklad.prety.find((q) => q.id === w.pret)?.[w.koniec === 'od' ? 'koniecOd' : 'koniecDo']?.[w.ruch]
      : uklad.laczniki?.find((q) => q.id === w.lacznik)?.wiezy[w.ruch];
  return typeof v === 'object' ? v.sztywnosc : null;
}

/** Najpierw reakcje, potem przeguby, które można wstawić, a w kratownicy pręty, które można przeciąć. */
export function wiezi(wynik: Policzony): WiezUkladu[] {
  const { model } = wynik;
  const { uklad } = model;
  const reakcje = uklad.wezly.flatMap((w) => (w.podpora ? RUCHY.filter((r, k) => model.ruchy[k] && w.podpora!.wiezy[r] !== 'wolny').map((ruch): WiezUkladu => ({ co: 'podpora', wezel: w.id, ruch })) : []));
  if (jestKratownica(wynik)) return [...reakcje, ...uklad.prety.map((p): WiezUkladu => ({ co: 'koniec', pret: p.id, koniec: 'do', ruch: 'wzdluz' }))];
  const przeguby = model.prety.flatMap((p) => (['od', 'do'] as const).flatMap((koniec): WiezUkladu[] => {
    const wezel = koniec === 'od' ? p.dane.od : p.dane.do;
    const reszta = model.prety.filter((q) => q !== p && [q.dane.od, q.dane.do].includes(wezel));
    // Na wolnym końcu i przy podporze, która nie trzyma obrotu, moment i tak jest zerem. Przegub między dwoma prętami wystarczy wstawić raz.
    if (przegubNaKoncu(p, koniec) || reszta.length === 0) return [];
    if (reszta.length === 1 && reszta[0]!.nr < p.nr) return [];
    return [{ co: 'koniec', pret: p.dane.id, koniec, ruch: 'obrot' }];
  }));
  return [...reakcje, ...przeguby];
}

export type OcenaPodstawowego =
  | { stan: 'gotowy'; wynik: Policzony }
  /** Trzeba zdjąć jeszcze tyle więzi. */
  | { stan: 'zaMalo'; wynik: Policzony; brakuje: number }
  /** Zdjęta została więź konieczna i układ się rusza. */
  | { stan: 'mechanizm'; wynik: Extract<WynikUkladu, { ok: false }> };

export function ocenPodstawowy(uklad: Uklad, zdjete: readonly WiezUkladu[]): OcenaPodstawowego {
  const wynik = policzBezOstrzezen(zdjete.reduce(zdejmijWiez, uklad));
  if (!wynik.ok) return { stan: 'mechanizm', wynik };
  const { stopien } = wynik.wyznaczalnosc;
  return stopien === 0 ? { stan: 'gotowy', wynik } : { stan: 'zaMalo', wynik, brakuje: stopien };
}

/** Tyle zestawów więzi sprawdzamy najwyżej, żeby duża kratownica nie zatrzymała ekranu. */
const NAJWIECEJ_PROB = 400;

function* kombinacje<T>(z: readonly T[], ile: number, od = 0): Generator<T[]> {
  if (ile === 0) { yield []; return; }
  for (let i = od; i <= z.length - ile; i++) for (const reszta of kombinacje(z, ile - 1, i + 1)) yield [z[i]!, ...reszta];
}

/**
 * Kilka różnych układów podstawowych: z samych reakcji, z samych momentów, czyli z przegubami nad podporami, i mieszany.
 * Każdy jest sprawdzony, więc stoi i jest statycznie wyznaczalny.
 */
export function ukladyPodstawowe(wynik: Policzony, ile = 4): WiezUkladu[][] {
  const n = wynik.wyznaczalnosc.stopien;
  if (n === 0) return [];
  const wszystkie = wiezi(wynik);
  const { uklad } = wynik.model;
  const wezel = (w: WiezUkladu) => (w.co === 'koniec' ? uklad.prety.find((p) => p.id === w.pret)![w.koniec] : w.co === 'podpora' ? w.wezel : '');
  const podpora = (w: WiezUkladu) => uklad.wezly.find((v) => v.id === wezel(w))?.podpora;
  const moment = (w: WiezUkladu) => w.ruch === 'wokolZ' || w.ruch === 'obrot';
  const utwierdzona = (w: WiezUkladu) => podpora(w)?.wiezy.wokolZ === 'zablokowany';
  // Tak wybiera się na zajęciach: podpory, które da się po prostu zabrać, utwierdzenia zamienione na podpory przegubowe i przeguby nad podporami.
  // Ostatnie podpory idą pierwsze, bo zostaje wtedy wspornik od lewego utwierdzenia.
  const reakcje = wszystkie.filter((w) => w.co === 'podpora' && !moment(w) && !utwierdzona(w)).toReversed();
  const momenty = wszystkie.filter((w) => moment(w) && podpora(w));
  const wynikowe: WiezUkladu[][] = [];
  const dodaj = (zestaw: WiezUkladu[]): boolean => {
    if (wynikowe.some((w) => teSame(w, zestaw)) || ocenPodstawowy(uklad, zestaw).stan !== 'gotowy') return false;
    wynikowe.push(wszystkie.filter((w) => zestaw.includes(w)));
    return true;
  };
  for (const [pula, zPuli] of [[reakcje, 1], [momenty, 1], [[...momenty, ...reakcje], ile], [wszystkie, ile]] as const) {
    let proby = 0;
    let dodane = 0;
    for (const zestaw of kombinacje(pula, n)) {
      if (wynikowe.length >= ile || dodane >= zPuli || ++proby > NAJWIECEJ_PROB) break;
      if (dodaj(zestaw)) dodane++;
    }
  }
  if (wynikowe.length > 0) return wynikowe;
  const zachlannie = poJednej(uklad, [...reakcje, ...wszystkie.filter((w) => !reakcje.includes(w))], n);
  return zachlannie ? [zachlannie] : [];
}

/**
 * Zdejmuje więzi po jednej, dopóki układ stoi. Kolejność niczego nie psuje: więź, bez której układ się rusza, jest konieczna także później,
 * więc droga zawsze dochodzi do układu wyznaczalnego. Tak wybiera się go w dużej ramie, gdzie zestawów jest za dużo, żeby je przeglądać.
 */
function poJednej(uklad: Uklad, kolejno: readonly WiezUkladu[], n: number): WiezUkladu[] | null {
  const zdjete: WiezUkladu[] = [];
  for (const w of kolejno) {
    if (zdjete.length === n) break;
    const ocena = ocenPodstawowy(uklad, [...zdjete, w]);
    if (ocena.stan === 'gotowy' || (ocena.stan === 'zaMalo' && ocena.brakuje === n - zdjete.length - 1)) zdjete.push(w);
  }
  return zdjete.length === n ? kolejno.filter((w) => zdjete.includes(w)) : null;
}
