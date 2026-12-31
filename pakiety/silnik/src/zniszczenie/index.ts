/** Jak belka rozpada się po wyczerpaniu nośności. Opis modelu, źródła i ograniczenia: research/15-animacja-zniszczenia.md. */
import type { Model } from '../model.ts';
import type { PolaStanu, Proba } from '../wyniki.ts';
import { zbudujUklad, type UkladRuchu } from './budowa.ts';
import type { Cialo } from './czesci.ts';
import { ksztalty, ZOSTAJE, type KsztaltCzesci } from './ksztalt.ts';
import { odlamki } from './odlamki.ts';
import { czestosc, NAJGLEBIEJ } from './opor.ts';
import { rodzajPodpory, trzyma, zamocowana } from '../podpory.ts';
import { rozpoznaj } from './miejsca.ts';
import { losowe, ziarnoZ } from './pekniecie.ts';
import { lyzwa } from './polaczenia.ts';
import { calkuj, type Zapis } from './ruch.ts';
import type { Chwila, Czesc, Mechanizm, OpcjeRuchu, Pekniecie, PretWPeknieciu, PrzebiegZniszczenia } from './typy.ts';
import type { Zlacze } from './zlacze.ts';

export type * from './typy.ts';
export type { KsztaltCzesci } from './ksztalt.ts';
export { brzegPekniecia, polowaZmiazdzenia, srodekPekniecia, ziarnoZ } from './pekniecie.ts';
export { nierownoscPrzelomu, polozenieOdlamka, punktCzesci } from './odlamki.ts';
export { obrocPrzekroj, powiekszenieSkrecenia } from './skrecenie.ts';
export { szczelina } from './polaczenia.ts';
export { trafienie, type Trafienie } from './trafienie.ts';
export { odcinkiBetonu, szerokoscSrodnikow } from './wspolne.ts';

/** Klatek na sekundę prawdziwego czasu. Przy ośmiokrotnym zwolnieniu daje to jeszcze 30 różnych klatek na sekundę. */
const KLATKI_NA_SEKUNDE = 240;
const CZAS_MAKS = 4;
const KROK_MAKS = 2e-4;
/** Tłok w próbie CAM-PZ przesunął się o 23 mm w 9,5 s. */
const PREDKOSC_TLOKA = 2.5e-3;

/** Podłoga, gdy nikt jej nie podał: belka ma dokąd spaść, ale mieści się w kadrze. */
export function domyslnaPodloga({ geometria, projekt: { belka } }: Model, proba: Proba): number {
  const wezly = [...new Set([0, ...belka.podpory.map((p) => p.x), belka.dlugosc])].sort((a, b) => a - b);
  const przeslo = Math.max(...wezly.slice(1).map((x, i) => x - wezly[i]!));
  return Math.max(geometria.h / 1000, przeslo / 10, (1.3 * proba.kroki.at(-1)!.ugiecieMax) / 1000);
}

/** Belka do ziarna losowania. Zwykłe podpory opisujemy tak jak przed zestawami więzi, więc ta sama belka dalej pęka na te same kawałki. */
const opisBelki = ({ podpory, ...belka }: Model['projekt']['belka']): unknown => {
  const { dlugosc, ...reszta } = belka;
  const pierwsza = podpory.reduce((a, p, i) => (p.x < podpory[a]!.x ? i : a), 0);
  return {
    dlugosc, podpory: podpory.map(({ id, x, wiezy, wBok, ...p }, i) => {
      const rodzaj = rodzajPodpory({ wiezy });
      const zwykla = rodzaj === 'przegubowaNieprzesuwna' || rodzaj === 'przegubowaPrzesuwna' || rodzaj === 'utwierdzenie' || rodzaj === 'utwierdzeniePrzesuwneWzdluz';
      if (!zwykla) return { id, x, wiezy, ...p, wBok };
      const wzdluz = trzyma(wiezy.wzdluz);
      const bok = wBok && (trzyma(wBok.obrot) ? 'utwierdzenie' : trzyma(wBok.przesuw) ? 'przegubowa' : 'wolna');
      return { id, x, rodzaj: zamocowana({ wiezy }) ? 'utwierdzenie' : 'przegubowa', ...p, wBok: bok, ...(wzdluz !== (i === pierwsza) && { wzdluz }) };
    }), ...reszta,
  };
};

/** O ile zwiększamy obciążenie, gdy belka popękała, ale jeszcze wisi, i ile razy próbujemy. */
const DOCIAZENIE = 1.15;
const PROBY = 8;

function przyNajmniejszymZawalajacym<W extends { readonly zawalona: boolean }>(policz: (stopien: number) => W): W {
  const pierwsza = policz(0);

  if (pierwsza.zawalona) return pierwsza;
  let [stoi, zawala, wynik] = [0, PROBY - 1, policz(PROBY - 1)];

  if (!wynik.zawalona) return wynik;

  while (zawala - stoi > 1) {
    const srodek = Math.floor((stoi + zawala) / 2);
    const wSrodku = policz(srodek);

    if (wSrodku.zawalona) [zawala, wynik] = [srodek, wSrodku];
    else stoi = srodek;
  }

  return wynik;
}

/**
 * Bez podanego mnożnika obciążenie rośnie, aż belka naprawdę się zawali. Silnik kończy próbę, gdy wyczerpie się pierwszy przekrój,
 * a belka ciągła albo taka z grubymi prętami trzyma się jeszcze wtedy na tym, co zostało.
 */
export function ruchZniszczenia(model: Model, proba: Proba, opcje: OpcjeRuchu = {}): PrzebiegZniszczenia {
  const h = model.geometria.h / 1000;
  const podloga = opcje.podloga ?? domyslnaPodloga(model, proba);
  const dt = 1 / KLATKI_NA_SEKUNDE;
  const ziarno = ziarnoZ([opisBelki(model.projekt.belka), model.projekt.przekroj, model.projekt.zbrojenie]);
  const policz = (zapas: number) => {
    const los = losowe(ziarno);
    const uklad = zbudujUklad(model, proba, opcje, los, zapas);
    const omega = uklad.zlacza.reduce((m, z) => Math.max(m, czestosc(z, uklad.ciala)), 0);
    const najdluzszy = Math.min(KROK_MAKS, KROK_MAKS * (h / 0.4));
    const naKlatke = Math.max(1, Math.ceil(dt / (opcje.krok ?? Math.min(najdluzszy, 0.5 / omega)) - 1e-9));
    const zapis = calkuj(uklad, {
      krok: dt / naKlatke, naKlatke, ...(uklad.polaczenia.length > 0 && opcje.krok === undefined && { najdluzszy }), klatki: Math.ceil((opcje.czasMaks ?? CZAS_MAKS) / dt) + 1, podloga, h,
      predkoscTloka: opcje.obciazenie === 'silownik' ? (opcje.predkoscSilownika ?? PREDKOSC_TLOKA) : 0,
    });
    return { los, uklad, naKlatke, zapis, zawalona: czyZawalona(zapis, podloga) };
  };
  const wynik = opcje.mnoznik === undefined && opcje.obciazenie !== 'silownik' ? przyNajmniejszymZawalajacym((stopien) => policz(DOCIAZENIE ** stopien)) : policz(1);
  const { los, uklad, naKlatke, zapis, zawalona } = wynik;
  const { klatki } = zapis;

  const pekniecia = uklad.pekniecia.map((p, j) => opiszPekniecie(model, p, uklad.zlacza[j]!, uklad, zapis));
  const czesci = uklad.ciala.map((c, i): Czesc => {
    const lewe = uklad.zlacza.findIndex((q) => q.prawa === i);
    const prawe = uklad.zlacza.findIndex((q) => q.lewa === i);
    return {
      odX: c.odX, doX: c.doX, odBetonu: lewe < 0 ? uklad.polaczenia.find((g) => g.prawa === i)?.beton[1] ?? c.odX : c.odX,
      doBetonu: prawe < 0 ? uklad.polaczenia.find((g) => g.lewa === i)?.beton[0] ?? c.doX : c.doX, masa: c.masa, masaObciazenia: c.masaObciazenia, srodek: { x: c.cx, y: c.cy }, lewe: lewe < 0 ? null : lewe,
      prawe: prawe < 0 ? null : prawe, nieruchoma: c.nieruchome, ruch: zapis.ruch[i]!.slice(0, 4 * klatki), wygiecie: prostowanie(model, uklad, zapis, c, lewe, prawe, dt),
    };
  });
  const kruszenie = uklad.zlacza.map((z, j) => chwilaKruszenia(z, uklad.pekniecia[j]!, h));
  const kawalki = odlamki({ model, czesci, dt, klatki, podloga, los }, pekniecia, kruszenie);
  const ostatni = kawalki.reduce((m, o) => Math.max(m, o.lot.at(-1)!.t), 0);
  const czas = Math.max((klatki - 1) * dt, ostatni);
  return {
    mechanizm: uklad.mechanizm, uklad: uklad.uklad, x: miejsce(proba), mnoznik: uklad.mnoznik, zawalona, krok: dt / naKlatke, dt, klatki, czas, podloga,
    czesci, pekniecia, polaczenia: uklad.polaczenia.map(({ id, x, beton: [od, do_], lewa, prawa }) => ({ id, x, od, do: do_, lewa, prawa })),
    podpory: zapis.podpory.map(({ id, opadla }) => ({ id, opadla: opadla.slice(0, klatki) })), odlamki: kawalki, chwile: chwile(uklad, zapis, pekniecia, kawalki.reduce((m, o) => (o.okruch ? m : Math.min(m, o.t)), Infinity), czas),
    energia: { ruchu: zapis.energia.ruchu.slice(0, klatki), polozenia: zapis.energia.polozenia.slice(0, klatki), sprezysta: zapis.energia.sprezysta.slice(0, klatki) },
  };
}

/** Kształt części w dowolnej chwili przed zniszczeniem, np. w kolejnych krokach próby. Ostatni krok pasuje do pierwszej klatki ruchu. */
export function ksztaltyCzesci(model: Model, { pekniecia, czesci }: PrzebiegZniszczenia, pola: PolaStanu): KsztaltCzesci[] {
  return ksztalty(model, pola, pekniecia, czesci.map((c) => ({ odX: c.odX, doX: c.doX, nieruchome: c.nieruchoma, cx: c.srodek.x, cy: c.srodek.y })));
}

/** Belka się zawaliła, gdy któraś część opadła wyraźnie w stronę podłogi albo ukręciła się o ponad 5 stopni. */
const czyZawalona = ({ ruch, klatki, chwile }: Zapis, podloga: number): boolean =>
  chwile.some((c) => c.rodzaj === 'uderzenie') || ruch.some((r) => r[1]! - r[4 * klatki - 3]! > 0.15 * podloga || Math.abs(r[4 * klatki - 1]!) > 0.09 || Math.abs(r[4 * klatki - 2]! - r[2]!) > 0.1);

const miejsce = ({ zniszczenie: z }: Proba): number => (z.rodzaj === 'rysaUkosna' ? z.xSrodka : z.x);

export const gdzieIDlaczego = (model: Model, proba: Proba): Pick<PrzebiegZniszczenia, 'x' | 'mechanizm'> => ({ x: miejsce(proba), mechanizm: rozpoznaj(model, proba) });

function opiszPekniecie(model: Model, p: Pekniecie, z: Zlacze, u: UkladRuchu, zapis: Zapis): Pekniecie {
  const h = model.geometria.h / 1000;
  const koniec = zapis.klatki - 1;
  const stan = (i: number, k: number) => (i < u.ciala.length ? zapis.ruch[i]![4 * koniec + k]! : 0);
  const kat = Math.abs(stan(z.prawa, 2) - stan(z.lewa, 2)) + Math.abs(stan(z.prawa, 3) - stan(z.lewa, 3));
  let glebokosc = p.zmiazdzenie.glebokosc;
  if (p.ksztalt === 'poprzeczne') {
    for (let i = 0; i < z.n; i++) {
      if (!Number.isNaN(z.tKruszenia[i])) glebokosc = Math.max(glebokosc, p.strona === 'dol' ? h - z.eta[i]! : z.eta[i]!);
    }
  }
  const prety = z.prety.flatMap((w): PretWPeknieciu[] => {
    // Im bardziej części rozeszły się w poprzek pręta, tym dalej kruszy się beton, który go trzymał.
    const dodatek = Math.min(0.3 * h, 0.25 * Math.abs(w.trwalyKolek));
    // Tyle miał na początku, resztę wydarł z betonu dopiero ruch.
    const poBokach = (w.wolny - Math.abs(w.oderwany) - w.wydarte[0] - w.wydarte[1]) / 2 + dodatek;
    return w.nry.map((nr) => ({
      grupa: w.grupa, nr, y: w.y, z: model.prety[w.grupa]![nr]!.z / 1000, srednica: model.prety[w.grupa]![nr]!.srednica / 1000, x: w.x, tZerwania: w.tZerwania, tWysuniecia: w.tWysuniecia,
      wolny: [poBokach + Math.max(0, -w.oderwany) + w.wydarte[0], poBokach + Math.max(0, w.oderwany) + w.wydarte[1]],
      wysuniety: w.tWysuniecia === null ? null : w.zakotwienie[0] < w.zakotwienie[1] ? 'lewy' : 'prawy',
    }));
  });
  const strzemiona = z.skret && z.skret.prety.length > 0
    ? z.skret.ramiona.map((r) => ({ x: r.x, y: h / 2, tZerwania: r.t }))
    : z.strzemiona.map((w) => ({ x: w.x, y: w.y, tZerwania: w.tZerwania }));
  return {
    ...p, t: z.t, kat, prety, strzemiona,
    zmiazdzenie: { dlugosc: p.zmiazdzenie.dlugosc || 0.75 * h, glebokosc: z.t === null || p.ksztalt !== 'poprzeczne' ? 0 : Math.min(glebokosc, NAJGLEBIEJ * h) },
  };
}

/** Kiedy beton pokruszył się na zadaną głębokość. Gdy pokruszył się tylko według próby, od razu. */
function chwilaKruszenia(z: Zlacze, p: Pekniecie, h: number): (glebokosc: number) => number {
  const wlokna = Array.from(z.eta, (e, i) => ({ g: p.strona === 'dol' ? h - e : e, t: z.tKruszenia[i]! })).filter((q) => !Number.isNaN(q.t)).sort((a, b) => a.g - b.g);
  return (glebokosc) => (wlokna.find((q) => q.g >= glebokosc) ?? wlokna.at(-1))?.t ?? z.t ?? 0;
}

/** Ile wygięcia zostało: maleje razem z momentem w pęknięciu, z bezwładnością belki, więc bez szarpnięć. */
function prostowanie(model: Model, u: UkladRuchu, zapis: Zapis, c: Cialo, lewe: number, prawe: number, dt: number): Float64Array {
  const wynik = new Float64Array(zapis.klatki).fill(1);
  const zlacza = [lewe, prawe].filter((j) => j >= 0 && u.zlacza[j]!.t !== null);
  // Prostując się, część zostawia w miejscu tylko dwa punkty. Gdy połączenie nie jest jednym z nich, rozeszłoby się z sąsiednią, więc wygięcie zostaje.
  const i = u.ciala.indexOf(c);
  if (u.polaczenia.some((g) => (g.lewa === i && Math.abs(g.a.y - g.h / 2) > 1e-6) || (g.prawa === i && Math.abs(g.b.y - g.h / 2) > 1e-6))) return wynik;
  const podpory = model.projekt.belka.podpory.filter((p) => !lyzwa(p)).filter((p) => p.x > c.odX + 1e-6 && p.x < c.doX - 1e-6 || p.x === c.odX || p.x === c.doX);
  if (zlacza.length === 0 || podpory.length > 1) return wynik;
  const skrecanie = u.mechanizm === 'skrecanie';
  const czesc = (j: number, k: number) => {
    const t = skrecanie ? zapis.skrety[j]! : zapis.momenty[j]!;
    return Math.abs(t[0]!) > 1 ? Math.min(1, Math.abs(t[k]! / t[0]!)) : 0;
  };
  const omega = 2 * Math.PI * 6;
  let [s, v] = [1, 0];
  for (let k = 0; k < zapis.klatki; k++) {
    const cel = zlacza.reduce((m, j) => m + czesc(j, k), 0) / zlacza.length;
    for (let i = 0; i < 4; i++) {
      v += (dt / 4) * (omega * omega * (cel - s) - 2 * omega * v);
      s += (dt / 4) * v;
    }
    wynik[k] = ZOSTAJE + (1 - ZOSTAJE) * Math.min(Math.max(s, 0), 1);
  }
  return wynik;
}

const POCZATEK: Record<Mechanizm, string> = {
  zginanie: 'Beton przy krawędzi ściskanej zaczyna się kruszyć. Pręty już wcześniej się wydłużyły.',
  zerwaniePretow: 'Jedna rysa przecina belkę. Prętów jest za mało, żeby ją utrzymać.',
  wykruszenie: 'Beton kruszy się nagle, zanim pręty zdążą się wydłużyć.',
  scinanieBezStrzemion: 'Ukośna rysa przecina belkę w kilka tysięcznych sekundy. Nie ma strzemion, które by ją zatrzymały.',
  scinanieZeStrzemionami: 'Ukośna rysa się otwiera, a trzymają ją już tylko strzemiona.',
  skrecanie: 'Rysa owinęła belkę jak śruba i zaczyna się otwierać.',
  pekniecieBezPretow: 'Rysa przecina całą belkę od razu, bo nie ma w niej prętów.',
};

const zrywajaSie = (n: number): string => {
  const kilka = n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14);
  return n === 1 ? 'Zrywa się pręt.' : kilka ? `Zrywają się ${n} pręty.` : `Zrywa się ${n} prętów.`;
};

/** Zdarzenia jednego rodzaju, między którymi mija mniej niż 0,1 s, to dla oka jedna seria. */
const RAZEM = 0.1;

function chwile(u: UkladRuchu, zapis: Zapis, pekniecia: readonly Pekniecie[], odpadlo: number, czas: number): Chwila[] {
  const wynik: Chwila[] = [{ t: 0, rodzaj: 'pekniecie', x: pekniecia[u.zlacza.findIndex((z) => z.glowne)]!.x, opis: POCZATEK[u.mechanizm] }];
  const grupuj = (rodzaj: Chwila['rodzaj'], zdarzenia: { t: number; x: number }[], opis: (n: number) => string) => {
    const kolejne = zdarzenia.sort((a, b) => a.t - b.t);
    for (let i = 0; i < kolejne.length;) {
      let j = i;
      while (j < kolejne.length && kolejne[j]!.t - kolejne[Math.max(j - 1, i)]!.t < RAZEM) j++;
      wynik.push({ t: kolejne[i]!.t, rodzaj, x: kolejne[i]!.x, opis: opis(j - i) });
      i = j;
    }
  };
  const zerwanePrety: { t: number; x: number }[] = [];
  const zerwaneStrzemiona: { t: number; x: number }[] = [];
  pekniecia.forEach((p, j) => {
    if (!u.zlacza[j]!.glowne && p.t !== null) wynik.push({ t: p.t, rodzaj: 'kolejnyPrzegub', x: p.x, opis: 'Siły przeszły na sąsiedni przekrój i on też puścił.' });
    zerwanePrety.push(...p.prety.flatMap((q) => (q.tZerwania === null ? [] : [{ t: q.tZerwania, x: p.x }])));
    zerwaneStrzemiona.push(...p.strzemiona.flatMap((q) => (q.tZerwania === null ? [] : [{ t: q.tZerwania, x: p.x }])));
  });
  grupuj('zerwaniePreta', zerwanePrety, zrywajaSie);
  grupuj('zerwanieStrzemienia', zerwaneStrzemiona, (n) => (n === 1 ? 'Zrywa się strzemię.' : 'Strzemiona zrywają się jedno po drugim.'));
  if (Number.isFinite(odpadlo)) wynik.push({ t: odpadlo, rodzaj: 'odpadaBeton', x: wynik[0]!.x, opis: 'Odpadają kawałki betonu.' });
  grupuj('uderzenie', zapis.chwile.filter((c) => c.rodzaj === 'uderzenie'), () => 'Belka uderza o podłogę.');
  grupuj('zsuniecie', zapis.chwile.filter((c) => c.rodzaj === 'zsuniecie'), () => 'Koniec belki zsuwa się z podpory.');
  const spadla = wynik.some((c) => c.rodzaj === 'uderzenie');
  wynik.push({ t: czas, rodzaj: 'spoczynek', x: wynik[0]!.x, opis: spadla ? 'Belka leży nieruchomo.' : 'Belka zatrzymała się nad podłogą.' });
  return wynik.sort((a, b) => a.t - b.t);
}
