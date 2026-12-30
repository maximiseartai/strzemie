/**
 * Który znany powód najlepiej tłumaczy cudze liczby.
 *
 * Każdy powód i każda para powodów to hipoteza, która przewiduje konkretne liczby. Porównujemy je z wpisanymi wzorem Bayesa: hipoteza zyskuje,
 * gdy trafia w granicach zaokrąglenia, a traci, gdy pasowałaby do wszystkiego. Obok znanych powodów stoi zawsze „coś innego”: przyczyna,
 * której nie ma na liście. Dzięki niej przypadkowa zgodność jednej liczby nie udaje pewności.
 */
import { nazwaWariantu, POWODY, WAGI, zrodlaRoznicy, type Rodzina, type Wariant } from './powody.ts';
import type { Rachunek } from './rachunek.ts';
import type { CudzaLiczba, IdPowodu, PytanieOWynik, WielkoscWyniku, Zalozenia } from './typy.ts';

export interface Dopasowanie {
  /** Jeden powód albo dwa działające razem, a na końcu inny moment nad podporą, jeśli też jest potrzebny. */
  powody: IdPowodu[];
  /** Nazwa każdego z powodów, dokładniejsza niż w `POWODY`, gdy wariant ma własną. */
  nazwy: string[];
  /** Konkrety, po jednym na powód. */
  opisy: string[];
  zalozenia: Zalozenia;
  /** Co wtedy wychodzi, po jednej liczbie na wpisaną, już w cudzej jednostce. Bez znaku. */
  przewidziane: number[];
  /** Od 0 do 1, razem z pozostałymi powodami i „czymś innym” daje jeden. */
  szansa: number;
}

export type Wniosek =
  /** Liczby zgadzają się w granicach zaokrąglenia, nie ma czego tłumaczyć. */
  | 'zgodne'
  /** Jeden powód jest dużo lepszy od reszty i potwierdzają go co najmniej dwie niezależne liczby. */
  | 'jeden'
  /** Jeden prowadzi, ale inne też są możliwe. */
  | 'raczej'
  /** Kilka pasuje podobnie dobrze. */
  | 'kilka'
  /** Żaden nie pasuje albo coś spoza listy jest bardziej prawdopodobne. */
  | 'zaden';

export interface Rozpoznanie {
  wniosek: Wniosek;
  /** Wynik Strzemienia dla każdej wpisanej liczby, ze znakiem. NaN = Strzemię nie ma tu takiej wielkości. */
  wlasne: number[];
  /** Najlepsze dopasowania, od najbardziej prawdopodobnego. Tylko te, które pasują do wszystkich liczb. */
  dopasowania: Dopasowanie[];
  /** Szansa, że przyczyny nie ma na liście. */
  inne: number;
  /** Numery liczb wpisanych z przeciwnym znakiem niż w Strzemieniu. */
  innyZnak: number[];
  /** Które wielkości podać, żeby rozstrzygnąć. Od najbardziej pomocnej. */
  zapytaj: Podpowiedz[];
}

export interface Podpowiedz extends PytanieOWynik {
  /** Ile wyszłoby przy każdym z pierwszych dopasowań. */
  przyPowodach: number[];
}

/** O tyle różnią się dwa poprawne programy przy tych samych założeniach: siatka punktów, zaokrąglone wytrzymałości, inny zapis pełzania. */
const ROZRZUT: Record<WielkoscWyniku, number> = { M: 0.0012, V: 0.0012, R: 0.0012, As: 0.0025, MRd: 0.0025, ugiecie: 0.008, rysa: 0.01 };
/** Szanse przed obejrzeniem liczb. Reszta przypada na „coś innego”. */
const PRZED = { zgodne: 0.12, zaokraglenie: 0.04, jeden: 0.45, dwa: 0.12, inne: 0.27 };
/** Przewidywanie musi leżeć tak blisko każdej liczby, w odchyleniach. */
const ZGODNOSC = 3;
const PEWNY = 0.93;
/** Dwa powody naraz tłumaczą prawie wszystko, więc trzeba od nich więcej. */
const PEWNE_DWA = 0.985;
const RACZEJ = 0.6;
/** Poniżej tego żadnego powodu nie wolno podsuwać jako odpowiedzi. */
const SLABY = 0.15;

const SILY: readonly WielkoscWyniku[] = ['M', 'V', 'R'];
const PRZEKROJ: readonly WielkoscWyniku[] = ['As', 'MRd'];

interface Probka {
  p: number[];
  zalozenia: Zalozenia;
  nazwy: string[];
  opisy: string[];
}

interface Hipoteza {
  powody: IdPowodu[];
  przed: number;
  /** Jedna próbka to konkret, a więcej to powód z nieznanym parametrem. */
  probki: Probka[];
  /** Opis, gdy parametr leży między próbkami. */
  parametr?: { t: number[]; opis: (t: number) => string; ktory: number };
}

export function rozpoznaj(rachunek: Rachunek, wszystkie: readonly CudzaLiczba[]): Rozpoznanie {
  const wlasne = wszystkie.map((l) => rachunek.licz(l, {}));
  const znane = wszystkie.flatMap((l, i) => (Number.isFinite(wlasne[i]!) && wlasne[i] !== 0 && Number.isFinite(l.wartosc) && l.wartosc !== 0 ? [i] : []));
  const liczby = znane.map((i) => wszystkie[i]!);
  const innyZnak = znane.filter((i) => wszystkie[i]!.wartosc * wlasne[i]! < 0);
  const puste: Rozpoznanie = { wniosek: 'zaden', wlasne, dopasowania: [], inne: 1, innyZnak, zapytaj: [] };
  if (liczby.length === 0) return puste;

  const u = liczby.map((l) => Math.abs(l.wartosc));
  const p0 = znane.map((i) => Math.abs(wlasne[i]!));
  const sigma = liczby.map((l, i) => Math.hypot(l.dokladnosc / Math.sqrt(3), ROZRZUT[l.wielkosc] * u[i]!));
  /** Gęstość na skali logarytmicznej, żeby liczby w różnych jednostkach ważyły tyle samo. */
  const gestosc = (p: readonly number[], s: readonly number[] = sigma): number => {
    let w = 1;
    for (let i = 0; i < u.length; i++) {
      const z = (u[i]! - p[i]!) / s[i]!;
      if (!Number.isFinite(z)) return 0;
      w *= (Math.exp(-0.5 * z * z) * u[i]!) / (s[i]! * 2.5066);
    }
    return w;
  };
  const pasuje = (p: readonly number[], s: readonly number[] = sigma) => u.every((v, i) => Math.abs(v - p[i]!) <= ZGODNOSC * s[i]!);

  const pamiec = new Map<string, number>();
  const jedna = (i: number, z: Zalozenia): number => {
    const k = `${i}${JSON.stringify(z)}`;
    let w = pamiec.get(k);
    if (w === undefined) pamiec.set(k, (w = Math.abs(rachunek.licz(liczby[i]!, z))));
    return w;
  };
  const przewidz = (z: Zalozenia): number[] => liczby.map((_, i) => jedna(i, z));
  const zrodla = zrodlaRoznicy(rachunek, liczby);
  const sily = liczby.flatMap((l, i) => (SILY.includes(l.wielkosc) ? [i] : []));
  /** Siły liczy się tysiąc razy szybciej niż zbrojenie i ugięcie. Gdy już one się nie zgadzają, reszta jest niepotrzebna i zostaje nieskończona. */
  const przewidzOszczednie = (z: Zalozenia, m?: readonly number[]): number[] => {
    const chybione = sily.some((i) => Math.abs(u[i]! - jedna(i, z) * (m?.[i] ?? 1)) > 8 * sigma[i]!);
    return liczby.map((_, i) => (chybione && !sily.includes(i) ? Infinity : jedna(i, z) * (m?.[i] ?? 1)));
  };
  const razy = (p: number[], m: readonly number[] | undefined) => (m ? p.map((v, i) => v * m[i]!) : p);
  const rozne = (a: readonly number[], b: readonly number[]) => a.some((v, i) => !(Math.abs(v - b[i]!) <= 2e-4 * Math.abs(b[i]!)));

  // --- hipotezy

  const { warianty, rodziny } = zrodla;
  /** Sposób liczenia momentu nad podporą, który zmienia którąś z wpisanych liczb. null = ten sam co w belce. */
  const sposoby = zrodla.nadPodpora.filter((s) => rozne(przewidz(s.zalozenia), p0));
  const wagaSposobu = (s: Wariant | null) => s?.waga ?? 1 - sposoby.reduce((suma, q) => suma + q.waga, 0);

  /** Wszystkie powody i ich pary przy jednym sposobie. Szanse sumują się do `PRZED` razy waga sposobu. */
  const hipotezy = (sposob: Wariant | null): Hipoteza[] => {
    const wspolne = sposob?.zalozenia ?? {};
    const bez = przewidz(wspolne);
    const zSposobem = ({ powody, przed, probki, parametr }: Hipoteza): Hipoteza => (!sposob ? { powody, przed, probki, ...(parametr && { parametr }) } : {
      powody: [...powody, sposob.powod], przed, ...(parametr && { parametr }),
      probki: probki.map((q) => ({ ...q, nazwy: [...q.nazwy, nazwaWariantu(sposob)], opisy: [...q.opisy, sposob.opis] })),
    });
    const zWariantow = (lista: readonly Wariant[], p: number[], zalozenia: Zalozenia): Hipoteza => ({
      powody: lista.map((w) => w.powod), przed: lista.reduce((s, w) => s * WAGI[w.powod] * w.waga, 1), probki: [{ p, zalozenia, nazwy: lista.map(nazwaWariantu), opisy: lista.map((w) => w.opis) }],
    });
    /** Próbki, między którymi siły w ogóle mijają wpisane, mają pełny wynik. Pozostałe nie mogą pasować, więc nie warto ich liczyć. */
    const rodzina = (r: Rodzina, a?: Wariant): Hipoteza => {
      const zal = r.probki.map((q) => ({ ...wspolne, ...q.zalozenia, ...a?.zalozenia }));
      const razyA = (i: number) => a?.mnozniki?.[i] ?? 1;
      const potrzebne = new Set<number>();
      for (let k = 1; k < zal.length; k++) {
        const mija = sily.every((i) => {
          const [v, w] = [jedna(i, zal[k - 1]!) * razyA(i), jedna(i, zal[k]!) * razyA(i)];
          return u[i]! > Math.min(v, w) - 8 * sigma[i]! && u[i]! < Math.max(v, w) + 8 * sigma[i]!;
        });
        if (mija) for (let m = Math.max(0, k - 3); m <= Math.min(zal.length - 1, k + 2); m++) potrzebne.add(m);
      }
      return zRodziny(r, zal.map((z, k) => liczby.map((_, i) => (sily.includes(i) || potrzebne.has(k) ? jedna(i, z) * razyA(i) : NaN))), zal, a);
    };

    const zywe = warianty.map((w) => ({ w, p: razy(przewidz({ ...wspolne, ...w.zalozenia }), w.mnozniki) })).filter(({ p }) => rozne(p, bez));
    const pojedyncze = [
      ...zywe.map(({ w, p }) => zWariantow([w], p, { ...wspolne, ...w.zalozenia })), ...rodziny.map((q) => rodzina(q)).filter((h) => h.probki.some(({ p }) => rozne(p, bez))),
    ];
    const pary: Hipoteza[] = [];
    zywe.forEach(({ w: a, p: pa }, i) => {
      for (const { w: b, p: pb } of zywe.slice(i + 1)) {
        if (a.powod === b.powod || (a.mnozniki && b.mnozniki)) continue;
        if (drogie && a.powod !== 'sprezyste' && b.powod !== 'sprezyste' && !a.mnozniki && !b.mnozniki) continue;
        const zalozenia = { ...wspolne, ...a.zalozenia, ...b.zalozenia };
        const p = przewidzOszczednie(zalozenia, a.mnozniki ?? b.mnozniki);
        // Drugi powód, który niczego nie zmienia, jest tylko ozdobą pierwszego.
        if (rozne(p, pa) && rozne(p, pb)) pary.push(zWariantow([a, b], p, zalozenia));
      }
      // Powód z dowolnym parametrem i jeszcze jeden trafią w każdą pojedynczą liczbę, więc taka zgodność nic nie znaczy.
      if (liczby.length > 1 && !drogie) for (const q of rodziny) if (q.powod !== a.powod) pary.push(rodzina(q, a));
    });
    const waga = wagaSposobu(sposob);
    return [
      // Sam inny sposób, bez żadnej pomyłki: tak wygląda porównanie z dobrze policzonym Robotem.
      ...(sposob ? [{ powody: [], przed: waga * PRZED.zgodne, probki: [{ p: bez, zalozenia: wspolne, nazwy: [], opisy: [] }] }] : []),
      ...znormuj(pojedyncze, waga * PRZED.jeden), ...znormuj(pary, waga * PRZED.dwa),
    ].map(zSposobem);
  };
  /** Zarysowana belka liczy się kilkadziesiąt milisekund, więc przy ugięciu i rysie parą może być tylko ugięcie bez rys. */
  const drogie = liczby.some((l) => l.wielkosc === 'ugiecie' || l.wielkosc === 'rysa');

  // --- ocena

  const trzyCyfry = u.map((v, i) => Math.hypot(sigma[i]!, (10 ** (Math.floor(Math.log10(v)) - 2) * 0.5) / Math.sqrt(3)));
  const wlasny = wagaSposobu(null);
  const zgodne = wlasny * PRZED.zgodne * gestosc(p0);
  const zaokraglone = wlasny * PRZED.zaokraglenie * gestosc(p0, trzyCyfry);
  const inne = PRZED.inne * [null, ...sposoby].reduce((s, q) => s + wagaSposobu(q) * cosInnego(rachunek, liczby, u, przewidz(q?.zalozenia ?? {}), sigma, q?.zalozenia ?? {}), 0);
  const oceny = [null, ...sposoby].flatMap(hipotezy).map((h) => ({ h, ...ocen(h, u, sigma, gestosc) }));
  const suma = zgodne + zaokraglone + inne + oceny.reduce((s, o) => s + o.h.przed * o.wiarygodnosc, 0);

  const zebrane = new Map<string, Dopasowanie>();
  for (const { h, wiarygodnosc, najlepsza } of oceny.sort((a, b) => b.h.przed * b.wiarygodnosc - a.h.przed * a.wiarygodnosc)) {
    const szansa = (h.przed * wiarygodnosc) / suma;
    if (!(szansa > 1e-6) || !pasuje(najlepsza.p)) continue;
    const d: Dopasowanie = { powody: h.powody, nazwy: najlepsza.nazwy, opisy: najlepsza.opisy, zalozenia: najlepsza.zalozenia, przewidziane: najlepsza.p, szansa };
    if (d.powody.length > 1 && d.zalozenia.nadPodpora) {
      const bezSposobu = { ...d.zalozenia };
      delete bezSposobu.nadPodpora;
      // Obok podpory każdy sposób daje ten sam moment. Sposób, który niczego nie zmienia, nie jest powodem.
      if (!rozne(przewidz(d.zalozenia), przewidz(bezSposobu))) Object.assign(d, { powody: d.powody.slice(0, -1), nazwy: d.nazwy.slice(0, -1), opisy: d.opisy.slice(0, -1), zalozenia: bezSposobu });
    }
    // Moment w osi i moment w licu to dwa różne wyniki, choć jeden powód, więc nie wolno ich dodać do siebie.
    const k = d.nazwy.toSorted().join('+');
    const juz = zebrane.get(k);
    if (juz) juz.szansa += szansa;
    else zebrane.set(k, d);
  }
  if (zaokraglone > zgodne && pasuje(p0, trzyCyfry)) {
    zebrane.set('zaokraglenie', { powody: ['zaokraglenie'], nazwy: [POWODY.zaokraglenie.nazwa], opisy: ['trzy cyfry znaczące'], zalozenia: {}, przewidziane: p0, szansa: (zaokraglone + zgodne) / suma });
  }
  const dopasowania = [...zebrane.values()].sort((a, b) => b.szansa - a.szansa);
  // Ta sama liczba z drugim znakiem to jedyna różnica, więc powód jest pewny.
  if (innyZnak.length > 0 && pasuje(p0)) dopasowania.unshift({ powody: ['znak'], nazwy: [POWODY.znak.nazwa], opisy: ['przeciwny znak'], zalozenia: {}, przewidziane: p0, szansa: (zgodne + zaokraglone) / suma });
  const [pierwsze] = dopasowania;
  const wniosek: Wniosek = innyZnak.length === 0 && pasuje(p0) && (zgodne + zaokraglone) / suma > 0.5 ? 'zgodne'
    : !pierwsze || pierwsze.szansa < SLABY ? 'zaden'
    : pierwsze.szansa >= (pierwsze.powody.length > 1 ? PEWNE_DWA : PEWNY) && potwierdzony(pierwsze, liczby, p0, sigma) ? 'jeden'
    : pierwsze.szansa >= RACZEJ ? 'raczej' : 'kilka';
  return { wniosek, wlasne, inne: inne / suma, innyZnak, dopasowania: wniosek === 'zgodne' ? [] : dopasowania.slice(0, 8), zapytaj: wniosek === 'jeden' || wniosek === 'zgodne' ? [] : coZapytac(rachunek, liczby, dopasowania.slice(0, 6)) };
}

const Z_WPISU: ReadonlySet<IdPowodu> = new Set(['jednostka', 'dziesiec', 'znak', 'zaokraglenie']);
const Z_PRZEKROJU: ReadonlySet<IdPowodu> = new Set(['otulina', 'gammaC', 'beton', 'fyd', 'prostokat', 'sciskane', 'metoda']);

/**
 * Czy o powodzie świadczy więcej niż jedna liczba. Siły większe wszystkie tyle samo razy to jeden dowód, a nie kilka, bo tak samo wygląda
 * źle wpisane obciążenie. Zbrojenie, które wynika z podanego obok momentu, też niczego nie dodaje.
 */
function potwierdzony({ powody, przewidziane: p }: Dopasowanie, liczby: readonly CudzaLiczba[], p0: readonly number[], sigma: readonly number[]): boolean {
  if (powody.every((q) => Z_WPISU.has(q))) return true;
  // Miejsce odczytu dobiera się do każdej liczby, a krótsze przęsło zmienia momenty prawie tak samo.
  if (powody.includes('obok')) return false;
  const zmiana = p.map((v, i) => v / p0[i]!);
  const luz = (i: number) => (ZGODNOSC * sigma[i]!) / p[i]!;
  const sily = liczby.flatMap((l, i) => (SILY.includes(l.wielkosc) ? [i] : []));
  const osobne = sily.filter((i, k) => sily.slice(0, k).every((j) => Math.abs(zmiana[i]! - zmiana[j]!) > luz(i) + luz(j)));
  const przekroj = liczby.flatMap((l, i) => (PRZEKROJ.includes(l.wielkosc) ? [i] : []));
  const wPrzekroju = powody.filter((q) => Z_PRZEKROJU.has(q)).length;
  const zObciazen = powody.length - wPrzekroju - powody.filter((q) => Z_WPISU.has(q)).length;
  // Moment bez zmian mówi, że różnica jest w przekroju, więc jest drugim dowodem na powód z przekroju.
  const silyBezZmian = sily.length > 0 && sily.every((i) => Math.abs(zmiana[i]! - 1) <= luz(i)) ? 1 : 0;
  return ((zObciazen === 0 || osobne.length >= Math.max(2, zObciazen)) && (wPrzekroju === 0 || przekroj.length + (zObciazen === 0 ? silyBezZmian : 0) >= 1 + wPrzekroju))
    // Ugięcie bez rys jest kilka razy mniejsze, więc tego powodu nie da się pomylić z innym.
    || (powody.length === 1 && powody[0] === 'sprezyste' && zmiana.every((v) => v < 0.7));
}

function zRodziny(r: Rodzina, p: number[][], zalozenia: Zalozenia[], a?: Wariant): Hipoteza {
  return {
    powody: a ? [a.powod, r.powod] : [r.powod], przed: WAGI[r.powod] * r.waga * (a ? WAGI[a.powod] * a.waga : 1),
    probki: r.probki.map(({ t }, k) => ({ p: p[k]!, zalozenia: zalozenia[k]!, nazwy: a ? [nazwaWariantu(a), POWODY[r.powod].nazwa] : [POWODY[r.powod].nazwa], opisy: a ? [a.opis, r.opis(t)] : [r.opis(t)] })),
    parametr: { t: r.probki.map((q) => q.t), opis: r.opis, ktory: a ? 1 : 0 },
  };
}

/** Średnia gęstość po całym zakresie parametru, więc powód, który umie pasować do wszystkiego, nie wygrywa tylko dlatego, że umie. */
function ocen({ probki, parametr }: Hipoteza, u: readonly number[], sigma: readonly number[], gestosc: (p: readonly number[]) => number): { wiarygodnosc: number; najlepsza: Probka } {
  if (probki.length === 1) return { wiarygodnosc: gestosc(probki[0]!.p), najlepsza: probki[0]! };
  let suma = 0;
  let naj = { g: -1, probka: probki[0]! };
  for (let k = 1; k < probki.length; k++) {
    const [a, b] = [probki[k - 1]!, probki[k]!];
    if (![...a.p, ...b.p].every(Number.isFinite)) continue;
    const kroki = Math.min(200, Math.max(1, ...u.map((_, i) => Math.ceil((2 * Math.abs(b.p[i]! - a.p[i]!)) / sigma[i]!))));
    let odcinek = 0;
    for (let j = 0; j < kroki; j++) {
      const f = (j + 0.5) / kroki;
      const p = a.p.map((_, i) => miedzy(probki, k, i, f));
      const g = gestosc(p);
      odcinek += g / kroki;
      if (g > naj.g) {
        const t = parametr!.t[k - 1]! + (parametr!.t[k]! - parametr!.t[k - 1]!) * f;
        const zalozenia = { ...a.zalozenia, ...(a.zalozenia.obok !== undefined && { obok: t }), ...(typeof a.zalozenia.podpory === 'number' && { podpory: 10 ** t }) };
        naj = { g, probka: { p, zalozenia, nazwy: a.nazwy, opisy: a.opisy.map((o, nr) => (nr === parametr!.ktory ? parametr!.opis(t) : o)) } };
      }
    }
    suma += odcinek;
  }
  return { wiarygodnosc: suma / (probki.length - 1), najlepsza: naj.probka };
}

/** Wielomian przez cztery sąsiednie próbki. Prosta między dwiema myliłaby się o więcej, niż wynosi zaokrąglenie wpisanej liczby. */
function miedzy(probki: readonly Probka[], k: number, i: number, f: number): number {
  const od = Math.min(Math.max(k - 2, 0), probki.length - 4);
  const x = k - 1 + f;
  let suma = 0;
  for (let m = od; m < od + 4; m++) {
    let w = probki[m]!.p[i]!;
    if (!Number.isFinite(w)) return probki[k - 1]!.p[i]! + (probki[k]!.p[i]! - probki[k - 1]!.p[i]!) * f;
    for (let n = od; n < od + 4; n++) if (n !== m) w *= (x - n) / (m - n);
    suma += w;
  }
  return suma;
}

/**
 * Przyczyna spoza listy, np. inna rozpiętość albo źle wpisane obciążenie. Taka też potrafi zmienić siły i zbrojenie zgodnie, więc sama zgodność
 * A_s z momentem nie jest dowodem na żaden znany powód. Zwraca gęstość w tych samych jednostkach co `gestosc`.
 */
function cosInnego(rachunek: Rachunek, liczby: readonly CudzaLiczba[], u: readonly number[], p0: readonly number[], sigma: readonly number[], zalozenia: Zalozenia): number {
  /** Nieznana przyczyna zwykle zmienia wynik o kilkanaście procent, a czasem dowolnie. */
  const szeroko = (i: number, wzgledem = p0[i]!) => {
    const r = Math.log(u[i]! / wzgledem);
    return 0.85 * (Math.exp(-Math.abs(r) / 0.15) / 0.3) + 0.15 * (Math.abs(r) < 8 ? 1 / 16 : 0);
  };
  const blisko = (i: number, p: number, dodatkowo = 0) => {
    const s = Math.hypot(sigma[i]!, dodatkowo * p);
    const z = (u[i]! - p) / s;
    return Number.isFinite(z) ? (Math.exp(-0.5 * z * z) * u[i]!) / (s * 2.5066) : 0;
  };
  const indeksy = liczby.map((_, i) => i);
  const sily = indeksy.filter((i) => SILY.includes(liczby[i]!.wielkosc));
  const iloczyn = (lista: readonly number[], f: (i: number) => number) => lista.reduce((s, i) => s * f(i), 1);
  /** A_s z cudzego momentu w tym samym miejscu, jeśli ktoś go podał, a jeśli nie, ze swojego powiększonego `k` razy. */
  const zMomentu = (i: number, k: number): number => {
    const l = liczby[i]!;
    const obok = liczby.findIndex((q) => q.wielkosc === 'M' && q.miejsce.rodzaj === l.miejsce.rodzaj && q.miejsce.nr === l.miejsce.nr);
    return rachunek.zbrojenie(obok >= 0 ? u[obok]! : k * Math.abs(rachunek.licz({ ...l, wielkosc: 'M' }, zalozenia)), l, zalozenia);
  };
  const reszta = (i: number, k: number): number => {
    const { wielkosc } = liczby[i]!;
    return wielkosc === 'As' ? blisko(i, zMomentu(i, k), 0.002) : wielkosc === 'MRd' ? blisko(i, p0[i]!) : szeroko(i);
  };
  const wolne = iloczyn(indeksy, (i) => szeroko(i));
  // Wszystkie siły większe tyle samo razy: zmienione obciążenie.
  const wzor = sily[0] ?? indeksy.find((i) => liczby[i]!.wielkosc === 'As');
  let wspolny = wolne;
  if (sily.length > 0) {
    const k = u[wzor!]! / p0[wzor!]!;
    wspolny = szeroko(wzor!) * iloczyn(sily.slice(1), (i) => blisko(i, k * p0[i]!, 0.002)) * iloczyn(indeksy.filter((i) => !sily.includes(i)), (i) => reszta(i, k));
  }
  const osobno = iloczyn(sily, (i) => szeroko(i)) * iloczyn(indeksy.filter((i) => !sily.includes(i)), (i) => reszta(i, 1));
  // Siły takie same, a inny przekrój.
  const przekroj = iloczyn(sily, (i) => blisko(i, p0[i]!)) * iloczyn(indeksy.filter((i) => !sily.includes(i)), (i) => szeroko(i));
  const maPrzekroj = liczby.some((l) => PRZEKROJ.includes(l.wielkosc));
  return 0.35 * wspolny + 0.25 * osobno + (maPrzekroj ? 0.25 : 0) * przekroj + (maPrzekroj ? 0.15 : 0.4) * wolne;
}

/** Wielkości, przy których najlepsze dopasowania najbardziej się rozchodzą. */
function coZapytac(rachunek: Rachunek, liczby: readonly CudzaLiczba[], dopasowania: readonly Dopasowanie[]): Podpowiedz[] {
  const zadane = new Set(liczby.map((l) => `${l.wielkosc}/${l.miejsce.rodzaj}/${l.miejsce.nr}`));
  const wielkosci: readonly WielkoscWyniku[] = ['M', 'R', 'As', 'V', 'MRd'];
  const miejsca = [
    ...rachunek.podzial.przesla.map((_, nr) => ({ rodzaj: 'przeslo' as const, nr })), ...rachunek.podpory.map((_, nr) => ({ rodzaj: 'podpora' as const, nr })),
  ];
  const kandydaci = wielkosci.flatMap((wielkosc) => miejsca.map((miejsce) => ({ wielkosc, miejsce })))
    .filter((q) => !zadane.has(`${q.wielkosc}/${q.miejsce.rodzaj}/${q.miejsce.nr}`) && Number.isFinite(rachunek.licz(q, {})));
  if (dopasowania.length < 2) {
    // Nie ma czego rozróżniać, więc pytamy o to, co oddziela siły od przekroju, a obciążenie od schematu.
    const kolejnosc: WielkoscWyniku[] = liczby.some((l) => SILY.includes(l.wielkosc)) ? ['R', 'M', 'V'] : ['M', 'R', 'MRd'];
    return kolejnosc.flatMap((w) => kandydaci.filter((q) => q.wielkosc === w).slice(0, 1)).slice(0, dopasowania.length === 1 ? 1 : 2)
      .map((q) => ({ ...q, przyPowodach: dopasowania.map((t) => Math.abs(rachunek.licz(q, t.zalozenia))) }));
  }
  return kandydaci.map((q) => {
    const p = dopasowania.map((t) => Math.abs(rachunek.licz(q, t.zalozenia)));
    let zysk = 0;
    p.forEach((a, i) => p.slice(i + 1).forEach((b, j) => {
      const s = 2 * ROZRZUT[q.wielkosc] * Math.max(a, b) + 0.002 * a;
      if (Number.isFinite(a) && Number.isFinite(b)) zysk += dopasowania[i]!.szansa * dopasowania[i + 1 + j]!.szansa * (1 - Math.exp(-(((a - b) / s) ** 2) / 8));
    }));
    return { ...q, przyPowodach: p, zysk };
  }).sort((a, b) => b.zysk - a.zysk).filter((q) => q.zysk > 1e-3).slice(0, 2).map(({ wielkosc, miejsce, przyPowodach }) => ({ wielkosc, miejsce, przyPowodach }));
}

const znormuj = (lista: Hipoteza[], razem: number): Hipoteza[] => {
  const suma = lista.reduce((s, h) => s + h.przed, 0);
  return lista.map((h) => ({ ...h, przed: suma > 0 ? (razem * h.przed) / suma : 0 }));
};
