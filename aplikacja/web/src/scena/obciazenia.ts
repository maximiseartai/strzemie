/** Obciążenia i podpory jako bryły: co i gdzie stoi na belce. Wszystko w metrach, przed ugięciem. */
import { Matrix4, Vector3 } from 'three';
import type { Model, Obciazenie, Podpora } from '@strzemie/silnik';
import { zJednostka } from '../format.ts';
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
  /** Od najlepszego. Podpis staje na pierwszym, które mieści się w kadrze i na nic nie nachodzi. */
  miejsca: MiejsceEtykiety[];
}

export interface Wyposazenie {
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
  const { obciazenia } = model.projekt;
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

const pudlo = (x: number, y: number, z: number, dx: number, dy: number, dz: number): Matrix4 =>
  new Matrix4().makeScale(dx, dy, dz).setPosition(x, y, z);

export function rozstawWyposazenie(model: Model, podloga = wysokoscPodpor(model)): Wyposazenie {
  const w: Wyposazenie = { walce: [], stozki: [], pudla: [], luki: [], pasy: [], elementy: [], etykiety: [] };
  for (const p of model.projekt.belka.podpory) dodajPodpore(w, model, p, podloga);
  dodajObciazenia(w, model);
  for (const e of w.etykiety) e.miejsca = bezCudzychPasm(e, w.pasy);
  return w;
}

/** Podpis obok końca pasma nie może stanąć na sąsiednim paśmie, bo opisywałby wtedy nie to obciążenie. */
function bezCudzychPasm({ element, miejsca }: Etykieta, pasy: readonly PasObciazenia[]): MiejsceEtykiety[] {
  const wlasny = pasy.find((p) => p.element === element);
  if (!wlasny) return miejsca;
  return miejsca.filter(({ punkt: { x, y }, strona }) => strona !== 'obok' || !pasy.some((p) => p !== wlasny
    && y > p.y && y < p.y + Math.max(Math.abs(p.h1), Math.abs(p.h2)) && (x === wlasny.x2 ? p.x2 > x : p.x1 < x)));
}

function dodajPodpore(w: Wyposazenie, model: Model, p: Podpora, H: number): void {
  const h = model.geometria.h / 1000;
  const b = model.geometria.pasma[0]!.b / 1000;
  const L = model.projekt.belka.dlugosc;
  const element = w.elementy.length;
  // Po tym shader poznaje podporę i to, że ta się nie przechyla razem z końcem belki.
  const baza = { kx: p.x, ky: p.rodzaj === 'utwierdzenie' ? -1 : 0, element };
  const dodajPudlo = (neutralny: boolean, macierz: Matrix4) => w.pudla.push({ ...baza, neutralny, macierz });

  if (p.rodzaj === 'utwierdzenie' && (p.x === 0 || p.x === L)) {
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
  if (p.rodzaj === 'utwierdzenie') {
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

function dodajObciazenia(w: Wyposazenie, model: Model): void {
  const { obciazenia, belka } = model.projekt;
  const h = model.geometria.h / 1000;
  const U = modul(model);
  const naj = (wartosci: number[]) => Math.max(...wartosci.map(Math.abs), 1e-9);
  const pMax = naj(obciazenia.flatMap((o) => (o.rodzaj === 'sila' ? [o.P] : o.rodzaj === 'pojazd' ? o.osie.map((s) => s.P) : [])));
  const qMax = naj(obciazenia.flatMap((o) => (o.rodzaj === 'liniowe' ? [o.q1, o.q2] : [])));

  // Obciążenia rozłożone stoją jedno na drugim, tak jak rysuje się je na schemacie.
  const zajete: { x1: number; x2: number; y: number }[] = [];
  const poziom = (x1: number, x2: number) =>
    zajete.reduce((y, z) => (z.x1 < x2 && x1 < z.x2 ? Math.max(y, z.y) : y), h);

  const dodaj = (o: Obciazenie, element: Omit<Element, 'zaznaczenie'>): number =>
    w.elementy.push({ ...element, zaznaczenie: { rodzaj: 'obciazenie', id: o.id } }) - 1;

  /** Strzałka od `ogon` do `grot`. */
  const strzalka = (element: number, kx: number, ogon: Vector3, grot: Vector3, r: number) => {
    const k = new Vector3().subVectors(grot, ogon);
    const dl = k.length();
    const glowa = Math.min(6.5 * r, 0.6 * dl);
    const baza = { kx, ky: h, element, neutralny: false };
    w.walce.push({ ...baza, macierz: wzdluz(ogon, k, dl - glowa * 0.9, r) });
    w.stozki.push({ ...baza, macierz: wzdluz(grot.clone().addScaledVector(k, -glowa / dl), k, glowa, 2.6 * r) });
  };

  for (const o of obciazenia) {
    if (o.rodzaj !== 'liniowe' || (o.q1 === 0 && o.q2 === 0)) continue;
    const y = poziom(o.x1, o.x2);
    const wys = (q: number) => (q === 0 ? 0 : Math.sign(q) * U * (0.12 + (0.28 * Math.abs(q)) / qMax));
    const [h1, h2] = [wys(o.q1), wys(o.q2)];
    const z = o.mimosrod / 1000;
    const szczyt = Math.max(Math.abs(h1), Math.abs(h2));
    zajete.push({ x1: o.x1, x2: o.x2, y: y + szczyt + 0.03 * U });
    const naKrancach = [o.x1, (o.x1 + o.x2) / 2, o.x2];
    const element = dodaj(o, {
      pelny: true, kx: null,
      punkty: naKrancach.flatMap((x, i) => [
        new Vector3(x, y, z), new Vector3(x, y + Math.abs([h1, (h1 + h2) / 2, h2][i]!), z),
      ]),
    });
    w.pasy.push({ element, x1: o.x1, x2: o.x2, y, z, h1, h2 });
    const ile = Math.min(Math.max(Math.round((o.x2 - o.x1) / (0.5 * U)), 1), 60);
    for (let k = 0; k <= ile; k++) {
      const u = k / ile;
      const wysokosc = h1 + (h2 - h1) * u;
      if (Math.abs(wysokosc) < 0.05 * U) continue;
      const x = o.x1 + (o.x2 - o.x1) * u;
      const dol = new Vector3(x, y, z);
      const gora = new Vector3(x, y + Math.abs(wysokosc), z);
      if (wysokosc > 0) strzalka(element, x, gora, dol, 0.0085 * U);
      else strzalka(element, x, dol, gora, 0.0085 * U);
    }
    w.etykiety.push({
      element,
      tekst: o.q1 === o.q2 ? zJednostka(o.q1, 'liniowe') : `${zJednostka(o.q1, 'liniowe')} do ${zJednostka(o.q2, 'liniowe')}`,
      miejsca: [
        { punkt: new Vector3(o.x2, y + Math.abs(h2) / 2, z), strona: 'obok' },
        { punkt: new Vector3(o.x1, y + Math.abs(h1) / 2, z), strona: 'obok' },
        ...[0.5, 0.25, 0.75].map((u) => ({ punkt: new Vector3(o.x1 + (o.x2 - o.x1) * u, y + szczyt, z), strona: 'nad' as const })),
      ],
    });
  }

  const sila = (o: Obciazenie, x: number, P: number, z: number) => {
    const y = poziom(x - 1e-6, x + 1e-6);
    const koniec = new Vector3(x, h, z);
    const gora = new Vector3(x, y + U * (0.3 + (0.6 * Math.abs(P)) / pMax), z);
    const element = dodaj(o, { punkty: [koniec, gora], pelny: false, kx: x });
    if (P >= 0) strzalka(element, x, gora, koniec, 0.028 * U);
    else strzalka(element, x, koniec, gora, 0.028 * U);
    const bGora = model.geometria.pasma.at(-1)!.b / 1000;
    if (Math.abs(z) > bGora / 2) {
      // Siła stoi obok belki, więc pokazujemy ramię, na którym działa.
      const od = (Math.sign(z) * bGora) / 2;
      w.pudla.push({
        kx: x, ky: h, element, neutralny: true,
        macierz: pudlo(x, h - 0.03 * U, (od + z) / 2, 0.12 * U, 0.05 * U, Math.abs(z - od) + 0.06 * U),
      });
    }
    w.etykiety.push({ element, tekst: zJednostka(P, 'sila'), miejsca: [{ punkt: gora, strona: 'nad' }] });
  };

  const luk = (o: Obciazenie, x: number, wartosc: number, element: number, r: number, wBelce: boolean) => {
    const e1 = wBelce ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    // Moment dodatni kręci zgodnie z ruchem wskazówek patrząc z boku, skręcający od góry ku patrzącemu.
    const e2 = (wBelce ? new Vector3(0, -1, 0) : new Vector3(0, 0, 1)).multiplyScalar(wartosc >= 0 ? 1 : -1);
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

  const rMomentu = 0.62 * h + 0.18 * U;
  const rSkrecania = Math.hypot(h, Math.max(...model.geometria.pasma.map((p) => p.b)) / 1000) / 2 + 0.1 * U;
  for (const o of obciazenia) {
    const element = w.elementy.length;
    switch (o.rodzaj) {
      case 'sila':
        if (o.P !== 0) sila(o, o.x, o.P, o.mimosrod / 1000);
        break;
      case 'pojazd':
        for (const os of o.osie) {
          const x = o.x + os.dx;
          if (x >= 0 && x <= belka.dlugosc) sila(o, x, os.P, 0);
        }
        break;
      case 'moment':
      case 'skrecajacy': {
        const wBelce = o.rodzaj === 'moment';
        const wartosc = wBelce ? o.M : o.T;
        if (wartosc === 0) break;
        const r = wBelce ? rMomentu : rSkrecania;
        const punkty = luk(o, o.x, wartosc, element, r, wBelce);
        dodaj(o, { punkty, pelny: false, kx: o.x });
        w.etykiety.push({ element, tekst: zJednostka(wartosc, 'moment'), miejsca: [{ punkt: new Vector3(o.x, h / 2 + r, 0), strona: 'nad' }] });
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
          element, tekst: `${zJednostka(Math.abs(o.t1) > Math.abs(o.t2) ? o.t1 : o.t2, 'moment')}/m`,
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
