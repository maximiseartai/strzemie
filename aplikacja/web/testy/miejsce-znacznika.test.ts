import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OD_BRZEGU_PX, poleZnacznika, PRZYCISK_Z_UKOSA_WYSTAJE_PX, WYMIARY_ZNACZNIKA } from '../src/kamera/miejsce-znacznika.ts';
import { kadrCalosci, type Katy, type P2 } from '../src/kamera/prawo.ts';
import { kameraKadru } from '../src/kamera/rownolegla.ts';
import { miejsceNaRysunek, SZEROKI_OD, ZAKRES } from '../src/powloka/uklad.ts';
import { REM } from '../src/ui/rem.ts';
import { PISMO, PISMO_TRESCI, poleNachodzi, szerokoscTekstu, type PoleTekstu } from '../src/ui/etykiety.ts';
import { slup, Z_WYKRESEM, ZE_STALYMI_NAPISAMI, type Ekran, type GotowyRysunek } from './gotowe-rysunki.ts';

const NAGLOWEK_PX = 56;

const OKNA = {
  'pół ekranu laptopa': { szer: 638, wys: 614, szczegoly: false },
  'pół ekranu laptopa, szczegóły': { szer: 638, wys: 614, szczegoly: true },
  'pół ekranu 1366': { szer: 683, wys: 690, szczegoly: true },
  'pół ekranu 1536': { szer: 768, wys: 790, szczegoly: false },
  'pół ekranu 1536, szczegóły': { szer: 768, wys: 790, szczegoly: true },
  'pół ekranu 1920': { szer: 958, wys: 1000, szczegoly: true },
  'mały laptop': { szer: 1264, wys: 607, szczegoly: false },
  'mały laptop, szczegóły': { szer: 1264, wys: 607, szczegoly: true },
  'duży ekran': { szer: 1440, wys: 900, szczegoly: false },
  'duży ekran, szczegóły': { szer: 1440, wys: 900, szczegoly: true },
} as const;

type NazwaOkna = keyof typeof OKNA;

const WSZYSTKIE = Object.keys(OKNA) as NazwaOkna[];

const DOMYSLNE = { lewy: ZAKRES.lewy.domyslnie, prawy: ZAKRES.prawy.domyslnie, dol: ZAKRES.dol.domyslnie };

function ekran(nazwa: NazwaOkna): Ekran {
  const { szer, wys, szczegoly } = OKNA[nazwa];
  const uklad = szer >= SZEROKI_OD * REM ? 'szeroki' : 'sredni';
  const { zaslonieteLewo, zaslonietePrawo, zaslonietyDol, waski } = miejsceNaRysunek({ szerokosc: szer, wysokosc: wys, uklad, lewy: true, prawy: szczegoly }, DOMYSLNE);

  return { szer, wys: wys - NAGLOWEK_PX, lewo: zaslonieteLewo, prawo: zaslonietePrawo, dol: zaslonietyDol, waski };
}

interface Napis extends PoleTekstu {
  tekst: string;
}

const atrybut = (znacznik: string, nazwa: string): string | undefined => new RegExp(` ${nazwa}="([^"]*)"`).exec(znacznik)?.[1];

const samTekst = (html: string): string => html.replaceAll(/<[^>]+>/g, '');

function wiersze(srodek: string, y: number): { tekst: string; y: number }[] {
  if (!/<tspan[^>]* x=/.test(srodek)) return [{ tekst: samTekst(srodek), y }];
  let teraz = y;

  return [...srodek.matchAll(/<tspan([^>]*)>(.*?)<\/tspan>/gs)].map(([, znacznik, tekst]) => {
    teraz += Number(atrybut(znacznik!, 'dy') ?? 0);

    return { tekst: samTekst(tekst!), y: teraz };
  });
}

const napisy = (html: string, pismo: number): Napis[] => [...html.matchAll(/<text([^>]*)>(.*?)<\/text>/gs)].flatMap(([, znacznik, srodek]) => {
  const x = Number(atrybut(znacznik!, 'x'));
  const kotwica = atrybut(znacznik!, 'text-anchor') ?? 'start';

  return wiersze(srodek!, Number(atrybut(znacznik!, 'y'))).map(({ tekst, y }) => {
    const szer = szerokoscTekstu(tekst, pismo);
    const x0 = x - { start: 0, middle: szer / 2, end: szer }[kotwica]!;

    return { tekst, x0, x1: x0 + szer, y0: y - 0.75 * pismo, y1: y };
  });
});

function wSpoczynku(rysunek: GotowyRysunek, naEkranie: Ekran, katy: Katy, pismo: number) {
  const okno = rysunek.okno(naEkranie);
  const rzecz = rysunek.rzecz(okno);
  const kadr = kadrCalosci(rzecz, okno, katy, rzecz.podpisy?.(okno, katy) ?? null);
  const k = kameraKadru(katy, kadr);
  const znacznik = poleZnacznika(okno, rysunek.miejsceZnacznika);
  const wszystkie = napisy(renderToStaticMarkup(rysunek.nakladka(k, okno)), pismo);

  return { ile: wszystkie.length, pod: wszystkie.filter((napis) => poleNachodzi(napis, znacznik)).map((napis) => napis.tekst.trim()) };
}

function napisyPodZnacznikiem(rysunek: GotowyRysunek, okna: readonly NazwaOkna[], pismo: number = PISMO): string[] {
  return okna.flatMap((okno) => Object.entries(rysunek.strony).flatMap(([strona, katy]) => {
    const { ile, pod } = wSpoczynku(rysunek, ekran(okno), katy, pismo);
    expect(ile, `${rysunek.nazwa}, ${okno}, ${strona}: rysunek ma napisy`).toBeGreaterThan(0);

    return pod.map((tekst) => `${okno}, ${strona}: ${tekst}`);
  }));
}

describe('znacznik osi ma swoje miejsce', () => {
  it.each(ZE_STALYMI_NAPISAMI.map((rysunek) => [rysunek.nazwa, rysunek] as const))('%s: w całym widoku żaden napis nie leży pod znacznikiem', (_, rysunek) => {
    expect(napisyPodZnacznikiem(rysunek, WSZYSTKIE)).toEqual([]);
  });

  it.each(Z_WYKRESEM.map((rysunek) => [rysunek.nazwa, rysunek] as const))('%s: liczby z wykresu też go omijają', (_, rysunek) => {
    expect(napisyPodZnacznikiem(rysunek, WSZYSTKIE)).toEqual([]);
  });

  const BEZ_PASKA_POD_SLUPEM = WSZYSTKIE.filter((okno) => ekran(okno).dol === 0);

  it.each([0, 40, -40])('słup z momentem %i kNm w podstawie: mimośród stoi obok znacznika', (moment) => {
    expect(napisyPodZnacznikiem(slup(moment), BEZ_PASKA_POD_SLUPEM, PISMO_TRESCI)).toEqual([]);
  });
});

const KROK_RAD = Math.PI / 90;

const naDrodze = (od: Katy, dokad: Katy): Katy[] => {
  const [obrot, wzniesienie] = [dokad.obrot - od.obrot, dokad.wzniesienie - od.wzniesienie];
  const kroki = Math.ceil(Math.hypot(obrot, wzniesienie) / KROK_RAD);

  return Array.from({ length: kroki + 1 }, (_, i) => ({ obrot: od.obrot + (obrot * i) / kroki, wzniesienie: od.wzniesienie + (wzniesienie * i) / kroki }));
};

describe('miejsce na znacznik nie szarpie rysunkiem pod ręką', () => {
  const NAJWYZEJ_NA_KROK_PX = 12;

  it.each(ZE_STALYMI_NAPISAMI.map((rysunek) => [rysunek.nazwa, rysunek] as const))('%s: na 2° obrotu dokłada najwyżej 12 px ruchu', (_, rysunek) => {
    const { bok, start, gora } = rysunek.strony as Record<'bok' | 'start' | 'gora', Katy>;
    const drogi = [naDrodze(bok, start), naDrodze(start, gora), naDrodze(start, { ...start, obrot: start.obrot + 2 * Math.PI })];

    for (const nazwa of WSZYSTKIE) {
      const okno = rysunek.okno(ekran(nazwa));
      const [rzecz, samePodpisy] = [rysunek.rzecz(okno), rysunek.samePodpisy(okno)];

      const doklada = (katy: Katy) => {
        const [z, bez] = [rzecz.podpisy!(okno, katy), samePodpisy?.(okno, katy) ?? null].map((podpisy) => kadrCalosci(rzecz, okno, katy, podpisy).px) as [P2, P2];

        return { x: z.x - bez.x, y: z.y - bez.y };
      };

      for (const droga of drogi) {
        const ruch = droga.map(doklada);
        const kroki = ruch.slice(1).map(({ x, y }, i) => Math.hypot(x - ruch[i]!.x, y - ruch[i]!.y));
        expect(Math.max(...kroki), nazwa).toBeLessThanOrEqual(NAJWYZEJ_NA_KROK_PX);
      }
    }
  });
});

describe('kod zna rozmiar znacznika z arkusza', () => {
  const [ARKUSZ, TOKENY] = ['kamera/znacznik.module.css', 'styl/tokeny.css'].map((plik) => readFileSync(resolve(import.meta.dirname, '../src', plik), 'utf8')) as [string, string];

  const px = (klasa: string, wlasnosc: string): number => {
    const reguly = [...ARKUSZ.matchAll(new RegExp(`^\\.${klasa} \\{([^}]*)\\}`, 'gm'))].map(([, tresc]) => tresc!);
    const wartosc = reguly.flatMap((tresc) => new RegExp(`^\\s*${wlasnosc}: ([^;]+);`, 'm').exec(tresc)?.[1] ?? [])[0]!;
    const token = /var\((--[a-z0-9-]+)\)/.exec(wartosc)?.[1];
    const rem = Number.parseFloat(token ? new RegExp(`${token}: ([\\d.]+)rem`).exec(TOKENY)![1]! : wartosc);

    return REM * rem;
  };

  it('tarcza, mały przycisk, odstęp od brzegu i przycisk „Z ukosa”', () => {
    expect([px('znacznik', 'width'), px('znacznik', 'height')]).toEqual([WYMIARY_ZNACZNIKA.duzy.pole, WYMIARY_ZNACZNIKA.duzy.pole]);
    expect([px('przycisk', 'width'), px('przycisk', 'height')]).toEqual([WYMIARY_ZNACZNIKA.maly.pole, WYMIARY_ZNACZNIKA.maly.pole]);
    expect(px('miejsce', 'padding')).toBe(OD_BRZEGU_PX);
    expect({ prawo: px('zUkosa', 'right'), dol: px('zUkosa', 'bottom') }).toEqual(PRZYCISK_Z_UKOSA_WYSTAJE_PX);
  });
});
