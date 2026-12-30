/**
 * Słup w układzie: siły z ramy, długość wyboczeniowa i przechył złożone w dane, które sprawdza silnik. Normę zna `policzSlup` w silniku,
 * a tutaj jest tylko to, czego nie da się wiedzieć bez reszty konstrukcji.
 */
import {
  DOMYSLNE, dobierzSlup, krokiSlupa, najgorszyUkladStanu, nowyProjekt, OPCJE_SLUPA, policzSlup, stalGatunku, TABELA_ODDZIALYWAN, zbudujModel as zbudujModelBelki, type DaneSlupa, type DoborSlupa,
  type MomentySlupa, type Plaszczyzna, type Przypadek, type PrzekrojSlupa, type SilySlupa, type Uwaga, type WynikSlupa, type ZestawSil,
} from '@strzemie/silnik';
import { element, rozdziel } from './belka.ts';
import { betonMaterialu } from './cechy.ts';
import { dlugoscWyboczeniowa, krokiDlugosci, SZTYWNOSC_RYGLI, type DlugoscWyboczeniowa } from './dlugosc.ts';
import { krokiPrzechylu, przechylRamy, stanyPrzechylu, type Przechyl } from './imperfekcje.ts';
import type { Rozdzial } from './kroki/rownowaga.ts';
import type { PretModelu } from './model.ts';
import { policzUklad } from './policz.ts';
import type { ElementSlup, Uklad } from './schemat.ts';
import { NA_PRZEDZIAL, WIELKOSCI, WSPOLCZYNNIKI, type Wielkosc } from './statyka/pret.ts';
import { wartosc, miejscaZerowe, pochodna, type Policzony } from './wyniki.ts';

export interface SlupUkladu {
  ok: true;
  element: ElementSlup;
  /** Pręty słupa w dokumencie, od początku ciągu. */
  prety: string[];
  dlugosci: Record<Plaszczyzna, DlugoscWyboczeniowa>;
  /** null = imperfekcja siedzi w mimośrodzie słupa. */
  przechyl: Przechyl | null;
  /** Wejście silnika. Gdy zmienia się samo zbrojenie, wystarczy `policzSlup({ ...dane, zbrojenie })`, bez liczenia ramy od nowa. */
  dane: DaneSlupa;
  wynik: WynikSlupa;
  /** Mnożnik każdego przypadku z `rama` w każdym zestawie sił. */
  mnozniki: number[][];
  /** Układ, z którego są siły. Obciążenia zmienne są w nim podzielone na pręty, na których leżą. */
  rama: Policzony;
}

export type WynikSlupaUkladu = SlupUkladu | { ok: false; uwagi: Uwaga[] };

const PLASZCZYZNY = ['pion', 'bok'] as const;
/** Moment, który odstaje od prostej o mniej niż tyle, jest prostą. */
const PROSTA = 0.005;

/** Siły wzdłuż słupa w jednym przypadku: wielomiany przedział po przedziale. */
interface Wykresy {
  /** Długości przedziałów, m. */
  h: number[];
  W: Float64Array;
}

const wielomian = (W: Float64Array, przedzial: number, co: Wielkosc): Float64Array => {
  const i = przedzial * NA_PRZEDZIAL + WIELKOSCI.indexOf(co) * WSPOLCZYNNIKI;
  return W.subarray(i, i + WSPOLCZYNNIKI);
};

function silyZWykresow({ h, W }: Wykresy): SilySlupa {
  const L = h.reduce((s, v) => s + v, 0);
  let N = -Infinity;
  h.forEach((v, j) => { for (const t of [0, v / 2, v]) N = Math.max(N, -wartosc(wielomian(W, j, 'N'), t)); });
  const momenty = (co: 'M' | 'Mbok'): MomentySlupa => {
    const [poczatek, koniec] = [wielomian(W, 0, co)[0]!, wartosc(wielomian(W, h.length - 1, co), h.at(-1)!)];
    let [min, max, odProstej, x] = [Math.min(poczatek, koniec), Math.max(poczatek, koniec), 0, 0];
    h.forEach((v, j) => {
      const a = wielomian(W, j, co);
      for (const t of [0, v / 2, v, ...miejscaZerowe(pochodna(a), v)]) {
        const M = wartosc(a, t);
        [min, max] = [Math.min(min, M), Math.max(max, M)];
        odProstej = Math.max(odProstej, Math.abs(M - poczatek - ((koniec - poczatek) * (x + t)) / L));
      }
      x += v;
    });
    const krzywy = odProstej > PROSTA * Math.max(Math.abs(min), Math.abs(max), 0.01);
    const czysty = (v: number) => (Math.abs(v) < 1e-9 * Math.max(Math.abs(N), 1) ? 0 : v);
    return { poczatek: czysty(poczatek), koniec: czysty(koniec), miedzy: krzywy ? { min, max } : null };
  };
  // Siła poprzeczna jest pochodną momentu, więc największa jest na granicy przedziału albo tam, gdzie zeruje się obciążenie.
  const poprzeczna = (co: 'V' | 'Vbok'): number => {
    let naj = 0;
    h.forEach((v, j) => { const a = wielomian(W, j, co); for (const t of [0, v, ...miejscaZerowe(pochodna(a), v)]) naj = Math.max(naj, Math.abs(wartosc(a, t))); });
    return naj < 1e-9 * Math.max(Math.abs(N), 1) ? 0 : naj;
  };
  return { N, pion: momenty('M'), bok: momenty('Mbok'), V: { pion: poprzeczna('V'), bok: poprzeczna('Vbok') } };
}

interface Zestaw extends ZestawSil {
  mnozniki: number[];
}

export function policzSlupUkladu(uklad: Uklad, idElementu: string): WynikSlupaUkladu {
  const e = element(uklad, idElementu, 'slup');
  const wpisane = e.zestawy === 'wpisane';
  const { rozdzielony, opis } = rozdziel(uklad);
  const rama = policzUklad(wpisane ? { ...uklad, elementy: [] } : rozdzielony);
  if (!rama.ok) return { ok: false, uwagi: rama.uwagi };
  const prety = e.prety.map((id) => rama.model.prety[rama.model.numerPreta.get(id)!]!);
  const przechyl = e.imperfekcja === 'przechyl' ? przechylRamy(rama.model) : null;
  const zestawy = zPrzechylem(rama, prety, przechyl, wpisane ? wpisaneZestawy(uklad) : zNormy(rama, prety, e, opis));
  if (zestawy.length === 0) return { ok: false, uwagi: [{ poziom: 'blad', pole: 'kombinacje', tresc: 'Siły słupa mają być wpisane, ale dokument nie ma żadnej kombinacji. Dodaj ją albo wybierz kombinacje z normy.' }] };

  // Długość wyboczeniowa zależy od rozkładu sił, a najważniejszy jest ten, w którym słup jest ściskany najmocniej.
  const najscislejszy = zestawy.reduce((a, b) => (b.N > a.N ? b : a));
  const L = prety.reduce((s, p) => s + p.L, 0);
  const wUkladzie = { wynik: rama, mnozniki: najscislejszy.mnozniki, e, prety, L, N: najscislejszy.N };
  const dlugosci = { pion: dlugoscWyboczeniowa(wUkladzie, 'pion'), bok: dlugoscWyboczeniowa(wUkladzie, 'bok') };
  const dane = daneSlupa(uklad, e, L, dlugosci, nazwyPlaszczyzn(rama, prety[0]!), zestawy);
  const wynik = policzSlup(dane);
  wynik.uwagi.unshift(...rama.uwagi, ...PLASZCZYZNY.flatMap((q) => dlugosci[q].uwagi.map((tresc): Uwaga => ({ poziom: 'informacja', pole: `elementy.${uklad.elementy!.indexOf(e)}.wyboczenie.${q}`, tresc }))));
  return { ok: true, element: e, prety: e.prety, dlugosci, przechyl, dane, wynik, mnozniki: zestawy.map((z) => z.mnozniki), rama };
}

function nazwyPlaszczyzn({ model }: Policzony, { dziala }: PretModelu): Record<Plaszczyzna, string> {
  if (model.prety.length > 1 && dziala.pion !== dziala.bok) return dziala.pion ? { pion: 'w płaszczyźnie ramy', bok: 'z płaszczyzny ramy' } : { pion: 'z płaszczyzny ramy', bok: 'w płaszczyźnie ramy' };
  return { pion: 'wokół osi y', bok: 'wokół osi z' };
}

function daneSlupa(uklad: Uklad, e: ElementSlup, l: number, dlugosci: Record<Plaszczyzna, DlugoscWyboczeniowa>, nazwy: Record<Plaszczyzna, string>, zestawy: readonly Zestaw[]): DaneSlupa {
  const pierwszy = uklad.prety.find((p) => p.id === e.prety[0])!;
  const m = uklad.materialy.find((q) => q.id === pierwszy.material)!;
  const s = uklad.przekroje.find((q) => q.id === pierwszy.przekroj)!;
  if (m.rodzaj !== 'beton') throw new Error(`Słup ${e.id} nie jest z betonu.`);
  const przekroj: PrzekrojSlupa | null = s.rodzaj === 'kolo' ? { ksztalt: 'kolo', srednica: s.srednica } : s.rodzaj === 'ksztalt' && s.ksztalt.ksztalt === 'prostokat' ? s.ksztalt : null;
  if (!przekroj) throw new Error(`Słup ${e.id} nie jest prostokątny ani okrągły.`);
  const kierunek = (q: Plaszczyzna) => ({ l0: dlugosci[q].l0, stezony: dlugosci[q].stezony, nazwa: nazwy[q] });
  return {
    przekroj, zbrojenie: e.zbrojenie, ...betonMaterialu(m), stal: stalGatunku(e.stalPodluzna), stalStrzemion: stalGatunku(e.stalStrzemion), kruszywo: m.kruszywo, cement: m.cement ?? DOMYSLNE.cement,
    srodowisko: { ...e.srodowisko, wiekObciazenia: m.wiek ?? 28 }, parametry: e.parametry, l, kierunki: { pion: kierunek('pion'), bok: kierunek('bok') },
    zestawy,
    opcje: {
      metoda: e.metoda ?? OPCJE_SLUPA.metoda, imperfekcja: e.imperfekcja === 'przechyl' ? 'uklad' : e.imperfekcja === 'uproszczona' ? 'uproszczona' : 'wzor',
      przyblizoneAB: e.przyblizoneAB ?? OPCJE_SLUPA.przyblizoneAB, udzialDlugotrwaly: e.udzialDlugotrwaly ?? OPCJE_SLUPA.udzialDlugotrwaly, pelzanie: e.pelzanie ?? OPCJE_SLUPA.pelzanie,
    },
  };
}

// --- Zestawy sił ---

/** Zestaw przed policzeniem sił: same mnożniki. */
interface Wybor {
  id: string;
  nazwa: string;
  sytuacja: ZestawSil['sytuacja'];
  mnozniki: number[];
  prawieStale: number[] | null;
}

const RAZEM = 'Siła i moment razem';

const wpisaneZestawy = ({ kombinacje = [], przypadki }: Uklad): Wybor[] =>
  kombinacje.map((k) => ({ id: k.id, nazwa: k.nazwa, sytuacja: 'trwala', mnozniki: przypadki.map((p) => k.mnozniki[p.id] ?? 0), prawieStale: null }));

/** Wykresy słupa w każdym przypadku, w tych samych przedziałach. */
const wykresySlupa = ({ przedzialy, obciazenia: { granice }, stany }: Policzony, prety: readonly PretModelu[]) => {
  const h = prety.flatMap((p) => Array.from(granice[p.nr]!.subarray(1), (x, j) => x - granice[p.nr]![j]!));
  const wytnij = (W: Float64Array): Float64Array => {
    const wynik = new Float64Array(h.length * NA_PRZEDZIAL);
    let i = 0;
    for (const p of prety) {
      const kawalek = W.subarray(przedzialy[p.nr]! * NA_PRZEDZIAL, przedzialy[p.nr + 1]! * NA_PRZEDZIAL);
      wynik.set(kawalek, i);
      i += kawalek.length;
    }
    return wynik;
  };
  const zloz = (lista: readonly Float64Array[], mnozniki: readonly number[]): Wykresy => {
    const W = new Float64Array(h.length * NA_PRZEDZIAL);
    lista.forEach((w, k) => { const c = mnozniki[k]!; if (c !== 0) for (let i = 0; i < W.length; i++) W[i]! += c * w[i]!; });
    return { h, W };
  };
  return { h, wytnij, zloz, przypadki: stany.map((s) => wytnij(s.W)) };
};

/**
 * Układy, które mogą zdecydować: największa i najmniejsza siła, największy i najmniejszy moment na każdym końcu, a między nimi siła i moment
 * rosnące razem w kilku proporcjach, bo krzywa nośności jest wypukła i punkt najbliżej niej nie musi mieć żadnej z sił największej.
 */
function zNormy(rama: Policzony, prety: readonly PretModelu[], e: ElementSlup, opis: ReturnType<typeof rozdziel>['opis']): Wybor[] {
  const pusta = new Float64Array(0);
  const przypadki = opis.map(({ zrodlo, przeslo, zwrot }): Przypadek => ({
    idObciazenia: zrodlo.id, dzialanie: zrodlo.dzialanie, przeslo, polozenie: null, ...(zwrot && { zwrot }), sily: { M: pusta, V: pusta, T: pusta }, ugiecie: pusta, reakcje: [],
  }));
  // Kombinacje pytają model belki tylko o współczynniki i o to, która to sytuacja.
  const model = zbudujModelBelki({ ...nowyProjekt(), parametry: e.parametry });
  const { h, przypadki: W } = wykresySlupa(rama, prety);
  // Lustrzany przypadek wiatru ma siły z przeciwnym znakiem.
  const zwrot = opis.map((o) => o.zwrot ?? 1);
  const naKoncu = (co: Wielkosc, koniec: 0 | 1) => W.map((w, k) => zwrot[k]! * (koniec === 0 ? wielomian(w, 0, co)[0]! : wartosc(wielomian(w, h.length - 1, co), h.at(-1)!)));
  const konce = ([0, 1] as const).map((k) => ({ N: naKoncu('N', k).map((v) => -v), M: naKoncu('M', k), B: naKoncu('Mbok', k) }));
  const { cechy } = prety[0]!;
  const [mimosrodM, mimosrodB] = [(cechy.h ?? 1) / 5, (cechy.b ?? 1) / 5];
  const cele: { nazwa: string; f: (k: (typeof konce)[number], i: number) => number }[] = [
    { nazwa: 'Największa siła', f: ({ N }, i) => N[i]! }, { nazwa: 'Największy moment wokół osi y', f: ({ M }, i) => M[i]! }, { nazwa: 'Najmniejszy moment wokół osi y', f: ({ M }, i) => -M[i]! },
    { nazwa: 'Największy moment wokół osi z', f: ({ B }, i) => B[i]! }, { nazwa: 'Najmniejszy moment wokół osi z', f: ({ B }, i) => -B[i]! }, { nazwa: 'Najmniejsza siła', f: ({ N }, i) => -N[i]! },
  ];
  for (const n of [-1, -0.4, 0.4, 1]) {
    for (const [y, z] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      cele.push({ nazwa: RAZEM, f: ({ N, M, B }, i) => n * N[i]! + (y * M[i]!) / mimosrodM + (z * B[i]!) / mimosrodB });
    }
  }
  const wynik = new Map<string, Omit<Wybor, 'nazwa'> & { nazwy: string[] }>();
  const sytuacje = opis.some((o) => TABELA_ODDZIALYWAN[o.zrodlo.dzialanie].grupa === 'wyjatkowe') ? (['trwala', 'wyjatkowa'] as const) : (['trwala'] as const);
  for (const sytuacja of sytuacje) {
    for (const { nazwa, f } of cele) {
      for (const k of konce) {
        const skutki = Float64Array.from(opis, (_, i) => f(k, i));
        if (skutki.every((v) => Math.abs(v) < 1e-9)) continue;
        const mnozniki = Array.from(najgorszyUkladStanu({ ...model, sytuacja }, przypadki, 'sgn', skutki).mnozniki, (c, i) => c * zwrot[i]!);
        const klucz = `${sytuacja}/${mnozniki.map((c) => c.toFixed(6)).join()}`;
        const juz = wynik.get(klucz);
        // Jeden układ potrafi dać i największą siłę, i największy moment na którymś końcu. Wtedy nosi obie nazwy.
        if (juz) {
          if (nazwa !== RAZEM && !juz.nazwy.includes(nazwa)) juz.nazwy.push(nazwa);
          continue;
        }
        const prawieStale = e.udzialDlugotrwaly === undefined ? Array.from(najgorszyUkladStanu(model, przypadki, 'quasiStala', skutki).mnozniki, (c, i) => c * zwrot[i]!) : null;
        wynik.set(klucz, { id: `z${wynik.size + 1}`, nazwy: [nazwa], sytuacja, mnozniki, prawieStale });
      }
    }
  }
  if (wynik.size === 0) return [{ id: 'z1', nazwa: 'Bez obciążeń', sytuacja: 'trwala', mnozniki: opis.map(() => 0), prawieStale: null }];
  return [...wynik.values()].map(({ nazwy, ...w }) => {
    const nazwa = nazwy.map((n, i) => (i === 0 ? n : n[0]!.toLowerCase() + n.slice(1))).join(', ');
    return { ...w, nazwa: w.sytuacja === 'wyjatkowa' ? `${nazwa}, sytuacja wyjątkowa` : nazwa };
  });
}

/** Siły zestawów. Z przechyłem każdy zestaw jest w kilku wersjach, bo rama może wyjść krzywo w każdą stronę. */
function zPrzechylem(rama: Policzony, prety: readonly PretModelu[], przechyl: Przechyl | null, wybory: readonly Wybor[]): Zestaw[] {
  const { zloz, wytnij, przypadki } = wykresySlupa(rama, prety);
  const osie = przechyl ? (['x', 'z'] as const).filter((os) => rama.model.ruchy[os === 'x' ? 0 : 2]) : [];
  const strony = osie.flatMap((os) => {
    const W = stanyPrzechylu(rama, przechyl!, os).map((s) => wytnij(s.W));
    return ([1, -1] as const).map((znak) => ({ znak, W, opis: os === 'x' ? (znak === 1 ? 'przechył w prawo' : 'przechył w lewo') : znak === 1 ? 'przechył do przodu' : 'przechył do tyłu' }));
  });
  return wybory.flatMap((w): Zestaw[] => {
    const { mnozniki, prawieStale, id, nazwa, sytuacja } = w;
    const podstawowy = zloz(przypadki, mnozniki);
    const stale = prawieStale ? silyZWykresow(zloz(przypadki, prawieStale)) : null;
    if (strony.length === 0) return [{ id, nazwa, sytuacja, mnozniki, prawieStale: stale, ...silyZWykresow(podstawowy) }];
    return strony.map(({ znak, W, opis }, i): Zestaw => {
      const dodatek = zloz(W, mnozniki);
      return { id: `${id}-${i + 1}`, nazwa: `${nazwa}, ${opis}`, sytuacja, mnozniki, prawieStale: stale, ...silyZWykresow({ h: podstawowy.h, W: podstawowy.W.map((v, k) => v + znak * dodatek.W[k]!) }) };
    });
  });
}

// --- Dla ekranu ---

/** Gotowe zbrojenia do wyboru, bez liczenia ramy od nowa. */
export const dobierzZbrojenieSlupa = ({ dane }: Pick<SlupUkladu, 'dane'>, symetria: 'obie' | 'brak' = 'obie'): DoborSlupa => dobierzSlup(dane, symetria);

/** Cały przebieg obliczeń słupa w kolejności z zajęć. @param nr zestaw sił, brak = ten, który decyduje */
export function krokiSlupaUkladu({ dane, wynik, dlugosci, element: e, przechyl, rama, mnozniki, prety }: SlupUkladu, nr = wynik.miarodajny): Rozdzial[] {
  const zSilnika = krokiSlupa(dane, wynik, nr).map((r): Rozdzial => ({ ...r, id: `slup-${r.id}`, czesci: r.czesci.map((c) => ({ ...c, wezly: [], prety, sily: [] })) }));
  const dlugosc: Rozdzial = {
    id: 'dlugoscWyboczeniowa', tytul: 'Długość wyboczeniowa', uwaga: [...new Set(PLASZCZYZNY.flatMap((q) => dlugosci[q].uwagi))].join(' ') || null,
    czesci: PLASZCZYZNY.flatMap((q) => krokiDlugosci(dlugosci[q], e.sztywnoscRygli ?? SZTYWNOSC_RYGLI).map((c) => ({ ...c, nazwa: `${c.nazwa}, ${dane.kierunki[q].nazwa}`, prety: [...prety, ...c.prety], sily: [] }))),
  };
  const rama_ = przechyl ? krokiPrzechylu(rama, przechyl, mnozniki[nr]!) : null;
  const przechylRozdzial: Rozdzial[] = rama_ ? [{
    id: 'przechyl', tytul: 'Przechył ramy', uwaga: null,
    czesci: [{
      nazwa: 'Siły zastępcze', wezly: rama_.sily.map((s) => s.wezel), prety: [], kroki: rama_.kroki,
      sily: rama_.sily.map(({ wezel, H }) => { const w = rama.model.wezly[rama.model.numerWezla.get(wezel)!]!; return { co: 'obciazenie' as const, id: wezel, nazwa: `Przechył w węźle ${wezel}`, gdzie: [w.x, w.y, w.z], sila: [H, 0, 0], moment: [0, 0, 0] }; }),
    }],
  }] : [];
  const [dane_, sily, ...reszta] = zSilnika;
  return [dane_!, ...przechylRozdzial, sily!, dlugosc, ...reszta];
}
