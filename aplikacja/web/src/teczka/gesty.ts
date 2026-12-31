/**
 * Mysz i palec na stropie. Klik w podłogę stawia siłę, klik w belkę ją zaznacza, pociągnięcie za to, co różowe, zmienia strop, a za tło obraca
 * albo przesuwa obraz. Jeden gest to jedno cofnięcie, a przerwany nie zostawia śladu.
 */
import { rzutTeczki, ustawGrubosc, zRzutem, type Teczka } from '@strzemie/strop';
import { gestyRysunku, PRZESUWA_OBRAZ, type RzeczNaRysunku, type Tlo, type Wcisniecie } from '../gest/rysunek.ts';
import { useTeczka, zmienTeczke } from '../stan/teczka.ts';
import { useKamera } from '../kamera/ekran.ts';
import { naPlaszczyznie, osieKamery, type Px } from '../kamera/rzut.ts';
import { bryly, trafiona, type BrylaElementu, type Bryly } from './geometria.ts';
import { odczytajJson } from '@strzemie/silnik/granica';
import { z as dane } from 'zod';
import { miejsceLinii, przesunLinie, zLinia, zRodzajLinii, type Linia } from '@strzemie/edycja/linie';
import { polacz, przyjmie } from '@strzemie/edycja/polaczenia';
import { odznacz, postawSile, silyStropu, strop, ustaw, zaznaczSztuke, type SztukaNaEkranie } from './stan.ts';

const zWymiar = dane.object({ linie: zRodzajLinii, nr: dane.number() });

/** Tyle pikseli to 10 mm grubości. Płyta ma na ekranie kilka pikseli, więc w jej skali nie dałoby się jej chwycić. */
const PX_NA_CENTYMETR = 6;

let ekran: { element: HTMLElement; rzut: boolean } | null = null;
export const podlaczEkran = (e: typeof ekran): void => { ekran = e; };

const teczka = (): Teczka => useTeczka.getState().teczka!;
const kamera = () => useKamera.getState();

export function brylyTeraz(): Bryly | null {
  const sily = silyStropu(teczka());
  return sily.ok ? bryly(teczka(), sily, ekran?.rzut ? 0 : strop().rozsuniecie) : null;
}

function podKursorem(b: Bryly, [x, y]: Px, ktore: (q: BrylaElementu) => boolean = () => true): ReturnType<typeof trafiona> {
  const k = kamera();
  const { prawo, gora, oko } = osieKamery(k);
  const [u, v] = [(x - k.cx) / k.s, (k.cy - y) / k.s];
  const os = (q: 'x' | 'y' | 'z') => k.srodek[q] + u * prawo[q] + v * gora[q] + 500 * oko[q];
  return trafiona(b.elementy.filter(ktore), { x: os('x'), y: os('y'), z: os('z') }, { x: -oko.x, y: -oko.y, z: -oko.z });
}

/** Punkt podłogi pod kursorem, dociśnięty do krawędzi stropu. */
function naPodlodze(b: Bryly, gdzie: Px): { x: number; z: number } | null {
  const plyta = b.elementy.find((q) => q.rodzaj === 'plyta');
  const p = plyta && naPlaszczyznie(kamera(), gdzie, 'y', plyta.do.y);
  if (!plyta || !p) return null;
  const cm = (v: number, a: number, c: number) => Math.round(Math.min(Math.max(v, a), c) * 100) / 100;
  return { x: cm(p.x, plyta.od.x, plyta.do.x), z: cm(p.z, plyta.od.z, plyta.do.z) };
}

const naOsi = (gdzie: Px, l: Linia): number => {
  const p = naPlaszczyznie(kamera(), gdzie, 'y', 0) ?? { x: 0, y: 0, z: 0 };
  return (l.co === 'krawedz' ? l.os : l.co === 'podciagi' ? 'z' : 'x') === 'x' ? p.x : p.z;
};

type Reakcja = SztukaNaEkranie & { podpora: string };

/** Element, na którym wyląduje strzałka. Na belce siła staje co 5 cm, a płyta kładzie się na niej całą długością. */
function celReakcji(skad: Reakcja, gdzie: Px): (SztukaNaEkranie & { x?: number }) | null {
  const b = brylyTeraz();
  const t = teczka();
  const dawca = t.elementy.find((q) => q.id === skad.element)!;
  const w = b && podKursorem(b, gdzie, (q) => q.element !== skad.element && przyjmie(dawca, t.elementy.find((e) => e.id === q.element)!));
  if (!w) return null;
  const { element, nr, os, od, do: d } = w.bryla;
  const naBelce = dawca.rodzaj !== 'plyta' && os !== 'y';
  const x = naBelce ? Math.round(Math.min(Math.max(w.punkt[os] - od[os], 0), d[os] - od[os]) * 20) / 20 : undefined;
  const cel = { element, nr, ...(x !== undefined && { x }) };
  return polacz(t, skad, cel) ? cel : null;
}

function wskaz(gdzie: Px): void {
  if (ekran!.rzut) return;
  const b = brylyTeraz();
  const w = b && podKursorem(b, gdzie);
  const nowa = w && w.bryla.rodzaj !== 'plyta' ? { element: w.bryla.element, nr: w.bryla.nr } : null;
  const { wskazana } = strop();
  if (wskazana?.element !== nowa?.element || wskazana?.nr !== nowa?.nr) ustaw({ wskazana: nowa });
  ekran!.element.dataset['kursor'] = nowa ? 'wybor' : w ? 'podloga' : '';
}

// ---------------------------------------------------------------- co można mieć w ręku

type WRece = 'sila' | 'grubosc' | 'linia' | 'reakcja' | 'obraz';

interface Ruchy {
  readonly rusz: RzeczNaRysunku['rusz'];
  readonly pusc?: (ruszyl: boolean) => void;
}

const rzecz = (ciagnie: WRece, { rusz, pusc }: Ruchy): RzeczNaRysunku => ({
  co: 'rzecz',
  rusz: (gdzie, dokladnie) => {
    if (strop().ciagnie !== ciagnie) ustaw({ ciagnie });
    rusz(gdzie, dokladnie);
  },
  pusc: (_, ruszyl) => {
    pusc?.(ruszyl);
    ustaw({ ciagnie: null, przenoszona: null });
  },
  odwolaj: () => ustaw({ ciagnie: null, przenoszona: null }),
});

function silaWReku(w: Wcisniecie): RzeczNaRysunku {
  const { sila } = strop();
  const b = brylyTeraz();
  const p = b && naPodlodze(b, w.gdzie);
  const [dx, dz] = sila && p ? [sila.x - p.x, sila.z - p.z] : [0, 0];

  const przywroc = rzecz('sila', {
    rusz: (gdzie) => {
      const bryla = brylyTeraz();
      const pod = bryla && naPodlodze(bryla, gdzie);
      const plyta = bryla?.elementy.find((q) => q.rodzaj === 'plyta');
      if (!pod || !plyta) return;
      const cm = (v: number, a: number, c: number) => Math.round(Math.min(Math.max(v, a), c) * 100) / 100;
      ustaw({ sila: { x: cm(pod.x + dx, plyta.od.x, plyta.do.x), z: cm(pod.z + dz, plyta.od.z, plyta.do.z) } });
    },
  });

  return { ...przywroc, odwolaj: () => { przywroc.odwolaj(); ustaw({ sila }); } };
}

const gruboscWReku = (w: Wcisniecie, id: string, h: number): RzeczNaRysunku => rzecz('grubosc', {
  rusz: ([, y]) => zmienTeczke((t) => ustawGrubosc(t, id, Math.min(Math.max(h + 10 * Math.round((w.gdzie[1] - y) / PX_NA_CENTYMETR), 60), 400)), w.krok),
});

const liniaWReku = (w: Wcisniecie, linia: Linia, odchylka: number): RzeczNaRysunku => rzecz('linia', {
  rusz: (gdzie, dokladnie) => {
    const v = naOsi(gdzie, linia) + odchylka;
    zmienTeczke((t) => { const r = rzutTeczki(t); const rzut = r && przesunLinie(r.rzut, linia, v, dokladnie); return !r || !rzut || rzut === r.rzut ? t : zRzutem(t, rzut, r.zalozenia); }, w.krok);
  },
});

const reakcjaWReku = (z: Reakcja): RzeczNaRysunku => rzecz('reakcja', {
  rusz: (gdzie) => ustaw({ przenoszona: { z, kursor: gdzie, cel: celReakcji(z, gdzie) } }),
  pusc: () => {
    const cel = strop().przenoszona?.cel;
    if (cel) zmienTeczke((t) => polacz(t, z, cel) ?? t);
  },
});

const wymiarWReku = (w: Wcisniecie, wymiar: dane.infer<typeof zWymiar>): RzeczNaRysunku => rzecz('obraz', {
  rusz: () => undefined,
  pusc: (ruszyl) => { if (!ruszyl) ustaw({ wymiar: { ...wymiar, x: w.gdzie[0], y: w.gdzie[1] } }); },
});

const OBRACA: Tlo = {
  co: 'obrot',
  klik: (gdzie) => {
    const b = brylyTeraz();
    const trafil = b && podKursorem(b, gdzie);
    const miejsce = b && naPodlodze(b, gdzie);

    if (!trafil) odznacz();
    else if (trafil.bryla.rodzaj !== 'plyta') zaznaczSztuke({ element: trafil.bryla.element, nr: trafil.bryla.nr });
    else if (miejsce) postawSile(miejsce);
  },
};

function chwytany(w: Wcisniecie): RzeczNaRysunku | null {
  const liczba = w.cel?.closest('[data-wymiar]')?.getAttribute('data-wymiar');
  const wymiar = liczba ? odczytajJson(zWymiar, liczba) : null;

  if (wymiar?.ok) return wymiarWReku(w, wymiar.dane);
  const chwyt = w.cel?.closest('[data-chwyt]');
  const dana = (nazwa: string): string => chwyt?.getAttribute(`data-${nazwa}`) ?? '';

  switch (dana('chwyt')) {
    case 'sila': return silaWReku(w);
    case 'grubosc': {
      const plyta = teczka().elementy.find((q) => q.id === dana('element'));

      return plyta?.rodzaj === 'plyta' ? gruboscWReku(w, plyta.id, plyta.plyta.grubosc) : null;
    }

    case 'linia': {
      const linia = odczytajJson(zLinia, dana('linia'));
      const r = rzutTeczki(teczka());

      return linia.ok && r ? liniaWReku(w, linia.dane, miejsceLinii(r.rzut, linia.dane) - naOsi(w.gdzie, linia.dane)) : null;
    }

    case 'reakcja': return reakcjaWReku({ element: dana('element'), nr: Number(dana('nr')), podpora: dana('podpora') });
    default: return null;
  }
}

export const GESTY = gestyRysunku({
  element: () => ekran?.element ?? null,
  gotowy: () => useTeczka.getState().teczka !== null,
  zatwierdzWpis: () => 'gest zaczyna sie',
  zacznij: (w) => (w.obrazStoi ? chwytany(w) : null) ?? (ekran?.rzut ? PRZESUWA_OBRAZ : OBRACA),
  najedz: (gdzie, dotyk) => { if (!dotyk) wskaz(gdzie); },
  odjedz: () => { if (strop().wskazana) ustaw({ wskazana: null }); },
  obrazWRuchu: (tak) => { if ((strop().ciagnie === 'obraz') !== tak) ustaw({ ciagnie: tak ? 'obraz' : null }); },
});
