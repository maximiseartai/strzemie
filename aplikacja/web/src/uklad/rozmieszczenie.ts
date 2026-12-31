/**
 * Co i gdzie stoi na rysunku: wymiary, obciążenia, podpory i ich podpisy, w pikselach. Z jednego rozmieszczenia korzysta rysunek, chwytanie
 * i kadr, więc podpis nigdy nie jest ucięty, a trafia się w to, co widać.
 */
import { osiePreta, wiersz, type ObciazenieUkladu, type Pret, type Uklad } from '@strzemie/uklady';
import { grot } from '../schemat/ksztalty.ts';
import { znakPodpory, type Znak } from '../schemat/symbole.ts';
import { PISMO, poleNachodzi, poleTekstu, type PoleTekstu, szerokoscTekstu } from '../ui/etykiety.ts';
import { kadrCalosci, type Okno } from '../kamera/prawo.ts';
import { kameraKadru, kartkaRysownika, naKartce, ogladanaKartka, rownolegle, type Czesc, type OgladaneRownolegle } from '../kamera/rownolegla.ts';
import { katyKamery, osieKamery, rzut, rzutKierunku, zUkosa, type Kamera, type Px, type Rzut } from '../kamera/rzut.ts';
import { czesciObciazenia, gabaryt, jestPionowy, kierunekObciazenia, konce, linie, miedzy, OSIE, pret, wartoscObciazenia, wezel, wWezle, type Os, type Punkt } from '@strzemie/edycja/uklad';
import { jestSciana, katZnaku, wiezyZnaku } from '@strzemie/edycja/podpory';
import { ruchyOsiadania, strzalkaOsiadania, type Osiadanie } from '@strzemie/edycja/osiadanie';
import { poStronach, stopnie, zginaSie, type Temperatura } from '@strzemie/edycja/wymuszenia';
import { zapisKrotko as bezZer } from '@strzemie/silnik/zapis';

export { bezZer };

export type Kotwica = 'start' | 'middle' | 'end';

export type CelPodpisu = { co: 'wymiar'; os: Os; odcinek: number; wartosc: number } | { co: 'wartosc'; id: string };

export interface Podpis {
  klucz: string;
  x: number;
  y: number;
  tekst: string;
  kotwica: Kotwica;
  cel: CelPodpisu;
  wzdluz?: Px;
  /** Podpis, na który nie ma miejsca, dalej da się kliknąć. */
  ukryty?: true;
  pole: { x0: number; y0: number; x1: number; y1: number };
}

type Odcinek = readonly [number, number, number, number];

export interface RysunekObciazenia {
  id: string;
  grube: Odcinek[];
  cienkie: Odcinek[];
  pasma: string[];
  groty: string;
  luki: string;
}

export interface RysunekPodpory {
  wezel: string;
  transform: string;
  znak: Znak;
}

export interface Rozmieszczenie {
  wezly: ReadonlyMap<string, Px>;
  wymiary: { linie: Odcinek[]; kreski: Odcinek[] };
  obciazenia: RysunekObciazenia[];
  podpory: RysunekPodpory[];
  podpisy: Podpis[];
}

const POLE_PALCA = { bok: 6, gora: 5, dol: 8 } as const;

const WYSOKOSC_CYFR = 11;

function podpis(klucz: string, x: number, y: number, tekst: string, kotwica: Kotwica, cel: CelPodpisu): Podpis {
  const szer = szerokoscTekstu(tekst, PISMO);
  const x0 = kotwica === 'middle' ? x - szer / 2 : kotwica === 'start' ? x : x - szer;

  return { klucz, x, y, tekst, kotwica, cel, pole: { x0: x0 - POLE_PALCA.bok, x1: x0 + szer + POLE_PALCA.bok, y0: y - WYSOKOSC_CYFR - POLE_PALCA.gora, y1: y + POLE_PALCA.dol } };
}

export function rozmiesc(u: Uklad, k: Kamera, telefon: boolean, zJednostkami = true): Rozmieszczenie {
  const E = rzut(k);
  const wezly = new Map(u.wezly.map((w) => [w.id, E(w)]));
  const sily = obciazenia(u, k, E, wezly, zJednostkami);
  const wym = wymiary(u, k, E, telefon, sily.zLewej, polaPodpor(u, wezly, telefon));

  return { wezly, wymiary: wym, obciazenia: sily.rysunki, podpory: podpory(u, k, wezly, telefon), podpisy: [...wym.podpisy, ...sily.podpisy] };
}

// ---------------------------------------------------------------- podpory

/** Rozmiar znaku podpory. */
const skalaZnaku = (telefon: boolean): number => (telefon ? 1.15 : 1.35);

/** Znak wokół punktu (0, 0): ściana stoi na końcu pręta, który idzie w prawo, a pozostałe leżą pod nim. */
export function znakWokolZera(rodzaj: Parameters<typeof znakPodpory>[0]): Znak {
  const sciana = jestSciana(rodzaj.wiezy);

  return znakPodpory(rodzaj, { x: 0, yGora: sciana ? -5 : 0, yDol: sciana ? 5 : 0, strona: sciana ? -1 : 0 });
}

function podpory(u: Uklad, k: Kamera, wezly: ReadonlyMap<string, Px>, telefon: boolean): RysunekPodpory[] {
  // Znak leży w płaszczyźnie ramy, więc przy patrzeniu z ukosa pochyla się razem z nią, jak na rysunku w skrypcie.
  const { prawo, gora } = osieKamery(k);
  const f = (v: number) => Math.round(v * 1e4) / 1e4;

  return u.wezly.flatMap((w) => {
    if (!w.podpora) return [];
    const [x, y] = wezly.get(w.id)!;
    const plaszczyzna = zUkosa(k) ? `matrix(${f(prawo.x)} ${f(-gora.x)} ${f(-prawo.y)} ${f(gora.y)} ${f(x)} ${f(y)})` : `translate(${f(x)} ${f(y)})`;

    return [{ wezel: w.id, transform: `${plaszczyzna} rotate(${f(-katZnaku(u, w.id, w.podpora))}) scale(${skalaZnaku(telefon)})`, znak: znakWokolZera({ wiezy: wiezyZnaku(w.podpora) }) }];
  });
}

// ---------------------------------------------------------------- obciążenia

const DLUGOSC_SILY = 46;

const WYSOKOSC_PASMA = 26;

const NAJNIZSZE_PASMO = 0.45;

const STYK_M = 1e-3;

/** Obciążenia tego samego pręta stoją jedno nad drugim. */
const RZAD = 30;

/** Połowa wysokości pręta w stronę, z której przychodzi siła, px: strzałka kończy się na jego brzegu. */
function doBrzegu(u: Uklad, p: Pret, d: Punkt, naMetr: number): number {
  const s = u.przekroje.find((q) => q.id === p.przekroj)!;
  const { h, b } = gabaryt(s);
  const { osie } = osiePreta(...konce(u, p), p.obrot);

  const na = (i: 1 | 2) => {
    const o = wiersz(osie, i);

    return Math.abs(o[0] * d.x + o[1] * d.y + o[2] * d.z);
  };

  return ((na(1) > 0.7 ? h : na(2) > 0.7 ? b : 0) / 2000) * naMetr;
}

const JEDNOSTKA: Partial<Record<ObciazenieUkladu['rodzaj'], string>> = { sila: 'kN', silaWezla: 'kN', liniowe: 'kN/m', moment: 'kNm', momentWezla: 'kNm', skrecajacy: 'kNm', skrecajace_liniowe: 'kNm/m' };

export const jednostkaObciazenia = (o: ObciazenieUkladu): string => JEDNOSTKA[o.rodzaj] ?? '';

interface KierunekNaEkranie {
  d: Punkt;
  dl: number;
  e: Px;
}

const OD_BRZEGU = 14;

const OBOK_WARTOSCI_SILY = 0.25;

const nachodza = ({ pole: a }: Podpis, { pole: b }: Podpis): boolean =>
  a.x0 + POLE_PALCA.bok < b.x1 - POLE_PALCA.bok && b.x0 + POLE_PALCA.bok < a.x1 - POLE_PALCA.bok && a.y0 + POLE_PALCA.gora < b.y1 - POLE_PALCA.dol && b.y0 + POLE_PALCA.gora < a.y1 - POLE_PALCA.dol;

function temperaturyPrzyPretach(u: Uklad, k: Kamera, E: Rzut, o: Temperatura, zajete: readonly Podpis[]): Podpis[] {
  const podpisy: Podpis[] = [];

  for (const id of o.prety) {
    const swoje = temperaturyPreta(u, k, E, o, pret(u, id));
    const bezMiejsca = [...zajete, ...podpisy].some((r) => !r.ukryty && swoje.some((q) => nachodza(q, r)));
    podpisy.push(...swoje.map((q) => (bezMiejsca ? { ...q, ukryty: true as const } : q)));
  }

  return podpisy;
}

function temperaturyPreta(u: Uklad, k: Kamera, E: Rzut, o: Temperatura, p: Pret): Podpis[] {
  const { gora, dol } = poStronach(zginaSie(p) ? o : { ...o, roznica: 0 });
  const strony = gora === dol ? [{ t: gora, w: -1 }] : [{ t: gora, w: 1 }, { t: dol, w: -1 }];
  const [a, b] = konce(u, p);
  const [x, y, z] = wiersz(osiePreta(a, b, p.obrot).osie, 1);
  const [ex, ey] = rzutKierunku(k, { x, y, z });
  const dl = Math.hypot(ex, ey);

  if (dl < 1e-6) return [];
  const [sx, sy] = E(miedzy(a, b, OBOK_WARTOSCI_SILY));
  const [koniecX, koniecY] = E(b);
  const doKonca = Math.hypot(koniecX - sx, koniecY - sy) || 1;
  const wzdluz: Px = [(koniecX - sx) / doKonca, (koniecY - sy) / doKonca];

  return strony.map(({ t, w }) => {
    const [kx, ky] = [(w * ex) / dl, (w * ey) / dl];
    const odsun = doBrzegu(u, p, { x, y, z }, dl) + OD_BRZEGU;
    const wBok = Math.abs(kx) > Math.abs(ky);

    return { ...podpis(`${o.id}:${p.id}:${w}`, sx + kx * odsun, sy + ky * odsun + (wBok ? 4 : ky > 0 ? WYSOKOSC_CYFR : 0), stopnie(t), wBok ? (kx < 0 ? 'end' : 'start') : 'middle', { co: 'wartosc', id: o.id }), wzdluz };
  });
}

const RUCH_PODPORY = { obok: 30, pod: 12, wiersz: 17, strzalka: 14, grot: 6, promien: 6, doTekstu: 6 } as const;

interface ZnakiOsiadania {
  znaki: Pick<RysunekObciazenia, 'cienkie' | 'groty' | 'luki'>;
  podpisy: Podpis[];
}

function osiadanieObokPodpory(u: Uklad, k: Kamera, o: Osiadanie, [x, y]: Px): ZnakiOsiadania {
  const { obok, pod, wiersz: naWiersz, strzalka, promien, doTekstu } = RUCH_PODPORY;
  const ponizejPretow = Math.max(0, ...wWezle(u, o.wezel).map((p) => doBrzegu(u, p, { x: 0, y: 1, z: 0 }, k.s)));
  const znaki: ZnakiOsiadania['znaki'] = { cienkie: [], groty: '', luki: '' };

  const podpisy = ruchyOsiadania(o, wezel(u, o.wezel)).map((ruch, i) => {
    const [sx, sy] = [x + obok + strzalka / 2, y + ponizejPretow + pod + i * naWiersz];
    const rodzaj = strzalkaOsiadania(ruch);

    if (rodzaj === 'prosta') {
      const [vx, vy, vz] = ruch.kierunek;
      const [ex, ey] = rzutKierunku(k, { x: vx, y: vy, z: vz });
      const dl = Math.hypot(ex, ey) || 1;
      const [kx, ky] = [((ex / dl) * strzalka) / 2, ((ey / dl) * strzalka) / 2];
      znaki.cienkie.push([sx - kx, sy - ky, sx + kx / 2, sy + ky / 2]);
      znaki.groty += grot(sx + kx, sy + ky, ex / dl, ey / dl, RUCH_PODPORY.grot);
    } else if (rodzaj === 'luk') {
      const z = ruch.kierunek[2] < 0 ? 1 : -1;
      znaki.luki += `M${n(sx - z * promien)} ${n(sy + 3)}A${promien} ${promien} 0 1 ${z > 0 ? 1 : 0} ${n(sx + z * promien)} ${n(sy + 3)}`;
      znaki.groty += grot(sx + z * promien, sy + promien, 0, 1, RUCH_PODPORY.grot);
    }

    return { ...podpis(`${o.id}:${ruch.ruch}`, x + obok + strzalka + doTekstu, sy + 4, ruch.tekst, 'start', { co: 'wartosc', id: o.id }), wzdluz: [1, 0] as const };
  });

  return { znaki, podpisy };
}

function obciazenia(u: Uklad, k: Kamera, E: Rzut, wezly: ReadonlyMap<string, Px>, zJednostkami: boolean): { rysunki: RysunekObciazenia[]; podpisy: Podpis[]; zLewej: number } {
  const podpisy: Podpis[] = [];
  const rzedy = new Map<string, number>();
  const zajete = new Map<string, (readonly [number, number])[][]>();

  const wolnyRzad = (klucz: string, x1: number, x2: number): number => {
    const pietra = zajete.get(klucz) ?? [];
    zajete.set(klucz, pietra);
    const nr = pietra.findIndex((odcinki) => odcinki.every(([a, b]) => x2 <= a + STYK_M || x1 >= b - STYK_M));

    if (nr >= 0) {
      pietra[nr]!.push([x1, x2]);

      return nr;
    }

    pietra.push([[x1, x2]]);

    return pietra.length - 1;
  };

  /** Najdalej w lewo, żeby wymiar w górę stanął za strzałkami. */
  let zLewej = Infinity;
  const ogrzane: Temperatura[] = [];
  const opisane = new Set<string>();
  const ssace = new Set(u.przypadki.filter((p) => p.dzialanie === 'wiatr').map((p) => p.id));
  const najwiekszeWSchemacie = new Map<string, number>();

  for (const o of u.obciazenia) if (o.rodzaj === 'liniowe') najwiekszeWSchemacie.set(o.przypadek, Math.max(najwiekszeWSchemacie.get(o.przypadek) ?? 1e-9, Math.abs(o.q1), Math.abs(o.q2)));

  const rysunki = u.obciazenia.flatMap((o): RysunekObciazenia[] => {
    const r: RysunekObciazenia = { id: o.id, grube: [], cienkie: [], pasma: [], groty: '', luki: '' };
    const v = wartoscObciazenia(o);

    const opis = (x: number, y: number, kotwica: Kotwica) => {
      const q = podpis(o.id, x, y, zJednostkami ? `${bezZer(Math.abs(v))}\u202f${jednostkaObciazenia(o)}` : bezZer(Math.abs(v)), kotwica, { co: 'wartosc', id: o.id });
      zLewej = Math.min(zLewej, q.pole.x0);
      podpisy.push(q);
    };

    if (o.rodzaj === 'momentWezla' || o.rodzaj === 'moment') {
      const [x, y] = o.rodzaj === 'momentWezla' ? wezly.get(o.wezel)! : E(miejsceNaPrecie(u, o));
      const [z, R] = [v >= 0 ? 1 : -1, 18];
      r.luki = `M${n(x - z * R)} ${n(y + 4)}A${R} ${R} 0 1 ${z > 0 ? 1 : 0} ${n(x + z * R)} ${n(y + 4)}`;
      r.groty = grot(x + z * R, y + 10, 0, 1, 9);
      opis(x, y - 26, 'middle');

      return [r];
    }

    if (o.rodzaj === 'temperatura') {
      ogrzane.push(o);

      return [];
    }

    if (o.rodzaj === 'osiadanie') {
      const swoje = osiadanieObokPodpory(u, k, o, wezly.get(o.wezel)!);
      podpisy.push(...swoje.podpisy);

      return [{ ...r, ...swoje.znaki }];
    }

    if (o.rodzaj !== 'sila' && o.rodzaj !== 'silaWezla' && o.rodzaj !== 'liniowe') return [];

    const naEkranie = (idPreta?: string): KierunekNaEkranie => {
      const kier = kierunekObciazenia(u, o, idPreta);
      const d: Punkt = { x: kier[0] * Math.sign(v || 1), y: kier[1] * Math.sign(v || 1), z: kier[2] * Math.sign(v || 1) };
      const [ex, ey] = rzutKierunku(k, d);
      const dl = Math.hypot(ex, ey);

      // Siłę, która idzie prosto w oczy, widać dopiero po obrocie.
      return { d, dl, e: dl < 1e-6 ? [0, 0] : [ex / dl, ey / dl] };
    };

    if (o.rodzaj !== 'liniowe') {
      const { d, dl, e } = naEkranie();
      const strzalka = DLUGOSC_SILY * Math.max(dl / k.s, 0.35);
      const [pod, prety] = o.rodzaj === 'silaWezla' ? [wezly.get(o.wezel)!, wWezle(u, o.wezel)] : [E(miejsceNaPrecie(u, o)), u.prety.filter((p) => o.prety.includes(p.id))];

      // Siła, która ciągnie od konstrukcji, stoi po zewnętrznej stronie: inaczej leżałaby na pręcie i zasłaniała go.
      const odKonstrukcji = o.rodzaj === 'silaWezla' && dl > 1e-6 && prety.some((p) => {
        const c = wezly.get(p.od === o.wezel ? p.do : p.od)!;
        const [wx, wy] = [c[0] - pod[0], c[1] - pod[1]];

        return (-wx * e[0] - wy * e[1]) / (Math.hypot(wx, wy) || 1) > 0.95;
      });

      const brzeg = Math.max(0, ...prety.map((p) => doBrzegu(u, p, d, dl)));
      const klucz = `${o.rodzaj === 'silaWezla' ? o.wezel : n(pod[0])}:${n(e[0])},${n(e[1])}`;
      const rzad = rzedy.get(klucz) ?? 0;
      rzedy.set(klucz, rzad + 1);
      const koniec: Px = odKonstrukcji ? [pod[0] + e[0] * (strzalka + 8), pod[1] + e[1] * (strzalka + 8)] : [pod[0] - e[0] * (brzeg + 3 + rzad * strzalka), pod[1] - e[1] * (brzeg + 3 + rzad * strzalka)];
      const ogon: Px = [koniec[0] - e[0] * (strzalka - 4), koniec[1] - e[1] * (strzalka - 4)];
      r.grube.push([ogon[0], ogon[1], koniec[0] - e[0] * 8, koniec[1] - e[1] * 8]);
      r.groty = grot(koniec[0], koniec[1], e[0], e[1], 11);
      const poziomo = Math.abs(e[0]) > Math.abs(e[1]);
      const [gx, gy] = odKonstrukcji ? koniec : ogon;
      const zwrot = odKonstrukcji ? -1 : 1;

      if (poziomo) opis(gx - zwrot * Math.sign(e[0]) * 6, gy + 4, zwrot * e[0] > 0 ? 'end' : 'start');
      else opis(gx, gy + (zwrot * e[1] > 0 ? -7 : 17), 'middle');

      return [r];
    }

    const swoja = Math.max(Math.abs(o.q1), Math.abs(o.q2), 1e-9);
    const wSchemacie = Math.max(NAJNIZSZE_PASMO, swoja / najwiekszeWSchemacie.get(o.przypadek)!);
    const czesci = czesciObciazenia(u, o).filter((c) => c.rodzaj === 'liniowe');
    let naSrodku: Px | null = null;
    let ostatni: Px = [0, 0];

    for (const [i, c] of czesci.entries()) {
      const p = pret(u, c.prety[0]!);
      const { d, dl, e } = naEkranie(p.id);
      const odrywa = ssace.has(o.przypadek) && ciagnieNaZewnatrz(u, p, d);
      const pelna = WYSOKOSC_PASMA * Math.max(dl / k.s, 0.4);
      const h = pelna * wSchemacie;
      ostatni = e;
      const klucz = `${p.id}:${n(e[0])},${n(e[1])}`;
      const rzad = wolnyRzad(klucz, c.x1, c.x2);
      const [A, B] = konce(u, p);
      const L = Math.hypot(B.x - A.x, B.y - A.y, B.z - A.z);
      const odsun = doBrzegu(u, p, d, dl) + 2 + rzad * RZAD * (pelna / WYSOKOSC_PASMA);

      const stopa = (x: number): Px => {
        const [px, py] = E(miedzy(A, B, x / L));

        return odrywa ? [px + e[0] * odsun, py + e[1] * odsun] : [px - e[0] * odsun, py - e[1] * odsun];
      };

      const [stopaA, stopaB] = [stopa(c.x1), stopa(c.x2)];
      const [ha, hb] = [(h * Math.abs(c.q1)) / swoja, (h * Math.abs(c.q2)) / swoja];
      const [a, b]: [Px, Px] = odrywa ? [[stopaA[0] + e[0] * ha, stopaA[1] + e[1] * ha], [stopaB[0] + e[0] * hb, stopaB[1] + e[1] * hb]] : [stopaA, stopaB];
      const [ga, gb]: [Px, Px] = odrywa ? [stopaA, stopaB] : [[a[0] - e[0] * ha, a[1] - e[1] * ha], [b[0] - e[0] * hb, b[1] - e[1] * hb]];
      // Obciążenie wzdłuż pręta nie ma pasma, tylko strzałki jedna za drugą.
      const pasmo = Math.abs((b[0] - a[0]) * e[1] - (b[1] - a[1]) * e[0]) > 20;
      const dlugosc = Math.hypot(b[0] - a[0], b[1] - a[1]);

      if (pasmo) {
        r.pasma.push(`M${[a, ga, gb, b].map((q) => `${n(q[0])} ${n(q[1])}`).join('L')}Z`);
        r.cienkie.push([ga[0], ga[1], gb[0], gb[1]]);
        const ile = Math.max(Math.round(dlugosc / 24), 1);

        for (let j = 0; j <= ile; j++) {
          const [x, y, wys] = [a[0] + ((b[0] - a[0]) * j) / ile, a[1] + ((b[1] - a[1]) * j) / ile, ha + ((hb - ha) * j) / ile];

          if (wys < 8) continue;
          r.cienkie.push([x - e[0] * wys, y - e[1] * wys, x - e[0] * 5, y - e[1] * 5]);
          r.groty += grot(x, y, e[0], e[1], 7);
        }
      } else {
        const ile = Math.max(Math.round(dlugosc / 40), 1);

        for (let j = 0; j < ile; j++) {
          const [x, y] = [a[0] + ((b[0] - a[0]) * (j + 0.5)) / ile, a[1] + ((b[1] - a[1]) * (j + 0.5)) / ile];
          const obok = 14;
          const [ox, oy] = [x - e[1] * obok, y + e[0] * obok];
          r.cienkie.push([ox - e[0] * 12, oy - e[1] * 12, ox + e[0] * 8, oy + e[1] * 8]);
          r.groty += grot(ox + e[0] * 12, oy + e[1] * 12, e[0], e[1], 7);
        }
      }

      if (i === Math.floor(czesci.length / 2)) naSrodku = odrywa ? [(a[0] + b[0]) / 2 + e[0] * 8, (a[1] + b[1]) / 2 + e[1] * 8] : [(ga[0] + gb[0]) / 2 - e[0] * 8, (ga[1] + gb[1]) / 2 - e[1] * 8];

      if (odrywa) ostatni = [-e[0], -e[1]];
    }

    const e = ostatni;

    // Ta sama wartość na sąsiednim pręcie jest już podpisana.
    const klucz = o.prety.flatMap((id) => {
      const p = pret(u, id);

      return [p.od, p.do];
    }).map((w) => `${w}:${o.q1}:${o.q2}:${n(e[0])},${n(e[1])}`);

    const juz = klucz.some((q) => opisane.has(q));
    klucz.forEach((q) => opisane.add(q));

    if (naSrodku && !juz) {
      const [x, y] = naSrodku;

      if (Math.abs(e[0]) > 0.7) opis(x, y + 4, e[0] > 0 ? 'end' : 'start');
      else opis(x, y + (e[1] < 0 ? 12 : 0), 'middle');
    }

    return [r];
  });

  for (const o of ogrzane) podpisy.push(...temperaturyPrzyPretach(u, k, E, o, podpisy));

  return { rysunki, podpisy: bezPowtorekNaSobie(podpisy), zLewej: Math.min(zLewej, ...podpisy.map((q) => q.pole.x0)) };
}

function bezPowtorekNaSobie(podpisy: readonly Podpis[]): Podpis[] {
  const widoczne: Podpis[] = [];

  return podpisy.map((p) => {
    if (p.ukryty) return p;

    if (widoczne.some((q) => q.tekst === p.tekst && poleNachodzi(poleTekstu(q), poleTekstu(p)))) return { ...p, ukryty: true };
    widoczne.push(p);

    return p;
  });
}

const n = (v: number): number => Math.round(v * 10) / 10 + 0;

function ciagnieNaZewnatrz(u: Uklad, p: Pret, d: Punkt): boolean {
  const srodek = (os: Os): number => {
    const l = linie(u, os);

    return (l[0]! + l.at(-1)!) / 2;
  };

  const [a, b] = konce(u, p);
  const m = miedzy(a, b, 0.5);

  return jestPionowy(a, b) ? d.x * (m.x - srodek('x')) > 0 : d.y > 0;
}

export function miejsceNaPrecie(u: Uklad, o: Extract<ObciazenieUkladu, { prety: string[]; x: number }>): Punkt {
  const [c] = czesciObciazenia(u, o);
  const p = u.prety.find((q) => q.id === c!.prety[0])!;
  const [a, b] = konce(u, p);

  return miedzy(a, b, 'x' in c! ? c.x / Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) : 0.5);
}

// ---------------------------------------------------------------- wymiary

export const polaPodpor = (u: Uklad, wezly: ReadonlyMap<string, Px>, telefon: boolean): PoleTekstu[] => u.wezly.flatMap((w) => {
  if (!w.podpora) return [];

  const [x, y] = wezly.get(w.id)!;
  const bok = 16 * skalaZnaku(telefon);

  return [{ x0: x - bok, x1: x + bok, y0: y - 6, y1: y + 20 * skalaZnaku(telefon) }];
});

const WZDLUZ_WYMIARU = [0.5, 0.65, 0.35, 0.8, 0.2] as const;

function wolneNaWymiarze([ax, ay]: Px, [bx, by]: Px, tekst: string, znaki: readonly PoleTekstu[]): Px {
  const naLinii = WZDLUZ_WYMIARU.map((t): Px => [ax + (bx - ax) * t, ay + (by - ay) * t]);

  return naLinii.find(([x, y]) => !znaki.some((p) => poleNachodzi(p, poleTekstu({ x, y: y + 17, tekst, kotwica: 'middle' })))) ?? naLinii[0]!;
}

function wymiary(u: Uklad, k: Kamera, E: Rzut, telefon: boolean, zLewej: number, znaki: readonly PoleTekstu[]): { linie: Odcinek[]; kreski: Odcinek[]; podpisy: Podpis[] } {
  const wynik: { linie: Odcinek[]; kreski: Odcinek[]; podpisy: Podpis[] } = { linie: [], kreski: [], podpisy: [] };

  if (u.prety.length === 0) return wynik;
  const l = { x: linie(u, 'x'), y: linie(u, 'y'), z: linie(u, 'z') };
  const { prawo, gora } = osieKamery(k);
  const ukosem = zUkosa(k);
  const poza = telefon ? 34 : 46;

  for (const os of OSIE) {
    const q = l[os];

    // Oś, która idzie prosto w oczy, nie ma na ekranie długości.
    if (q.length < 2 || Math.hypot(prawo[os], gora[os]) < 0.12) continue;
    const przed = ukosem ? 0.9 : 0;
    const baza: Punkt = os === 'x' ? { x: 0, y: l.y[0]!, z: l.z.at(-1)! + przed } : os === 'y' ? { x: l.x[0]!, y: 0, z: ukosem ? l.z[0]! : l.z.at(-1)! } : { x: l.x.at(-1)! + przed, y: l.y[0]!, z: 0 };
    // Linia stoi poza konstrukcją i poza strzałkami, po tej stronie, po której jest wolne miejsce.
    const pionowa = Math.abs(gora[os]) > 0.9;
    const lewo = pionowa ? Math.min(E({ ...baza, [os]: q[0]! })[0] - poza - 8, zLewej - 12) : 0;

    const punkty = q.map((v): Px => {
      const [x, y] = E({ ...baza, [os]: v });

      return pionowa ? [lewo, y] : [x + (os === 'z' ? 14 : 0), y + poza];
    });

    wynik.linie.push([...punkty[0]!, ...punkty.at(-1)!]);

    for (const [x, y] of punkty) wynik.kreski.push([x - 4, y + 4, x + 4, y - 4]);

    for (let i = 0; i + 1 < q.length; i++) {
      const [a, b] = [punkty[i]!, punkty[i + 1]!];
      const wartosc = q[i + 1]! - q[i]!;
      const tekst = bezZer(wartosc);
      const [x, y] = ukosem && !pionowa ? wolneNaWymiarze(a, b, tekst, znaki) : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const s = podpis(`${os}${i}`, pionowa ? x - 8 : x, pionowa ? y + 4 : y + 17, tekst, pionowa ? 'end' : 'middle', { co: 'wymiar', os, odcinek: i, wartosc });
      const miejsce = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const mala = miejsce < (pionowa ? 14 : szerokoscTekstu(tekst, PISMO) + 4);
      // Pole trafienia sięga od kreski do kreski, więc w mały wymiar też da się kliknąć.
      s.pole = pionowa ? { x0: Math.min(s.pole.x0, x - 40), x1: x + 6, y0: Math.min(y - 14, Math.max(y - miejsce / 2, y - 22)), y1: y + 14 } : { x0: Math.min(s.pole.x0, x - 20), x1: Math.max(s.pole.x1, x + 20), y0: y - 2, y1: y + 26 };
      wynik.podpisy.push(mala ? { ...s, ukryty: true } : s);
    }
  }

  return wynik;
}

// ---------------------------------------------------------------- kadr

const LUZ = { duzy: 40, telefon: 12 } as const;

const NACIAGNIECIE = { duzy: 20, telefon: 10 } as const;

/** Pojedynczy krótki pręt nie wypełnia całego okna, px na metr. */
const NAJBLIZEJ = 100;

const NAJMNIEJSZY_WYCINEK_M = 1.2;

export const NA_LEGENDE_PX = 52;

export interface SposobRysowania {
  telefon: boolean;
  nalozone: number;
  zWymiarami: boolean;
  zJednostkami?: boolean;
  rysuje?: boolean;
  zOsiami?: readonly Punkt[];
  zeZnacznikiem?: boolean;
  znacznikObokLegendy?: boolean;
}

const rogiPudla = (wezly: readonly Punkt[]): Punkt[] => {
  const zakres = (os: Os) => wezly.map((w) => w[os]).toSorted((a, b) => a - b);
  const [x, y, z] = [zakres('x'), zakres('y'), zakres('z')];

  return [0, -1].flatMap((i) => [0, -1].flatMap((j) => [0, -1].map((l) => ({ x: x.at(i)!, y: y.at(j)!, z: z.at(l)! }))));
};

export function ogladanyUklad(u: Uklad, { telefon, nalozone, zWymiarami, zJednostkami = true, rysuje = false, zOsiami = [], zeZnacznikiem = true, znacznikObokLegendy = telefon }: SposobRysowania): OgladaneRownolegle {
  const kartka = kartkaRysownika(zOsiami);

  if (u.wezly.length === 0) return ogladanaKartka(kartka);

  if (rysuje && naKartce(kartka, u.wezly)) return ogladanaKartka(kartka, u.prety.map((p) => konce(u, p)));

  const ekran = telefon ? 'telefon' : 'duzy';
  const luz = LUZ[ekran];

  return rownolegle({
    punkty: rysuje ? [...u.wezly, ...rogiPudla([...u.wezly, ...zOsiami])] : u.wezly, czesci: u.prety.length > 0 ? u.prety.map((p) => konce(u, p)) : u.wezly.map((w): Czesc => [w, w]),
    marginesy: { lewo: luz, prawo: luz, gora: luz, dol: luz }, naciagniecie: NACIAGNIECIE[ekran], najwiecejPxNaMetr: NAJBLIZEJ, najmniejszyWycinek: NAJMNIEJSZY_WYCINEK_M,
    zmierzPodpisy(k) {
      const { wezly: w, ...o } = obrysRysunku(u, k, telefon, nalozone, zWymiarami, zJednostkami);

      return { lewo: w.x0 - o.x0, prawo: o.x1 - w.x1, gora: w.y0 - o.y0, dol: o.y1 - w.y1 };
    },
    znacznik: zeZnacznikiem ? {
      telefon: znacznikObokLegendy, nadDolemRysunku: znacznikObokLegendy ? -NA_LEGENDE_PX : 0,
      napisy(k) {
        const { wezly, podpisy } = rozmiesc(u, k, telefon, zJednostkami);
        const liczbyWykresow = telefon && nalozone > 0 ? [...wezly.values()].map(([x, y]): PoleTekstu => ({ x0: x - nalozone, x1: x + nalozone, y0: y - WYSOKOSC_CYFR, y1: y + WYSOKOSC_CYFR })) : [];

        return [...podpisy.filter((p) => !p.ukryty && (zWymiarami || p.cel.co !== 'wymiar')).map(poleTekstu), ...liczbyWykresow];
      },
    } : null,
  });
}

export function kadruj(u: Uklad, okno: Pick<Okno, 'szer' | 'wys'>, strona: Pick<Kamera, 'az' | 'el'>, sposob: SposobRysowania): Kamera {
  const [rzecz, pole, katy] = [ogladanyUklad(u, { ...sposob, zeZnacznikiem: false }), { ...okno, lewo: 0, prawo: 0, dol: 0 }, katyKamery(strona)];

  return kameraKadru(katy, kadrCalosci(rzecz, pole, katy, rzecz.podpisy?.(pole, katy) ?? null));
}

interface Obrys { x0: number; x1: number; y0: number; y1: number }

/** Prostokąt, w którym mieści się wszystko, co widać. @param nalozone miejsce na wykresy po obu stronach prętów, px */
export function obrysRysunku(u: Uklad, k: Kamera, telefon: boolean, nalozone = 0, zWymiarami = true, zJednostkami = true): Obrys & { wezly: Obrys } {
  const cale = rozmiesc(u, k, telefon, zJednostkami);
  const r = zWymiarami ? cale : { ...cale, podpisy: cale.podpisy.filter((p) => p.cel.co !== 'wymiar'), wymiary: { linie: [], kreski: [] } };
  const wokol = (punkty: Px[]): Obrys => ({ x0: Math.min(...punkty.map((p) => p[0])), x1: Math.max(...punkty.map((p) => p[0])), y0: Math.min(...punkty.map((p) => p[1])), y1: Math.max(...punkty.map((p) => p[1])) });
  const W = [...r.wezly.values()];
  const wezly = wokol(W);
  const gruby = Math.max(14, nalozone, ...u.przekroje.map((s) => (gabaryt(s).h / 2000) * k.s));

  const podporowe = r.podpory.flatMap(({ wezel: id }): Px[] => {
    const [x, y] = r.wezly.get(id)!;
    const z = 26 * skalaZnaku(telefon) * 0.8;

    return [[x - z, y - z], [x + z, y + z]];
  });

  return {
    wezly, ...wokol([
      ...W.flatMap(([x, y]): Px[] => [[x - gruby, y - gruby], [x + gruby, y + gruby]]), ...podporowe,
      ...r.podpisy.flatMap(({ pole: p }): Px[] => [[p.x0, p.y0], [p.x1, p.y1]]), ...r.obciazenia.flatMap((o) => [...o.grube, ...o.cienkie].flatMap(([a, b, c, d]): Px[] => [[a, b], [c, d]])),
      ...r.wymiary.linie.flatMap(([a, b, c, d]): Px[] => [[a - 5, b - 5], [c + 5, d + 5]]),
    ]),
  };
}
