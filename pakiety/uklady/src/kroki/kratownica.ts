/**
 * Kratownica tak, jak liczy się ją na kartce: metodą węzłów po kolei od węzła, w którym zostały najwyżej dwie niewiadome, i metodą Rittera
 * dla jednego wybranego pręta. Obie biorą reakcje z równowagi całości, a wyniki muszą wyjść takie same jak z układu równań.
 */
import { Z_MECHANIKI, type Krok } from '@strzemie/silnik';
import type { Policzony } from '../wyniki.ts';
import { czysty, indeks, razem, wymien, zapisz, type Wyraz } from './zapis.ts';
import { dzialaniaNaWezel, miejsceWezla, momentWzgledem, reakcjeUkladu, wypadkoweObciazen, type Dzialanie, type Rachunek, type Trojka } from './sily.ts';
import { jestKratownica, type Czesc, type Rozdzial } from './rownowaga.ts';

const symbolSily = (id: string): string => `N_{${indeks(id)}}`;
const skalarnie = (a: Trojka, b: Trojka): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const krzyz = (a: Trojka, b: Trojka): Trojka => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dlugosc = (a: Trojka): number => Math.hypot(...a);

/** Dlaczego tej metody nie da się tu użyć. null = da się. */
function przeszkoda({ wynik }: Rachunek): string | null {
  const { model, obciazenia: { przypadki }, wyznaczalnosc } = wynik;
  if (!jestKratownica(wynik)) return 'To nie jest kratownica, bo część prętów się zgina.';
  if (przypadki.some((p) => p.prety.some((o) => o && (o.skoki || o.ciagle)))) return 'Część obciążeń leży na prętach. Metoda węzłów potrzebuje sił w węzłach, więc przenieś je tam, na przykład po połowie na każdy koniec pręta.';
  if (wyznaczalnosc.stopien > 0) return 'Kratownica jest statycznie niewyznaczalna, więc sama równowaga węzłów nie wystarcza.';
  return model.laczniki.length > 0 ? 'Węzły są połączone łącznikami, a tej metody nie da się wtedy przeprowadzić węzeł po węźle.' : null;
}

const rodzajSily = (N: number, skala: number): string => (Math.abs(N) < 1e-6 * skala ? 'Pręt zerowy: przy tym obciążeniu niczego nie przenosi.' : N > 0 ? 'Pręt rozciągany.' : 'Pręt ściskany.');

/** Kierunek od węzła wzdłuż pręta. Rozciągany pręt ciągnie węzeł w tę stronę. */
function odWezla({ model }: Policzony, nr: number, w: number): Trojka {
  const p = model.prety[nr]!;
  const s = p.od === w ? 1 : -1;
  return [s * p.osie[0]!, s * p.osie[1]!, s * p.osie[2]!];
}

const OSIE: readonly { os: Trojka; symbol: string }[] = [
  { os: [1, 0, 0], symbol: String.raw`\sum X = 0` }, { os: [0, 1, 0], symbol: String.raw`\sum Y = 0` }, { os: [0, 0, 1], symbol: String.raw`\sum Z = 0` },
];

/** Oś, na którą rzutujemy siły, żeby z niewiadomych została tylko siła pręta `a`. null = takiej nie ma, bo pręty leżą na jednej prostej albo w jednej płaszczyźnie. */
function rzut(a: Trojka, inne: readonly Trojka[], nazwy: readonly string[]): { os: Trojka; wzor: string } | null {
  const zwykle = OSIE.filter(({ os }) => inne.every((b) => Math.abs(skalarnie(os, b)) < 1e-9) && Math.abs(skalarnie(os, a)) > 1e-3).sort((p, q) => Math.abs(skalarnie(q.os, a)) - Math.abs(skalarnie(p.os, a)))[0];
  if (zwykle) return { os: zwykle.os, wzor: zwykle.symbol };
  const n: Trojka = inne.length === 1 ? krzyz(krzyz(inne[0]!, a), inne[0]!) : krzyz(inne[0]!, inne[1]!);
  const d = dlugosc(n);
  if (d < 1e-6) return null;
  const os = n.map((v) => v / d) as Trojka;
  const rzutA = skalarnie(os, a);
  if (Math.abs(rzutA) < 1e-6) return null;
  // Zwrot osi taki, żeby niewiadoma miała plus.
  return { os: rzutA < 0 ? (os.map((v) => -v) as Trojka) : os, wzor: String.raw`\sum P_{\perp ${nazwy.map(indeks).join(',')}} = 0` };
}

export function rozdzialMetodyWezlow(r: Rachunek): Rozdzial | null {
  const { wynik } = r;
  if (!jestKratownica(wynik)) return null;
  const baza = { id: 'metodaWezlow', tytul: 'Siły metodą węzłów' } as const;
  const uwaga = przeszkoda(r);
  if (uwaga) return { ...baza, uwaga, czesci: [] };
  const { model } = wynik;
  const plaska = !model.ruchy[2];
  const najwiecej = plaska ? 2 : 3;
  const wWezle = model.wezly.map((_, w) => model.prety.flatMap((p) => (p.od === w || p.do === w ? [p.nr] : [])));
  const znane = new Map<number, number>();
  const zewnetrzne = model.wezly.map((_, w) => dzialaniaNaWezel(r, w).filter((d) => d.co !== 'pret'));
  const skala = Math.max(1e-3, ...zewnetrzne.flat().map((d) => dlugosc(d.sila)));
  const czesci: Czesc[] = [];
  const zostaly = new Set(model.wezly.map((_, w) => w).filter((w) => wWezle[w]!.length > 0));
  const ile = (w: number) => wWezle[w]!.filter((p) => !znane.has(p)).length;
  while (znane.size < model.prety.length) {
    const gotowe = [...zostaly].filter((w) => ile(w) > 0 && ile(w) <= najwiecej).sort((a, b) => ile(a) - ile(b));
    let ruszylo = false;
    for (const w of gotowe) {
      const czesc = zWezla(r, w, wWezle[w]!, znane, zewnetrzne[w]!, skala);
      if (!czesc) continue;
      czesci.push(czesc);
      zostaly.delete(w);
      ruszylo = true;
      break;
    }
    if (!ruszylo) break;
  }
  const brakuje = model.prety.filter((p) => !znane.has(p.nr)).map((p) => p.dane.id);
  return {
    ...baza, czesci,
    uwaga: brakuje.length === 0 ? null : `Dalej w każdym węźle są ${plaska ? 'co najmniej trzy' : 'co najmniej cztery'} niewiadome. Policz jeden z prętów ${wymien(brakuje.slice(0, 4))} metodą Rittera i wróć do węzłów.`,
  };
}

function zWezla({ wynik }: Rachunek, w: number, prety: readonly number[], znane: Map<number, number>, zewnetrzne: readonly Dzialanie[], skala: number): Czesc | null {
  const { model } = wynik;
  const szukane = prety.filter((p) => !znane.has(p));
  const id = (p: number) => model.prety[p]!.dane.id;
  const kierunki = new Map(prety.map((p) => [p, odWezla(wynik, p, w)]));
  const plan = szukane.map((p) => {
    const inne = szukane.filter((q) => q !== p);
    return { p, rzut: rzut(kierunki.get(p)!, inne.map((q) => kierunki.get(q)!), inne.map(id)) };
  });
  if (plan.some((q) => !q.rzut)) return null;
  const wezel = model.wezly[w]!.id;
  // Najpierw równania z samą osią x albo y, bo po nich druga niewiadoma też wychodzi ze zwykłej sumy.
  const kolejne = plan.sort((a, b) => Number(a.rzut!.wzor.includes('perp')) - Number(b.rzut!.wzor.includes('perp')));
  const policzone = new Map(znane);
  const kroki = kolejne.map(({ p }): Krok => {
    const inne = szukane.filter((q) => q !== p && !policzone.has(q));
    const { os, wzor } = rzut(kierunki.get(p)!, inne.map((q) => kierunki.get(q)!), inne.map(id))!;
    const reszta: Wyraz[] = [
      ...zewnetrzne.map((d) => ({ symbol: null, wartosc: skalarnie(d.sila, os), mnoznik: null })),
      ...prety.filter((q) => policzone.has(q)).map((q) => ({ symbol: null, wartosc: policzone.get(q)!, mnoznik: skalarnie(kierunki.get(q)!, os) })),
    ].filter((q) => Math.abs(razem(q)) > 1e-7 * skala);
    const przy = skalarnie(kierunki.get(p)!, os);
    const N = czysty(-reszta.reduce((s, q) => s + razem(q), 0) / przy, [...reszta, { symbol: null, wartosc: skala, mnoznik: null }]);
    policzone.set(p, N);
    return {
      symbol: symbolSily(id(p)), nazwa: `Pręt ${id(p)}`, jednostka: 'kN', ...Z_MECHANIKI, wynik: N, wzor,
      opis: `${rodzajSily(N, skala)} ${wzor.includes('perp') ? `Siły rzutujemy na prostą prostopadłą do ${inne.length === 1 ? 'pręta' : 'prętów'} ${wymien(inne.map(id))}, więc ${inne.length === 1 ? 'jego siła wypada' : 'ich siły wypadają'} z równania.` : `Równowaga węzła ${wezel}. Siły prętów zakładamy jako rozciągające, czyli od węzła.`}`,
      podstawienie: `${zapisz([{ symbol: symbolSily(id(p)), wartosc: 1, mnoznik: przy }, ...reszta])} = 0`,
    };
  });
  for (const p of szukane) znane.set(p, policzone.get(p)!);
  return {
    nazwa: `Węzeł ${wezel}`, wezly: [wezel], prety: prety.map(id), kroki,
    sily: [...zewnetrzne, ...prety.map((p): Dzialanie => {
      const N = policzone.get(p)!;
      return { co: 'pret', id: id(p), nazwa: `Pręt ${id(p)}`, gdzie: miejsceWezla(model, w), sila: kierunki.get(p)!.map((v) => v * N) as Trojka, moment: [0, 0, 0] };
    })],
  };
}

// --- Ritter ---

/** Przekrój Rittera przez jeden pręt i dwa inne. */
export interface PrzekrojRittera {
  /** Przecięte pręty, najpierw ten, którego siły szukamy. */
  ciecie: string[];
  /** Punkt, w którym przecinają się pozostałe dwa. null = są równoległe i liczymy z sumy rzutów. */
  punkt: { x: number; y: number } | null;
  czesc: Czesc;
}

export interface BezPrzekroju {
  powod: string;
}

/** Siła jednego pręta z równowagi odciętej części. */
export function przekrojRittera(r: Rachunek, idPreta: string): PrzekrojRittera | BezPrzekroju {
  const { wynik } = r;
  const { model } = wynik;
  const uwaga = przeszkoda(r);
  if (uwaga) return { powod: uwaga };
  if (model.ruchy[2]) return { powod: 'Metoda Rittera przecina trzy pręty w jednej płaszczyźnie, a ta kratownica jest przestrzenna.' };
  const szukany = model.numerPreta.get(idPreta)!;
  const reakcje = reakcjeUkladu(r);
  const obciazone = new Set([...reakcje.map((q) => model.numerWezla.get(q.id)!), ...model.wezly.flatMap((_, w) => (dzialaniaNaWezel(r, w).some((d) => d.co === 'obciazenie') ? [w] : []))]);
  let naj: { ciecie: [number, number, number]; lewa: Set<number>; ocena: number } | null = null;
  const n = model.prety.length;
  for (let b = 0; b < n; b++) {
    if (b === szukany) continue;
    for (let c = b + 1; c < n; c++) {
      if (c === szukany) continue;
      const czesci = podziel(wynik, [szukany, b, c]);
      if (!czesci) continue;
      const [p, q] = czesci;
      // Odcięcie jednego węzła to metoda węzłów. Bierzemy część z mniejszą liczbą sił.
      if (p.size < 2 || q.size < 2 || !ramie(wynik, szukany, b, c)) continue;
      const sil = (s: Set<number>) => [...s].filter((w) => obciazone.has(w)).length;
      const lewa = sil(p) <= sil(q) ? p : q;
      const ocena = (pionowy(wynik, [szukany, b, c]) ? 0 : 1000) + sil(lewa) + 0.01 * lewa.size;
      if (!naj || ocena < naj.ocena - 1e-9) naj = { ciecie: [szukany, b, c], lewa, ocena };
    }
  }
  if (!naj) return { powod: `Pręta ${idPreta} nie da się przeciąć razem tylko z dwoma innymi tak, żeby kratownica rozpadła się na dwie części. Policz go metodą węzłów.` };
  return zapiszPrzekroj(r, naj.ciecie, naj.lewa);
}

/** Dwie części kratownicy po przecięciu prętów. null = nie rozpada się na dwie albo któryś pręt łączy tę samą część. */
function podziel({ model: { prety, wezly } }: Policzony, ciecie: readonly number[]): [Set<number>, Set<number>] | null {
  const rodzic = wezly.map((_, i) => i);
  const znajdz = (i: number): number => { while (rodzic[i] !== i) i = rodzic[i] = rodzic[rodzic[i]!]!; return i; };
  const zajete = new Set<number>();
  for (const p of prety) {
    zajete.add(p.od).add(p.do);
    if (!ciecie.includes(p.nr)) rodzic[znajdz(p.od)] = znajdz(p.do);
  }
  const grupy = new Map<number, Set<number>>();
  for (const w of zajete) {
    const g = znajdz(w);
    if (!grupy.has(g)) grupy.set(g, new Set());
    grupy.get(g)!.add(w);
  }
  if (grupy.size !== 2 || ciecie.some((c) => znajdz(prety[c]!.od) === znajdz(prety[c]!.do))) return null;
  return [...grupy.values()] as [Set<number>, Set<number>];
}

/** Czy wszystkie trzy pręty przecina jedna pionowa linia, czyli leżą w jednym polu. Taki przekrój rysuje się na zajęciach. */
function pionowy({ model: { prety, wezly } }: Policzony, ciecie: readonly number[]): boolean {
  const x = ciecie.map((c) => [wezly[prety[c]!.od]!.x, wezly[prety[c]!.do]!.x]);
  return Math.max(...x.map((q) => Math.min(...q))) < Math.min(...x.map((q) => Math.max(...q))) - 1e-6;
}

interface Ramie {
  /** Punkt przecięcia pozostałych prętów albo kierunek prostopadły do nich, gdy są równoległe. */
  punkt: Trojka | null;
  os: Trojka | null;
}

function ramie({ model }: Policzony, szukany: number, b: number, c: number): Ramie | null {
  const prosta = (p: number) => { const q = model.prety[p]!; return { a: miejsceWezla(model, q.od), e: [q.osie[0]!, q.osie[1]!, 0] as Trojka }; };
  const [s, p, q] = [prosta(szukany), prosta(b), prosta(c)];
  const det = p.e[0] * q.e[1] - p.e[1] * q.e[0];
  if (Math.abs(det) < 1e-9) {
    const os: Trojka = [-p.e[1], p.e[0], 0];
    return Math.abs(skalarnie(os, s.e)) < 1e-6 ? null : { punkt: null, os };
  }
  const t = ((q.a[0] - p.a[0]) * q.e[1] - (q.a[1] - p.a[1]) * q.e[0]) / det;
  const punkt: Trojka = [p.a[0] + t * p.e[0], p.a[1] + t * p.e[1], 0];
  // Pręt przechodzący przez ten punkt nie ma ramienia, więc jego siły tak się nie znajdzie.
  const r = Math.abs((s.a[0] - punkt[0]) * s.e[1] - (s.a[1] - punkt[1]) * s.e[0]);
  return r < 1e-6 ? null : { punkt, os: null };
}

function zapiszPrzekroj(r: Rachunek, ciecie: readonly [number, number, number], czesc: ReadonlySet<number>): PrzekrojRittera {
  const { wynik } = r;
  const { model } = wynik;
  const [szukany, b, c] = ciecie;
  const { punkt, os } = ramie(wynik, szukany, b, c)!;
  const id = (p: number) => model.prety[p]!.dane.id;
  const nazwy = [...czesc].map((w) => model.wezly[w]!.id);
  const sily: Dzialanie[] = [
    ...reakcjeUkladu(r).filter((q) => nazwy.includes(q.id)), ...wypadkoweObciazen(r).filter((q) => model.uklad.obciazenia.some((o) => o.id === q.id && 'wezel' in o && nazwy.includes(o.wezel))),
  ];
  // Siła pręta zaczepiona w węźle odciętej części, skierowana na zewnątrz, bo zakładamy rozciąganie.
  const koniec = czesc.has(model.prety[szukany]!.od) ? model.prety[szukany]!.od : model.prety[szukany]!.do;
  const e = odWezla(wynik, szukany, koniec);
  const jednostkowa: Dzialanie = { co: 'pret', id: id(szukany), nazwa: '', gdzie: miejsceWezla(model, koniec), sila: e, moment: [0, 0, 0] };
  const zgodnieZZegarem = (d: Dzialanie) => -momentWzgledem(d, punkt!)[2];
  const przy = punkt ? zgodnieZZegarem(jednostkowa) : skalarnie(e, os!);
  const reszta: Wyraz[] = sily.flatMap((d): Wyraz[] => {
    if (!punkt) return [{ symbol: null, wartosc: skalarnie(d.sila, os!), mnoznik: null }];
    // Siła pozioma i pionowa osobno, każda ze swoim ramieniem, tak jak mierzy się je na rysunku.
    return [
      { symbol: null, wartosc: d.sila[1], mnoznik: punkt[0] - d.gdzie[0] }, { symbol: null, wartosc: d.sila[0], mnoznik: d.gdzie[1] - punkt[1] }, { symbol: null, wartosc: -d.moment[2], mnoznik: null },
    ];
  }).filter((q) => Math.abs(razem(q)) > 1e-7);
  const N = czysty(-reszta.reduce((s, q) => s + razem(q), 0) / przy, reszta);
  const wezelWPunkcie = punkt && model.wezly.find((w) => Math.hypot(w.x - punkt[0], w.y - punkt[1]) < 1e-6);
  const pozioma = os && Math.abs(os[1]) > 1 - 1e-9;
  const wzor = punkt ? String.raw`\sum M_{${wezelWPunkcie ? indeks(wezelWPunkcie.id) : 'R'}} = 0` : pozioma ? String.raw`\sum Y = 0` : Math.abs(os![0]) > 1 - 1e-9 ? String.raw`\sum X = 0` : String.raw`\sum P_{\perp ${indeks(id(b))}} = 0`;
  const znak = Math.sign(przy);
  return {
    ciecie: ciecie.map(id), punkt: punkt && { x: punkt[0], y: punkt[1] },
    czesc: {
      nazwa: `Przekrój przez pręty ${wymien(ciecie.map(id))}`, wezly: nazwy, prety: model.prety.filter((p) => czesc.has(p.od) && czesc.has(p.do)).map((p) => p.dane.id), sily,
      kroki: [{
        symbol: symbolSily(id(szukany)), nazwa: `Pręt ${id(szukany)}`, jednostka: 'kN', ...Z_MECHANIKI, wynik: N, wzor,
        opis: `${rodzajSily(N, Math.max(1e-3, ...sily.map((d) => dlugosc(d.sila))))} ${punkt
          ? `Pręty ${id(b)} i ${id(c)} przecinają się ${wezelWPunkcie ? `w węźle ${wezelWPunkcie.id}` : 'w punkcie R'}, więc w sumie momentów względem niego ich siły wypadają.`
          : `Pręty ${id(b)} i ${id(c)} są równoległe, więc w sumie sił w kierunku prostopadłym do nich wypadają.`}`,
        podstawienie: `${zapisz([{ symbol: symbolSily(id(szukany)), wartosc: 1, mnoznik: znak * przy }, ...reszta.map((q) => ({ ...q, wartosc: znak * q.wartosc }))])} = 0`,
      }],
    },
  };
}
