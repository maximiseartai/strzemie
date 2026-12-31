/**
 * Mysz i palec na rysunku. Klik zaczyna pręt, a następny go kończy i prowadzi dalej. Pociągnięcie robi to samo dla jednego pręta.
 * Jeden gest to jedno cofnięcie, a przerwany nie zostawia śladu.
 */
import { useUklad, zakonczGestUkladu, zmienUklad } from '../stan/uklad.ts';
import { gestyRysunku, type RzeczNaRysunku, type Tlo, type Wcisniecie } from '../gest/rysunek.ts';
import { useKamera } from '../kamera/ekran.ts';
import { rzut, rzutKierunku, naWprost, zUkosa, type Px } from '../kamera/rzut.ts';
import {
  dodajMoment, dodajPret, dodajRozlozone, dodajSile, KIERUNKI, konce, ktoryKierunek, odleglosc, osadzWezel, pret, przelaczPrzegub, przelaczPrzegubWezla, przesunWezel, usun, wezelW, type IdKierunku, type Miejsce, type Punkt,
} from '@strzemie/edycja/uklad';
import { ustawPodpore } from '@strzemie/edycja/podpory';
import { wymagane } from '@strzemie/silnik/krotki';
import type { Uklad } from '@strzemie/uklady';
import { krokSiatki, naPrecieCo, pretPod, promien, punktWezla, skrzyzowaniePod, traf, wezelPod, type Warunki } from './przyciaganie.ts';
import { rozmiesc, type Podpis } from './rozmieszczenie.ts';
import { rzedna } from './Nakladka.tsx';
import { gotowa, type Wskazane } from './obwiednia.ts';
import { coWidac, naKtorySchemat, odlozPioro, pokazObciazenie, rysowanie, ustaw, zaznacz, type Cel, type Zaznaczenie } from './stan.ts';
import { wskaz } from './wskazywanie.ts';
import { widoczny } from './wynik.ts';
import { otworzWartosc, otworzWymiar, zatwierdzWpis } from './wpisy.ts';
import { celujKopia, kopiaStoi, postawKopie } from './kopia.ts';
import { odlozNiesiona } from '../gest/w-reku.ts';

const BLIZEJ_NIZ_PODPIS = 8;

const CYFRA = /^[0-9,-]$/;

const PROWADZI_PRET = /^(?:Arrow\w+|[nN])$/;

const USUWA = new Set(['Delete', 'Backspace']);

let ekran: { element: HTMLElement; poGescie: () => void; waski: boolean } | null = null;

export function podlaczEkran(e: typeof ekran): void {
  if (e === null && rysowanie().kopia) odlozNiesiona();

  ekran = e;
}

export const naWaskim = (): boolean => ekran?.waski ?? false;

export const elementRysunku = (): HTMLElement | null => ekran?.element ?? null;

const uklad = (): Uklad => wymagane(useUklad.getState().uklad, 'otwarta konstrukcja');
const kamera = () => useKamera.getState();
const warunki = (dotyk: boolean, od: Warunki['od'], bez?: string): Warunki => {
  const { blokada, plaszczyzna, poziom, osie } = rysowanie();

  return { dotyk, od, blokada, plaszczyzna, poziom, osie, ...(bez !== undefined && { bez }) };
};
/** Przy wykresie podpisów nie widać, więc nie ma w co trafić. Schemat pokazuje obciążenie i wykres naraz. */
const podpisPod = ([x, y]: Px): Podpis | undefined => (rysowanie().wykres && typeof coWidac(uklad(), rysowanie().pokaz) === 'string' ? undefined : rozmiesc(widoczny(uklad()), kamera(), naWaskim()).podpisy.findLast(({ pole: p }) => x >= p.x0 && x <= p.x1 && y >= p.y0 && y <= p.y1));

/** Miejsce obwiedni pod kursorem. null = nie widać obwiedni albo kursor jest daleko od prętów. */
function wskazTu(gdzie: Px): Wskazane | null {
  const { pokaz, stanObwiedni, wykres, kolory } = rysowanie();
  const u = uklad();
  const o = coWidac(u, pokaz) === 'obwiednia' ? gotowa(u, stanObwiedni) : null;
  return o ? wskaz(u, o, kamera(), gdzie, wykres ?? kolory ?? 'M', rzedna(u, naWaskim())) : null;
}

/** Kierunek ciągnięcia zamieniony na najbliższą oś widoczną na ekranie. */
function kierunekRuchu(dx: number, dy: number): IdKierunku {
  const k = kamera();
  let naj: { id: IdKierunku; c: number } | null = null;
  for (const id of Object.keys(KIERUNKI) as IdKierunku[]) {
    const [x, y, z] = KIERUNKI[id];
    const [ex, ey] = rzutKierunku(k, { x, y, z });
    const dl = Math.hypot(ex, ey);
    if (dl < 0.1 * k.s) continue;
    const c = (ex * dx + ey * dy) / dl;
    if (!naj || c > naj.c + 1e-9) naj = { id, c };
  }
  return naj!.id;
}

/** Shift dokłada do zaznaczenia i zdejmuje z niego. */
function wybierz(z: Zaznaczenie, dodaj: boolean): void {
  const { zaznaczone } = rysowanie();
  if (!dodaj || zaznaczone?.co !== z.co || (z.co !== 'wezly' && z.co !== 'prety') || (zaznaczone.co !== 'wezly' && zaznaczone.co !== 'prety')) return zaznacz(z);
  const [id] = z.ids as [string];
  const ids = zaznaczone.ids.includes(id) ? zaznaczone.ids.filter((q) => q !== id) : [...zaznaczone.ids, id];
  zaznacz(ids.length > 0 ? { co: z.co, ids } : null);
}

// ---------------------------------------------------------------- co można mieć w ręku

type Ruchy = Pick<RzeczNaRysunku, 'pusc'> & Partial<Pick<RzeczNaRysunku, 'rusz' | 'odwolaj' | 'klawisz'>>;

const PUSTE_RECE = { strzalka: null, ramka: null, ciagnie: null } as const;

function rzecz({ dotyk }: Wcisniecie, { rusz, pusc, odwolaj, klawisz }: Ruchy): RzeczNaRysunku {
  const { zaznaczone } = rysowanie();

  return {
    co: 'rzecz',
    rusz: (gdzie, dokladnie) => rusz?.(gdzie, dokladnie),
    pusc: (gdzie, ruszyl) => {
      pusc(gdzie, ruszyl);

      if (dotyk && !ruszyl && !rysowanie().narzedzie) ustaw({ wskazane: wskazTu(gdzie) });
      ustaw({ ...PUSTE_RECE, ...(dotyk && { kursor: null }) });
      ekran?.poGescie();
    },
    odwolaj: () => {
      ustaw({ ...PUSTE_RECE, cel: null, zaznaczone });
      odwolaj?.();
    },
    ...(klawisz && { klawisz }),
  };
}

function pretWReku(w: Wcisniecie): RzeczNaRysunku {
  const { gdzie: skad, dotyk } = w;
  const { od, blokada } = rysowanie();
  const trafiony = traf(uklad(), kamera(), skad, warunki(dotyk, null));
  const innyWezel = trafiony?.wezel !== undefined && trafiony.wezel !== od?.wezel;
  const poczatek = od === null || innyWezel ? trafiony : od;

  if (dotyk) ustaw({ kursor: skad });

  return rzecz(w, {
    rusz: (gdzie) => ustaw({ kursor: gdzie, ciagnie: 'pret', od: poczatek, cel: traf(uklad(), kamera(), gdzie, warunki(dotyk, poczatek)) }),
    pusc: (gdzie, ruszyl) => (ruszyl ? pociagniety(poczatek, gdzie, dotyk) : klikniety(gdzie, dotyk)),
    odwolaj: () => ustaw({ od, blokada }),
    klawisz: (key) => {
      if (PROWADZI_PRET.test(key)) return 'zostaje';

      return CYFRA.test(key) && rysowanie().od && rysowanie().cel ? { co: 'oddaje', przedtem: () => ustaw(PUSTE_RECE) } : 'puszcza';
    },
  });
}

function malowanie(w: Wcisniecie, co: 'podpora' | 'przegub'): RzeczNaRysunku {
  const byly = new Set<string>();
  const maluj = (gdzie: Px): void => pomaluj(co, gdzie, { byly, dotyk: w.dotyk, krok: w.krok });
  const pedzel = rzecz(w, { rusz: maluj, pusc: () => undefined });
  maluj(w.gdzie);

  return pedzel;
}

const obciazenieWReku = (w: Wcisniecie, co: 'sila' | 'rozlozone' | 'moment'): RzeczNaRysunku => rzecz(w, {
  rusz: ([x, y]) => ustaw({ kursor: w.gdzie, strzalka: kierunekRuchu(x - w.gdzie[0], y - w.gdzie[1]) }),
  pusc: (_, ruszyl) => przyloz(co, w.gdzie, { dotyk: w.dotyk, kierunek: ruszyl ? rysowanie().strzalka : null }),
});

function wezelWReku(w: Wcisniecie, id: string): RzeczNaRysunku {
  const skad = punktWezla(uklad(), id);

  return rzecz(w, {
    rusz: (gdzie) => {
      const cel = traf(uklad(), kamera(), gdzie, warunki(w.dotyk, zUkosa(kamera()) ? skad : null, id));
      if (!cel) return;
      // Z boku rusza się tylko w płaszczyźnie rysunku, a trzecia współrzędna węzła zostaje.
      const os = naWprost(kamera());
      const dokad = zUkosa(kamera()) || cel.wezel ? cel : { ...cel, [os]: skad[os] };
      ustaw({ kursor: gdzie, ciagnie: 'wezel', cel: { ...cel, ...dokad } });
      zmienUklad((s) => przesunWezel(s, id, dokad), w.krok);
    },
    pusc: (_, ruszyl) => {
      if (!ruszyl) return wybierz({ co: 'wezly', ids: [id] }, w.shift);
      zmienUklad((u) => osadzWezel(u, id), w.krok);
      ustaw({ cel: null });
    },
    klawisz: (key) => (USUWA.has(key) ? { co: 'zamiast', zrob: () => usunWezel(id) } : 'puszcza'),
  });
}

function usunWezel(id: string): void {
  zmienUklad((u) => usun(u, new Set([id])));
  zaznacz(null);
}

const podpisWReku = (w: Wcisniecie, { cel, ...podpis }: Podpis): RzeczNaRysunku => rzecz(w, {
  pusc: (_, ruszyl) => {
    if (ruszyl) return;

    if (cel.co === 'wymiar') return otworzWymiar({ cel, ...podpis });
    zaznacz({ co: 'obciazenie', ids: [cel.id] });
    otworzWartosc(cel.id);
  },
});

const wybor = (w: Wcisniecie, z: Zaznaczenie): RzeczNaRysunku => rzecz(w, { pusc: (_, ruszyl) => { if (!ruszyl) wybierz(z, w.shift); } });

const ramka = (w: Wcisniecie): RzeczNaRysunku => rzecz(w, {
  rusz: ([x, y]) => ustaw({ ramka: [Math.min(w.gdzie[0], x), Math.min(w.gdzie[1], y), Math.max(w.gdzie[0], x), Math.max(w.gdzie[1], y)] }),
  pusc: () => {
    const { ramka: r } = rysowanie();
    if (!r) return;
    const E = rzut(kamera());
    const w2 = uklad().wezly.filter((q) => { const [x, y] = E(q); return x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]; });
    zaznacz(w2.length > 0 ? { co: 'wezly', ids: w2.map((q) => q.id) } : null);
  },
});

function prowadzKopie(gdzie: Px, dotyk: boolean): void {
  ustaw({ kursor: gdzie });
  celujKopia(traf(uklad(), kamera(), gdzie, warunki(dotyk, rysowanie().od)));
}

function kopiaWReku(w: Wcisniecie): RzeczNaRysunku {
  if (!kopiaStoi(w.gdzie, w.dotyk)) prowadzKopie(w.gdzie, w.dotyk);

  return {
    co: 'rzecz',
    rusz: (gdzie) => prowadzKopie(gdzie, w.dotyk),
    pusc: () => postawKopie(),
    odwolaj: () => undefined,
    klawisz: (key) => (USUWA.has(key) ? { co: 'zamiast', zrob: odlozNiesiona } : 'puszcza'),
  };
}

const TLO: Tlo = {
  co: 'obrot',
  klik: (gdzie) => {
    zaznacz(null);
    ustaw({ wskazane: wskazTu(gdzie) });
  },
};

function zacznij(w: Wcisniecie): RzeczNaRysunku | Tlo {
  const { gdzie, dotyk, shift, obrazStoi } = w;
  const { narzedzie, od, ostatni, kopia } = rysowanie();

  if (kopia) return kopiaWReku(w);
  const u = uklad();
  const k = kamera();

  if (ostatni?.swiezy) ustaw({ ostatni: { ...ostatni, swiezy: false } });
  const podWezlem = wezelPod(u, k, gdzie, narzedzie ? promien(dotyk) : BLIZEJ_NIZ_PODPIS);
  const podpis = podWezlem === null ? podpisPod(gdzie) : undefined;

  // W trakcie ciągu liczba na rysunku nie może zabrać kliknięcia, które ma postawić koniec pręta.
  if (podpis && od === null && !(narzedzie === 'pret' && podpis.cel.co === 'wartosc')) return podpisWReku(w, podpis);

  if (narzedzie === 'pret') return pretWReku(w);

  if (narzedzie === 'podpora' || narzedzie === 'przegub') return malowanie(w, narzedzie);

  if (narzedzie) return obciazenieWReku(w, narzedzie);
  const r = promien(dotyk);
  const wezel = wezelPod(u, k, gdzie, r);

  if (wezel !== null) return obrazStoi ? wezelWReku(w, wezel) : TLO;
  const s = skrzyzowaniePod(u, k, gdzie, r);

  if (s) return wybor(w, { co: 'skrzyzowanie', ids: [], gdzie: s });
  const p = pretPod(u, k, gdzie, r);

  if (p) return wybor(w, { co: 'prety', ids: [p.id] });

  return shift ? ramka(w) : TLO;
}

function najedz(gdzie: Px, dotyk: boolean): void {
  if (dotyk) return;
  const { narzedzie, od, kopia } = rysowanie();

  if (kopia) return kopiaStoi(gdzie, false) ? undefined : prowadzKopie(gdzie, false);
  ustaw({ kursor: gdzie, cel: narzedzie === 'pret' ? traf(uklad(), kamera(), gdzie, warunki(false, od)) : null, wskazane: narzedzie ? null : wskazTu(gdzie) });
}

function poWpisie(gdzie: Px, dotyk: boolean): 'zuzylo klik' | 'gest zaczyna sie' {
  const { wpis, od, kopia } = rysowanie();
  if (!wpis) return 'gest zaczyna sie';
  const stawiaPret = wpis.rodzaj === 'dlugosc' || wpis.rodzaj === 'miejsce' || wpis.rodzaj === 'rozstaw';

  if (kopia) {
    if (!kopiaStoi(gdzie, dotyk)) prowadzKopie(gdzie, dotyk);
  } else if (stawiaPret && od) ustaw({ cel: traf(uklad(), kamera(), gdzie, warunki(dotyk, od)) });

  return zatwierdzWpis() && stawiaPret ? 'zuzylo klik' : 'gest zaczyna sie';
}

export const GESTY = gestyRysunku({
  element: () => ekran?.element ?? null,
  gotowy: () => rysowanie().otwierany === null,
  zatwierdzWpis: poWpisie,
  zacznij,
  najedz,
  odjedz: () => ustaw({ kursor: null, wskazane: null, ...(rysowanie().od ? {} : { cel: null }) }),
});

// ---------------------------------------------------------------- pręt

/** Pręt od początku do końca. Zwraca węzeł, na którym się skończył. */
export function postawPret(od: Punkt, dokad: Punkt): string {
  const postawiony: Omit<ReturnType<typeof dodajPret>, 'u'> = { koniec: '', pret: null };

  zmienUklad((u) => {
    const w = dodajPret(u, od, dokad, rysowanie().kratownica, rysowanie().profil, rysowanie().materialJakRama);
    Object.assign(postawiony, { koniec: w.koniec, pret: w.pret });
    return w.u;
  });
  zakonczGestUkladu();
  const { koniec, pret: nowy } = postawiony;

  ustaw({ ostatni: nowy === null ? null : { pret: nowy, koniec, swiezy: true }, zaznaczone: null });

  return koniec;
}

function pociagniety(start: Cel | null, gdzie: Px, dotyk: boolean): void {
  const cel = start && traf(uklad(), kamera(), gdzie, warunki(dotyk, start));
  odlozPioro();
  if (start && cel && odleglosc(start, cel) > 1e-3) postawPret(start, cel);
}

/** Tyle może minąć między dwoma dotknięciami tego samego miejsca, ms. */
const DWUKLIK = 450;
const odstep = (a: Px, b: Px): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
let poprzedniKlik: { gdzie: Px; czas: number } | null = null;

function klikniety(gdzie: Px, dotyk: boolean): void {
  const { od } = rysowanie();
  const teraz = performance.now();
  // Po postawieniu końca obraz może jeszcze podjeżdżać, więc to samo miejsce na ekranie jest już innym miejscem konstrukcji.
  const drugiRaz = od !== null && poprzedniKlik !== null && teraz - poprzedniKlik.czas < DWUKLIK && odstep(gdzie, poprzedniKlik.gdzie) <= promien(dotyk);
  poprzedniKlik = drugiRaz ? null : { gdzie, czas: teraz };
  if (drugiRaz) return odlozPioro();
  const cel = traf(uklad(), kamera(), gdzie, warunki(dotyk, od));
  if (!cel) return;
  if (!od) return ustaw({ od: cel, cel: null, ostatni: null });
  // Drugi raz w to samo miejsce kończy ciąg.
  if (odleglosc(od, cel) < 1e-3) return odlozPioro();
  const zamyka = cel.wezel !== undefined || cel.pret !== undefined;
  const koniec = postawPret(od, cel);
  const w = uklad().wezly.find((q) => q.id === koniec);
  // Koniec na czymś, co już stoi, zamyka ciąg. Koniec w pustym miejscu prowadzi dalej.
  const { ostatni } = rysowanie();
  ustaw({ od: zamyka || !w ? null : { x: w.x, y: w.y, z: w.z, wezel: w.id }, cel: null, blokada: null, ostatni: ostatni && { ...ostatni, samZamkniety: zamyka } });
}

// ---------------------------------------------------------------- podpory, przeguby i obciążenia

function pomaluj(co: 'podpora' | 'przegub', gdzie: Px, { byly, dotyk, krok }: { byly: Set<string>; dotyk: boolean; krok: string }): void {
  const [u, k] = [uklad(), kamera()];
  const { podpora } = rysowanie();
  const r = promien(dotyk) + 4;
  const w = wezelPod(u, k, gdzie, r);
  // W trakcie malowania liczą się tylko węzły, bo pręt leży między nimi na całej drodze.
  const p = w === null && byly.size === 0 ? pretPod(u, k, gdzie, r) : null;
  const klucz = w ?? p?.id;
  if (klucz === undefined || byly.has(klucz)) return;
  byly.add(klucz);
  if (co === 'podpora') {
    let id = w ?? '';
    zmienUklad((s) => {
      let nowy = s;
      if (w === null) ({ u: nowy, id } = wezelW(s, naPrecieCo(s, k, p!, krokSiatki(k.s, dotyk))));
      return ustawPodpore(nowy, new Set([id]), podpora);
    }, krok);
    byly.add(id);
    return zaznacz({ co: 'wezly', ids: [id] });
  }
  zmienUklad((s) => {
    if (w !== null) return przelaczPrzegubWezla(s, w);
    // Bliżej końca zwalnia się tylko ten jeden pręt, a w środku powstaje przegub między dwiema częściami.
    if (p!.t < 0.3) return przelaczPrzegub(s, p!.id, 'od');
    if (p!.t > 0.7) return przelaczPrzegub(s, p!.id, 'do');
    const srodek = wezelW(s, naPrecieCo(s, k, p!, krokSiatki(k.s, dotyk)));
    byly.add(srodek.id);
    return przelaczPrzegubWezla(srodek.u, srodek.id);
  }, krok);
}
/** Obciążenie tam, gdzie wskazano. Klik kładzie takie jak poprzednio, a w to samo miejsce drugi raz tylko je zaznacza. */
function przyloz(narzedzie: 'sila' | 'rozlozone' | 'moment', gdzie: Px, { dotyk, kierunek }: { dotyk: boolean; kierunek: IdKierunku | null }): void {
  const k = kamera();
  let u = uklad();
  const { sila, rozlozone, moment } = rysowanie();
  const schemat = naKtorySchemat(u);
  const swoje = widoczny(u).obciazenia;
  const r = promien(dotyk) + 4;
  let w = narzedzie === 'rozlozone' ? null : wezelPod(u, k, gdzie, r);
  const s = w === null && narzedzie !== 'rozlozone' ? skrzyzowaniePod(u, k, gdzie, r) : null;
  if (s) ({ u, id: w } = wezelW(u, s.miejsce));
  const p = w === null ? pretPod(u, k, gdzie, promien(dotyk)) : null;
  if (w === null && !p) return zaznacz(null);
  if (narzedzie === 'rozlozone') {
    const kier = kierunek ?? rozlozone.kierunek;
    const jest = swoje.find((o) => o.rodzaj === 'liniowe' && o.prety.includes(p!.id) && ktoryKierunek(u, o) === kier);
    if (jest) return zaznacz({ co: 'obciazenie', ids: [jest.id] });
    ustaw({ rozlozone: { ...rozlozone, kierunek: kier } });

    return polozObciazenie(dodajRozlozone(u, p!.id, rozlozone.q, kier, schemat));
  }
  const naPrecie = p && naPrecieCo(u, k, p, krokSiatki(k.s, dotyk));
  const q = p && pret(u, p.id);
  const L = q ? odleglosc(...konce(u, q)) : 0;
  const miejsce: Miejsce = w !== null ? { wezel: w } : naPrecie!.t * L < 1e-3 ? { wezel: q!.od } : (1 - naPrecie!.t) * L < 1e-3 ? { wezel: q!.do } : { pret: p!.id, t: naPrecie!.t };

  if (narzedzie === 'moment') return polozObciazenie(dodajMoment(u, miejsce, moment, schemat));
  const kier = kierunek ?? sila.kierunek;
  const jest = swoje.find((o) => ((o.rodzaj === 'silaWezla' && 'wezel' in miejsce && o.wezel === miejsce.wezel) || (o.rodzaj === 'sila' && 'pret' in miejsce && o.prety.length === 1 && o.prety[0] === miejsce.pret && Math.abs(o.x - miejsce.t * L) < 1e-3)) && ktoryKierunek(u, o) === kier);
  if (jest) return zaznacz({ co: 'obciazenie', ids: [jest.id] });
  ustaw({ sila: { ...sila, kierunek: kier } });
  polozObciazenie(dodajSile(u, miejsce, sila.P, kier, schemat));
}

export function polozObciazenie({ u, id }: ReturnType<typeof dodajSile>): void {
  zmienUklad(() => u);
  pokazObciazenie(u, id);
}
