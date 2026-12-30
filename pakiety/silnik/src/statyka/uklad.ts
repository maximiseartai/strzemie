/**
 * Układ statyczny: belka podzielona w podporach i przegubach na odcinki, każdy koniec odcinka to węzeł.
 * Osobny podział dla zginania w każdej płaszczyźnie, dla siły podłużnej i dla skręcania, bo każde z nich trzymają inne podpory.
 *
 * Odcinek to kawałek do obliczeń, a przęsło to część belki, o której mówi się użytkownikowi: od podpory do podpory albo do wolnego końca.
 * W belce bez przegubów to jest to samo.
 */
import { zaokraglijX, type Model } from '../model.ts';
import { sztywnosc, type Wiez } from '../podpory.ts';
import { podporaWBok, podporyWzdluz, type Plaszczyzna } from '../przekroj/kierunek.ts';
import type { Tablica } from '../wyniki.ts';
import { czesciWzdluz, znajdzMechanizm } from './niezmiennosc.ts';

/** Powód, dla którego belki nie da się policzyć. `opis` jest gotowy do pokazania użytkownikowi. */
export type BladStatyki =
  | { rodzaj: 'mechanizm'; opis: string; chwiejny?: boolean; od?: number; do?: number }
  | { rodzaj: 'brakPodporySkretnej'; idObciazen: string[]; opis: string }
  | { rodzaj: 'podporyWTymSamymMiejscu'; idPodpor: [string, string]; opis: string }
  | { rodzaj: 'podporaPozaBelka'; idPodpory: string; opis: string }
  | { rodzaj: 'przegub'; idPrzegubu: string; opis: string };

export type WynikStatyki<T> = { ok: true; wartosc: T } | { ok: false; blad: BladStatyki };

/** `swobodny` = wolny koniec, `utwierdzenie` = podpora, która przejmuje moment, także sprężyście. */
export type RodzajWezla = 'swobodny' | 'przegub' | 'utwierdzenie';

export interface Wezel {
  rodzaj: RodzajWezla;
  /** Indeks w `projekt.belka.podpory`, null dla swobodnego końca i przegubu w przęśle. */
  podpora: number | null;
  /** Stacja tuż po lewej stronie węzła, -1 na lewym końcu belki. */
  lewa: number;
  /** Stacja tuż po prawej stronie węzła, liczba stacji na prawym końcu belki. */
  prawa: number;
  /** Jak mocno podpora trzyma przesuw, kN/m, i obrót, kNm/rad. 0 = wcale, nieskończoność = całkiem. */
  sztywnosc: number;
  sztywnoscObrotu: number;
  /** Połączenie w tym miejscu nie przekazuje momentu albo siły poprzecznej. */
  bezMomentu: boolean;
  bezSily: boolean;
}

/** Część belki między sąsiednimi węzłami `k` i `k + 1`, gdzie `k` to indeks odcinka. Zakres stacji jest domknięty. */
export interface Odcinek {
  od: number;
  do: number;
  dlugosc: number;
  /** Wspornik ma jeden koniec bez podpory, przęsło żadnego. */
  rodzaj: 'przeslo' | 'wspornikLewy' | 'wspornikPrawy';
  /**
   * Wolny koniec nie może się obrócić, bo prowadzi go łyżwa. Taka część zachowuje się jak połowa symetrycznego przęsła dwa razy dłuższego.
   * Brak = koniec jest całkiem wolny albo go nie ma.
   */
  prowadzony?: true;
}

export interface Przeslo extends Odcinek {
  konce: readonly [Wezel, Wezel];
}

export interface Podzial {
  wezly: Wezel[];
  odcinki: Odcinek[];
  /** Części między podporami, od lewej, razem z wolnymi końcami. Przegub ich nie dzieli, a łyżwa dzieli, bo wpływ obciążenia zmienia w niej znak. */
  przesla: Przeslo[];
  /** Numer przęsła, w którym leży odcinek. */
  przesloOdcinka: number[];
  /**
   * Skok siły o indeksie `j` leży między stacjami `j - 1` i `j`.
   * Wartość nieujemna to numer odcinka, ujemna `~k` to węzeł `k`.
   */
  miejsceSkoku: Int16Array;
  /** Są przeguby, sprężyny albo łyżwy, więc nie wystarczy równanie trzech momentów. */
  ogolny: boolean;
}

/** Pierwsza stacja o położeniu nie mniejszym niż `x`. */
export function pierwszaStacja(stacje: Tablica, x: number): number {
  let lewy = 0;
  let prawy = stacje.length;
  while (lewy < prawy) {
    const s = (lewy + prawy) >> 1;
    if (stacje[s]! < x) lewy = s + 1;
    else prawy = s;
  }
  return lewy;
}

/** Ostatnia stacja o położeniu nie większym niż `x`. */
export function ostatniaStacja(stacje: Tablica, x: number): number {
  let i = pierwszaStacja(stacje, x);
  while (i < stacje.length && stacje[i] === x) i++;
  return i - 1;
}

/** Skok w miejscu charakterystycznym siatki: na lewym końcu przed pierwszą stacją, na prawym za ostatnią. */
export function skokWMiejscu(stacje: Tablica, x: number): number {
  if (x === stacje[0]) return 0;
  const i = ostatniaStacja(stacje, x);
  return i === stacje.length - 1 ? stacje.length : i;
}

/** Co dzieli belkę w jednym miejscu: podpora, przegub albo przegub nad podporą. */
interface Punkt {
  x: number;
  podpora: number | null;
  przesuw: number;
  obrot: number;
  bezMomentu?: boolean;
  bezSily?: boolean;
}

const wezel = (stacje: Tablica, { x, podpora, przesuw, obrot, bezMomentu = false, bezSily = false }: Punkt): Wezel => {
  const prawa = skokWMiejscu(stacje, x);
  return { rodzaj: obrot > 0 ? 'utwierdzenie' : 'przegub', podpora, lewa: prawa - 1, prawa, sztywnosc: przesuw, sztywnoscObrotu: obrot, bezMomentu, bezSily };
};

const SWOBODNY = { rodzaj: 'swobodny', podpora: null, sztywnosc: 0, sztywnoscObrotu: 0, bezMomentu: false, bezSily: false } as const;

/** Dzieli belkę w podanych miejscach. Muszą leżeć na belce, każde inne. */
function podziel({ x }: Model, punkty: readonly Punkt[]): Podzial {
  const n = x.length;
  const wezly = punkty.map((p) => wezel(x, p)).sort((a, b) => a.prawa - b.prawa);
  if (wezly[0]?.prawa !== 0) wezly.unshift({ ...SWOBODNY, lewa: -1, prawa: 0 });
  if (wezly[wezly.length - 1]!.prawa !== n) wezly.push({ ...SWOBODNY, lewa: n - 1, prawa: n });
  const ogolny = wezly.some((w) => w.rodzaj !== 'swobodny'
    && (w.sztywnosc !== Infinity || (w.sztywnoscObrotu !== 0 && w.sztywnoscObrotu !== Infinity) || w.bezMomentu || w.bezSily));

  const miejsceSkoku = new Int16Array(n + 1);
  const kawalek = (lewy: Wezel, prawy: Wezel, rodzaj: Odcinek['rodzaj']): Odcinek =>
    ({ od: lewy.prawa, do: prawy.lewa, dlugosc: x[prawy.lewa]! - x[lewy.prawa]!, rodzaj });
  const odcinki = wezly.slice(1).map((prawy, k): Odcinek => {
    const lewy = wezly[k]!;
    miejsceSkoku.fill(k, lewy.prawa + 1, prawy.prawa);
    // Układ ogólny rozwiązuje wszystkie odcinki tak samo, a wolny koniec jest dla niego węzłem bez podparcia.
    return kawalek(lewy, prawy, ogolny ? 'przeslo' : lewy.rodzaj === 'swobodny' ? 'wspornikLewy' : prawy.rodzaj === 'swobodny' ? 'wspornikPrawy' : 'przeslo');
  });
  wezly.forEach((w, k) => { miejsceSkoku[w.prawa] = ~k; });

  if (!ogolny) {
    const przesla = odcinki.map((o, k): Przeslo => ({ ...o, konce: [wezly[k]!, wezly[k + 1]!] }));
    return { wezly, odcinki, przesla, przesloOdcinka: odcinki.map((_, k) => k), miejsceSkoku, ogolny };
  }
  const przesla: Przeslo[] = [];
  const przesloOdcinka: number[] = [];
  const podparty = (w: Wezel) => w.sztywnosc > 0;
  let poczatek = 0;
  for (let k = 1; k < wezly.length; k++) {
    przesloOdcinka.push(przesla.length);
    if (k < wezly.length - 1 && !podparty(wezly[k]!) && !wezly[k]!.bezSily) continue;
    const konce = [wezly[poczatek]!, wezly[k]!] as const;
    const wolny = !podparty(konce[0]) && podparty(konce[1]) ? konce[0] : podparty(konce[0]) && !podparty(konce[1]) ? konce[1] : null;
    const prowadzony = wolny !== null && !wolny.bezMomentu && (wolny.bezSily || wolny.sztywnoscObrotu > 0);
    przesla.push({
      ...kawalek(...konce, wolny === null ? 'przeslo' : wolny === konce[0] ? 'wspornikLewy' : 'wspornikPrawy'), konce, ...(prowadzony && { prowadzony }),
    });
    poczatek = k;
  }
  return { wezly, odcinki, przesla, przesloOdcinka, miejsceSkoku, ogolny };
}

/** Podpory i przeguby, które liczą się przy zginaniu w jednej płaszczyźnie. */
function punktyZginania({ projekt: { belka } }: Model, plaszczyzna: Plaszczyzna): Punkt[] {
  const przeguby = new Map((belka.przeguby ?? []).filter((g) => g.zwalnia.pion || g.zwalnia.obrot)
    .map((g) => [zaokraglijX(g.x), { bezMomentu: g.zwalnia.obrot, bezSily: g.zwalnia.pion }]));
  const podpory = belka.podpory.flatMap((p, podpora): Punkt[] => {
    const w: { przesuw: Wiez; obrot: Wiez } = plaszczyzna === 'pion' ? { przesuw: p.wiezy.pion, obrot: p.wiezy.obrot } : podporaWBok(p);
    const [przesuw, obrot] = [sztywnosc(w.przesuw), sztywnosc(w.obrot)];
    if (przesuw === 0 && obrot === 0) return [];
    const x = zaokraglijX(p.x);
    const przegub = przeguby.get(x);
    przeguby.delete(x);
    return [{ x, podpora, przesuw, obrot, ...przegub }];
  });
  return [...podpory, ...[...przeguby].map(([x, g]): Punkt => ({ x, podpora: null, przesuw: 0, obrot: 0, ...g }))];
}

/** Sprawdza podpory i dzieli belkę do zginania. */
export function podzialZginania(model: Model): WynikStatyki<Podzial> {
  const { belka } = model.projekt;
  const zlePolozone = zlePodpory(belka) ?? zlePrzeguby(belka);
  if (zlePolozone) return blad(zlePolozone);
  const { podpory } = belka;
  if (podpory.length === 1 && !belka.przeguby?.length && sztywnosc(podpory[0]!.wiezy.pion) > 0 && sztywnosc(podpory[0]!.wiezy.obrot) === 0) {
    return blad({ rodzaj: 'mechanizm', opis: 'Belka na jednej podporze przegubowej obróci się pod obciążeniem. Dodaj drugą podporę albo zmień tę na utwierdzenie.' });
  }
  const mechanizm = znajdzMechanizm(belka, 'pion');
  if (mechanizm) return blad({ rodzaj: 'mechanizm', ...mechanizm });
  return { ok: true, wartosc: podziel(model, punktyZginania(model, 'pion')) };
}

function zlePodpory({ podpory, dlugosc }: Model['projekt']['belka']): BladStatyki | null {
  const L = zaokraglijX(dlugosc);
  const kolejne = podpory.map((p) => ({ ...p, x: zaokraglijX(p.x) })).sort((a, b) => a.x - b.x);
  for (const [i, p] of kolejne.entries()) {
    if (p.x > L) {
      return { rodzaj: 'podporaPozaBelka', idPodpory: p.id, opis: `Podpora ${p.id} stoi poza belką. Przesuń ją na odcinek od 0 do ${liczba(L)} m albo wydłuż belkę.` };
    }
    const nastepna = kolejne[i + 1];
    if (nastepna?.x === p.x) {
      return { rodzaj: 'podporyWTymSamymMiejscu', idPodpor: [p.id, nastepna.id], opis: `Podpory ${p.id} i ${nastepna.id} stoją w tym samym miejscu (${liczba(p.x)} m). Rozsuń je albo usuń jedną z nich.` };
    }
  }
  return null;
}

/** Przegub ma sens tylko wewnątrz belki, a nad podporą tylko wtedy, gdy wiadomo, którą część ona trzyma. */
function zlePrzeguby({ podpory, dlugosc, przeguby = [] }: Model['projekt']['belka']): BladStatyki | null {
  const L = zaokraglijX(dlugosc);
  const zajete = new Set<number>();
  for (const { id, x: polozenie, zwalnia } of przeguby) {
    const x = zaokraglijX(polozenie);
    const zle = (opis: string): BladStatyki => ({ rodzaj: 'przegub', idPrzegubu: id, opis: `Przegub ${id} ${opis}` });
    if (x > L) return zle(`leży poza belką. Przesuń go na odcinek od 0 do ${liczba(L)} m albo wydłuż belkę.`);
    if (x === 0 || x === L) return zle('leży na końcu belki, więc niczego nie łączy. Usuń go i wybierz inny rodzaj podpory na tym końcu.');
    if (zajete.has(x)) return zle(`leży tam, gdzie inny (${liczba(x)} m). Usuń jeden z nich.`);
    zajete.add(x);
    if (!zwalnia.pion && !zwalnia.obrot && !zwalnia.wzdluz) return zle('niczego nie puszcza, więc nie jest przegubem. Wybierz jego rodzaj albo go usuń.');
    const podpora = podpory.find((p) => zaokraglijX(p.x) === x);
    if (!podpora) continue;
    const w = podpora.wiezy;
    const niejasny = zwalnia.pion || (zwalnia.obrot && sztywnosc(w.obrot) > 0) || (zwalnia.wzdluz && sztywnosc(w.wzdluz) > 0)
      || (zwalnia.obrot && podpora.wBok !== undefined && sztywnosc(podpora.wBok.obrot) > 0);
    if (niejasny) return zle(`leży dokładnie nad podporą ${podpora.id}, więc nie wiadomo, którą część belki ona trzyma. Przesuń go w bok choćby o 10 cm.`);
  }
  return null;
}

/** Podział do zginania w bok: bez podpór, które belki w bok nie trzymają. Miejsca podpór sprawdził już `podzialZginania`. */
export function podzialZginaniaWBok(model: Model): WynikStatyki<Podzial> {
  const { belka } = model.projekt;
  const mechanizm = znajdzMechanizm(belka, 'bok');
  if (mechanizm) {
    return blad({
      rodzaj: 'mechanizm', chwiejny: mechanizm.chwiejny, od: mechanizm.od, do: mechanizm.do,
      opis: belka.przeguby?.length ? `${mechanizm.opis} Możesz też zaznaczyć, że belkę trzyma z boku strop.`
        : 'Belka przesunie się w bok, bo za mało podpór ją tam trzyma. Zaznacz przy drugiej podporze, że trzyma belkę w bok, albo zaznacz, że trzyma ją strop.',
    });
  }
  return { ok: true, wartosc: podziel(model, punktyZginania(model, 'bok')) };
}

/** Podział dla siły podłużnej: podpory, które trzymają belkę wzdłuż. Siła rozkłada się między nie jak siła poprzeczna w belce swobodnej. */
export function podzialWzdluz(model: Model): WynikStatyki<Podzial> {
  const { belka } = model.projekt;
  const trzymajace = podporyWzdluz(model.projekt);
  if (trzymajace.length === 0) {
    return blad({ rodzaj: 'mechanizm', opis: 'Belka przesunie się wzdłuż, bo żadna podpora jej tam nie trzyma. Zaznacz przy jednej z podpór, że trzyma belkę wzdłuż.' });
  }
  const luzna = czesciWzdluz(belka).find((c) => !c.trzymana);
  if (luzna) {
    return blad({
      rodzaj: 'mechanizm', od: luzna.od, do: luzna.do,
      opis: `Część belki od ${liczba(luzna.od)} do ${liczba(luzna.do)} m przesunie się wzdłuż, bo przegub jej nie trzyma, a żadna podpora pod nią też nie. Zmień tam jedną podporę na nieprzesuwną albo wybierz przegub, który nie puszcza wzdłuż.`,
    });
  }
  const rozciete = (belka.przeguby ?? []).filter((g) => g.zwalnia.wzdluz).map((g) => zaokraglijX(g.x));
  const punkty = trzymajace.map((podpora): Punkt => {
    const p = belka.podpory[podpora]!;
    return { x: zaokraglijX(p.x), podpora, przesuw: sztywnosc(p.wiezy.wzdluz), obrot: 0 };
  });
  return { ok: true, wartosc: podziel(model, [...punkty, ...rozciete.map((x): Punkt => ({ x, podpora: null, przesuw: 0, obrot: 0, bezSily: true }))]) };
}

/** Podział do skręcania. null, gdy żadna podpora nie blokuje obrotu wokół osi belki. Przeguby skręcanie przekazują dalej. */
export function podzialSkrecania(model: Model): Podzial | null {
  const blokujace = model.projekt.belka.podpory.flatMap((p, podpora): Punkt[] =>
    (p.blokujeSkrecanie ? [{ x: zaokraglijX(p.x), podpora, przesuw: Infinity, obrot: 0 }] : []));
  return blokujace.length > 0 ? podziel(model, blokujace) : null;
}

export const blad = (b: BladStatyki): { ok: false; blad: BladStatyki } => ({ ok: false, blad: b });

const liczba = (v: number): string => String(Math.round(v * 1000) / 1000).replace('.', ',');
