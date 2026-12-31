import { wymagane } from '@strzemie/silnik/wspolne';
import { bezResztek, osiePodpory, przegubNaKoncu, skalaSil, type Model, type Rachunek } from '@strzemie/uklady';
import { czteryCyfry, texNazwy } from './zapis.ts';

type Punkt = readonly [number, number];

type Wiez = readonly [number, number, number];

const PODLOZE = 0;

const RZYMSKIE = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const ZNIKOME = 1e-6;

const NAJWIECEJ_Z_NUMEREM = 3;

const NIE_W_TEJ_KOLEJNOSCI = 10_000;

interface Polaczenie {
  a: number;
  b: number;
  wiezy: Wiez[];
  rodzaj: 'przegub' | 'podpora';
  wezel: string;
  punkt: Punkt;
}

export interface Tarcza {
  nazwa: string;
  prety: string[];
}

export interface KrokTarcz {
  opis: string;
  wezly: string[];
}

export interface Niezmiennosc {
  tarcze: Tarcza[];
  kroki: KrokTarcz[];
  dowiedziona: boolean;
}

const sila = ([x, y]: Punkt, [dx, dy]: Punkt): Wiez => [dx, dy, x * dy - y * dx];

const OBROT: Wiez = [0, 0, 1];

const rzad = (wiezy: readonly Wiez[], rozmiar: number): number => rzadWierszy(wiezy.map(([x, y, m]) => [x, y, m / rozmiar]));

function rzadWierszy(wiersze: readonly (readonly number[])[]): number {
  const w = wiersze.map((v) => [...v]);
  const kolumn = w[0]?.length ?? 0;
  let r = 0;

  for (let k = 0; k < kolumn; k++) {
    const naj = w.slice(r).reduce((n, v, i) => (Math.abs(v[k]!) > Math.abs(w[n]![k]!) ? i + r : n), r);

    if (r >= w.length || Math.abs(w[naj]![k]!) < ZNIKOME) continue;

    [w[r], w[naj]] = [w[naj]!, w[r]!];

    const glowny = w[r]!;

    for (let i = r + 1; i < w.length; i++) {
      const c = w[i]![k]! / glowny[k]!;

      w[i] = w[i]!.map((v, j) => v - c * glowny[j]!);
    }

    r++;
  }

  return r;
}

const wymien = (nazwy: readonly string[]): string => (nazwy.length > 1 ? `${nazwy.slice(0, -1).join(', ')} i ${nazwy.at(-1)}` : nazwy[0]!);

class Zbiory {
  readonly #rodzic: number[];

  constructor(ile: number) {
    this.#rodzic = Array.from({ length: ile }, (_, i) => i);
  }

  znajdz(i: number): number {
    let k = i;

    while (this.#rodzic[k] !== k) k = this.#rodzic[k]!;

    return k;
  }

  polacz(a: number, b: number): void {
    const [p, q] = [this.znajdz(a), this.znajdz(b)];

    this.#rodzic[Math.max(p, q)] = Math.min(p, q);
  }
}

interface Uklad {
  zbiory: Zbiory;
  polaczenia: Polaczenie[];
  rozmiar: number;
  wezlyPozaTarczami: string[];
}

const cialoPreta = (nr: number): number => nr + 1;

function zbudujPolaczenia(model: Model): Uklad {
  const zbiory = new Zbiory(model.prety.length + 1);
  const polaczenia: Polaczenie[] = [];
  const xs = model.wezly.flatMap((w) => [w.x, w.y]);
  const wezlyPozaTarczami: string[] = [];

  model.wezly.forEach(({ id, x, y, podpora }, w) => {
    const punkt: Punkt = [x, y];
    const konce = model.prety.flatMap((p) => (['od', 'do'] as const).flatMap((koniec) => (p[koniec] === w ? [{ p, koniec }] : [])));
    const zwykle = konce.filter(({ p, koniec }) => !przesuwny(p.konce, koniec));
    const sztywne = zwykle.filter(({ p, koniec }) => !przegubNaKoncu(p, koniec)).map(({ p }) => cialoPreta(p.nr));
    const przegubowe = zwykle.filter(({ p, koniec }) => przegubNaKoncu(p, koniec)).map(({ p }) => cialoPreta(p.nr));

    for (const c of sztywne) zbiory.polacz(sztywne[0]!, c);

    const wWezle = sztywne.length > 0 ? [sztywne[0]!, ...przegubowe] : przegubowe;
    const przegub: Wiez[] = [sila(punkt, [1, 0]), sila(punkt, [0, 1])];

    wWezle.forEach((a, i) => {
      for (const b of wWezle.slice(i + 1)) polaczenia.push({ a, b, wiezy: przegub, rodzaj: 'przegub', wezel: id, punkt });
    });

    if (konce.length > 0 && wWezle.length === 0) wezlyPozaTarczami.push(id);

    if (!podpora || wWezle.length === 0) return;

    const osie = osiePodpory(podpora);
    const kierunki: Punkt[] = osie ? [[osie[0]!, osie[1]!], [osie[3]!, osie[4]!]] : [[1, 0], [0, 1]];
    const trzyma = (['x', 'y'] as const).flatMap((r, k) => (podpora.wiezy[r] === 'wolny' ? [] : [sila(punkt, kierunki[k]!)]));
    const obrot = sztywne.length > 0 && podpora.wiezy.wokolZ !== 'wolny' ? [OBROT] : [];

    wWezle.forEach((b, i) => {
      const wiezy = i === 0 ? [...trzyma, ...obrot] : trzyma;

      if (wiezy.length > 0) polaczenia.push({ a: PODLOZE, b, wiezy, rodzaj: 'podpora', wezel: id, punkt });
    });
  });

  return { zbiory, polaczenia, wezlyPozaTarczami, rozmiar: Math.max(...xs) - Math.min(...xs) || 1 };
}

const przesuwny = (konce: readonly number[] | Float64Array, koniec: 'od' | 'do'): boolean => [0, 1, 2].some((k) => konce[k + (koniec === 'od' ? 0 : 6)] === 0);

function nazwijTarcze(model: Model, zbiory: Zbiory): Map<number, Tarcza> {
  const grupy = new Map<number, string[]>();

  for (const p of model.prety) {
    const korzen = zbiory.znajdz(p.nr + 1);

    if (korzen !== PODLOZE) grupy.set(korzen, [...(grupy.get(korzen) ?? []), p.dane.id]);
  }

  return new Map([...grupy].map(([korzen, prety], i) => [korzen, { nazwa: grupy.size === model.prety.length && grupy.size > NAJWIECEJ_Z_NUMEREM ? prety[0]! : RZYMSKIE[i] ?? String(i + 1), prety }]));
}

interface Lacznik {
  cialo: number;
  od: Polaczenie;
  do: Polaczenie;
}

interface Zlaczenie {
  x: number;
  y: number;
  wprost: Polaczenie[];
  laczniki: Lacznik[];
}

const punktowe = (p: Polaczenie): boolean => p.wiezy.length === 2;

const drugi = (p: Polaczenie, cialo: number): number => (p.a === cialo ? p.b : p.a);

function sasiedztwo({ zbiory, polaczenia }: Uklad): Map<number, Polaczenie[]> {
  const sasiedzi = new Map<number, Polaczenie[]>();

  for (const surowe of polaczenia) {
    const p = { ...surowe, a: zbiory.znajdz(surowe.a), b: zbiory.znajdz(surowe.b) };

    if (p.a === p.b) continue;

    for (const c of [p.a, p.b]) sasiedzi.set(c, [...(sasiedzi.get(c) ?? []), p]);
  }

  return sasiedzi;
}

function lacznikiMiedzy(x: number, y: number, sasiedzi: ReadonlyMap<number, Polaczenie[]>): Lacznik[] {
  const przyX = (sasiedzi.get(x) ?? []).filter((p) => punktowe(p) && drugi(p, x) !== y);

  return przyX.flatMap((od): Lacznik[] => {
    const cialo = drugi(od, x);
    const dalej = (sasiedzi.get(cialo) ?? []).find((p) => punktowe(p) && drugi(p, cialo) === y && p.wezel !== od.wezel);

    return dalej && cialo !== PODLOZE ? [{ cialo, od, do: dalej }] : [];
  });
}

const kierunek = ({ od, do: dokad }: Lacznik): Wiez => sila(od.punkt, [dokad.punkt[0] - od.punkt[0], dokad.punkt[1] - od.punkt[1]]);

const dlugosc = ([x, y]: Wiez): number => Math.hypot(x, y);

const jednostkowa = (w: Wiez): Wiez => {
  const L = dlugosc(w) || 1;

  return [w[0] / L, w[1] / L, w[2] / L];
};

function dopelnij(x: number, y: number, wprost: readonly Polaczenie[], laczniki: readonly Lacznik[], rozmiar: number): Zlaczenie | null {
  const [uzyte, dolozone]: [Polaczenie[], Lacznik[]] = [[], []];
  const wiezy: Wiez[] = [];
  const pomoze = (nowe: readonly Wiez[]) => rzad([...wiezy, ...nowe], rozmiar) > rzad(wiezy, rozmiar);

  for (const p of wprost.toSorted((a, b) => b.wiezy.length - a.wiezy.length)) {
    if (!pomoze(p.wiezy)) continue;

    uzyte.push(p);
    wiezy.push(...p.wiezy);
  }

  for (const l of laczniki) {
    const linia = jednostkowa(kierunek(l));

    if (rzad(wiezy, rozmiar) === 3 || dolozone.some((q) => q.cialo === l.cialo) || !pomoze([linia])) continue;

    dolozone.push(l);
    wiezy.push(linia);
  }

  return rzad(wiezy, rozmiar) === 3 ? { x, y, wprost: uzyte, laczniki: dolozone } : null;
}

function najprostsze(uklad: Uklad, rozmiary: ReadonlyMap<number, number>, odPodloza: boolean): Zlaczenie | null {
  const sasiedzi = sasiedztwo(uklad);
  const ciala = [...sasiedzi.keys()].toSorted((a, b) => a - b);
  let naj: { zlaczenie: Zlaczenie; ocena: number } | null = null;

  for (const x of ciala) {
    for (const y of ciala.filter((c) => c > x)) {
      const wprost = sasiedzi.get(x)!.filter((p) => drugi(p, x) === y);
      const zlaczenie = dopelnij(x, y, wprost, lacznikiMiedzy(x, y, sasiedzi), uklad.rozmiar);

      if (!zlaczenie) continue;

      const zPodlozem = [x, y].includes(PODLOZE);
      const ocena = 1000 * zlaczenie.laczniki.length + (zPodlozem === odPodloza ? 0 : NIE_W_TEJ_KOLEJNOSCI) - Math.max(rozmiary.get(x) ?? 0, rozmiary.get(y) ?? 0);

      if (!naj || ocena < naj.ocena) naj = { zlaczenie, ocena };
    }
  }

  return naj?.zlaczenie ?? null;
}

type WiezPary = { rodzaj: 'wprost'; linia: Wiez; polaczenie: Polaczenie } | { rodzaj: 'pret'; linia: Wiez; lacznik: Lacznik };

const wezlyWiezi = (w: WiezPary): string[] => (w.rodzaj === 'wprost' ? [w.polaczenie.wezel] : [w.lacznik.od.wezel, w.lacznik.do.wezel]);

const cialoWiezi = (w: WiezPary): number | null => (w.rodzaj === 'pret' ? w.lacznik.cialo : null);

interface Trojka {
  ciala: readonly [number, number, number];
  pary: { x: number; y: number; wiezi: readonly [WiezPary, WiezPary] }[];
}

function wieziPary([x, y, z]: readonly [number, number, number], sasiedzi: ReadonlyMap<number, Polaczenie[]>, zajete: ReadonlySet<number>, rozmiar: number): readonly [WiezPary, WiezPary] | null {
  const wprost = (sasiedzi.get(x) ?? []).flatMap((polaczenie) => (drugi(polaczenie, x) === y ? polaczenie.wiezy.map((linia): WiezPary => ({ rodzaj: 'wprost', linia, polaczenie })) : []));
  const przezPrety = lacznikiMiedzy(x, y, sasiedzi).flatMap((lacznik): WiezPary[] => (lacznik.cialo === z || zajete.has(lacznik.cialo) ? [] : [{ rodzaj: 'pret', linia: jednostkowa(kierunek(lacznik)), lacznik }]));
  const wszystkie = [...wprost, ...przezPrety];

  for (const [i, a] of wszystkie.entries()) {
    const b = wszystkie.slice(i + 1).find((q) => (cialoWiezi(q) === null || cialoWiezi(q) !== cialoWiezi(a)) && rzad([a.linia, q.linia], rozmiar) === 2);

    if (b) return [a, b];
  }

  return null;
}

const wzgledemPierwszej = (linia: Wiez, x: number, y: number, [, b, c]: readonly [number, number, number], rozmiar: number): number[] => {
  const wiersz = [linia[0], linia[1], linia[2] / rozmiar];
  const razy = (znak: number): number[] => wiersz.map((v) => znak * v);

  return [b, c].flatMap((cialo) => razy(Number(y === cialo) - Number(x === cialo)));
};

function trzyTarcze(uklad: Uklad): Trojka | null {
  const sasiedzi = sasiedztwo(uklad);
  const kolejno = [...sasiedzi.keys()].toSorted((a, b) => a - b);

  for (const [i, a] of kolejno.entries()) {
    for (const [j, b] of kolejno.slice(i + 1).entries()) {
      for (const c of kolejno.slice(i + j + 2)) {
        const ciala = [a, b, c] as const;
        const zajete = new Set<number>();
        const pary: Trojka['pary'] = [];

        for (const uporzadkowane of [[a, b, c], [b, c, a], [a, c, b]] as const) {
          const [x, y] = uporzadkowane;
          const wiezi = wieziPary(uporzadkowane, sasiedzi, zajete, uklad.rozmiar);

          if (!wiezi) break;
          pary.push({ x, y, wiezi });

          for (const w of wiezi) if (w.rodzaj === 'pret') zajete.add(w.lacznik.cialo);
        }

        if (pary.length === 3 && rzadWierszy(pary.flatMap((p) => p.wiezi.map((w) => wzgledemPierwszej(w.linia, p.x, p.y, ciala, uklad.rozmiar)))) === 6) return { ciala, pary };
      }
    }
  }

  return null;
}

const wspolnyWezel = ([p, q]: readonly [WiezPary, WiezPary]): string | undefined => {
  const wDrugiej = wezlyWiezi(q);

  return wezlyWiezi(p).find((w) => wDrugiej.includes(w));
};

function gdziePrzegub(wiezi: readonly [WiezPary, WiezPary]): string {
  const [p, q] = wiezi;
  const wspolny = wspolnyWezel(wiezi);

  if (wspolny) return `przegub ${wspolny}`;
  const [[a, b, m], [c, d, n]] = [p.linia, q.linia];
  const w = a * d - b * c;

  if (Math.abs(w) < ZNIKOME) return 'są równoległe, więc przegub leży w nieskończoności';

  return `przecinają się w x = ${czteryCyfry((c * m - a * n) / -w)}, y = ${czteryCyfry((d * m - b * n) / -w)} m i tam jest przegub fikcyjny`;
}

function opiszTrojke({ ciala, pary }: Trojka, nazwa: (cialo: number) => string): KrokTarcz {
  const jedna = (w: WiezPary): string => (w.rodzaj === 'wprost' ? opisWiezi(w.polaczenie) : nazwa(w.lacznik.cialo));

  const zdania = pary.map(({ x, y, wiezi }) => {
    const [pierwsza, druga] = wiezi.map(jedna);
    const poczatek = `${nazwa(x)} i ${nazwa(y)}`;

    return pierwsza === druga ? `${poczatek}: ${pierwsza}` : `${poczatek}: ${pierwsza} i ${druga}, ${gdziePrzegub(wiezi)}`;
  });

  return {
    opis: `Trzy części: ${wymien(ciala.map(nazwa))}. Każde dwie łączą dwie więzi, które działają jak przegub. ${zdania.map((z) => `${z.charAt(0).toUpperCase()}${z.slice(1)}.`).join(' ')} Te trzy przeguby nie leżą na jednej prostej.`,
    wezly: [...new Set(pary.flatMap((p) => p.wiezi.flatMap(wezlyWiezi)))],
  };
}

const opisWiezi = (p: Polaczenie): string => {
  if (p.rodzaj === 'przegub') return `przegub ${p.wezel}`;

  if (p.wiezy.length === 3 || p.wiezy.includes(OBROT)) return `utwierdzenie w ${p.wezel}`;

  return punktowe(p) ? `podpora nieprzesuwna w ${p.wezel}` : `podpora przesuwna w ${p.wezel}`;
};

function warunek({ wprost, laczniki }: Zlaczenie): string {
  const przeguby = [...new Set([...wprost.filter(punktowe), ...laczniki.flatMap((l) => [l.od, l.do])].map((p) => p.wezel))];
  const [pierwszy] = wprost;

  if (wprost.length === 1 && laczniki.length === 0) return 'Utwierdzenie odbiera wszystkie trzy ruchy.';

  if (wprost.length === 1 && punktowe(pierwszy!) && laczniki.length === 1) return `Przeguby ${wymien(przeguby)} nie leżą na jednej prostej.`;

  if (wprost.length === 2 && laczniki.length === 0 && wprost.every(punktowe)) return 'Dwa przeguby w różnych miejscach to aż cztery więzi.';

  if (pierwszy && punktowe(pierwszy) && laczniki.length === 0) return `Kierunek drugiej więzi nie przechodzi przez ${pierwszy.wezel}.`;

  return 'Kierunki tych więzi nie przecinają się w jednym punkcie i nie są równoległe.';
}

function opisz(z: Zlaczenie, nazwa: (cialo: number) => string): KrokTarcz {
  const wiezi = [...z.wprost.map(opisWiezi), ...z.laczniki.map((l) => `${nazwa(l.cialo)} między ${l.od.wezel} i ${l.do.wezel}`)];
  const [x, y] = [nazwa(z.x), nazwa(z.y)];

  return {
    opis: `${x[0]!.toUpperCase()}${x.slice(1)} i ${y}: ${wiezi.length > 1 ? 'łączą' : 'łączy'} je ${wymien(wiezi)}. ${warunek(z)}`,
    wezly: [...new Set([...z.wprost.map((p) => p.wezel), ...z.laczniki.flatMap((l) => [l.od.wezel, l.do.wezel])])],
  };
}

interface Zlaczone {
  krok: KrokTarcz;
  razem: number[];
}

function zTrzechTarcz(uklad: Uklad, nazwa: (cialo: number) => string): Zlaczone | null {
  const trojka = trzyTarcze(uklad);

  return trojka && { krok: opiszTrojke(trojka, nazwa), razem: [...trojka.ciala, ...trojka.pary.flatMap((p) => p.wiezi.flatMap((w) => (w.rodzaj === 'pret' ? [w.lacznik.cialo] : [])))] };
}

export function niezmiennosc(model: Model, nazwaCiala: ((prety: readonly string[]) => string) | null = null): Niezmiennosc | null {
  if (model.ruchy.filter(Boolean).length > 3 || model.laczniki.length > 0) return null;

  const uklad = zbudujPolaczenia(model);
  const nazwy = nazwijTarcze(model, uklad.zbiory);
  const samePrety = nazwy.size === model.prety.length && nazwy.size > NAJWIECEJ_Z_NUMEREM;
  const skladniki = new Map<number, number[]>([[PODLOZE, []], ...[...nazwy.keys()].map((k): [number, number[]] => [k, [k]])]);
  const kroki: KrokTarcz[] = [];
  const nazwijCialo = ({ prety, nazwa: numer }: Tarcza): string => nazwaCiala?.(prety) ?? `${samePrety ? 'pręt' : 'tarcza'} ${numer}`;
  const jedna = (cialo: number): string => nazwijCialo(wymagane(nazwy.get(cialo), `nazwa tarczy ${cialo}`));

  const nazwa = (cialo: number): string => {
    const czesci = skladniki.get(cialo)!;

    if (cialo === PODLOZE) return czesci.length === 0 ? 'podłoże' : 'to, co już stoi';

    return czesci.length === 1 ? jedna(czesci[0]!) : 'sztywna część';
  };

  for (let zostalo = nazwy.size; zostalo > 0; zostalo--) {
    const rozmiary = new Map([...skladniki].map(([k, v]) => [k, v.length]));
    const z = najprostsze(uklad, rozmiary, !samePrety);
    const zlaczone = z ? { krok: opisz(z, nazwa), razem: [z.x, z.y, ...z.laczniki.map((l) => l.cialo)] } : zTrzechTarcz(uklad, nazwa);

    if (!zlaczone) break;
    const { krok, razem } = zlaczone;
    kroki.push(krok);
    const czesci = razem.flatMap((c) => skladniki.get(c)!);

    for (const c of razem) {
      uklad.zbiory.polacz(razem[0]!, c);
      skladniki.delete(c);
    }

    skladniki.set(uklad.zbiory.znajdz(razem[0]!), czesci);
  }

  return { tarcze: [...nazwy.values()], kroki, dowiedziona: skladniki.size === 1 && uklad.wezlyPozaTarczami.length === 0 };
}

export interface SilaWPrzegubie {
  wezel: string;
  tarcza: string;
  H: number;
  V: number;
  symbole: { H: string; V: string };
}

export function silyWPrzegubach(r: Rachunek): SilaWPrzegubie[] {
  const { model } = r.wynik;
  const opis = niezmiennosc(model);
  const skala = skalaSil(r.wynik, r.stan);

  if (!opis || opis.tarcze.length < 2) return [];

  return model.wezly.flatMap(({ id }, w): SilaWPrzegubie[] => {
    const wWezle = opis.tarcze.filter(({ prety }) => model.prety.some((p) => prety.includes(p.dane.id) && (p.od === w || p.do === w)));

    if (wWezle.length < 2) return [];

    return wWezle.map(({ nazwa, prety }) => {
      let [H, V] = [0, 0];

      for (const { nr, od, do: dokad, osie, dane } of model.prety) {
        if (!prety.includes(dane.id)) continue;

        for (const start of [...(od === w ? [0] : []), ...(dokad === w ? [6] : [])]) {
          const k = r.stan.konce.subarray(12 * nr + start, 12 * nr + start + 3);

          H += osie[0]! * k[0]! + osie[3]! * k[1]! + osie[6]! * k[2]!;
          V += osie[1]! * k[0]! + osie[4]! * k[1]! + osie[7]! * k[2]!;
        }
      }

      const indeks = String.raw`_{${texNazwy(id)}}^{${texNazwy(nazwa)}}`;

      return { wezel: id, tarcza: nazwa, H: bezResztek(H, skala), V: bezResztek(V, skala), symbole: { H: `H${indeks}`, V: `V${indeks}` } };
    });
  });
}
