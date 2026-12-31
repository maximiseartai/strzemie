/**
 * Słup w układzie: siły z ramy, długość wyboczeniowa i przechył złożone w dane, które sprawdza silnik. Normę zna `policzSlup` w silniku,
 * a tutaj jest tylko to, czego nie da się wiedzieć bez reszty konstrukcji.
 */
import {
  DOMYSLNE, dobierzSlup, krokiSlupa, OPCJE_SLUPA, policzSlup, stalGatunku, TABELA_ODDZIALYWAN, type DaneSlupa, type DoborSlupa, type MomentySlupa, type Plaszczyzna, type PrzekrojSlupa, type SilySlupa, type Uwaga, type WynikSlupa, type ZestawSil,
} from '@strzemie/silnik';
import { element } from './belka.ts';
import { betonMaterialu } from './cechy.ts';
import { bezWlasnejNazwy, celeScinaniaISkrecania, RAZEM, type CelSlupa } from './cele-slupa.ts';
import { dlugoscWyboczeniowa, krokiDlugosci, SZTYWNOSC_RYGLI, type DlugoscWyboczeniowa } from './dlugosc.ts';
import { krokiPrzechylu, przechylRamy, type Przechyl } from './imperfekcje.ts';
import type { Rozdzial } from './kroki/rownowaga.ts';
import type { PretModelu } from './model.ts';
import { miejscePreta, silaW, skrajnaNaPrecie } from './obwiednia.ts';
import { ostrzezenia } from './ostrzezenia.ts';
import { policzKonstrukcje } from './policz.ts';
import { najgorszaWWersji, parametryWRamie, ramaWKombinacjach, skutki, wersjeRamy, zeStrona, type KombinacjaRamy, type RamaWKombinacjach, type Strona } from './rama.ts';
import type { ElementSlup, Uklad } from './schemat.ts';
import { NA_PRZEDZIAL, WIELKOSCI, WSPOLCZYNNIKI, type Wielkosc } from './statyka/pret.ts';
import type { Stan } from './statyka/rozwiaz.ts';
import { wartosc, miejscaZerowe, pochodna, type Policzony } from './wyniki.ts';
import { LICZY_WSZYSTKIE_SILY, uwagiOdmowy, ZuzyteSily, type WynikElementu } from './zuzycie-sil.ts';
import { zKropka } from '@strzemie/silnik/zapis';

export interface SlupUkladu {
  ok: true;
  sily: ZuzyteSily;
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
  /** W którą stronę rama jest krzywa w każdym zestawie. */
  strony: Strona[];
  /** Układ, z którego są siły. Obciążenia zmienne są w nim podzielone na pręty, na których leżą. */
  rama: Policzony;
}

export type WynikSlupaUkladu = WynikElementu<SlupUkladu>;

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
  const najwieksza = (co: 'V' | 'Vbok' | 'T'): number => {
    let naj = 0;
    h.forEach((v, j) => { const a = wielomian(W, j, co); for (const t of [0, v, ...miejscaZerowe(pochodna(a), v)]) naj = Math.max(naj, Math.abs(wartosc(a, t))); });
    return naj < 1e-9 * Math.max(Math.abs(N), 1) ? 0 : naj;
  };
  return { N, T: najwieksza('T'), pion: momenty('M'), bok: momenty('Mbok'), V: { pion: najwieksza('V'), bok: najwieksza('Vbok') } };
}

interface Zestaw extends ZestawSil {
  mnozniki: number[];
  strona: Strona;
}

export function policzSlupUkladu(uklad: Uklad, idElementu: string): WynikSlupaUkladu {
  const e = element(uklad, idElementu, 'slup');
  const wpisane = e.zestawy === 'wpisane';
  const imperfekcja = e.imperfekcja ?? (uklad.obwiednia?.przechyl ? 'przechyl' : 'mimosrod');
  const sposob = imperfekcja === 'przechyl' ? uklad.obwiednia?.przechyl ?? 'norma' : null;
  const r = wpisane ? zWpisanymi(uklad, sposob) : ramaWKombinacjach(uklad, e.parametry, sposob);
  if (!r.ok) return { ok: false, uwagi: r.uwagi };
  const { rama, przechyl } = r;
  const prety = e.prety.map((id) => rama.model.prety[rama.model.numerPreta.get(id)!]!);
  const sily = ZuzyteSily.zRamy(r, prety.map((p) => p.nr), LICZY_WSZYSTKIE_SILY);

  if (!(sily instanceof ZuzyteSily)) return { ok: false, uwagi: uwagiOdmowy('slup', sily) };

  const zestawy = policzZestawy(r, prety, r.opis ? zNormy(r, prety, e) : wpisaneZestawy(uklad, r));
  if (zestawy.length === 0) return { ok: false, uwagi: [{ poziom: 'blad', pole: 'kombinacje', tresc: 'Siły słupa mają być wpisane, ale dokument nie ma żadnej kombinacji. Dodaj ją albo wybierz kombinacje z normy.' }] };

  // Długość wyboczeniowa zależy od rozkładu sił, a najważniejszy jest ten, w którym słup jest ściskany najmocniej.
  const najscislejszy = zestawy.reduce((a, b) => (b.N > a.N ? b : a));
  const L = prety.reduce((s, p) => s + p.L, 0);
  const wUkladzie = { wynik: rama, mnozniki: najscislejszy.mnozniki, e, prety, L, N: najscislejszy.N };
  const dlugosci = { pion: dlugoscWyboczeniowa(wUkladzie, 'pion'), bok: dlugoscWyboczeniowa(wUkladzie, 'bok') };
  const dane = daneSlupa(uklad, { ...e, imperfekcja }, L, dlugosci, nazwyPlaszczyzn(rama, prety[0]!), zestawy);
  const wynik = policzSlup(dane);
  wynik.uwagi.unshift(...r.uwagi, ...PLASZCZYZNY.flatMap((q) => dlugosci[q].uwagi.map((tresc): Uwaga => ({ poziom: 'informacja', pole: `elementy.${uklad.elementy!.indexOf(e)}.wyboczenie.${q}`, tresc }))));
  return { ok: true, sily, element: e, prety: e.prety, dlugosci, przechyl, dane, wynik, mnozniki: zestawy.map((z) => z.mnozniki), strony: zestawy.map((z) => z.strona), rama };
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
    srodowisko: { ...e.srodowisko, wiekObciazenia: m.wiek ?? 28 }, parametry: parametryWRamie(uklad, e.parametry), l, kierunki: { pion: kierunek('pion'), bok: kierunek('bok') },
    zestawy, ...(e.odpornosc !== undefined && { odpornosc: e.odpornosc }),
    opcje: {
      metoda: e.metoda ?? OPCJE_SLUPA.metoda, imperfekcja: e.imperfekcja === 'przechyl' ? 'uklad' : e.imperfekcja === 'uproszczona' ? 'uproszczona' : 'wzor',
      przyblizoneAB: e.przyblizoneAB ?? OPCJE_SLUPA.przyblizoneAB, udzialDlugotrwaly: e.udzialDlugotrwaly ?? OPCJE_SLUPA.udzialDlugotrwaly, pelzanie: e.pelzanie ?? OPCJE_SLUPA.pelzanie,
    },
  };
}

// --- Zestawy sił ---

/** Zestaw przed policzeniem sił: same mnożniki. */
interface Wybor extends KombinacjaRamy {
  id: string;
  nazwa: string;
  sytuacja: ZestawSil['sytuacja'];
  prawieStale: number[] | null;
}

/** Rama, w której każdy przypadek jest już obliczeniowy, więc niczego nie dzielimy na części. */
function zWpisanymi(uklad: Uklad, sposob: Przechyl['sposob'] | null): ({ ok: true; opis: null } & Pick<RamaWKombinacjach, 'rama' | 'uwagi' | 'wersje' | 'przechyl'>) | { ok: false; uwagi: Uwaga[] } {
  const rama = policzKonstrukcje({ ...uklad, elementy: [] });
  if (!rama.ok) return rama;
  const przechyl = sposob && przechylRamy(rama.model, sposob);
  return { ok: true, opis: null, rama, uwagi: ostrzezenia(rama), przechyl, wersje: wersjeRamy(rama, przechyl) };
}

const wpisaneZestawy = ({ kombinacje = [], przypadki }: Uklad, r: Pick<RamaWKombinacjach, 'wersje'>): Wybor[] =>
  r.wersje.flatMap(({ strona }) => kombinacje.map((k) => ({
    id: r.wersje.length > 1 ? `${k.id}-${strona}` : k.id, nazwa: zeStrona(r, k.nazwa, strona), strona, sytuacja: 'trwala', mnozniki: przypadki.map((p) => k.mnozniki[p.id] ?? 0), prawieStale: null,
  })));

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
 * Układy, które mogą zdecydować: największa i najmniejsza siła, największy i najmniejszy moment na każdym końcu i między nimi, a do tego siła
 * i moment rosnące razem w kilku proporcjach, bo krzywa nośności jest wypukła i punkt najbliżej niej nie musi mieć żadnej z sił największej.
 * Każda wersja ramy ma własne najgorsze układy. Te same układy stoją w zestawieniu sił ramy.
 */
function zNormy(r: RamaWKombinacjach, prety: readonly PretModelu[], e: ElementSlup): Wybor[] {
  const { rama, opis, wersje } = r;
  const { cechy } = prety[0]!;
  const [mimosrodM, mimosrodB] = [(cechy.h ?? 1) / 5, (cechy.b ?? 1) / 5];
  const ostatni = prety.at(-1)!;
  const konce = [miejscePreta(r, prety[0]!.nr, 0), miejscePreta(r, ostatni.nr, ostatni.L, -1)].map((m) => ({ N: silaW(r, 'N', m), M: silaW(r, 'M', m), B: silaW(r, 'Mbok', m), V: silaW(r, 'V', m), Vb: silaW(r, 'Vbok', m), T: silaW(r, 'T', m) }));
  const cele: CelSlupa[] = [
    { nazwa: 'Największa siła', f: ({ N }, s) => -N(s) },
    { nazwa: 'Największy moment wokół osi y', f: ({ M }, s) => M(s), wSrodku: ['M', 1] }, { nazwa: 'Najmniejszy moment wokół osi y', f: ({ M }, s) => -M(s), wSrodku: ['M', -1] },
    { nazwa: 'Największy moment wokół osi z', f: ({ B }, s) => B(s), wSrodku: ['Mbok', 1] }, { nazwa: 'Najmniejszy moment wokół osi z', f: ({ B }, s) => -B(s), wSrodku: ['Mbok', -1] },
    { nazwa: 'Najmniejsza siła', f: ({ N }, s) => N(s) },
  ];
  for (const n of [-1, -0.4, 0.4, 1]) {
    for (const [y, z] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      cele.push({ nazwa: RAZEM, f: ({ N, M, B }, s) => -n * N(s) + (y * M(s)) / mimosrodM + (z * B(s)) / mimosrodB });
    }
  }
  cele.push(...celeScinaniaISkrecania(r, prety.map((p) => p.nr), { M: mimosrodM, B: mimosrodB, T: Math.min(cechy.h ?? 1, cechy.b ?? 1) / 3 }));
  // Moment jest największy w środku tylko wtedy, gdy słup jest na długości obciążony.
  const obciazone = prety.filter((p) => rama.obciazenia.przypadki.some((q) => q.prety[p.nr]));
  const wynik = new Map<string, Omit<Wybor, 'nazwa'> & { nazwy: string[] }>();
  const sytuacje = opis.some((o) => TABELA_ODDZIALYWAN[o.zrodlo.dzialanie].grupa === 'wyjatkowe') ? (['trwala', 'wyjatkowa'] as const) : (['trwala'] as const);
  for (const sytuacja of sytuacje) {
    for (const wersja of wersje) {
      const { strona } = wersja;
      for (const { nazwa, f, wSrodku } of cele) {
        const miejsca = konce.map((k) => (s: Stan) => f(k, s));
        if (wSrodku) for (const p of obciazone) miejsca.push(((naj) => { const sila = silaW(r, wSrodku[0], naj); return (s: Stan) => wSrodku[1] * sila(s); })(skrajnaNaPrecie(r, 'sgn', wSrodku[0], p.nr, wSrodku[1], [strona])));
        for (const g of miejsca) {
          const dzialajace = skutki(r, wersja, g);
          if (dzialajace.every((v) => Math.abs(v) < 1e-9)) continue;
          const { mnozniki } = najgorszaWWersji(r, wersja, 'sgn', dzialajace, sytuacja);
          const klucz = `${sytuacja}/${strona}/${mnozniki.map((c) => zKropka(c, 6)).join()}`;
          const juz = wynik.get(klucz);
          // Jeden układ potrafi dać i największą siłę, i największy moment na którymś końcu. Wtedy nosi obie nazwy.
          if (juz) {
            if (!bezWlasnejNazwy(nazwa) && !juz.nazwy.includes(nazwa)) juz.nazwy.push(nazwa);
            continue;
          }
          const prawieStale = e.udzialDlugotrwaly === undefined ? najgorszaWWersji(r, wersje[0]!, 'quasiStala', skutki(r, wersje[0]!, g)).mnozniki : null;
          wynik.set(klucz, { id: `z${wynik.size + 1}`, nazwy: [nazwa], sytuacja, strona, mnozniki, prawieStale });
        }
      }
    }
  }
  if (wynik.size === 0) return [{ id: 'z1', nazwa: 'Bez obciążeń', sytuacja: 'trwala', strona: 'prosta', mnozniki: opis.map(() => 0), prawieStale: null }];
  return [...wynik.values()].map(({ nazwy, ...w }) => {
    const nazwa = nazwy.map((n, i) => (i === 0 ? n : n[0]!.toLowerCase() + n.slice(1))).join(', ');
    return { ...w, nazwa: zeStrona(r, w.sytuacja === 'wyjatkowa' ? `${nazwa}, sytuacja wyjątkowa` : nazwa, w.strona) };
  });
}

/** Siły zestawów na całej wysokości słupa. */
function policzZestawy({ rama, wersje }: Pick<RamaWKombinacjach, 'rama' | 'wersje'>, prety: readonly PretModelu[], wybory: readonly Wybor[]): Zestaw[] {
  const { zloz, wytnij, przypadki } = wykresySlupa(rama, prety);
  const dodatki = new Map(wersje.flatMap(({ dodatek }) => (dodatek ? [[dodatek, dodatek.map((s) => wytnij(s.W))] as const] : [])));
  return wybory.map(({ mnozniki, prawieStale, strona, ...w }): Zestaw => {
    const { dodatek, znak } = wersje.find((v) => v.strona === strona)!;
    const prosta = zloz(przypadki, mnozniki);
    const odPrzechylu = dodatek && zloz(dodatki.get(dodatek)!, mnozniki);
    return {
      ...w, strona, mnozniki, prawieStale: prawieStale ? silyZWykresow(zloz(przypadki, prawieStale)) : null,
      ...silyZWykresow(odPrzechylu ? { h: prosta.h, W: prosta.W.map((v, k) => v + znak * odPrzechylu.W[k]!) } : prosta),
    };
  });
}

// --- Dla ekranu ---

/** Numer zestawu słupa, który jest tym samym układem co komórka zestawienia ramy. null = słup go nie sprawdza. */
export function zestawZKombinacji({ mnozniki, strony }: Pick<SlupUkladu, 'mnozniki' | 'strony'>, k: KombinacjaRamy): number | null {
  const nr = mnozniki.findIndex((m, i) => strony[i] === k.strona && m.length === k.mnozniki.length && m.every((c, j) => Math.abs(c - k.mnozniki[j]!) < 1e-6));
  return nr < 0 ? null : nr;
}

/** Gotowe zbrojenia do wyboru, bez liczenia ramy od nowa. */
export const dobierzZbrojenieSlupa = ({ dane }: Pick<SlupUkladu, 'dane'>, symetria: 'obie' | 'brak' = 'obie'): DoborSlupa => dobierzSlup(dane, symetria);

/** Cały przebieg obliczeń słupa w kolejności z zajęć. @param nr zestaw sił, brak = ten, który decyduje */
export function krokiSlupaUkladu({ dane, wynik, dlugosci, element: e, przechyl, rama, mnozniki, strony, prety }: SlupUkladu, nr = wynik.miarodajny): Rozdzial[] {
  const zSilnika = krokiSlupa(dane, wynik, nr).map((r): Rozdzial => ({ ...r, id: `slup-${r.id}`, czesci: r.czesci.map((c) => ({ ...c, wezly: [], prety, sily: [] })) }));
  const dlugosc: Rozdzial = {
    id: 'dlugoscWyboczeniowa', tytul: 'Długość wyboczeniowa', uwaga: [...new Set(PLASZCZYZNY.flatMap((q) => dlugosci[q].uwagi))].join(' ') || null,
    czesci: PLASZCZYZNY.flatMap((q) => krokiDlugosci(dlugosci[q], e.sztywnoscRygli ?? SZTYWNOSC_RYGLI).map((c) => ({ ...c, nazwa: `${c.nazwa}, ${dane.kierunki[q].nazwa}`, prety: [...prety, ...c.prety], sily: [] }))),
  };
  const strona = strony[nr]!;
  const [znak, os] = [strona === 'lewo' || strona === 'tyl' ? -1 : 1, strona === 'przod' || strona === 'tyl' ? 2 : 0];
  const rama_ = przechyl && strona !== 'prosta' ? krokiPrzechylu(rama, przechyl, mnozniki[nr]!.map((c) => znak * c)) : null;
  const przechylRozdzial: Rozdzial[] = rama_ ? [{
    id: 'przechyl', tytul: 'Przechył ramy', uwaga: null,
    czesci: [{
      nazwa: 'Siły zastępcze', wezly: rama_.sily.map((s) => s.wezel), prety: [], kroki: rama_.kroki,
      sily: rama_.sily.map(({ wezel, H }) => { const w = rama.model.wezly[rama.model.numerWezla.get(wezel)!]!; return { co: 'obciazenie' as const, id: wezel, nazwa: `Przechył w węźle ${wezel}`, gdzie: [w.x, w.y, w.z], sila: os === 0 ? [H, 0, 0] : [0, 0, H], moment: [0, 0, 0] }; }),
    }],
  }] : [];
  const [dane_, sily, ...reszta] = zSilnika;
  return [dane_!, ...przechylRozdzial, sily!, dlugosc, ...reszta];
}
