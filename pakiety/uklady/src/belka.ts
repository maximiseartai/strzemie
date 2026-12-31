/**
 * Belka i układ to dwa zapisy tej samej rzeczy. `ukladZBelki` zamienia projekt belki na układ, `belkaZUkladu` składa go z powrotem,
 * a `przypadkiElementu` oddaje siły z układu w postaci, którą biorą kombinacje i sprawdzenia żelbetu w silniku.
 */
import {
  analizuj, ID_CIEZARU_WLASNEGO, ID_OSIADANIA, obrotBelki, przesloWMiejscu, przestrzenBelki, trzyma, trzymanaZBoku, uginaSieOdScinania, zaokraglijX, zbudujModel, type Model as ModelBelki, type Obciazenie, type Podpora, type Projekt, type Przypadek, type PrzegubBelki,
  type Reakcja, type SprawdzenieRachunku, type Tablica,
} from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import { osiePodpory, wiersz } from './osie.ts';
import { jestZKlimatu, RUCHY, zRelacja, zUklad, type ElementBelka, type ElementPretow, type ElementUkladu, type KoniecPreta, type ObciazenieUkladu, type PodporaWezla, type Pret, type PrzypadekUkladu, type Ruch, type Uklad, type Wezel } from './schemat.ts';
import { wolneRuchy } from './statyka/niezmiennosc.ts';
import type { Stan } from './statyka/rozwiaz.ts';
import { parametryWRamie, przechylSlownie, ramaWKombinacjach, tozsamosc, type KombinacjaRamy, type RamaWKombinacjach } from './rama.ts';
import { wStacjach, zlozStany, type Policzony } from './wyniki.ts';
import { LICZY_WSZYSTKIE_SILY, uwagiOdmowy, ZuzyteSily, type WynikElementu } from './zuzycie-sil.ts';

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
    przypadki.push(zRelacja({ id, nazwa, ...(obustronny !== undefined && { obustronny }) }, dzialanie, { dowolnie: true }));
    obciazenia.push({ ...reszta, id, przypadek: id, prety: ciag });
  }
  if (przypadki.length === 0) przypadki.push({ id: 'bez-obciazen', nazwa: 'Bez obciążeń', dzialanie: 'G' });

  const { beton, betonZBadan, kruszywo, rodzajKruszywa, ciezar, cement, stalPodluzna, stalStrzemion } = materialy;
  const element: ElementBelka = {
    id: ELEMENT, rodzaj: 'belka', prety: ciag, stalPodluzna, stalStrzemion, srodowisko, zbrojenie: projekt.zbrojenie, parametry: projekt.parametry,
    ...(belka.stezonaZBoku !== undefined && { stezonaZBoku: belka.stezonaZBoku }), ...(belka.strzalkaOdwrotna !== undefined && { strzalkaOdwrotna: belka.strzalkaOdwrotna }),
    ...(belka.przyrostGraniczny !== undefined && { przyrostGraniczny: belka.przyrostGraniczny }), ...(projekt.pozar && { pozar: projekt.pozar }),
  };
  const uklad: Uklad = {
    rodzaj: 'uklad', wersja: 2, nazwa: projekt.nazwa, wezly, prety, przypadki, obciazenia, ...(uginaSieOdScinania(zbudujModel(projekt)) && { scinanie: true }),
    materialy: [{
      id: MATERIAL, rodzaj: 'beton', beton, kruszywo, ciezar, wiek: wiekObciazenia, ...(betonZBadan && { betonZBadan }), ...(rodzajKruszywa && { rodzajKruszywa }), ...(cement && { cement }),
    }],
    przekroje: [{ id: PRZEKROJ, rodzaj: 'ksztalt', ksztalt: projekt.przekroj }], elementy: [element],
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
    ...(e.pozar && { pozar: e.pozar }), obciazenia, parametry: parametryWRamie(uklad, e.parametry),
  };
}

// --- Siły dla sprawdzeń ---

/**
 * Siły elementu z układu na stacjach modelu belki, przypadek po przypadku, tak jak oddaje je `przypadkiPodstawowe`. Obciążenia zmienne są
 * podzielone na pręty układu, na których leżą, żeby kombinacja mogła wybrać najgorsze. Podział drobniejszy od przęseł jest tylko bezpieczny.
 * Rama z przechyłem oddaje każdy przypadek w trzech wersjach: prosta, krzywa w prawo i krzywa w lewo.
 *
 * Siła podłużna i zginanie w bok są w wyniku zawsze, gdy rama je daje, także gdy model belki ich nie przewidział. `analizuj` je wtedy bierze.
 * @param belka model z `zbudujModel(belkaZUkladu(...))`, z jego stacjami i przekrojem
 */
export function przypadkiElementu(uklad: Uklad, idElementu: string, belka: ModelBelki): SilyBelkiUkladu {
  const e = element(uklad, idElementu, 'belka');
  const r = ramaWKombinacjach(uklad, e.parametry);

  if (!r.ok) return r;
  const { rama, opis, wersje } = r;
  const zuzyte = ZuzyteSily.zRamy(r, e.prety.map((id) => wymagane(rama.model.numerPreta.get(id), `pręt ${id}`)), { ...LICZY_WSZYSTKIE_SILY, zBoku: trzymanaZBoku(belka.projekt) ? 'trzymane' : 'liczone' });

  if (!(zuzyte instanceof ZuzyteSily)) return { ok: false, uwagi: uwagiOdmowy('belka', zuzyte) };

  const stacje = przypiszStacje(rama, e, belka);
  const stany = wersje.flatMap(({ strona, dodatek, znak }) => opis.map((o, k) => {
    const stan = dodatek ? zlozStany([rama.stany[k]!, dodatek[k]!], [1, znak]) : rama.stany[k]!;
    return { o, strona, wersja: wersje.length > 1 ? { wersja: strona } : {}, sily: silyElementu(rama, stan, stacje, belka.x, o.zwrot ?? 1) };
  }));
  const jest = (f: (s: SilyElementu) => Float64Array[]) => stany.some(({ sily }) => f(sily).some((t) => t.some((v) => v !== 0)));
  const N = belka.przestrzen?.N || jest((s) => [s.N]);
  const bok = belka.przestrzen?.bok || (!trzymanaZBoku(belka.projekt) && jest((s) => [s.bM, s.bV]));
  const przesla = przeslaPretow(rama, stacje, belka);

  return { ok: true, sily: zuzyte, przypadki: stany.map(({ o, o: { przeslo: pret }, strona, wersja, sily }): Przypadek => ({
    ...tozsamosc(o, pret === null ? null : (przesla.get(pret) ?? null)), ...wersja,
    zUkladu: { nazwaSchematu: nazwaSchematu(o.zrodlo), pret: pret === null ? null : rama.model.prety[pret]!.dane.id, przechyl: przechylSlownie(strona) },
    ...stanElementu(sily, belka.przestrzen || N || bok ? { N, bok } : null),
  })) };
}

export function policzBelkeUkladu(uklad: Uklad, idElementu: string): WynikElementu<{ sprawdzenia: SprawdzenieRachunku[] }> {
  const projekt = belkaZUkladu(uklad, idElementu);
  const w = przypadkiElementu(uklad, idElementu, zbudujModel(projekt));

  if (!w.ok) return w;
  const wynik = analizuj(projekt, undefined, w.przypadki);

  return wynik.ok ? { ok: true, sily: w.sily, sprawdzenia: wynik.analiza.sprawdzenia } : wynik;
}

export type SilyBelkiUkladu = WynikElementu<{ przypadki: Przypadek[] }>;

const nazwaSchematu = (p: PrzypadekUkladu): string => (jestZKlimatu(p) ? p.id : p.nazwa || p.id);

function przeslaPretow({ model: { prety } }: Policzony, stacje: Stacje, belka: ModelBelki): Map<number, number | null> {
  return new Map(stacje.prety.map((p) => [p.nr, przesloWMiejscu(belka, p.od + prety[p.nr]!.L / 2)]));
}

/** Mnożniki listy z `przypadkiElementu` w kombinacji wybranej na obwiedni ramy. */
export function mnoznikiElementu({ opis, wersje }: Pick<RamaWKombinacjach, 'opis' | 'wersje'>, { strona, mnozniki }: KombinacjaRamy): Float64Array {
  return Float64Array.from(wersje.flatMap((w) => opis.map(({ zwrot }, k) => (w.strona === strona ? mnozniki[k]! * (zwrot ?? 1) : 0))));
}

/** Na którym pręcie i w którym jego przedziale leży każda stacja belki. */
interface Stacje {
  prety: { nr: number; od: number; do: number; pierwsza: number; x: Float64Array; przedzial: Int32Array }[];
  podpory: readonly Pick<Podpora, 'id' | 'x'>[];
}

/** Z pary podwojonych stacji pierwsza patrzy z lewej strony, druga z prawej. */
function przypiszStacje({ model, obciazenia: { granice } }: Policzony, e: ElementBelka, { x, projekt }: ModelBelki): Stacje {
  let s = 0;
  let i = 0;
  return {
    podpory: projekt.belka.podpory,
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

/** Siły jednego przypadku na stacjach belki i reakcje jej podpór. */
interface SilyElementu extends Record<'N' | 'V' | 'M' | 'T' | 'bV' | 'bM' | 'ugiecie' | 'ugiecieBok', Float64Array> {
  reakcje: (Pick<Reakcja, 'idPodpory' | 'x' | 'R' | 'M' | 'T'> & { bok: { R: number; M: number }; wzdluz: number })[];
}

function silyElementu(wynik: Policzony, stan: Stan, { prety, podpory }: Stacje, x: Tablica, znak: 1 | -1): SilyElementu {
  const n = x.length;
  const nowa = () => new Float64Array(n);
  const [N, V, M, T, bV, bM, ugiecie, ugiecieBok] = [nowa(), nowa(), nowa(), nowa(), nowa(), nowa(), nowa(), nowa()];
  const wpisz = (cel: Float64Array, zrodlo: Tablica, od: number) => { for (let i = 0; i < zrodlo.length; i++) cel[od + i] = znak * zrodlo[i]!; };
  for (const p of prety) {
    const w = wStacjach(wynik, stan, p.nr, p.x, p.przedzial);
    for (const [cel, zrodlo] of [[N, w.sily.N], [V, w.sily.V], [M, w.sily.M], [T, w.sily.T], [bV, w.sily.bok.V], [bM, w.sily.bok.M], [ugiecie, w.ugiecie], [ugiecieBok, w.ugiecieBok]] as const) wpisz(cel, zrodlo, p.pierwsza);
  }
  // Sprawdzenia pytają, czy siła jest zerem, a z układu równań zero wychodzi z resztą po zaokrągleniach.
  const L = x[n - 1]!;
  const najwieksza = (...t: Float64Array[]) => t.reduce((m, q) => q.reduce((k, v) => Math.max(k, Math.abs(v)), m), 0);
  const prog = RESZTA * Math.max(najwieksza(N, V, bV), najwieksza(M, bM, T) / L);
  const czysc = (t: Float64Array, ile: number) => { for (let i = 0; i < n; i++) if (Math.abs(t[i]!) < ile) t[i] = 0; };
  for (const t of [N, V, bV]) czysc(t, prog);
  for (const t of [M, bM, T]) czysc(t, prog * L);
  const osie = wynik.model.prety[prety[0]!.nr]!.osie;
  const reakcje = podpory.map(({ id, x: gdzie }) => {
    const nr = wynik.model.numerWezla.get(id)!;
    const na = (os: 0 | 1 | 2, od: 0 | 3) => znak * wiersz(osie, os).reduce((s, v, k) => s + v * stan.reakcje[6 * nr + od + k]!, 0);
    return { idPodpory: id, x: gdzie, R: na(1, 0), M: -na(2, 3), T: -na(0, 3), bok: { R: -na(2, 0), M: -na(1, 3) }, wzdluz: -na(0, 0) };
  });
  return { N, V, M, T, bV, bM, ugiecie, ugiecieBok, reakcje };
}

/** @param przestrzen które siły spoza pionu mają się znaleźć w wyniku. null = belka zgina się tylko w pionie */
function stanElementu({ N, V, M, T, bV, bM, ugiecie, ugiecieBok, reakcje }: SilyElementu, przestrzen: { N: boolean; bok: boolean } | null): Pick<Przypadek, 'sily' | 'ugiecie' | 'ugiecieBok' | 'reakcje'> {
  if (!przestrzen) return { sily: { M, V, T }, ugiecie, reakcje: reakcje.map(({ idPodpory, x, R, M: Mp, T: Tp }) => ({ idPodpory, x, R, M: Mp, T: Tp })) };
  return {
    sily: { M, V, T, N: przestrzen.N ? N : null, bok: przestrzen.bok ? { M: bM, V: bV } : null }, ugiecie, ugiecieBok: przestrzen.bok ? ugiecieBok : null,
    reakcje: reakcje.map(({ bok, wzdluz, ...r }) => ({ ...r, bok: przestrzen.bok ? bok : null, wzdluz: przestrzen.N ? wzdluz : null })),
  };
}
