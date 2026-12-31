import { describe, expect, it } from 'vitest';
import { kadrCalosci, RuchKamery, type Katy, type Ogladane, type Okno, type P3 } from '../src/kamera/prawo.ts';
import { kameraKadru, type OgladaneRownolegle } from '../src/kamera/rownolegla.ts';
import { KIERUNKI_KAMERY, katyKamery, rzut } from '../src/kamera/rzut.ts';

type Utworz = (telefon: boolean) => OgladaneRownolegle;

type Rogi = readonly (readonly P3[])[];

export interface Konstrukcja {
  utworz: Utworz;
  zmieniona?: Utworz;
  narysowane?: Rogi;
}

export type Konstrukcje = Record<string, Konstrukcja>;

export const ziarnem = (ziarno: number) => () => {
  ziarno = (ziarno + 0x6d2b79f5) | 0;
  let t = Math.imul(ziarno ^ (ziarno >>> 15), 1 | ziarno);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export const OKNA: readonly Okno[] = [{ szer: 1440, wys: 852, lewo: 320, prawo: 0, dol: 0 }, { szer: 1000, wys: 780, lewo: 280, prawo: 300, dol: 0 }, { szer: 390, wys: 430, lewo: 0, prawo: 0, dol: 52 }];

const START = katyKamery(KIERUNKI_KAMERY.start);

const KLATKA = 1 / 60;

const ZIARNA = [1, 2, 5];

type Px = readonly [number, number];

export const wolne = ({ szer, wys, lewo, prawo, dol }: Okno) => ({ x0: lewo, x1: szer - prawo, y0: 0, y1: wys - dol });

export const doPx = (r: RuchKamery) => rzut(kameraKadru(r.katy, r.kadr()));

function odOdcinka([px, py]: Px, a: Px, b: Px): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.min(Math.max(((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1), 0), 1);

  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
}

const strona = (p: Px, a: Px, b: Px) => Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));

function odCzesci(p: Px, rogi: readonly Px[]): number {
  const boki = rogi.map((a, i) => [a, rogi[(i + 1) % rogi.length]!] as const);
  const strony = boki.map(([a, b]) => strona(p, a, b));

  return rogi.length === 3 && (strony.every((s) => s >= 0) || strony.every((s) => s <= 0)) ? 0 : Math.min(...boki.map(([a, b]) => odOdcinka(p, a, b)));
}

function pozaKadrem(r: RuchKamery, punkty: readonly P3[]): number {
  const [E, w] = [doPx(r), wolne(r.okno)];

  return Math.max(...punkty.map(E).flatMap(([x, y]) => [w.x0 - x, x - w.x1, w.y0 - y, y - w.y1]));
}

export function najblizszaCzesc(r: RuchKamery, czesci: Rogi): number {
  const [E, w] = [doPx(r), wolne(r.okno)];
  const srodek: Px = [(w.x0 + w.x1) / 2, (w.y0 + w.y1) / 2];

  return Math.min(...czesci.map((c) => odCzesci(srodek, c.map(E)))) / (Math.min(w.x1 - w.x0, w.y1 - w.y0) / 2);
}

export function uspokoj(r: RuchKamery): void {
  let klatek = 0;

  while (r.krok(KLATKA)) if (++klatek > 600) throw new Error('Ruch nie ustaje.');
}

export function naStart(rzecz: Ogladane, okno: Okno): RuchKamery {
  const r = new RuchKamery(rzecz, okno);
  r.pokaz(START, true);
  r.dojedz();

  return r;
}

export const obrazPo = (r: RuchKamery) => {
  const { az, el, ...k } = kameraKadru(r.katy, r.kadr());

  return [k.s, k.cx, k.cy, Math.cos(az), Math.sin(az), el];
};

type Los = (a: number, b: number) => number;

type Gest = (r: RuchKamery, los: Los, klatka: () => void) => void;

const GESTY = {
  obrót(r, los, klatka) {
    const [dx, dy] = [los(-60, 60), los(-40, 40)];
    r.chwyc();

    for (let i = 0; i < 8; i++) { r.obroc(dx, dy); r.krok(KLATKA); klatka(); }

    r.pusc({ x: dx * 60, y: dy * 60 });
  },
  przesunięcie(r, los, klatka) {
    const [dx, dy] = [los(-90, 90), los(-90, 90)];
    r.chwyc();

    for (let i = 0; i < 8; i++) {
      const [przed, s] = [r.kadr(), r.kadr().skala];
      r.przesun(dx, dy);
      const po = r.kadr();
      const ruch = Math.hypot(po.px.x - przed.px.x + (przed.srodek.x - po.srodek.x) * s, po.px.y - przed.px.y - (przed.srodek.y - po.srodek.y) * s);
      expect(ruch, 'obraz idzie za ręką i nie przeskakuje').toBeLessThanOrEqual(3 * Math.hypot(dx, dy) + 21);
      r.krok(KLATKA);
      klatka();
    }

    r.pusc(undefined, { x: dx * 60, y: dy * 60 });
  },
  kółko(r, los, klatka) {
    const [px, ile] = [{ x: los(0, r.okno.szer), y: los(0, r.okno.wys) }, los(-0.5, 0.5)];

    for (let i = 0; i < 8; i++) { r.kolko(px, ile); r.krok(KLATKA); klatka(); }
  },
  szczypanie(r, los, klatka) {
    const [px, ile] = [{ x: los(0, r.okno.szer), y: los(0, r.okno.wys) }, los(-0.25, 0.25)];
    r.chwyc();

    for (let i = 0; i < 8; i++) { r.przesun(los(-20, 20), los(-20, 20)); r.przybliz(px, ile); r.krok(KLATKA); klatka(); }

    r.pusc();
  },
  'krawędź paska'(r, los, klatka) {
    const ile = los(-0.2, 0.2) * r.okno.szer;

    for (let i = 0; i < 6; i++) { r.ustaw({ ...r.okno, lewo: Math.min(Math.max(r.okno.lewo + ile / 6, 0), 0.3 * r.okno.szer) }, r.obiekt, { krawedzWReku: true }); klatka(); r.krok(KLATKA); }
  },
  'pasek przyciskiem'(r, los, klatka) {
    r.ustaw({ ...r.okno, prawo: r.okno.prawo > 0 ? 0 : 0.25 * r.okno.szer }, r.obiekt);

    for (let i = 0; i < Math.floor(los(2, 20)); i++) { r.krok(KLATKA); klatka(); }
  },
  'inny rozmiar rysunku'(r, los) {
    const przed = r.kadr();
    r.ustaw({ ...r.okno, wys: r.okno.wys * los(0.8, 1.25) }, r.obiekt, { plynnie: true });
    const po = r.kadr();
    expect(po.skala / przed.skala, 'obraz nie przeskakuje, gdy zmienia się rozmiar rysunku').toBeCloseTo(1, 9);
    uspokoj(r);
  },
  'widok z klawisza'(r, los, klatka) {
    r.pokaz(katyKamery(Object.values(KIERUNKI_KAMERY)[Math.floor(los(0, 4))]!));

    for (let i = 0; i < Math.floor(los(2, 20)); i++) { r.krok(KLATKA); klatka(); }
  },
} satisfies Record<string, Gest>;

const NAZWY_GESTOW = Object.keys(GESTY) as (keyof typeof GESTY)[];

const katyDookola: Katy[] = Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12).flatMap((obrot) => [0, 0.03, 0.38, 1, Math.PI / 2].map((wzniesienie) => ({ obrot, wzniesienie })));

export function sprawdzWlasnosci(konstrukcje: Konstrukcje): void {
  describe.each(Object.entries(konstrukcje))('%s', (_, { utworz, zmieniona, narysowane }) => {
    const rzeczy = OKNA.map((okno) => ({ okno, rzecz: utworz(okno.szer < 600), inna: zmieniona?.(okno.szer < 600) }));

    it('jest cała w wolnym miejscu przy każdym kącie i w każdym oknie', () => {
      for (const { okno, rzecz } of rzeczy) {
        const r = new RuchKamery(rzecz, okno);

        for (const k of katyDookola) {
          r.pokaz(k, true);
          r.dojedz();
          expect(pozaKadrem(r, rzecz.punkty), `${okno.szer} × ${okno.wys}, ${JSON.stringify(k)}`).toBeLessThanOrEqual(0);
        }
      }
    });

    it.each(['ogląda', 'rysuje'] as const)('nie ginie, gdy ktoś %s, a klawisz 0 daje zawsze ten sam obraz', (tryb) => {
      for (const { okno, rzecz, inna } of rzeczy) for (const ziarno of ZIARNA) {
        const los = ziarnem(ziarno * 1000 + okno.szer);
        const miedzy: Los = (a, b) => a + (b - a) * los();
        const r = naStart(rzecz, okno);

        if (tryb === 'rysuje') r.rysuj(0.75);
        r.pokaz(START, true);
        r.dojedz();
        const wzor = obrazPo(r);
        const slad: string[] = [];
        let podjezdza = false;

        const sprawdz = () => {
          const opisz = () => `okno ${okno.szer}, ziarno ${ziarno}: ${slad.join(', ')} ×${r.przyblizenie.toFixed(3)}`;
          const naObrazie = r.obiekt === inna ? inna : rzecz;

          if (podjezdza) return;
          expect(najblizszaCzesc(r, narysowane && naObrazie === rzecz ? narysowane : naObrazie.czesci), opisz()).toBeLessThan(1);

          if (tryb === 'ogląda' && r.przyblizenie <= 1) expect(pozaKadrem(r, naObrazie.punkty), opisz()).toBeLessThanOrEqual(0);
        };

        for (let i = 0; i < 12; i++) {
          const nazwa = NAZWY_GESTOW[Math.floor(miedzy(0, NAZWY_GESTOW.length))]!;
          slad.push(nazwa);
          GESTY[nazwa](r, miedzy, sprawdz);

          if (inna && los() < 0.3) {
            slad.push('zmiana konstrukcji');
            r.ustaw(r.okno, r.obiekt === inna ? rzecz : inna, { obrazStoi: true });

            if (!r.miesciSie || los() < 0.5) r.wroc();
            podjezdza = true;
          }

          if (los() < 0.5) {
            uspokoj(r);
            podjezdza = false;
          }

          sprawdz();
        }

        r.ustaw(okno, rzecz, { krawedzWReku: true });
        r.pokaz(START);
        uspokoj(r);
        obrazPo(r).forEach((v, i) => expect(v, `${slad.join(', ')}: liczba ${i}`).toBeCloseTo(wzor[i]!, 6));
      }
    });
  });

  it.each([['ogląda', null], ['rysuje', 0.75]] as const)('0, dwuklik i przycisk kończą dokładnie w kadrze całości, cokolwiek było wcześniej, gdy ktoś %s', (_, zapas) => {
    for (const { utworz, zmieniona } of Object.values(konstrukcje)) for (const okno of OKNA) for (const ziarno of ZIARNA) {
      const [rzecz, inna] = [utworz(okno.szer < 600), zmieniona?.(okno.szer < 600)];
      const los = ziarnem(ziarno * 77 + okno.szer);
      const miedzy: Los = (a, b) => a + (b - a) * los();
      const r = naStart(rzecz, okno);
      const slad: string[] = [];

      r.rysuj(zapas);

      for (const wroc of [() => r.pokaz(START), () => r.wroc(), () => r.pokaz(r.katy)]) {
        for (let i = 0; i < 4; i++) {
          const nazwa = NAZWY_GESTOW[Math.floor(miedzy(0, NAZWY_GESTOW.length))]!;

          slad.push(nazwa);
          GESTY[nazwa](r, miedzy, () => undefined);

          if (inna && los() < 0.3) r.ustaw(r.okno, r.obiekt === inna ? rzecz : inna, { obrazStoi: true });
        }

        wroc();
        uspokoj(r);

        const [jest, ma] = [r.kadr(), kadrCalosci(r.obiekt, r.okno, r.katy, r.obiekt.podpisy?.(r.okno, r.katy) ?? null)];
        const roznice = [jest.skala / (ma.skala * (zapas ?? 1)) - 1, jest.srodek.x - ma.srodek.x, jest.srodek.y - ma.srodek.y, jest.px.x - ma.px.x, jest.px.y - ma.px.y];

        expect(Math.max(...roznice.map(Math.abs)), `okno ${okno.szer}, ziarno ${ziarno}: ${slad.join(', ')}`).toBeLessThan(1e-9);
      }
    }
  });

  it('po oddaleniu do oporu konstrukcja jest cała i nigdy nie jest malutka', () => {
    for (const { utworz } of Object.values(konstrukcje)) {
      const r = naStart(utworz(false), OKNA[0]!);
      const { skala } = r.kadr();
      r.kolko({ x: 1300, y: 40 }, 2);
      uspokoj(r);

      for (let i = 0; i < 20; i++) r.kolko({ x: 1400, y: 800 }, -0.5);
      uspokoj(r);
      expect(r.kadr().skala).toBeCloseTo(skala, 9);
    }
  });
}
