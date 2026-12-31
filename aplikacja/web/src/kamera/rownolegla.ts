import type { PoleTekstu } from '../ui/etykiety.ts';
import { bliskoWidoku, odsuniecieOdZnacznika, poleZnacznika, type MiejsceZnacznika, type Odsuniecie } from './miejsce-znacznika.ts';
import { kadrCalosci, odejmij, type Kadr, type Katy, type Marginesy, type Ogladane, type Okno, type P2, type P3 } from './prawo.ts';
import { iloczyn, katyKamery, KIERUNKI_KAMERY, osieKamery, type Kamera } from './rzut.ts';
import { wymagane } from '@strzemie/silnik/krotki';

export type Czesc = readonly [P3, P3] | readonly [P3, P3, P3];

export interface Znacznik {
  miejsce?: MiejsceZnacznika;
  napisy: (k: Kamera) => readonly PoleTekstu[];
  widoki?: readonly Katy[];
}

export interface OpisRzeczy {
  punkty: readonly P3[];
  czesci: readonly Czesc[];
  marginesy: Marginesy;
  zmierzPodpisy?: (k: Kamera) => Marginesy;
  znacznik: Znacznik | null;
  naciagniecie: number;
  najwiecejPxNaMetr: number;
  najmniejszyWycinek: number;
}

const osie = ({ obrot, wzniesienie }: Katy) => osieKamery({ az: obrot, el: wzniesienie });

const rzutNa = ({ prawo, gora }: ReturnType<typeof osie>, p: P3): P2 => ({ x: iloczyn(p, prawo), y: iloczyn(p, gora) });

const naOdcinku = (a: P3, b: P3, t: number): P3 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

const wPlaszczyznie = (a: P3, b: P3, c: P3, [s, t]: readonly [number, number]): P3 => {
  const w = (os: keyof P3) => a[os] + (b[os] - a[os]) * s + (c[os] - a[os]) * t;

  return { x: w('x'), y: w('y'), z: w('z') };
};

interface Trafienie {
  miejsce: P3;
  odleglosc: number;
}

function wTrojkacie([a, b, c]: readonly [P2, P2, P2], { x, y }: P2): readonly [number, number] | null {
  const pole = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);

  if (Math.abs(pole) < 1e-12) return null;
  const s = ((x - a.x) * (c.y - a.y) - (c.x - a.x) * (y - a.y)) / pole;
  const t = ((b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y)) / pole;

  return s >= 0 && t >= 0 && s + t <= 1 ? [s, t] : null;
}

function najblizej(czesci: readonly Czesc[], o: ReturnType<typeof osie>, gdzie: P2): Trafienie {
  let naj: Trafienie & { glebia: number } = { miejsce: wymagane(czesci[0], 'część')[0], odleglosc: Infinity, glebia: -Infinity };

  const sprawdz = (miejsce: P3, odleglosc: number) => {
    const glebia = iloczyn(miejsce, o.oko);

    if (odleglosc < naj.odleglosc - 1e-9 || (odleglosc < naj.odleglosc + 1e-9 && glebia > naj.glebia)) naj = { miejsce, odleglosc, glebia };
  };

  for (const czesc of czesci) {
    const [a, b, c] = czesc;
    const px = czesc.map((p) => rzutNa(o, p));
    const srodek = c && wTrojkacie([rzutNa(o, a), rzutNa(o, b), rzutNa(o, c)], gdzie);

    if (srodek) {
      sprawdz(wPlaszczyznie(a, b, c, srodek), 0);
      continue;
    }

    for (let i = 0; i < (c ? 3 : 1); i++) {
      const j = (i + 1) % czesc.length;
      const [p, q] = [wymagane(px[i], 'punkt na ekranie'), wymagane(px[j], 'punkt na ekranie')];
      const [dx, dy] = [q.x - p.x, q.y - p.y];
      const t = Math.min(Math.max(((gdzie.x - p.x) * dx + (gdzie.y - p.y) * dy) / Math.max(dx * dx + dy * dy, 1e-12), 0), 1);
      sprawdz(naOdcinku(wymagane(czesc[i], 'część'), wymagane(czesc[j], 'część'), t), Math.hypot(gdzie.x - p.x - t * dx, gdzie.y - p.y - t * dy));
    }
  }

  return naj;
}

export interface OgladaneRownolegle extends Ogladane {
  readonly czesci: readonly Czesc[];
}

export function rownolegle(opis: OpisRzeczy): OgladaneRownolegle {
  const { punkty, czesci, marginesy, zmierzPodpisy, znacznik, naciagniecie, najwiecejPxNaMetr, najmniejszyWycinek } = opis;
  const zakres = (os: keyof P3) => [Math.min(...punkty.map((p) => p[os])), Math.max(...punkty.map((p) => p[os]))] as const;

  const [x, y, z] = [zakres('x'), zakres('y'), zakres('z')];

  const naLinii = (k: Katy, gdzie: P2, luz: number): P3 => {
    const o = osie(k);
    const { miejsce, odleglosc } = najblizej(czesci, o, gdzie);
    const tu = rzutNa(o, miejsce);
    const u = odleglosc > luz ? luz / odleglosc : 1;
    const [dx, dy] = [(gdzie.x - tu.x) * u, (gdzie.y - tu.y) * u];
    const w = (os: keyof P3) => miejsce[os] + dx * o.prawo[os] + dy * o.gora[os];

    return { x: w('x'), y: w('y'), z: w('z') };
  };

  const rzecz: OgladaneRownolegle = {
    punkty, czesci, srodek: { x: (x[0] + x[1]) / 2, y: (y[0] + y[1]) / 2, z: (z[0] + z[1]) / 2 },
    jednostekNaMetr: 1, szerokoscZBoku: x[1] - x[0], najwiekszaSkala: najwiecejPxNaMetr, najmniejszyWycinek,
    rzut: (k, p) => rzutNa(osie(k), p),
    wolne: ({ szer, wys, lewo, prawo, dol }) => odejmij({ lewa: lewo, gora: 0, szer: szer - lewo - prawo, wys: wys - dol }, marginesy),
    naciagniecie: () => naciagniecie,
    naLinii,
    przyciagnij: (k, p, luz) => (najblizej(czesci, osie(k), rzutNa(osie(k), p)).odleglosc <= luz ? p : naLinii(k, rzutNa(osie(k), p), luz)),
  };

  if (!zmierzPodpisy && !znacznik) return rzecz;
  const podpisy = miejsceNaPodpisy(rzecz, zmierzPodpisy);

  return { ...rzecz, podpisy: znacznik ? miejsceTakzeNaZnacznik(rzecz, podpisy, znacznik) : podpisy };
}

const KROKOW_PODPISOW = 3;

const BEZ_PODPISOW: Marginesy = { lewo: 0, prawo: 0, gora: 0, dol: 0 };

const NAZWANE_WIDOKI: readonly Katy[] = Object.values(KIERUNKI_KAMERY).map(katyKamery);

type MiejsceNaPodpisy = (okno: Okno, katy: Katy) => Marginesy;

function miejsceNaPodpisy(rzecz: OgladaneRownolegle, zmierz: OpisRzeczy['zmierzPodpisy']): MiejsceNaPodpisy {
  return (okno, katy) => {
    let marginesy = BEZ_PODPISOW;

    if (zmierz) for (let i = 0; i < KROKOW_PODPISOW; i++) marginesy = zmierz(kameraKadru(katy, kadrCalosci(rzecz, okno, katy, marginesy)));

    return marginesy;
  };
}

function miejsceTakzeNaZnacznik(rzecz: OgladaneRownolegle, podpisy: MiejsceNaPodpisy, { napisy, widoki = NAZWANE_WIDOKI, miejsce }: Znacznik): MiejsceNaPodpisy {
  let policzone: { okno: Okno; widok: Katy; odsuniecie: Odsuniecie } | null = null;

  const odsuniecie = (okno: Okno, widok: Katy): Odsuniecie => {
    if (policzone?.okno === okno && policzone.widok === widok) return policzone.odsuniecie;
    const same = podpisy(okno, widok);

    policzone = {
      okno, widok, odsuniecie: odsuniecieOdZnacznika(poleZnacznika(okno, miejsce), ({ lewo, dol }) => {
        const kadr = kadrCalosci(rzecz, okno, widok, { ...same, lewo: same.lewo + lewo, dol: same.dol + dol });

        return { skala: kadr.skala, napisy: napisy(kameraKadru(widok, kadr)) };
      }),
    };

    return policzone.odsuniecie;
  };

  return (okno, katy) => {
    const same = podpisy(okno, katy);
    const widok = widoki.find((w) => bliskoWidoku(katy, w) > 0);

    if (!widok) return same;
    const [blisko, { lewo, dol }] = [bliskoWidoku(katy, widok), odsuniecie(okno, widok)];

    return { ...same, lewo: same.lewo + blisko * lewo, dol: same.dol + blisko * dol };
  };
}

export const kameraKadru = ({ obrot, wzniesienie }: Katy, { skala, srodek, px }: Kadr): Kamera => ({
  az: obrot, el: wzniesienie, s: skala, srodek: { x: 0, y: 0, z: 0 }, cx: px.x - srodek.x * skala, cy: px.y + srodek.y * skala,
});

export function trojkatyPudla(od: P3, dokad: P3, wPrzestrzeni: (p: P3) => P3 = (p) => p): Czesc[] {
  const rog = (i: number): P3 => wPrzestrzeni({ x: i & 1 ? dokad.x : od.x, y: i & 2 ? dokad.y : od.y, z: i & 4 ? dokad.z : od.z });

  return ([[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]] as const).flatMap(([a, b, c, d]): Czesc[] => [[rog(a), rog(b), rog(c)], [rog(a), rog(c), rog(d)]]);
}

export interface Kartka {
  od: P3;
  dokad: P3;
}

const KARTKA: Kartka = { od: { x: -1.5, y: -1.5, z: -5 }, dokad: { x: 7.5, y: 4.5, z: 1 } };

const WOKOL_OSI_M = 2;

export function kartkaRysownika(naroznikiOsi: readonly P3[]): Kartka {
  if (naroznikiOsi.length === 0) return KARTKA;

  const [x, z] = [naroznikiOsi.map((p) => p.x), naroznikiOsi.map((p) => p.z)];

  return {
    od: { x: Math.min(...x) - WOKOL_OSI_M, y: KARTKA.od.y, z: Math.min(...z) - WOKOL_OSI_M },
    dokad: { x: Math.max(...x) + WOKOL_OSI_M, y: KARTKA.dokad.y, z: Math.max(...z) + 1 },
  };
}

export const naKartce = ({ od, dokad }: Kartka, punkty: readonly P3[]): boolean => punkty.every((p) => (['x', 'y', 'z'] as const).every((os) => p[os] >= od[os] && p[os] <= dokad[os]));

const sciany = ({ od, dokad }: Kartka): Czesc[] => [...trojkatyPudla({ ...od, z: 0 }, { ...dokad, z: 0 }), ...trojkatyPudla({ ...od, y: 0 }, { ...dokad, y: 0 })];

export const ogladanaKartka = (kartka: Kartka, narysowane: readonly Czesc[] = []): OgladaneRownolegle => rownolegle({
  punkty: trojkatyPudla(kartka.od, kartka.dokad).flat(), czesci: narysowane.length > 0 ? narysowane : sciany(kartka),
  marginesy: { lewo: 12, prawo: 12, gora: 12, dol: 12 }, znacznik: null, naciagniecie: 10, najwiecejPxNaMetr: 60, najmniejszyWycinek: 1.2,
});

export const PUSTA_KARTKA: OgladaneRownolegle = ogladanaKartka(KARTKA);
