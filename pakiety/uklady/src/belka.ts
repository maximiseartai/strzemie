/**
 * Belka i układ to dwa zapisy tej samej rzeczy. `ukladZBelki` zamienia projekt belki na układ, `belkaZUkladu` składa go z powrotem,
 * a `przypadkiElementu` oddaje siły z układu w postaci, którą biorą kombinacje i sprawdzenia żelbetu w silniku.
 */
import {
  ID_CIEZARU_WLASNEGO, ID_OSIADANIA, obrotBelki, przestrzenBelki, trzyma, zaokraglijX, type Model as ModelBelki, type Obciazenie, type Podpora, type Projekt, type Przypadek, type PrzegubBelki,
  type Reakcja, type Tablica,
} from '@strzemie/silnik';
import { osiePodpory, wiersz } from './osie.ts';
import { RUCHY, zUklad, type ElementBelka, type ElementPretow, type ElementUkladu, type KoniecPreta, type ObciazenieUkladu, type PodporaWezla, type Pret, type Ruch, type Uklad, type Wezel } from './schemat.ts';
import { wolneRuchy } from './statyka/niezmiennosc.ts';
import type { Stan } from './statyka/rozwiaz.ts';
import { policzUklad } from './policz.ts';
import { wStacjach, type Policzony } from './wyniki.ts';

const [MATERIAL, PRZEKROJ, ELEMENT] = ['beton', 'przekroj', 'belka'];
const BEZ_WIEZI: PodporaWezla['wiezy'] = { x: 'wolny', y: 'wolny', z: 'wolny', wokolX: 'wolny', wokolY: 'wolny', wokolZ: 'wolny' };

/** Nazwa, której jeszcze nie ma. */
function nowaNazwa(zajete: Set<string>, nazwa: string): string {
  let wynik = nazwa;
  for (let nr = 2; zajete.has(wynik); nr++) wynik = `${nazwa}-${nr}`;
  zajete.add(wynik);
  return wynik;
}

/**
 * Układ tej samej belki. Podpory, przeguby i końce stają się węzłami, każde obciążenie dostaje własny przypadek, a zbrojenie i środowisko
 * idą do elementu. Ruchy, których podpory nie trzymają, a obciążenia nie wymuszają, są wyłączone, bo belka też ich nie liczy.
 */
export function ukladZBelki(projekt: Projekt): Uklad {
  const { belka, materialy, srodowisko: { wiekObciazenia, ...srodowisko } } = projekt;
  const L = zaokraglijX(belka.dlugosc);
  const obrot = obrotBelki(projekt);
  // Podpory belki obróconej trzymają ją w kierunkach jej przekroju.
  const osie = obrot === 0 ? {} : { obrot: { x: -obrot } };
  const zajete = new Set<string>();
  const wezly: Wezel[] = belka.podpory.map((p) => ({
    id: nowaNazwa(zajete, p.id), x: zaokraglijX(p.x), y: 0, z: 0,
    podpora: {
      wiezy: {
        x: p.wiezy.wzdluz, y: p.wiezy.pion, wokolZ: p.wiezy.obrot, wokolX: p.blokujeSkrecanie ? 'zablokowany' : 'wolny',
        z: p.wBok?.przesuw ?? p.wiezy.pion, wokolY: p.wBok?.obrot ?? p.wiezy.obrot,
      },
      ...osie, szerokosc: p.szerokosc, ...(p.zakotwienie !== undefined && { zakotwienie: p.zakotwienie }), ...(p.kotwa !== undefined && { kotwa: p.kotwa }),
    },
  }));
  const wMiejscu = (x: number, nazwa: string): Wezel => {
    let w = wezly.find((q) => q.x === x);
    if (!w) wezly.push((w = { id: nowaNazwa(zajete, nazwa), x, y: 0, z: 0, ...(obrot !== 0 && { podpora: { wiezy: BEZ_WIEZI, ...osie } }) }));
    return w;
  };
  const przeguby = new Map((belka.przeguby ?? []).map((g) => [wMiejscu(zaokraglijX(g.x), g.id).id, g.zwalnia]));
  wMiejscu(0, 'poczatek');
  wMiejscu(L, 'koniec');
  const poKolei = wezly.toSorted((a, b) => a.x - b.x);
  const prety = poKolei.slice(1).map((b, i): Pret => {
    const z = przeguby.get(b.id);
    const koniecDo: KoniecPreta = { ...(z?.pion && { pion: 'wolny' }), ...(z?.wzdluz && { wzdluz: 'wolny' }), ...(z?.obrot && { obrot: 'wolny', obrotWBok: 'wolny' }) };
    // Łyżwa puszcza belkę tak samo w bok.
    if (z?.pion) koniecDo.bok = 'wolny';
    return { id: `p${i + 1}`, od: poKolei[i]!.id, do: b.id, przekroj: PRZEKROJ, material: MATERIAL, ...(obrot !== 0 && { obrot }), ...(z && { koniecDo }) };
  });
  const ciag = prety.map((p) => p.id);

  const przypadki: Uklad['przypadki'] = [];
  const obciazenia: ObciazenieUkladu[] = [];
  const idPrzypadkow = new Set<string>();
  if (projekt.ciezarWlasny) przypadki.push({ id: nowaNazwa(idPrzypadkow, ID_CIEZARU_WLASNEGO), nazwa: 'Ciężar własny', dzialanie: 'G', ciezarWlasny: true });
  if (belka.podpory.some((p) => p.osiadanie !== 0)) {
    const przypadek = nowaNazwa(idPrzypadkow, ID_OSIADANIA);
    przypadki.push({ id: przypadek, nazwa: 'Osiadanie podpór', dzialanie: 'G' });
    // Podpora schodzi w pionie, a w osiach obróconego przekroju to także ruch w bok.
    const pion = osiePodpory(osie);
    belka.podpory.forEach((p, i) => {
      if (p.osiadanie === 0) return;
      const ruch = pion ? { y: -p.osiadanie * wiersz(pion, 1)[1], z: -p.osiadanie * wiersz(pion, 2)[1] } : { y: -p.osiadanie };
      obciazenia.push({ id: `${ID_OSIADANIA}-${wezly[i]!.id}`, przypadek, rodzaj: 'osiadanie', wezel: wezly[i]!.id, ruch });
    });
  }
  for (const o of projekt.obciazenia) {
    const { dzialanie, nazwa, ...reszta } = o;
    const id = nowaNazwa(idPrzypadkow, o.id);
    const obustronny = 'obustronne' in reszta ? reszta.obustronne : undefined;
    if ('obustronne' in reszta) delete reszta.obustronne;
    przypadki.push({ id, nazwa, dzialanie, ...(obustronny !== undefined && { obustronny }) });
    obciazenia.push({ ...reszta, id, przypadek: id, prety: ciag } as ObciazenieUkladu);
  }
  if (przypadki.length === 0) przypadki.push({ id: 'bez-obciazen', nazwa: 'Bez obciążeń', dzialanie: 'G' });

  const { beton, betonZBadan, kruszywo, rodzajKruszywa, ciezar, cement, stalPodluzna, stalStrzemion } = materialy;
  const element: ElementBelka = {
    id: ELEMENT!, rodzaj: 'belka', prety: ciag, stalPodluzna, stalStrzemion, srodowisko, zbrojenie: projekt.zbrojenie, parametry: projekt.parametry,
    ...(belka.stezonaZBoku !== undefined && { stezonaZBoku: belka.stezonaZBoku }), ...(belka.strzalkaOdwrotna !== undefined && { strzalkaOdwrotna: belka.strzalkaOdwrotna }),
    ...(belka.przyrostGraniczny !== undefined && { przyrostGraniczny: belka.przyrostGraniczny }), ...(projekt.pozar && { pozar: projekt.pozar }),
  };
  const uklad: Uklad = {
    rodzaj: 'uklad', wersja: 1, nazwa: projekt.nazwa, wezly, prety, przypadki, obciazenia,
    materialy: [{
      id: MATERIAL!, rodzaj: 'beton', beton, kruszywo, ciezar, wiek: wiekObciazenia, ...(betonZBadan && { betonZBadan }), ...(rodzajKruszywa && { rodzajKruszywa }), ...(cement && { cement }),
    }],
    przekroje: [{ id: PRZEKROJ!, rodzaj: 'ksztalt', ksztalt: projekt.przekroj }], elementy: [element],
  };
  return zUklad.parse({ ...uklad, ruchy: ruchyBelki(projekt, uklad) });
}

function ruchyBelki(projekt: Projekt, uklad: Uklad): Ruch[] {
  const przestrzen = przestrzenBelki(projekt);
  const stoi = (ruchy: Ruch[]) => wolneRuchy({ ...uklad, ruchy }) === 0;
  const skreca = projekt.obciazenia.some((o) => o.rodzaj === 'skrecajacy' || o.rodzaj === 'skrecajace_liniowe' || ('mimosrod' in o && o.mimosrod !== 0));
  return RUCHY.filter((r) => {
    switch (r) {
      case 'y':
      case 'wokolZ': return true;
      case 'x': return przestrzen?.N || stoi(['x']);
      case 'wokolX': return skreca || przestrzen?.bok || stoi(['wokolX']);
      // Belkę trzymaną z boku strop prowadzi na całej długości.
      case 'z':
      case 'wokolY': return !przestrzen?.trzymana && !projekt.belka.stezonaZBoku && (przestrzen?.bok || stoi(['z', 'wokolY']));
      default: return r satisfies never;
    }
  });
}

/** Czy podpora belki zapisana w węźle naprawdę coś trzyma. Same osie bez więzi mają węzły belki obróconej. */
const podpiera = ({ podpora }: Wezel): boolean => podpora !== undefined && Object.values(podpora.wiezy).some(trzyma);

/** Element żelbetowy podanego rodzaju. */
export function element<R extends ElementUkladu['rodzaj']>({ elementy = [] }: Uklad, id: string, rodzaj: R): Extract<ElementUkladu, { rodzaj: R }> {
  const e = elementy.find((q) => q.id === id);
  if (e?.rodzaj !== rodzaj) throw new Error(`Element ${id} nie jest z rodzaju ${rodzaj}.`);
  return e as Extract<ElementUkladu, { rodzaj: R }>;
}

/** Węzły elementu po kolei i ich odległości od początku. */
function wezlyElementu({ wezly, prety }: Uklad, { prety: ciag }: ElementPretow): { w: Wezel; x: number; pret: Pret | null }[] {
  const wezel = new Map(wezly.map((w) => [w.id, w]));
  const wynik: { w: Wezel; x: number; pret: Pret | null }[] = [];
  for (const id of ciag) {
    const p = prety.find((q) => q.id === id)!;
    const [a, b] = [wezel.get(p.od)!, wezel.get(p.do)!];
    if (wynik.length === 0) wynik.push({ w: a, x: 0, pret: null });
    wynik.push({ w: b, x: zaokraglijX(wynik.at(-1)!.x + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)), pret: p });
  }
  return wynik;
}

/**
 * Projekt belki z elementu układu: jej kształt, zbrojenie i to, co na niej leży. Podpory biorą się tylko z węzłów, które stoją na podłożu,
 * więc pełną belką jest element układu, który sam jest belką. Rygiel ramy dostaje siły z `przypadkiElementu`.
 */
export function belkaZUkladu(uklad: Uklad, idElementu: string): Projekt {
  const e = element(uklad, idElementu, 'belka');
  const kolejne = wezlyElementu(uklad, e);
  const pierwszy = uklad.prety.find((p) => p.id === e.prety[0])!;
  const m = uklad.materialy.find((q) => q.id === pierwszy.material)!;
  const przekroj = uklad.przekroje.find((q) => q.id === pierwszy.przekroj)!;
  if (m.rodzaj !== 'beton' || przekroj.rodzaj !== 'ksztalt') throw new Error(`Element ${idElementu} nie jest żelbetowy.`);
  const miejsce = new Map(kolejne.map((k) => [k.w.id, k.x]));
  const przypadek = new Map(uklad.przypadki.map((p) => [p.id, p]));
  const wPionie = pierwszy.obrot ? wiersz(osiePodpory({ obrot: { x: -pierwszy.obrot } })!, 1)[1] : 1;
  const podpory = uklad.wezly.filter((w) => miejsce.has(w.id) && podpiera(w)).map((w): Podpora => {
    const { wiezy: v, szerokosc = 0, zakotwienie, kotwa } = w.podpora!;
    const osiada = uklad.obciazenia.reduce((s, o) => (o.rodzaj === 'osiadanie' && o.wezel === w.id ? s - (o.ruch.y ?? 0) / wPionie : s), 0);
    const tak = JSON.stringify(v.z) === JSON.stringify(v.y) && JSON.stringify(v.wokolY) === JSON.stringify(v.wokolZ);
    return {
      id: w.id, x: miejsce.get(w.id)!, wiezy: { pion: v.y, wzdluz: v.x, obrot: v.wokolZ }, ...(!tak && { wBok: { przesuw: v.z, obrot: v.wokolY } }),
      blokujeSkrecanie: trzyma(v.wokolX), szerokosc, osiadanie: osiada + 0, ...(zakotwienie !== undefined && { zakotwienie }), ...(kotwa !== undefined && { kotwa }),
    };
  });
  const przeguby = uklad.wezly.flatMap((w): PrzegubBelki[] => {
    const k = kolejne.find((q) => q.w.id === w.id)?.pret?.koniecDo;
    const pusci = (r: keyof KoniecPreta) => k?.[r] === 'wolny';
    return k && Object.keys(k).length > 0 ? [{ id: w.id, x: miejsce.get(w.id)!, zwalnia: { pion: pusci('pion'), wzdluz: pusci('wzdluz'), obrot: pusci('obrot') } }] : [];
  });
  const obciazenia = uklad.obciazenia.flatMap((o): Obciazenie[] => {
    if (!('prety' in o) || !o.prety.some((p) => e.prety.includes(p))) return [];
    const { prety: _, przypadek: id, ...reszta } = o;
    if ('wzgledem' in reszta) delete reszta.wzgledem;
    if ('naRzut' in reszta) delete reszta.naRzut;
    const { dzialanie, obustronny, nazwa } = przypadek.get(id)!;
    const zMimosrodem = o.rodzaj === 'sila' || o.rodzaj === 'liniowe' ? { mimosrod: o.mimosrod ?? 0, ...(obustronny !== undefined && { obustronne: obustronny }) } : {};
    return [{ ...reszta, ...zMimosrodem, nazwa: o.nazwa ?? nazwa, dzialanie } as Obciazenie];
  });
  const { id: _, rodzaj: __, wiek = 28, ciezar, ...beton } = m;
  return {
    wersja: 1, nazwa: e.nazwa ?? uklad.nazwa,
    belka: {
      dlugosc: kolejne.at(-1)!.x, podpory, ...(przeguby.length > 0 && { przeguby }), ...(e.stezonaZBoku !== undefined && { stezonaZBoku: e.stezonaZBoku }),
      ...(e.strzalkaOdwrotna !== undefined && { strzalkaOdwrotna: e.strzalkaOdwrotna }), ...(e.przyrostGraniczny !== undefined && { przyrostGraniczny: e.przyrostGraniczny }),
      ...(pierwszy.obrot && { obrot: pierwszy.obrot }),
    },
    przekroj: przekroj.ksztalt, materialy: { ...beton, ciezar, stalPodluzna: e.stalPodluzna, stalStrzemion: e.stalStrzemion },
    srodowisko: { ...e.srodowisko, wiekObciazenia: wiek }, zbrojenie: e.zbrojenie, ciezarWlasny: uklad.przypadki.some((p) => p.ciezarWlasny),
    ...(e.pozar && { pozar: e.pozar }), obciazenia, parametry: e.parametry,
  };
}

// --- Siły dla sprawdzeń ---

/**
 * Siły elementu z układu na stacjach modelu belki, przypadek po przypadku, tak jak oddaje je `przypadkiPodstawowe`. Obciążenia zmienne są
 * podzielone na pręty układu, na których leżą, żeby kombinacja mogła wybrać najgorsze. Podział drobniejszy od przęseł jest tylko bezpieczny.
 * @param belka model z `zbudujModel(belkaZUkladu(...))`, z jego stacjami i przekrojem
 */
export function przypadkiElementu(uklad: Uklad, idElementu: string, belka: ModelBelki): Przypadek[] {
  const e = element(uklad, idElementu, 'belka');
  const { rozdzielony, opis } = rozdziel(uklad);
  const wynik = policzUklad(rozdzielony);
  if (!wynik.ok) throw new Error(wynik.uwagi.map((u) => u.tresc).join(' '));
  const stacje = przypiszStacje(wynik, e, belka.x);
  return opis.map(({ zrodlo, przeslo, zwrot }, k): Przypadek => ({
    idObciazenia: zrodlo.id, dzialanie: zrodlo.dzialanie, przeslo, polozenie: null, ...stanElementu(wynik, wynik.stany[k]!, stacje, belka, zwrot ?? 1), ...(zwrot && { zwrot }),
  }));
}

export interface OpisPrzypadku {
  zrodlo: Uklad['przypadki'][number];
  /** Numer pręta, na którym leży ta część. null = cały przypadek naraz. */
  przeslo: number | null;
  zwrot: 1 | -1 | null;
}

/** Każda część obciążenia zmiennego, o której kombinacja decyduje osobno, dostaje własny przypadek. */
export function rozdziel(uklad: Uklad): { rozdzielony: Uklad; opis: OpisPrzypadku[] } {
  const numer = new Map(uklad.prety.map((p, i) => [p.id, i]));
  const opis: OpisPrzypadku[] = [];
  const przypadki: Uklad['przypadki'] = [];
  const obciazenia: ObciazenieUkladu[] = [];
  const dodaj = (zrodlo: OpisPrzypadku['zrodlo'], przeslo: number | null, lista: readonly ObciazenieUkladu[]) => {
    for (const zwrot of zrodlo.obustronny ? ([1, -1] as const) : [null]) {
      const id = `c${przypadki.length}`;
      opis.push({ zrodlo, przeslo, zwrot });
      przypadki.push({ id, nazwa: '', dzialanie: zrodlo.dzialanie, ...(zrodlo.ciezarWlasny && { ciezarWlasny: true }) });
      obciazenia.push(...lista.map((o) => ({ ...o, id: `${id}-${o.id}`, przypadek: id })));
    }
  };
  for (const c of uklad.przypadki) {
    const swoje = uklad.obciazenia.filter((o) => o.przypadek === c.id);
    const calosc = c.dzialanie === 'G' || c.ciezarWlasny || swoje.some((o) => o.rodzaj === 'pojazd' || o.rodzaj === 'temperatura');
    if (calosc) { dodaj(c, null, swoje); continue; }
    const wezlowe = swoje.filter((o) => !('prety' in o));
    if (wezlowe.length > 0) dodaj(c, null, wezlowe);
    const zajete = [...new Set(swoje.flatMap((o) => ('prety' in o ? o.prety : [])))];
    const czesci = zajete.flatMap((id) => {
      const naPrecie = swoje.flatMap((o) => ('prety' in o ? wycinek(uklad, o, id) : []));
      return naPrecie.length > 0 ? [{ id, naPrecie }] : [];
    });
    for (const { id, naPrecie } of czesci) dodaj(c, numer.get(id)!, naPrecie);
    if (wezlowe.length + czesci.length === 0) dodaj(c, null, []);
  }
  return { rozdzielony: { ...uklad, przypadki, obciazenia, kombinacje: [], elementy: [] }, opis };
}

/** Część obciążenia, która leży na jednym pręcie ciągu. */
function wycinek({ prety, wezly }: Uklad, o: Extract<ObciazenieUkladu, { prety: string[] }>, id: string): ObciazenieUkladu[] {
  const dlugosc = (nazwa: string) => {
    const p = prety.find((q) => q.id === nazwa)!;
    const [a, b] = [p.od, p.do].map((w) => wezly.find((q) => q.id === w)!) as [Wezel, Wezel];
    return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  };
  const nr = o.prety.indexOf(id);
  if (nr < 0) return [];
  const od = o.prety.slice(0, nr).reduce((s, q) => s + dlugosc(q), 0);
  const dokad = od + dlugosc(id);
  const ostatni = nr === o.prety.length - 1;
  switch (o.rodzaj) {
    case 'sila':
    case 'moment':
    case 'skrecajacy': return o.x >= od - 1e-6 && (o.x < dokad - 1e-6 || ostatni) ? [{ ...o, prety: [id], x: Math.max(0, o.x - od) }] : [];
    case 'liniowe': {
      const c = ciecie(o.x1, o.x2, o.q1, o.q2, od, dokad);
      return c ? [{ ...o, prety: [id], x1: c.x1, x2: c.x2, q1: c.a, q2: c.b }] : [];
    }
    case 'skrecajace_liniowe': {
      const c = ciecie(o.x1, o.x2, o.t1, o.t2, od, dokad);
      return c ? [{ ...o, prety: [id], x1: c.x1, x2: c.x2, t1: c.a, t2: c.b }] : [];
    }
    case 'pojazd':
    case 'temperatura': return [o];
    default: return o satisfies never;
  }
}

function ciecie(xa: number, xb: number, qa: number, qb: number, od: number, dokad: number): { x1: number; x2: number; a: number; b: number } | null {
  const [x1, x2, q1, q2] = xa <= xb ? [xa, xb, qa, qb] : [xb, xa, qb, qa];
  const [p, k] = [Math.max(x1, od), Math.min(x2, dokad)];
  if (k - p < 1e-6) return null;
  const q = (x: number) => q1 + ((q2 - q1) * (x - x1)) / (x2 - x1);
  return { x1: p - od, x2: k - od, a: q(p), b: q(k) };
}

/** Na którym pręcie i w którym jego przedziale leży każda stacja belki. */
interface Stacje {
  prety: { nr: number; od: number; do: number; pierwsza: number; x: Float64Array; przedzial: Int32Array }[];
}

/** Z pary podwojonych stacji pierwsza patrzy z lewej strony, druga z prawej. */
function przypiszStacje({ model, obciazenia: { granice } }: Policzony, e: ElementBelka, x: Tablica): Stacje {
  let s = 0;
  let i = 0;
  return {
    prety: e.prety.map((id, k) => {
      const nr = model.numerPreta.get(id)!;
      const g = granice[nr]!;
      const [od, pierwsza] = [s, i];
      s += model.prety[nr]!.L;
      const ostatni = k === e.prety.length - 1;
      const [lokalne, przedzial]: [number[], number[]] = [[], []];
      for (; i < x.length; i++) {
        const t = x[i]! - od;
        const druga = i > 0 && x[i] === x[i - 1];
        if (!ostatni && (t > s - od + 1e-6 || (t > s - od - 1e-6 && druga))) break;
        let j = 0;
        while (j < g.length - 2 && (t > g[j + 1]! + 1e-6 || (t > g[j + 1]! - 1e-6 && druga))) j++;
        lokalne.push(Math.min(Math.max(t, 0), g.at(-1)!));
        przedzial.push(j);
      }
      return { nr, od, do: s, pierwsza, x: Float64Array.from(lokalne), przedzial: Int32Array.from(przedzial) };
    }),
  };
}

const RESZTA = 1e-9;

function stanElementu(wynik: Policzony, stan: Stan, { prety }: Stacje, belka: ModelBelki, znak: 1 | -1): Pick<Przypadek, 'sily' | 'ugiecie' | 'ugiecieBok' | 'reakcje'> {
  const n = belka.x.length;
  const nowa = () => new Float64Array(n);
  const [N, V, M, T, bV, bM, ugiecie, ugiecieBok] = [nowa(), nowa(), nowa(), nowa(), nowa(), nowa(), nowa(), nowa()];
  const wpisz = (cel: Float64Array, zrodlo: Tablica, od: number) => { for (let i = 0; i < zrodlo.length; i++) cel[od + i] = znak * zrodlo[i]!; };
  for (const p of prety) {
    const w = wStacjach(wynik, stan, p.nr, p.x, p.przedzial);
    for (const [cel, zrodlo] of [[N, w.sily.N], [V, w.sily.V], [M, w.sily.M], [T, w.sily.T], [bV, w.sily.bok.V], [bM, w.sily.bok.M], [ugiecie, w.ugiecie], [ugiecieBok, w.ugiecieBok]] as const) wpisz(cel, zrodlo, p.pierwsza);
  }
  // Sprawdzenia pytają, czy siła jest zerem, a z układu równań zero wychodzi z resztą po zaokrągleniach.
  const L = belka.x[n - 1]!;
  const najwieksza = (...t: Float64Array[]) => t.reduce((m, q) => q.reduce((k, v) => Math.max(k, Math.abs(v)), m), 0);
  const prog = RESZTA * Math.max(najwieksza(N, V, bV), najwieksza(M, bM, T) / L);
  const czysc = (t: Float64Array, ile: number) => { for (let i = 0; i < n; i++) if (Math.abs(t[i]!) < ile) t[i] = 0; };
  for (const t of [N, V, bV]) czysc(t, prog);
  for (const t of [M, bM, T]) czysc(t, prog * L);
  const { przestrzen, projekt } = belka;
  const osie = wynik.model.prety[prety[0]!.nr]!.osie;
  const reakcje = projekt.belka.podpory.map((p): Reakcja => {
    const nr = wynik.model.numerWezla.get(p.id)!;
    const na = (os: 0 | 1 | 2, od: 0 | 3) => znak * wiersz(osie, os).reduce((s, v, k) => s + v * stan.reakcje[6 * nr + od + k]!, 0);
    return {
      idPodpory: p.id, x: p.x, R: na(1, 0), M: -na(2, 3), T: -na(0, 3),
      ...(przestrzen && { bok: przestrzen.bok ? { R: -na(2, 0), M: -na(1, 3) } : null, wzdluz: przestrzen.N ? -na(0, 0) : null }),
    };
  });
  return {
    sily: { M, V, T, ...(przestrzen && { N: przestrzen.N ? N : null, bok: przestrzen.bok ? { M: bM, V: bV } : null }) }, ugiecie, ...(przestrzen && { ugiecieBok: przestrzen.bok ? ugiecieBok : null }), reakcje,
  };
}

