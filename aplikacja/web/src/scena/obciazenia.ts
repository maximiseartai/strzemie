/** Obciążenia i podpory jako bryły: co i gdzie stoi na belce. Wszystko w metrach, przed ugięciem. */
import { Matrix4, Vector3 } from 'three';
import { obrotBelki, oparta, skladowe, trzymaWBok, zamocowana, type Geometria, type Model, type Obciazenie, type Podpora } from '@strzemie/silnik';
import { bezPodpisu } from '../dane/edycja.ts';
import { zJednostka } from '../format.ts';
import { katObciazenia, kierunekObciazenia, opisKierunku } from '../stan/kierunki.ts';
import { koniecOsi, type Pokaz } from '../stan/pokaz.ts';
import type { Zaznaczenie } from '../stan/widok.ts';
import { LUK_DO, LUK_OD, type PasObciazenia } from './geometrie.ts';
import { najdluzszyOdcinek } from './mapy.ts';

/** Jeden egzemplarz bryły. Przesuwa się razem z punktem belki (kx, ky), do którego jest przyczepiony. */
export interface Egzemplarz {
  macierz: Matrix4;
  kx: number;
  ky: number;
  /** Numer w `elementy`. */
  element: number;
  /** Cokół lub ściana, a nie rzecz do chwycenia. */
  neutralny: boolean;
}

/** To, co można wskazać i przesunąć. Trafienie sprawdzamy na ekranie, bo strzałka ma kilka pikseli szerokości. */
export interface Element {
  zaznaczenie: Zaznaczenie;
  /** Łamana albo punkty bryły, m. */
  punkty: Vector3[];
  /** Kształt pełny, a nie sama linia. */
  pelny: boolean;
  /** Miejsce na belce, do którego element jest przyczepiony. null = każdy punkt osobno. */
  kx: number | null;
}

/** Miejsce na podpis: na punkcie, nad nim albo obok, po tej stronie, na którą na ekranie wychodzi koniec pasma. */
export interface MiejsceEtykiety {
  punkt: Vector3;
  strona: 'na' | 'nad' | 'obok';
}

export interface Etykieta {
  element: number;
  tekst: string;
  /** W którą stronę obciążenie odstaje od belki. Patrząc wzdłuż niej, podpis zasłaniałby przekrój. Brak = w górę. */
  ku?: Vector3;
  /** Od najlepszego. Podpis staje na pierwszym, które mieści się w kadrze i na nic nie nachodzi. */
  miejsca: MiejsceEtykiety[];
}

/** Koło, po którym jeździ ogon obciążenia obracanego wokół belki. */
export interface Obracane {
  id: string;
  /** Miejsce, przez które przechodzi linia działania, m. */
  srodek: Vector3;
  promien: number;
  /** Od tej odległości rysunek obciążenia nie sięga uchwytu, więc łączy je cienka linia. */
  odSrodka: number;
}

export interface Wyposazenie {
  obracane: Obracane[];
  walce: Egzemplarz[];
  stozki: Egzemplarz[];
  pudla: Egzemplarz[];
  luki: Egzemplarz[];
  pasy: PasObciazenia[];
  elementy: Element[];
  etykiety: Etykieta[];
}

/** Rozmiar odniesienia dla strzałek i podpór. Przy smukłej belce rośnie z długością, żeby strzałki nie znikły. */
export const modul = ({ projekt, geometria }: Model): number => Math.max(geometria.h / 1000, projekt.belka.dlugosc / 20);

/** Wysokość podpór. Taka sama podłoga jest w obliczeniach pęknięcia (`domyslnaPodloga`), więc belka ma dokąd spaść, a obraz nie skacze. */
export const wysokoscPodpor = (model: Model): number => Math.max(model.geometria.h / 1000, najdluzszyOdcinek(model) / 10);

/**
 * Wysokość obciążeń nad spodem belki, na którą zostawiamy miejsce w kadrze. Nie zależy od wartości ani położenia,
 * więc kadr stoi, gdy użytkownik zmienia siłę. Siła na samym końcu belki może dlatego wejść pod przyciski.
 */
export function szczytObciazen(model: Model): number {
  // Obciążenie, które działa dokładnie w bok, nie stoi na belce i nie potrzebuje miejsca nad nią.
  const obciazenia = model.projekt.obciazenia.filter((o) => kierunekObciazenia(o) !== 'bok' || o.rodzaj === 'moment');
  const h = model.geometria.h / 1000;
  const rozlozone = obciazenia.filter((o) => o.rodzaj === 'liniowe').length;
  const skupione = obciazenia.some((o) => o.rodzaj !== 'liniowe' && o.rodzaj !== 'temperatura');
  return h + modul(model) * (Math.min(rozlozone, 3) * 0.42 + (skupione ? 0.65 : 0.05));
}

const GORA = new Vector3(0, 1, 0);

/** Walec lub stożek (oś y, wysokość 1) postawiony od `a` w kierunku `k` na długość `dl`. */
function wzdluz(a: Vector3, k: Vector3, dl: number, r: number): Matrix4 {
  const obrot = new Matrix4();
  const y = k.clone().normalize();
  const x = new Vector3().crossVectors(Math.abs(y.y) > 0.99 ? new Vector3(0, 0, 1) : GORA, y).normalize();
  const z = new Vector3().crossVectors(x, y);
  obrot.makeBasis(x.multiplyScalar(r), y.multiplyScalar(dl), z.multiplyScalar(r));
  return obrot.setPosition(a);
}

/** Kąt dopisujemy tylko tam, gdzie strzałka go nie rozstrzyga. Że działa w bok albo wzdłuż, widać od razu. */
const zKierunkiem = (o: Obciazenie, tekst: string): string => (kierunekObciazenia(o) === 'kat' ? `${tekst}, ${opisKierunku(o)}` : tekst);

const pudlo = (x: number, y: number, z: number, dx: number, dy: number, dz: number): Matrix4 =>
  new Matrix4().makeScale(dx, dy, dz).setPosition(x, y, z);

/** Obciążenie, które w próbie dopiero rośnie: ile razy jest większe niż w projekcie i jaką część pełnej długości mają jego strzałki. */
export interface Wzrost {
  mnoznik: number;
  dlugosc: number;
}
const Z_PROJEKTU: Wzrost = { mnoznik: 1, dlugosc: 1 };

export function rozstawWyposazenie(model: Model, podloga = wysokoscPodpor(model), wzrost = Z_PROJEKTU): Wyposazenie {
  const w: Wyposazenie = { obracane: [], walce: [], stozki: [], pudla: [], luki: [], pasy: [], elementy: [], etykiety: [] };
  for (const p of model.projekt.belka.podpory) dodajPodpore(w, model, p, podloga);
  dodajObciazenia(w, model, wzrost);
  for (const e of w.etykiety) e.miejsca = bezCudzychPasm(e, w.pasy);
  return w;
}

/** Obciążenia próby: strzałki i liczby dla tej chwili, w której jest pokaz. */
export interface RosnaceObciazenie {
  /** Najdłuższe strzałki, na końcu osi obciążenia. */
  pelne: Wyposazenie;
  teraz: () => Wyposazenie;
  jest: () => boolean;
}

export function rosnaceObciazenie(model: Model, podloga: number, pokaz: Pick<Pokaz, 'mnoznik' | 'proba'>): RosnaceObciazenie {
  const koniec = koniecOsi(pokaz.proba);
  const przy = (mnoznik: number) => rozstawWyposazenie(model, podloga, { mnoznik, dlugosc: mnoznik / koniec });
  let ostatnie = { mnoznik: koniec, w: przy(koniec) };
  return {
    pelne: ostatnie.w,
    teraz() {
      if (ostatnie.mnoznik !== pokaz.mnoznik) ostatnie = { mnoznik: pokaz.mnoznik, w: przy(pokaz.mnoznik) };
      return ostatnie.w;
    },
    jest: () => pokaz.mnoznik > 0,
  };
}

/** Podpis obok końca pasma nie może stanąć na sąsiednim paśmie, bo opisywałby wtedy nie to obciążenie. */
function bezCudzychPasm({ element, miejsca }: Etykieta, pasy: readonly PasObciazenia[]): MiejsceEtykiety[] {
  const wlasny = pasy.find((p) => p.element === element);
  if (!wlasny || wlasny.ku.y !== 1) return miejsca;
  return miejsca.filter(({ punkt: { x, y }, strona }) => strona !== 'obok' || !pasy.some((p) => p !== wlasny && p.ku.y === 1
    && y > p.y && y < p.y + Math.max(Math.abs(p.h1), Math.abs(p.h2)) && (x === wlasny.x2 ? p.x2 > x : p.x1 < x)));
}

function dodajPodpore(w: Wyposazenie, model: Model, p: Podpora, H: number): void {
  // Podpora, która trzyma tylko wzdłuż, niczego nie podpiera.
  if (!oparta(p) && !zamocowana(p)) return;
  const h = model.geometria.h / 1000;
  const b = model.geometria.pasma[0]!.b / 1000;
  const L = model.projekt.belka.dlugosc;
  const element = w.elementy.length;
  // Po tym shader poznaje podporę i to, że ta się nie przechyla razem z końcem belki.
  const baza = { kx: p.x, ky: zamocowana(p) ? -1 : 0, element };
  const dodajPudlo = (neutralny: boolean, macierz: Matrix4) => w.pudla.push({ ...baza, neutralny, macierz });

  if (zamocowana(p) && (p.x === 0 || p.x === L)) {
    const strona = p.x === 0 ? -1 : 1;
    const gr = 0.05 * h;
    const bMax = Math.max(...model.geometria.pasma.map((q) => q.b)) / 1000;
    const wysokosc = H + 1.55 * h;
    dodajPudlo(false, pudlo(p.x + strona * gr * 0.5, h / 2, 0, gr, 1.3 * h, bMax + 0.3 * h));
    dodajPudlo(true, pudlo(p.x + strona * (gr + 0.3 * h), wysokosc / 2 - H, 0, 0.6 * h, wysokosc, bMax + 0.4 * h));
    const x = p.x + strona * gr;
    w.elementy.push({
      zaznaczenie: { rodzaj: 'podpora', id: p.id }, pelny: true, kx: p.x,
      punkty: [-1, 1].flatMap((s) => [-0.15 * h, 1.15 * h].flatMap((y) => [p.x, x].map((q) => new Vector3(q, y, (s * (bMax + 0.3 * h)) / 2)))),
    });
    return;
  }

  const szer = Math.max(p.szerokosc / 1000, 0.12 * h);
  const plyta = Math.min(0.05 * h, 0.2 * H);
  const r = Math.min(0.11 * h, 0.22 * H);
  const spod = -plyta - 2 * r;
  // Podpora na końcu belki ma oś na jej krawędzi. Płytę ucinamy tuż za betonem, bo dalej niczego nie podpiera.
  const plytaOd = Math.max(p.x - szer / 2, -0.12 * h);
  const plytaDo = Math.min(p.x + szer / 2, L + 0.12 * h);
  dodajPudlo(false, pudlo((plytaOd + plytaDo) / 2, -plyta / 2, 0, plytaDo - plytaOd, plyta, b * 0.98));
  if (model.przestrzen?.bok && trzymaWBok(p)) {
    // Dwie blachy, między którymi belka nie ma dokąd uciec. Pytanie, czy podpora trzyma w bok, ma tylko belka, która się w bok wygina.
    const wysokosc = 0.16 * h;
    for (const strona of [-1, 1]) {
      const z = doKrawedzi(model.geometria, wysokosc / 2, 0, 0, strona);
      dodajPudlo(false, pudlo((plytaOd + plytaDo) / 2, wysokosc / 2 - plyta / 2, strona * (z + plyta / 2), plytaDo - plytaOd, wysokosc + plyta, plyta));
    }
  }
  if (zamocowana(p)) {
    // Utwierdzenie w środku belki: słup sztywno połączony ze spodem i kołnierz na górze.
    dodajPudlo(false, pudlo(p.x, h + plyta / 2, 0, szer, plyta, b * 0.98));
    dodajPudlo(true, pudlo(p.x, (-plyta - H) / 2, 0, szer * 0.9, H - plyta, b * 0.9));
  } else {
    w.walce.push({
      ...baza, neutralny: false,
      macierz: wzdluz(new Vector3(p.x, -plyta - r, -b * 0.47), new Vector3(0, 0, 1), b * 0.94, r),
    });
    dodajPudlo(true, pudlo(p.x, (spod - H) / 2, 0, Math.max(szer, 3 * r), H + spod, b * 1.1));
  }
  w.elementy.push({
    zaznaczenie: { rodzaj: 'podpora', id: p.id }, pelny: true, kx: p.x,
    punkty: [-1, 1].flatMap((s) => [spod, 0].flatMap((y) => [-1, 1].map((q) => new Vector3(p.x + (q * szer) / 2, y, (s * b) / 2)))),
  });
}

/** Jak daleko od punktu (y, z) w kierunku (uy, uz) kończy się beton, m. Zero, gdy punkt leży poza belką i linia w nią nie wchodzi. */
export function doKrawedzi({ obrys }: Pick<Geometria, 'obrys'>, y: number, z: number, uy: number, uz: number): number {
  let naj = 0;
  obrys.forEach((a, i) => {
    const b = obrys[(i + 1) % obrys.length]!;
    const [ay, az, dy, dz] = [a.y / 1000 - y, a.z / 1000 - z, (b.y - a.y) / 1000, (b.z - a.z) / 1000];
    const wyznacznik = uz * dy - uy * dz;
    if (Math.abs(wyznacznik) < 1e-12) return;
    const t = (az * dy - ay * dz) / wyznacznik;
    const s = (az * uy - ay * uz) / wyznacznik;
    if (s >= -1e-9 && s <= 1 + 1e-9 && t > naj) naj = t;
  });
  return naj;
}

type Skosne = Extract<Obciazenie, { rodzaj: 'sila' | 'liniowe' }>;

/** Linia działania w osiach przekroju: punkt, przez który przechodzi, i kierunek, z którego przychodzi obciążenie. */
export function liniaDzialania(model: Model, o: Skosne, kat = katObciazenia(o)) {
  const { geometria: g, projekt } = model;
  const s = skladowe({ kat, pochylenie: o.pochylenie }, obrotBelki(projekt));
  const wPrzekroju = Math.hypot(s.pion, s.bok);
  return {
    /** Siła dokładnie wzdłuż belki nie ma w przekroju żadnego kierunku. */
    wzdluz: wPrzekroju < 1e-6 ? Math.sign(s.wzdluz) : 0,
    prosto: s.pion === 1,
    y: (o.wysokosc ?? (wPrzekroju < 1e-6 ? g.yc : g.yScinania)) / 1000,
    z: o.mimosrod / 1000,
    /** W stronę ogona, z długością 1 w płaszczyźnie przekroju. */
    ku: new Vector3(-s.wzdluz, s.pion, -s.bok).divideScalar(wPrzekroju < 1e-6 ? 1 : wPrzekroju),
  };
}

function dodajObciazenia(w: Wyposazenie, model: Model, { mnoznik, dlugosc }: Wzrost): void {
  const { obciazenia, belka } = model.projekt;
  const h = model.geometria.h / 1000;
  const U = modul(model);
  /** Jednostka tego, co odstaje od belki. Rośnie razem z obciążeniem, a grubość strzałek i ich rozstaw zostają. */
  const D = U * dlugosc;
  /** Krótka strzałka o pełnej grubości wyglądałaby jak plama. */
  const grubosc = U * Math.min(1, 3 * dlugosc);
  const naj = (wartosci: number[]) => Math.max(...wartosci.map(Math.abs), 1e-9);
  const pMax = naj(obciazenia.flatMap((o) => (o.rodzaj === 'sila' ? [o.P] : o.rodzaj === 'pojazd' ? o.osie.map((s) => s.P) : [])));
  const qMax = naj(obciazenia.flatMap((o) => (o.rodzaj === 'liniowe' ? [o.q1, o.q2] : [])));

  // Obciążenia rozłożone stoją jedno na drugim, tak jak rysuje się je na schemacie.
  const zajete: { x1: number; x2: number; od: number; y: number }[] = [];
  const nad = (x1: number, x2: number) => zajete.filter((z) => z.x1 < x2 && x1 < z.x2);
  const poziom = (x1: number, x2: number) => nad(x1, x2).reduce((y, z) => Math.max(y, z.y), h);
  /** Najniższe wolne miejsce, a nie wierzch stosu. Inaczej długi rząd obciążeń, z których każde zachodzi na następne, rósłby jak schody. */
  const postaw = (x1: number, x2: number, wysokosc: number): number => {
    const sasiedzi = nad(x1, x2).sort((a, b) => a.od - b.od);
    const y = sasiedzi.reduce((dol, z) => (z.od < dol + wysokosc && dol < z.y ? z.y : dol), h);
    zajete.push({ x1, x2, od: y, y: y + wysokosc });
    return y;
  };

  const dodaj = (o: Obciazenie, element: Omit<Element, 'zaznaczenie'>): number =>
    w.elementy.push({ ...element, zaznaczenie: { rodzaj: 'obciazenie', id: o.id } }) - 1;

  /** Strzałka od `ogon` do `grot`. Jedzie razem z miejscem belki, do którego jest przyczepiona. */
  const strzalka = (element: number, kx: number, ogon: Vector3, grot: Vector3, r: number, zaczep?: { y: number }) => {
    const k = new Vector3().subVectors(grot, ogon);
    const dl = k.length();
    if (dl === 0) return;
    const glowa = Math.min(6.5 * r, 0.6 * dl);
    // Zero i mniej znaczy w shaderze podporę.
    const baza = { kx, ky: zaczep ? Math.max(zaczep.y, 1e-3) : h, element, neutralny: false };
    w.walce.push({ ...baza, macierz: wzdluz(ogon, k, dl - glowa * 0.9, r) });
    w.stozki.push({ ...baza, macierz: wzdluz(grot.clone().addScaledVector(k, -glowa / dl), k, glowa, 2.6 * r) });
  };

  const opisane = bezPodpisu(obciazenia);
  const obrys = model.geometria.obrys.map((p) => new Vector3(0, p.y / 1000, p.z / 1000));
  const najdalszyRog = (y: number, z: number) => Math.max(...obrys.map((p) => Math.hypot(p.y - y, p.z - z)));
  /** Obciążenia z jednej strony belki stoją jedno za drugim, tak jak pionowe jedno na drugim. */
  const zajeteZBoku: { x1: number; x2: number; strona: number; d: number }[] = [];

  /** Obciążenie rozłożone, które nie działa prosto w dół. */
  const pasmoPodKatem = (o: Extract<Obciazenie, { rodzaj: 'liniowe' }>, wys: (q: number) => number) => {
    const l = liniaDzialania(model, o);
    const [h1, h2] = [wys(o.q1), wys(o.q2)];
    const szczyt = Math.max(Math.abs(h1), Math.abs(h2));
    const strona = Math.round(Math.atan2(-l.ku.z, l.ku.y) / (Math.PI / 12));
    const przesuniecie = l.wzdluz ? 0 : zajeteZBoku.reduce((d, q) => (q.strona === strona && q.x1 < o.x2 && o.x1 < q.x2 ? Math.max(d, q.d) : d), 0);
    // Wzdłuż belki pasmo stoi na niej, a strzałki leżą w nim.
    const od = l.wzdluz ? 0 : doKrawedzi(model.geometria, l.y, l.z, l.ku.y, l.ku.z) + przesuniecie;
    const ku = l.wzdluz ? GORA.clone() : l.ku;
    const [y, z] = l.wzdluz ? [postaw(o.x1, o.x2, szczyt + 0.03 * D), l.z] : [l.y + ku.y * od, l.z + ku.z * od];
    if (!l.wzdluz) zajeteZBoku.push({ x1: o.x1, x2: o.x2, strona, d: przesuniecie + szczyt + 0.03 * D });
    const naPasmie = (x: number, d: number) => new Vector3(x, y, z).addScaledVector(ku, d);
    const element = dodaj(o, {
      pelny: true, kx: null,
      punkty: [[o.x1, h1], [(o.x1 + o.x2) / 2, (h1 + h2) / 2], [o.x2, h2]].flatMap(([x, h0]) => [naPasmie(x!, 0), naPasmie(x!, Math.abs(h0!))]),
    });
    w.pasy.push({ element, x1: o.x1, x2: o.x2, y, z, h1, h2, ku });
    const ile = Math.min(Math.max(Math.round((o.x2 - o.x1) / (0.5 * U)), 1), 60);
    const krok = (o.x2 - o.x1) / ile;
    for (let k = 0; k < ile + (l.wzdluz ? 0 : 1); k++) {
      const u = (k + (l.wzdluz ? 0.5 : 0)) / ile;
      const wysokosc = h1 + (h2 - h1) * u;
      if (Math.abs(wysokosc) < 0.05 * D) continue;
      const x = o.x1 + (o.x2 - o.x1) * u;
      if (l.wzdluz) {
        const pol = 0.38 * krok * l.wzdluz * Math.sign(wysokosc);
        strzalka(element, x, naPasmie(x - pol, Math.abs(wysokosc) / 2), naPasmie(x + pol, Math.abs(wysokosc) / 2), 0.0085 * grubosc);
      } else {
        const [przy, dalej] = [naPasmie(x, 0), naPasmie(x, Math.abs(wysokosc))];
        strzalka(element, x, wysokosc > 0 ? dalej : przy, wysokosc > 0 ? przy : dalej, 0.0085 * grubosc, l);
      }
    }
    if (!opisane.has(o.id)) w.etykiety.push({
      element, ku, tekst: zKierunkiem(o, o.q1 === o.q2 ? zJednostka(mnoznik * o.q1, 'liniowe') : `${zJednostka(mnoznik * o.q1, 'liniowe')} do ${zJednostka(mnoznik * o.q2, 'liniowe')}`),
      miejsca: [
        { punkt: naPasmie(o.x2, Math.abs(h2) / 2), strona: 'obok' }, { punkt: naPasmie(o.x1, Math.abs(h1) / 2), strona: 'obok' },
        ...[0.5, 0.25, 0.75].map((u) => ({ punkt: naPasmie(o.x1 + (o.x2 - o.x1) * u, szczyt), strona: 'nad' as const })),
      ],
    });
    if (!l.wzdluz) w.obracane.push({ id: o.id, srodek: new Vector3((o.x1 + o.x2) / 2, l.y, l.z), promien: Math.max(najdalszyRog(l.y, l.z) + przesuniecie, od) + szczyt + 0.15 * U, odSrodka: od + szczyt });
  };

  for (const o of obciazenia) {
    if (o.rodzaj !== 'liniowe' || (o.q1 === 0 && o.q2 === 0)) continue;
    const wysokoscPasma = (q: number) => (q === 0 ? 0 : Math.sign(q) * D * (0.12 + (0.28 * Math.abs(q)) / qMax));
    if (!liniaDzialania(model, o).prosto) {
      pasmoPodKatem(o, wysokoscPasma);
      continue;
    }
    const [h1, h2] = [wysokoscPasma(o.q1), wysokoscPasma(o.q2)];
    const z = o.mimosrod / 1000;
    const szczyt = Math.max(Math.abs(h1), Math.abs(h2));
    const y = postaw(o.x1, o.x2, szczyt + 0.03 * D);
    const naKrancach = [o.x1, (o.x1 + o.x2) / 2, o.x2];
    const element = dodaj(o, {
      pelny: true, kx: null,
      punkty: naKrancach.flatMap((x, i) => [
        new Vector3(x, y, z), new Vector3(x, y + Math.abs([h1, (h1 + h2) / 2, h2][i]!), z),
      ]),
    });
    w.pasy.push({ element, x1: o.x1, x2: o.x2, y, z, h1, h2, ku: GORA });
    const l = liniaDzialania(model, o);
    w.obracane.push({ id: o.id, srodek: new Vector3((o.x1 + o.x2) / 2, l.y, l.z), promien: Math.max(najdalszyRog(l.y, l.z) + szczyt, y + szczyt - l.y) + 0.15 * U, odSrodka: y + szczyt - l.y });
    const ile = Math.min(Math.max(Math.round((o.x2 - o.x1) / (0.5 * U)), 1), 60);
    for (let k = 0; k <= ile; k++) {
      const u = k / ile;
      const wysokosc = h1 + (h2 - h1) * u;
      if (Math.abs(wysokosc) < 0.05 * D) continue;
      const x = o.x1 + (o.x2 - o.x1) * u;
      const dol = new Vector3(x, y, z);
      const gora = new Vector3(x, y + Math.abs(wysokosc), z);
      if (wysokosc > 0) strzalka(element, x, gora, dol, 0.0085 * grubosc);
      else strzalka(element, x, dol, gora, 0.0085 * grubosc);
    }
    if (!opisane.has(o.id)) w.etykiety.push({
      element,
      tekst: o.q1 === o.q2 ? zJednostka(mnoznik * o.q1, 'liniowe') : `${zJednostka(mnoznik * o.q1, 'liniowe')} do ${zJednostka(mnoznik * o.q2, 'liniowe')}`,
      miejsca: [
        { punkt: new Vector3(o.x2, y + Math.abs(h2) / 2, z), strona: 'obok' },
        { punkt: new Vector3(o.x1, y + Math.abs(h1) / 2, z), strona: 'obok' },
        ...[0.5, 0.25, 0.75].map((u) => ({ punkt: new Vector3(o.x1 + (o.x2 - o.x1) * u, y + szczyt, z), strona: 'nad' as const })),
      ],
    });
  }

  /** Siła, która nie działa prosto w dół. Ogon jeździ po kole wokół linii działania, więc przy obracaniu strzałka się nie rozciąga. */
  const silaPodKatem = (o: Extract<Obciazenie, { rodzaj: 'sila' }>) => {
    const l = liniaDzialania(model, o);
    const dl = D * (0.3 + (0.6 * Math.abs(o.P)) / pMax);
    let [grot, ogon]: [Vector3, Vector3] = [new Vector3(), new Vector3()];
    if (l.wzdluz) {
      const kier = l.wzdluz * Math.sign(o.P || 1);
      const L = belka.dlugosc;
      const sciana = belka.podpory.some((p) => zamocowana(p) && p.x === o.x);
      const naKoncu = (o.x === 0 || o.x === L) && !sciana;
      const zPrzodu = naKoncu ? l.z : model.geometria.szerokoscCalkowita.do / 1000 + 0.08 * U;
      const naZewnatrz = o.x === 0 ? -1 : 1;
      // Na końcu belki strzałka stoi przed jej czołem, a w środku leży na przedniej ścianie.
      const [a, b] = naKoncu && kier === naZewnatrz ? [o.x, o.x + kier * dl] : [o.x - kier * dl, o.x];
      [ogon, grot] = [new Vector3(a, l.y, zPrzodu), new Vector3(b, l.y, zPrzodu)];
    } else {
      const t = doKrawedzi(model.geometria, l.y, l.z, l.ku.y, l.ku.z);
      const R = t + dlugosc * (Math.max(poziom(o.x - 1e-6, o.x + 1e-6) - l.y + dl, najdalszyRog(l.y, l.z) + 0.25 * U) - t);
      const na = (d: number) => new Vector3(o.x + l.ku.x * (d - t), l.y + l.ku.y * d, l.z + l.ku.z * d);
      [ogon, grot] = o.P >= 0 ? [na(R), na(t)] : [na(t), na(R)];
      w.obracane.push({ id: o.id, srodek: new Vector3(o.x, l.y, l.z), promien: R, odSrodka: R });
    }
    const element = dodaj(o, { punkty: [grot, ogon], pelny: false, kx: o.x });
    strzalka(element, o.x, ogon, grot, 0.028 * grubosc, l);
    const nadBelka = l.y - h;
    if (!l.wzdluz && nadBelka > 0.02 * U) {
      // Poręcz albo szyna: siła działa nad belką, więc pokazujemy, na czym stoi.
      w.pudla.push({ kx: o.x, ky: h, element, neutralny: true, macierz: pudlo(o.x, h + nadBelka / 2, l.z, 0.06 * U, nadBelka, 0.06 * U) });
    }
    w.etykiety.push({ element, ku: l.ku, tekst: zKierunkiem(o, zJednostka(mnoznik * o.P, 'sila')), miejsca: [{ punkt: o.P >= 0 || l.wzdluz ? ogon : grot, strona: 'nad' }] });
  };

  const sila = (o: Obciazenie, x: number, P: number, z: number) => {
    const y = poziom(x - 1e-6, x + 1e-6);
    const koniec = new Vector3(x, h, z);
    const gora = new Vector3(x, y + D * (0.3 + (0.6 * Math.abs(P)) / pMax), z);
    const element = dodaj(o, { punkty: [koniec, gora], pelny: false, kx: x });
    if (P >= 0) strzalka(element, x, gora, koniec, 0.028 * grubosc);
    else strzalka(element, x, koniec, gora, 0.028 * grubosc);
    const bGora = model.geometria.pasma.at(-1)!.b / 1000;
    if (Math.abs(z) > bGora / 2) {
      // Siła stoi obok belki, więc pokazujemy ramię, na którym działa.
      const od = (Math.sign(z) * bGora) / 2;
      w.pudla.push({
        kx: x, ky: h, element, neutralny: true,
        macierz: pudlo(x, h - 0.03 * U, (od + z) / 2, 0.12 * U, 0.05 * U, Math.abs(z - od) + 0.06 * U),
      });
    }
    w.etykiety.push({ element, tekst: zJednostka(mnoznik * P, 'sila'), miejsca: [{ punkt: gora, strona: 'nad' }] });
    if (o.rodzaj === 'sila') {
      const l = liniaDzialania(model, o);
      w.obracane.push({ id: o.id, srodek: new Vector3(x, l.y, l.z), promien: gora.y - l.y, odSrodka: gora.y - l.y });
    }
  };

  /** Siła pozioma koła suwnicy, na wysokości główki szyny. Działa na zmianę w obie strony, a rysujemy jedną. */
  const silaKola = (o: Extract<Obciazenie, { rodzaj: 'pojazd' }>, x: number, { H, ramie }: { H: number; ramie: number }) => {
    const y = h + ramie / 1000;
    const dl = D * (0.3 + (0.6 * H) / pMax);
    const [ogon, grot] = [new Vector3(x, y, -dl), new Vector3(x, y, 0)];
    strzalka(dodaj(o, { punkty: [grot, ogon], pelny: false, kx: x }), x, ogon, grot, 0.02 * grubosc, { y });
  };

  const luk = (o: Obciazenie, x: number, wartosc: number, element: number, r: number, wBelce: boolean, kat = 0) => {
    const e1 = wBelce ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    // Moment dodatni kręci zgodnie z ruchem wskazówek patrząc z boku, skręcający od góry ku patrzącemu.
    const e2 = (wBelce ? new Vector3(0, -Math.cos(kat), Math.sin(kat)) : new Vector3(0, 0, 1)).multiplyScalar(wartosc >= 0 ? 1 : -1);
    const e3 = new Vector3().crossVectors(e1, e2);
    const srodek = new Vector3(x, h / 2, 0);
    const naLuku = (kat: number) => srodek.clone().addScaledVector(e1, r * Math.cos(kat)).addScaledVector(e2, r * Math.sin(kat));
    const baza = { kx: x, ky: h / 2, element, neutralny: false };
    w.luki.push({
      ...baza,
      macierz: new Matrix4().makeBasis(e1.clone().multiplyScalar(r), e2.clone().multiplyScalar(r), e3.multiplyScalar(r)).setPosition(srodek),
    });
    const kierunek = e1.clone().multiplyScalar(-Math.sin(LUK_DO)).addScaledVector(e2, Math.cos(LUK_DO));
    w.stozki.push({ ...baza, macierz: wzdluz(naLuku(LUK_DO).addScaledVector(kierunek, -0.02 * r), kierunek, 0.24 * r, 0.085 * r) });
    return Array.from({ length: 17 }, (_, i) => naLuku(LUK_OD + ((LUK_DO - LUK_OD) * i) / 16));
  };

  // Łuk o promieniu bliskim zera schowałby się w belce, więc od razu wychodzi przed beton, a potem już tylko rośnie.
  const wielkoscLuku = Math.min(1, 50 * dlugosc) * (0.8 + 0.2 * dlugosc);
  const rMomentu = (0.62 * h + 0.18 * U) * wielkoscLuku;
  const rSkrecania = (Math.hypot(h, Math.max(...model.geometria.pasma.map((p) => p.b)) / 1000) / 2 + 0.1 * U) * wielkoscLuku;
  for (const o of obciazenia) {
    const element = w.elementy.length;
    switch (o.rodzaj) {
      case 'sila':
        if (o.P === 0) break;
        if (liniaDzialania(model, o).prosto) sila(o, o.x, o.P, o.mimosrod / 1000);
        else silaPodKatem(o);
        break;
      case 'pojazd':
        for (const os of o.osie) {
          const x = o.x + os.dx;
          if (x < 0 || x > belka.dlugosc) continue;
          sila(o, x, os.P, 0);
          if (o.poziome && o.poziome.H > 0) silaKola(o, x, o.poziome);
        }
        break;
      case 'moment':
      case 'skrecajacy': {
        const wBelce = o.rodzaj === 'moment';
        const wartosc = wBelce ? o.M : o.T;
        if (wartosc === 0) break;
        const r = wBelce ? rMomentu : rSkrecania;
        const kat = wBelce ? ((katObciazenia(o) - obrotBelki(model.projekt)) * Math.PI) / 180 : 0;
        const punkty = luk(o, o.x, wartosc, element, r, wBelce, kat);
        dodaj(o, { punkty, pelny: false, kx: o.x });
        w.etykiety.push({ element, tekst: zKierunkiem(o, zJednostka(mnoznik * wartosc, 'moment')), miejsca: [{ punkt: kat === 0 ? new Vector3(o.x, h / 2 + r, 0) : punkty.reduce((a, b) => (b.y > a.y ? b : a)), strona: 'nad' }] });
        break;
      }
      case 'skrecajace_liniowe': {
        const ile = Math.min(Math.max(Math.round((o.x2 - o.x1) / U), 1), 24);
        const punkty = Array.from({ length: ile + 1 }, (_, k) => {
          const x = o.x1 + ((o.x2 - o.x1) * k) / ile;
          const t = o.t1 + ((o.t2 - o.t1) * k) / ile;
          return t === 0 ? [] : luk(o, x, t, element, rSkrecania, false);
        }).flat();
        if (punkty.length === 0) break;
        const szczyt = (x: number) => new Vector3(x, h / 2 + rSkrecania, 0);
        dodaj(o, { punkty: [szczyt(o.x1), szczyt(o.x2)], pelny: false, kx: null });
        w.etykiety.push({
          element, tekst: `${zJednostka(mnoznik * (Math.abs(o.t1) > Math.abs(o.t2) ? o.t1 : o.t2), 'moment')}/m`,
          miejsca: [{ punkt: szczyt((o.x1 + o.x2) / 2), strona: 'nad' }],
        });
        break;
      }
      case 'liniowe':
      case 'temperatura':
        break;
      default:
        o satisfies never;
    }
  }
}
