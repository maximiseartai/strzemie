/**
 * Druga opinia obok silnika: te same wielkości ze wzorów zamkniętych, w ułamku milisekundy.
 * Różnica większa niż w teście (`eksperyment/wersja-2`) znaczy błąd w jednym z dwóch programów. Oba czytają normę tak samo,
 * więc zgodność nie dowodzi, że dobrze ją rozumieją.
 */
import { analizuj, betonKlasy, nowyProjekt, stalGatunku, type Projekt, type WynikAnalizy } from '@strzemie/silnik';
import { pozaZakresemSzybkiego, policzSzybko, type Belka, type PowodSzybkiego, type Wynik } from '@strzemie/uproszczony';

type Policzona = Extract<WynikAnalizy, { ok: true }>;

/**
 * Projekt jako belka szybkiego algorytmu. null = algorytm takiej nie zna: inny kształt, przęsła, zmienne zbrojenie albo parametry normy.
 * @param Mqp moment prawie stały w środku, kNm
 */
export function projektNaBelke(p: Projekt, Mqp: number): Belka | null {
  const { przekroj: q, zbrojenie: { otulina, prety: wszystkiePrety, strzemiona, polki }, belka: { dlugosc, podpory, przeguby = [] }, materialy, srodowisko, parametry } = p;
  const wzor = nowyProjekt();
  // Liczy się zbrojenie w środku przęsła. Czy jest takie samo na całej belce, sprawdza `drugaOpinia`.
  const wSrodku = <T extends { odX: number; doX: number }>(grupy: readonly T[]): T[] => grupy.filter((g) => g.odX < dlugosc / 2 && g.doX > dlugosc / 2);
  const prety = wSrodku(wszystkiePrety);
  const [dol, dol2, ...wiecejDolnych] = prety.filter((g) => g.polozenie === 'dol').sort((a, b) => a.warstwa - b.warstwa);
  const gora = prety.filter((g) => g.polozenie === 'gora');
  const [s] = wSrodku(strzemiona);
  const swobodna = podpory.length === 2 && podpory.every((r, i) => Math.abs(r.x - i * dlugosc) < 1e-9 && r.wiezy.pion === 'zablokowany' && r.wiezy.obrot === 'wolny');
  if (!dol || wiecejDolnych.length > 0 || gora.length !== 1 || !s || polki || !swobodna || przeguby.length > 0) return null;
  if (prety.length !== 2 + Number(dol2 !== undefined) || dol.warstwa !== 1 || gora[0]!.warstwa !== 1 || (dol2 && (dol2.warstwa !== 2 || dol2.srednica !== dol.srednica))) return null;
  if (q.ksztalt !== 'prostokat' && !(q.ksztalt === 'teowy' && q.polka === 'gora')) return null;
  const { gammaC, gammaS, alfaCC, alfaCT, cotThetaMin, cotThetaMax, cotTheta } = wzor.parametry;
  const teSame = Object.entries({ gammaC, gammaS, alfaCC, alfaCT, cotThetaMin, cotThetaMax, cotTheta }).every(([k, v]) => parametry[k as keyof typeof parametry] === v);
  const { cement = 'N', rodzajKruszywa = 'kwarcyt', betonZBadan } = materialy;
  if (!teSame || cement !== 'N' || rodzajKruszywa !== 'kwarcyt' || betonZBadan || materialy.kruszywo !== wzor.materialy.kruszywo) return null;
  if ([materialy.stalPodluzna, materialy.stalStrzemion].some((g) => stalGatunku(g).fyk !== 500)) return null;
  if (srodowisko.wilgotnosc !== 50 || srodowisko.wiekObciazenia !== 28 || !(Mqp > 0)) return null;
  const [b, bf, hf] = q.ksztalt === 'prostokat' ? [q.b, q.b, 0] : [q.bw, q.bf, q.hf];
  return {
    b, h: q.h, bf, hf, fck: betonKlasy(materialy.beton).fck, c: otulina, nDol: dol.liczba, fiDol: dol.srednica, nDol2: dol2?.liczba ?? 0,
    nGora: gora[0]!.liczba, fiGora: gora[0]!.srednica, fiStrz: s.srednica, ramiona: s.ramiona, rozstaw: s.rozstaw, L: dlugosc * 1000, Mqp, schemat: 'swobodna',
  };
}

export interface DrugaOpinia {
  wyniki: Wynik;
  silnik: Wynik;
  /** Szybki algorytm przez silnik, minus 1. null = tej wielkości nie da się porównać przy takich obciążeniach. */
  roznica: Record<keyof Wynik, number | null>;
  /** Czym belka wychodzi poza zakres, w którym błąd jest zmierzony. */
  pozaZakresem: PowodSzybkiego[];
}

/** null = szybki algorytm nie zna takiej belki. */
export function drugaOpinia(projekt: Projekt, wynik: WynikAnalizy = analizuj(projekt)): DrugaOpinia | null {
  if (!wynik.ok) return null;
  const { model, analiza }: Policzona = wynik;
  const i = model.x.findIndex((x) => x >= projekt.belka.dlugosc / 2 - 1e-6);
  const M = analiza.stany.quasiStala.sily.M[i]!;
  const belka = projektNaBelke(projekt, M);
  // Siły z boku i sytuacja wyjątkowa zmieniają w silniku także nośności.
  if (!belka || model.przestrzen || analiza.sytuacjaSgn) return null;
  // Rysę i ugięcie algorytm zna tylko dla prętów na całej długości i obciążenia równomiernego, które całe działa stale.
  const { obciazenia, zbrojenie: { prety } } = projekt;
  const stale = prety.every((g) => g.odX <= 0 && g.doX >= projekt.belka.dlugosc) && obciazenia.every((o) => o.dzialanie === 'G' && o.rodzaj === 'liniowe' && o.q1 === o.q2 && o.x1 <= 0 && o.x2 >= projekt.belka.dlugosc);
  const wartosc = (id: string): number => analiza.sprawdzenia.find((s) => s.id === id)?.wartosc ?? NaN;
  const wyniki = policzSzybko(belka);
  const silnik: Wynik = {
    MRd: analiza.nosnosci.MRdDol[i]!, VRd: analiza.nosnosci.VRd[i]!, TRd: analiza.nosnosci.TRd[i]!, wk: wartosc('sgu-rysa'), f: wartosc('sgu-ugiecie-1'),
  };
  const roznica = (pole: keyof Wynik): number | null => {
    const [a, b] = [wyniki[pole], silnik[pole]];
    return a === null || b === null || !Number.isFinite(b) ? null : a === b ? 0 : a / b - 1;
  };
  const skrecana = obciazenia.some((o) => o.rodzaj === 'skrecajacy' || o.rodzaj === 'skrecajace_liniowe' || ('mimosrod' in o && o.mimosrod !== 0));
  return {
    wyniki, silnik, pozaZakresem: pozaZakresemSzybkiego(belka),
    // Przy skręcaniu silnik dobiera jeden kąt krzyżulców do wszystkich sił naraz, a algorytm osobny do każdej.
    roznica: { MRd: roznica('MRd'), VRd: skrecana ? null : roznica('VRd'), TRd: skrecana ? null : roznica('TRd'), wk: stale ? roznica('wk') : null, f: stale ? roznica('f') : null },
  };
}
