/**
 * Równanie pracy wirtualnej rozpisane na składniki, które student wypisuje na kartce: mnożenie wykresów, sprężyny, temperatura i osiadania.
 * Tę samą sumę bez rozpisywania liczy `pracaWirtualna` w pakiecie układów. Test porównuje je na losowych układach.
 */
import { bezResztek, skalaSil, osiePodpory, RUCHY, WIELKOSCI, wartosc, przedzialyPreta, type Rachunek, type Ruch } from '@strzemie/uklady';
import { pomnoz, type Ciecie, type Mnozenie, type WielkoscMnozona } from './figury.ts';

/** Podpora albo połączenie sprężyste: siła wirtualna razy rzeczywista przez sztywność. */
export interface Sprezyna {
  /** Węzeł podpory albo pręt z podatnym połączeniem. */
  miejsce: { wezel: string; ruch: Ruch } | { pret: string } | { lacznik: string };
  jednostkowa: number;
  rzeczywista: number;
  sztywnosc: number;
  wklad: number;
}

/** Ogrzany pręt: pole wykresu jednostkowego razy krzywizna od różnicy temperatur albo wydłużenie od ogrzania równomiernego. */
export interface Ogrzanie {
  pret: number;
  wielkosc: 'M' | 'Mbok' | 'N';
  pole: number;
  /** α·Δt/h albo α·t₀. */
  odksztalcenie: number;
  wklad: number;
}

/** Przesunięta podpora: reakcja wirtualna razy to, o ile podpora się ruszyła, m albo rad. Wchodzi z minusem. */
export interface Osiadanie {
  wezel: string;
  ruch: Ruch;
  jednostkowa: number;
  oIle: number;
  wklad: number;
}

export interface Praca {
  mnozenia: Mnozenie[];
  sprezyny: Sprezyna[];
  ogrzania: Ogrzanie[];
  osiadania: Osiadanie[];
  razem: number;
}

export const rozmiarPracy = ({ mnozenia, sprezyny, ogrzania, osiadania }: Praca): number => [...mnozenia.flatMap((q) => q.figury), ...sprezyny, ...ogrzania, ...osiadania].reduce((s, q) => s + Math.abs(q.wklad), 0);

const WSZYSTKIE: readonly WielkoscMnozona[] = ['M', 'Mbok', 'T', 'N', 'V', 'Vbok'];

/** Siła węzła w osiach jego podpory. */
export function wOsiachPodpory(t: Float64Array, w: number, k: number, osie: Float64Array | null): number {
  const p = 6 * w + (k < 3 ? 0 : 3);
  const i = 3 * (k % 3);
  return osie ? osie[i]! * t[p]! + osie[i + 1]! * t[p + 1]! + osie[i + 2]! * t[p + 2]! : t[6 * w + k]!;
}

/** O ile podpory same się ruszyły, m i rad, przy obciążeniach z tymi mnożnikami. */
export function ruchPodpory({ wynik: { model: { uklad } }, mnozniki }: Rachunek, wezel: string, ruch: Ruch): number {
  return uklad.obciazenia.reduce((s, o) => (o.rodzaj === 'osiadanie' && o.wezel === wezel
    ? s + (mnozniki[uklad.przypadki.findIndex((p) => p.id === o.przypadek)]! * (o.ruch[ruch] ?? 0)) / 1000 : s), 0);
}

/**
 * Przemieszczenie, które w stanie rzeczywistym odpowiada sile jednostkowej. Stany mogą mieć różne podpory, byle te same pręty.
 * @param jednostkowy stan od siły równej 1, @param rzeczywisty stan, którego przemieszczenia szukamy
 */
export function rozpiszPrace(jednostkowy: Rachunek, rzeczywisty: Rachunek, ciecia: readonly Ciecie[] = []): Praca {
  const { model } = rzeczywisty.wynik;
  const skala = skalaSil(jednostkowy.wynik, jednostkowy.stan);
  const sprezyny = znajdzSprezyny(jednostkowy, rzeczywisty);
  const ogrzania: Ogrzanie[] = [];
  const osiadania: Osiadanie[] = [];

  const { przypadki } = rzeczywisty.wynik.obciazenia;
  model.prety.forEach(({ L }, pret) => {
    const suma = (pole: 'wydluzenie' | 'krzywizna' | 'krzywiznaBok') => przypadki.reduce((s, p, c) => s + rzeczywisty.mnozniki[c]! * (p.prety[pret]?.[pole] ?? 0), 0);
    for (const [wielkosc, odksztalcenie] of [['M', suma('krzywizna')], ['Mbok', suma('krzywiznaBok')], ['N', suma('wydluzenie')]] as const) {
      if (odksztalcenie === 0) continue;
      const pole = poleWykresu(jednostkowy, pret, wielkosc);
      if (bezResztek(pole, skala * L) !== 0) ogrzania.push({ pret, wielkosc, pole, odksztalcenie, wklad: pole * odksztalcenie });
    }
  });

  // Liczą się podpory układu, w którym działa siła jednostkowa: w miejscu zdjętej więzi nie ma reakcji wirtualnej.
  jednostkowy.wynik.model.uklad.wezly.forEach(({ id, podpora }, w) => {
    if (!podpora) return;
    const osie = osiePodpory(podpora);
    RUCHY.forEach((ruch, k) => {
      if (podpora.wiezy[ruch] === 'wolny' || !jednostkowy.wynik.model.ruchy[k]) return;
      const oIle = ruchPodpory(rzeczywisty, id, ruch);
      const R = wOsiachPodpory(jednostkowy.stan.reakcje, w, k, osie);
      if (oIle !== 0 && bezResztek(R, skala) !== 0) osiadania.push({ wezel: id, ruch, jednostkowa: R, oIle, wklad: -R * oIle });
    });
  });

  // Pręt nierozciągliwy i pręt kratownicy mają w obliczeniach bardzo dużą sztywność zamiast nieskończonej. To, co z tego zostaje, nie jest wykresem.
  const wszystkie = WSZYSTKIE.map((q) => pomnoz(jednostkowy, rzeczywisty, q, ciecia));
  const najwiekszy = [...wszystkie.flatMap((m) => m.figury), ...sprezyny, ...ogrzania, ...osiadania].reduce((s, v) => Math.max(s, Math.abs(v.wklad)), 0);
  const mnozenia = wszystkie.flatMap((m): Mnozenie[] => {
    const figury = m.figury.filter((f) => bezResztek(f.wklad, najwiekszy) !== 0);
    if (figury.length === 0) return [];
    const zostaja = m.odcinki.flatMap((_, i) => (figury.some((f) => f.odcinek === i) ? [i] : []));
    return [{ ...m, odcinki: zostaja.map((i) => m.odcinki[i]!), figury: figury.map((f) => ({ ...f, odcinek: zostaja.indexOf(f.odcinek) })), suma: figury.reduce((s, f) => s + f.wklad, 0) }];
  });
  // Suma liczy się ze wszystkiego, bo przy kilku nadliczbowych równania potrafią powiększyć nawet szóstą cyfrę.
  const razem = [...wszystkie.map((m) => m.suma), ...[...sprezyny, ...ogrzania, ...osiadania].map((v) => v.wklad)].reduce((s, v) => s + v, 0);
  return { mnozenia, sprezyny, ogrzania, osiadania, razem };
}

function poleWykresu(r: Rachunek, nr: number, wielkosc: 'M' | 'Mbok' | 'N'): number {
  return przedzialyPreta(r.wynik, r.stan, nr, wielkosc).reduce((s, { od, do: dokad, a }) => {
    const h = dokad - od;
    return s + a.reduce((c, v, k) => c + (v * h ** (k + 1)) / (k + 1), 0);
  }, 0);
}

function znajdzSprezyny(jednostkowy: Rachunek, rzeczywisty: Rachunek): Sprezyna[] {
  const { model } = jednostkowy.wynik;
  const skala = skalaSil(jednostkowy.wynik, jednostkowy.stan);
  const wynik: Sprezyna[] = [];
  const dodaj = (miejsce: Sprezyna['miejsce'], jednostkowa: number, rzecz: number, sztywnosc: number) => {
    if (bezResztek(jednostkowa, skala) !== 0) wynik.push({ miejsce, jednostkowa, rzeczywista: rzecz, sztywnosc, wklad: (jednostkowa * rzecz) / sztywnosc });
  };
  model.uklad.wezly.forEach(({ id, podpora }, w) => {
    if (!podpora) return;
    const osie = osiePodpory(podpora);
    RUCHY.forEach((ruch, k) => {
      const v = podpora.wiezy[ruch];
      if (typeof v === 'object' && model.ruchy[k]) dodaj({ wezel: id, ruch }, wOsiachPodpory(jednostkowy.stan.reakcje, w, k, osie), wOsiachPodpory(rzeczywisty.stan.reakcje, w, k, osie), v.sztywnosc);
    });
  });
  model.prety.forEach(({ konce, dane }, nr) => konce.forEach((k, i) => {
    if (k > 0 && k < Infinity) dodaj({ pret: dane.id }, jednostkowy.stan.konce[12 * nr + i]!, rzeczywisty.stan.konce[12 * nr + i]!, k);
  }));
  model.laczniki.forEach(({ sztywnosci, b }, l) => sztywnosci.forEach((k, i) => {
    if (k > 0 && k < Infinity) dodaj({ lacznik: model.uklad.laczniki![l]!.id }, wOsiachPodpory(jednostkowy.stan.laczniki, l, i, model.osieWezlow[b]!), wOsiachPodpory(rzeczywisty.stan.laczniki, l, i, model.osieWezlow[b]!), k);
  }));
  return wynik;
}

/** Wartość wykresu w miejscu pręta, z prawej strony skoku, a na końcu pręta z lewej. */
export function wPunkcie(r: Rachunek, nr: number, wielkosc: (typeof WIELKOSCI)[number], x: number): number {
  const przedzialy = przedzialyPreta(r.wynik, r.stan, nr, wielkosc);
  const p = przedzialy.findLast((q) => q.od <= x + 1e-9 && q.do > q.od)!;
  return wartosc(p.a, Math.min(x, p.do) - p.od);
}
