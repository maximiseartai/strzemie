/**
 * Drugi rząd całego układu: równowaga na odkształconej konstrukcji. Siły ściskające działają na przesuniętych węzłach i wygiętych prętach,
 * więc dokładają momentów, a te znów wyginają pręty.
 *
 * Rachunek idzie krokami, jak na zajęciach: siły podłużne z poprzedniego kroku wchodzą do sztywności, z niej wychodzą nowe przesunięcia i nowe
 * siły, aż przestaną się zmieniać. W każdym kroku pręt jest dokładny (`statyka/pret-sciskany.ts`). Przechyły są małe, a materiał sprężysty.
 */
import type { Uwaga } from '@strzemie/silnik';
import { kawalkiNaciagnietego, najwyzejJakStruna } from './statyka/pret-naciagniety.ts';
import { macierzZSila, przejdzZSila, type SilaPodluzna } from './statyka/pret-sciskany.ts';
import { podzielWPrzedzialach, silyPodluzne, sklejStan, skrajneN, sredniaN, zagesc, zlozObciazenia } from './statyka/podzial.ts';
import { przygotuj, przygotujUklad, rozwiazUklad, type Rozwiazanie, type Stan } from './statyka/rozwiaz.ts';
import { zbudujSiatke } from './statyka/siatka.ts';
import { wyboczenie } from './statyka/wyboczenie.ts';
import { ruchWezla, skrajne, type Policzony } from './wyniki.ts';
import { pl } from '@strzemie/silnik/zapis';

export interface KrokDrugiegoRzedu {
  /** 0 = pierwszy rząd. */
  nr: number;
  /** Średnia siła podłużna w każdym pręcie po tym kroku, kN, dodatnia = rozciąganie. */
  N: Float64Array;
  /** Największe przesunięcie węzła, mm, i węzeł. */
  przesuniecie: number;
  wezel: number;
  /** Największy moment na każdym pręcie, w pionie i w bok razem, kNm, bez znaku. */
  M: Float64Array;
  /** O ile zmieniły się siły podłużne względem poprzedniego kroku, część największej. */
  zmiana: number;
}

export type DrugiRzad = {
  ok: true;
  /** Czyta się go tak jak zwykły wynik: `wykresPreta(wynik, stan, nr)`, `osOdksztalcona(wynik, stan, nr)`. Ma jeden stan, ten z mnożnikami. */
  wynik: Policzony;
  stan: Stan;
  /** Ten sam układ i te same obciążenia w pierwszym rzędzie, na tych samych przedziałach, więc wykresy da się porównać punkt po punkcie. */
  pierwszy: Stan;
  kroki: KrokDrugiegoRzedu[];
  /** Mnożnik krytyczny. null = nic nie jest ściskane. */
  krytyczny: number | null;
} | {
  ok: false;
  krytyczny: number | null;
  kroki: KrokDrugiegoRzedu[];
  uwagi: Uwaga[];
};

const NAJWIECEJ_KROKOW = 30;
const ZBIEZNOSC = 1e-9;
/** Zapas na to, że w drugim rzędzie siły podłużne trochę urosną. */
const ZAPAS = 1.3;

/** @param mnozniki po jednym na przypadek. Brak = obciążenia tak, jak je położono */
export function drugiRzad(wynik: Policzony, mnozniki: readonly number[] = wynik.stany.map(() => 1)): DrugiRzad {
  const { model } = wynik;
  const { mnoznik: krytyczny, uwagi: bezKrytycznego } = wyboczenie(wynik, mnozniki, { elementy: [], postac: false });
  const siatka = zbudujSiatke(model);
  const zwykly = przygotuj(model, siatka);
  const razem = zlozObciazenia(wynik.obciazenia, mnozniki);
  const wstepny = rozwiazUklad(zwykly, razem);
  const zakresyN = silyPodluzne(razem.granice, wstepny.przedzialy, wstepny.stany[0]!.W).map((s, nr) => skrajneN(razem.granice[nr]!, s));
  const rozciaganie = zakresyN.map(({ max }) => ZAPAS * max);
  const cienki = { ...model, prety: model.prety.map((p) => najwyzejJakStruna(p, rozciaganie[p.nr]!)) };
  const obciazenia = zagesc(razem, cienki.prety, zakresyN.map(({ min, max }) => ZAPAS * Math.max(Math.abs(min), Math.abs(max))));
  const wKawalkach = podzielWPrzedzialach(cienki, obciazenia, (p) => kawalkiNaciagnietego(p, rozciaganie[p.nr]!));
  const siatkaKawalkow = wKawalkach.model === cienki ? siatka : zbudujSiatke(wKawalkach.model);
  const jalowe = wKawalkach.model === cienki ? zwykly.jalowe : przygotuj(wKawalkach.model, siatkaKawalkow).jalowe;
  const pierwszy = rozwiazUklad(zwykly, obciazenia);
  const jako = ({ stany, przedzialy, niedokladnosc }: Rozwiazanie): Policzony => ({ ...wynik, stany, przedzialy, obciazenia, niedokladnosc });
  const silyZ = ({ stany, przedzialy }: Rozwiazanie) => silyPodluzne(obciazenia.granice, przedzialy, stany[0]!.W);

  const kroki: KrokDrugiegoRzedu[] = [];
  const zapisz = (r: Rozwiazanie, sily: readonly SilaPodluzna[], zmiana: number) => {
    const w = jako(r);
    const stan = r.stany[0]!;
    let [przesuniecie, wezel] = [0, 0];
    model.wezly.forEach((_, i) => {
      const ile = Math.hypot(...ruchWezla(stan, i).przesuniecie);
      if (ile > przesuniecie * (1 + 1e-9)) [przesuniecie, wezel] = [ile, i];
    });
    const M = Float64Array.from(model.prety, (p) => Math.max(...(['M', 'Mbok'] as const).map((q) => { const { min, max } = skrajne(w, stan, p.nr, q); return Math.max(Math.abs(min.wartosc), Math.abs(max.wartosc)); })));
    kroki.push({ nr: kroki.length, N: Float64Array.from(sily, (s, nr) => sredniaN(obciazenia.granice[nr]!, s)), przesuniecie, wezel, M, zmiana });
  };
  let sily = silyZ(pierwszy);
  zapisz(pierwszy, sily, 1);
  const nieStoi = (tresc: string): DrugiRzad => ({ ok: false, krytyczny, kroki, uwagi: [{ poziom: 'blad', pole: 'wezly', tresc }] });

  if (bezKrytycznego.length > 0) return { ok: false, krytyczny, kroki, uwagi: bezKrytycznego };
  if (krytyczny !== null && krytyczny <= 1) {
    return nieStoi(`Układ wyboczy się już przy ${pl(100 * krytyczny)}% tych obciążeń, więc drugiego rzędu nie da się policzyć. Pogrub najbardziej ściskane pręty albo dodaj stężenie.`);
  }
  for (;;) {
    const zSila = sily;
    const wKawalku = wKawalkach.zPreta(zSila);

    const gotowy = przygotujUklad(
      wKawalkach.model, siatkaKawalkow, (nr) => macierzZSila(wKawalkach.model.prety[nr]!, wKawalkach.obciazenia.granice[nr]!, wKawalku[nr]!, 1), (s) => s, (s) => s, 0, jalowe,
    );
    const niestateczny = gotowy.rozklad.zerowe.length > 0 || gotowy.prety.some((p) => p.kondensacja.usuniete.some((u) => u.przekatna < 0));
    if (niestateczny) return nieStoi('W drugim rzędzie siły ściskające urosły tak, że układ się wyboczył. Pogrub najbardziej ściskane pręty albo dodaj stężenie.');
    const { stany: [stan], ...reszta } = rozwiazUklad(gotowy, wKawalkach.obciazenia, (p, g, o, s, W, gdzie) => przejdzZSila(p, g, wKawalku[p.nr]!, 1, o, s, W, gdzie));
    const r: Rozwiazanie = { ...reszta, przedzialy: pierwszy.przedzialy, stany: [sklejStan(model, wKawalkach.pierwsze, stan!)] };
    sily = silyZ(r);
    let [zmiana, skala] = [0, 1e-9];
    sily.forEach((s, nr) => s.forEach((v, i) => { if (i % 3 === 0) { zmiana = Math.max(zmiana, Math.abs(v - zSila[nr]![i]!)); skala = Math.max(skala, Math.abs(v)); } }));
    zapisz(r, sily, zmiana / skala);
    if (zmiana / skala < ZBIEZNOSC) return { ok: true, wynik: jako(r), stan: r.stany[0]!, pierwszy: pierwszy.stany[0]!, kroki, krytyczny };
    if (kroki.length > NAJWIECEJ_KROKOW) return nieStoi('Kolejne kroki drugiego rzędu się nie zbiegają, bo obciążenie jest bardzo blisko krytycznego.');
  }
}

/** O ile razy drugi rząd powiększa największy moment na pręcie. */
export const powiekszenieMomentu = ({ kroki }: Pick<Extract<DrugiRzad, { ok: true }>, 'kroki'>, nr: number): number => {
  const [przed, po] = [kroki[0]!.M[nr]!, kroki.at(-1)!.M[nr]!];
  return przed < 1e-9 ? 1 : po / przed;
};
