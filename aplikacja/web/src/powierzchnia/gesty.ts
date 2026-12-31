/**
 * Mysz i palec na ścianie i płycie. Rzecz pod ręką idzie za nią jeden do jednego, a liczenie dogania ją w wątku.
 * Jeden gest to jedno cofnięcie, a przerwany nie zostawia śladu.
 */
import type { Kratownica, Otwor, Powierzchnia, Punkt } from '@strzemie/powierzchnie';
import { gestyRysunku, type RzeczNaRysunku, type Tlo, type Wcisniecie } from '../gest/rysunek.ts';
import { usePowierzchnia, zmienPowierzchnie } from '../stan/powierzchnia.ts';
import { useKamera } from '../kamera/ekran.ts';
import type { Px } from '../kamera/rzut.ts';
import { krokSiatki, promien } from '../uklad/przyciaganie.ts';
import { ugiecieNaObrazie } from './obraz.ts';
import {
  doCm, dodajObrys, dodajPodpore, dodajPretKratownicy, dodajRozlozone, dodajSile, najblizszaKrawedz, obszar, obszarOtworu, odleglosc, przesunNaroze, przesunOtwor, przesunPoKrawedzi, przesunWezel, rogi, usun, usunZKratownicy, wSrodku, wytnijDrzwi, zmienPromien,
} from '@strzemie/edycja/powierzchnia';
import { naEkran, zEkranu } from './przestrzen.ts';
import { rozmiesc, wPolu, type Podpis, type Rozmieszczenie } from './rozmieszczenie.ts';
import { ekran, odlozPioro, poplyn, ustaw, zaznacz, type Narzedzie, type Zaznaczenie } from './stan.ts';
import { pokazCalosc } from './widok.ts';
import { otworzWpis, zatwierdzWpis } from './wpisy.ts';
import { kratownicaNaEkranie } from './wynik.ts';
import { wymagane } from '@strzemie/silnik/krotki';

interface Ciagnieta {
  readonly z: Zaznaczenie;
  readonly odsun: Punkt;
  readonly otwor: Otwor | null;
  readonly skad: Punkt;
}

type NarzedzieStawiajace = Exclude<Narzedzie, 'obrys' | 'pret'>;

const CYFRA = /^[0-9,-]$/;

const USUWA = new Set(['Delete', 'Backspace']);

/** Z tylu pikseli rzecz przyciąga się do osi i do sąsiada. */
const MAGNES = 8;

let podlaczony: { element: HTMLElement; waski: boolean; poGescie: () => void } | null = null;
export function podlaczEkran(e: typeof podlaczony): void {
  podlaczony = e;
}

const teraz = (): Powierzchnia => wymagane(usePowierzchnia.getState().powierzchnia, 'otwarta tarcza albo płyta');
const kamera = () => useKamera.getState();
const px = (a: Px, b: Px): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const rozmieszczenie = (p: Powierzchnia): Rozmieszczenie => { const { zaznaczone, pokaz } = ekran(); return rozmiesc(p, kamera(), podlaczony?.waski ?? false, zaznaczone?.co === 'otwor' && pokaz !== 'kratownica' ? zaznaczone.id : null, ugiecieNaObrazie()); };
const naKartce = (gdzie: Px): Punkt | null => zEkranu(teraz(), kamera(), gdzie);

// ---------------------------------------------------------------- w co się trafia

/** Kolejno od najmniejszej rzeczy do największej, więc małej nic nie zasłania. */
export function podKursorem(gdzie: Px, dotyk: boolean): Zaznaczenie | null {
  const p = teraz();
  if (p.obrys.length === 0) return null;
  const E = naEkran(p, kamera());
  const r = promien(dotyk);
  const { pokaz } = ekran();
  const najblizszy = <T extends Punkt & { id: string }>(lista: readonly T[], zasieg: number): T | undefined => lista.map((v) => ({ v, d: px(E(v), gdzie) })).filter(({ d }) => d < zasieg).sort((a, b) => a.d - b.d)[0]?.v;
  const k = pokaz === 'kratownica' ? kratownicaNaEkranie(p) : null;
  if (k) {
    const w = najblizszy(k.wezly, r);
    if (w) return { co: 'wezel', id: w.id };
  }
  const q = rozmieszczenie(p);
  const sila = q.obciazenia.find((o) => { const v = p.obciazenia.find((u) => u.id === o.id); return (v?.rodzaj === 'sila') && wPolu(o.pole, gdzie, dotyk ? 8 : 0); });
  if (sila) return { co: 'obciazenie', id: sila.id };
  const naroze = najblizszy([...p.obrys, ...p.otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? o.naroza : [{ id: o.id, x: o.x + o.r, y: o.y }]))], r * 0.8);
  if (naroze) return { co: 'naroze', id: naroze.id };
  const podpora = q.podpory.find((v) => wPolu(v.pole, gdzie, dotyk ? 6 : 0) && p.podpory.some((u) => u.id === v.id && (u.rodzaj === 'slup' || !wSrodku(p, naKartce(gdzie) ?? { x: NaN, y: NaN }))));
  if (podpora) return { co: 'podpora', id: podpora.id };
  if (k) {
    const pret = k.prety.map((v) => { const [a, b] = [E(wymagane(k.wezly.find((w) => w.id === v.od), 'węzeł')), E(wymagane(k.wezly.find((w) => w.id === v.do), 'węzeł'))]; return { v, d: odOdcinka(gdzie, a, b) }; }).filter(({ d }) => d < r * 0.7).sort((a, b) => a.d - b.d)[0];
    if (pret) return { co: 'pret', id: pret.v.id };
  }
  const m = naKartce(gdzie);
  const otwor = m && p.otwory.find((o) => (o.ksztalt === 'kolo' ? odleglosc(o, m) < o.r : wSrodku({ obrys: o.naroza }, m)));
  if (otwor) return { co: 'otwor', id: otwor.id };
  const pasmo = q.obciazenia.find((o) => wPolu(o.pole, gdzie, 2) && !(m && wSrodku(p, m) && p.praca === 'tarcza'));
  return pasmo ? { co: 'obciazenie', id: pasmo.id } : null;
}
function odOdcinka(q: Px, a: Px, b: Px): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.min(Math.max(((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1), 0), 1);
  return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy);
}
const podpisPod = (gdzie: Px): Podpis | undefined => rozmieszczenie(teraz()).podpisy.findLast((v) => wPolu(v.pole, gdzie));

/** Gdzie wyląduje róg: na siatce, a z ośmiu pikseli równo z tym, co już stoi. */
function traf(gdzie: Px, dotyk: boolean): (Punkt & { rowno?: Partial<Punkt>; zamyka?: boolean }) | null {
  const q = naKartce(gdzie);
  if (!q) return null;
  const p = teraz();
  const k = kamera();
  const { pioro } = ekran();
  const pierwszy = pioro[0];
  if (pierwszy && pioro.length > 2 && px(naEkran(p, k)(pierwszy), gdzie) < promien(dotyk)) return { ...pierwszy, zamyka: true };
  const krok = krokSiatki(k.s, dotyk);
  const wzory = [...pioro, ...p.obrys, ...p.otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? o.naroza : []))];
  const rowno: Partial<Punkt> = {};
  const wynik = { x: 0, y: 0 };
  for (const os of ['x', 'y'] as const) {
    const wzor = wzory.map((v) => v[os]).filter((v) => Math.abs(v - q[os]) * k.s < MAGNES).sort((a, b) => Math.abs(a - q[os]) - Math.abs(b - q[os]))[0];
    wynik[os] = wzor ?? doCm(Math.round(q[os] / krok) * krok);
    if (wzor !== undefined) rowno[os] = wzor;
  }
  return { ...wynik, ...(Object.keys(rowno).length > 0 && { rowno }) };
}

// ---------------------------------------------------------------- ciągnięta rzecz

/** Gdzie teraz jest rzecz, którą da się przesunąć. null = można ją tylko zaznaczyć. */
function miejsce(p: Powierzchnia, z: Zaznaczenie): Punkt | null {
  if (z.co === 'wezel') return kratownicaNaEkranie(p)?.wezly.find((v) => v.id === z.id) ?? null;
  if (z.co === 'otwor') { const o = p.otwory.find((v) => v.id === z.id); if (!o) return null; const w = obszarOtworu(o); return { x: w.x0, y: w.y0 }; }
  if (z.co === 'naroze') { const kolo = p.otwory.find((o) => o.id === z.id); return kolo?.ksztalt === 'kolo' ? { x: kolo.x + kolo.r, y: kolo.y } : [...p.obrys, ...p.otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? o.naroza : []))].find((v) => v.id === z.id) ?? null; }
  const v = [...p.podpory, ...p.obciazenia].find((u) => u.id === z.id);
  if (!v) return null;
  // Po krawędzi rzecz idzie tam, gdzie ręka, więc nie ma czego odsuwać.
  if ('s' in v) return null;
  return 'x' in v && typeof v.x === 'number' && 'y' in v && typeof v.y === 'number' ? { x: v.x, y: v.y } : null;
}
const poKrawedzi = (p: Powierzchnia, z: Zaznaczenie): boolean => [...p.podpory, ...p.obciazenia].some((u) => u.id === z.id && 's' in u);

const zmienioneWskazanie = (w: Zaznaczenie | null): boolean => { const s = ekran().wskazane; return s?.co !== w?.co || s?.id !== w?.id; };
const wPlycie = (q: Punkt): Punkt => { const c = obszar(teraz().obrys); return { x: doCm(Math.min(Math.max(q.x, c.x0), c.x1)), y: doCm(Math.min(Math.max(q.y, c.y0), c.y1)) }; };

/** Przesunięcie, po którym rzecz stanie równo z którąś z linii, jeśli jest do niej blisko. */
function domagnesuj(v: number, linie: readonly number[], naMetr: number): number {
  const naj = linie.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a), Infinity);
  return Math.abs(naj - v) * naMetr < MAGNES ? naj : v;
}

function ciagnij({ z, odsun, otwor, skad }: Ciagnieta, krok: string, gdzie: Px, bezMagnesu: boolean): void {
  const m = naKartce(gdzie);
  if (!m) return;
  const s = kamera().s;
  const cel = { x: m.x + odsun.x, y: m.y + odsun.y };
  if (ekran().ciagnie !== z.co) ustaw({ ciagnie: z.co, zaznaczone: z.co === 'otwor' || z.co === 'wezel' ? z : ekran().zaznaczone });
  ustaw({ kursor: gdzie });
  zmienPowierzchnie((p) => {
    if (z.co === 'wezel') {
      const k = kratownicaNaEkranie(p);
      if (!k || p.praca !== 'tarcza') return p;
      // Ukośny pręt, któremu niewiele brakuje do pionu albo poziomu, sam się prostuje. Alt rusza tylko ten jeden węzeł, bez prostowania.
      const sasiedzi = k.prety.flatMap((r) => (r.od === z.id ? [r.do] : r.do === z.id ? [r.od] : [])).map((id) => wymagane(k.wezly.find((v) => v.id === id), 'węzeł'));
      const q = bezMagnesu ? cel : { x: domagnesuj(cel.x, sasiedzi.map((v) => v.x), s), y: domagnesuj(cel.y, sasiedzi.map((v) => v.y), s) };
      const nowa = przesunWezel(p, k, z.id, q, bezMagnesu);
      return nowa === k ? p : { ...p, kratownica: nowa };
    }
    if (z.co === 'otwor' && otwor) {
      let [dx, dy] = [m.x - skad.x, m.y - skad.y];
      if (!bezMagnesu) {
        // Do osi całości i do innych otworów, środkiem i krawędziami.
        const [w, c] = [obszarOtworu(otwor), obszar(p.obrys)];
        const inne = p.otwory.filter((o) => o.id !== z.id).map(obszarOtworu);
        const doLinii = (od: number, dokad: number, srodki: number[], brzegi: number[], d: number) => {
          const [srodek, a, b] = [domagnesuj((od + dokad) / 2 + d, srodki, s) - (od + dokad) / 2, domagnesuj(od + d, brzegi, s) - od, domagnesuj(dokad + d, brzegi, s) - dokad];
          return [srodek, a, b].find((v) => v !== d) ?? d;
        };
        dx = doLinii(w.x0, w.x1, [(c.x0 + c.x1) / 2], inne.flatMap((o) => [o.x0, o.x1]), dx);
        dy = doLinii(w.y0, w.y1, [], inne.flatMap((o) => [o.y0, o.y1]), dy);
      }
      return przesunOtwor(p, otwor, dx, dy);
    }
    if (z.co === 'naroze') {
      const kolo = p.otwory.find((o) => o.id === z.id);
      if (kolo?.ksztalt === 'kolo') return zmienPromien(p, z.id, odleglosc(kolo, m));
      const oczko = krokSiatki(s, false);
      const wzory = [...p.obrys, ...p.otwory.flatMap((o) => (o.ksztalt === 'wielokat' ? o.naroza : []))].filter((v) => v.id !== z.id);
      const os = (v: number, linie: number[]) => { if (bezMagnesu) return doCm(v); const w = domagnesuj(v, linie, s); return w !== v ? w : doCm(Math.round(v / (oczko / 2)) * (oczko / 2)); };
      return przesunNaroze(p, z.id, { x: os(cel.x, wzory.map((v) => v.x)), y: os(cel.y, wzory.map((v) => v.y)) });
    }
    return przesunPoKrawedzi(p, z.id, poKrawedzi(p, z) ? m : cel);
  }, krok);
}

export function usunRzecz(z: Zaznaczenie): void {
  if (z.co === 'naroze') return;
  zmienPowierzchnie((p) => {
    if (z.co !== 'wezel' && z.co !== 'pret') return usun(p, z.id);
    const k = kratownicaNaEkranie(p);
    return k && p.praca === 'tarcza' ? { ...p, kratownica: usunZKratownicy(k, z.co, z.id) } : p;
  });
  zaznacz(null);
}

// ---------------------------------------------------------------- co można mieć w ręku

type Ruchy = Pick<RzeczNaRysunku, 'pusc'> & Partial<Pick<RzeczNaRysunku, 'rusz' | 'odwolaj' | 'klawisz'>>;

const PUSTE_RECE = { ciagnie: null, prostokat: null } as const;

function rzecz({ dotyk }: Wcisniecie, { rusz, pusc, odwolaj, klawisz }: Ruchy): RzeczNaRysunku {
  const { zaznaczone } = ekran();

  return {
    co: 'rzecz',
    rusz: (gdzie, dokladnie) => rusz?.(gdzie, dokladnie),
    pusc: (gdzie, ruszyl) => {
      pusc(gdzie, ruszyl);
      ustaw({ ...PUSTE_RECE, ...(dotyk && { kursor: null }) });
    },
    odwolaj: () => {
      ustaw({ ...PUSTE_RECE, zaznaczone });
      odwolaj?.();
    },
    ...(klawisz && { klawisz }),
  };
}

function poRuchu(): void {
  poplyn();
  podlaczony?.poGescie();
}

/** Tyle może minąć między dwoma dotknięciami tego samego miejsca, ms. */
const DWUKLIK = 400;
let poprzedni: { gdzie: Px; czas: number } | null = null;

function klikPiora(gdzie: Px, dotyk: boolean): void {
  const cel = traf(gdzie, dotyk);
  if (!cel) return;
  const t = performance.now();
  const drugiRaz = poprzedni !== null && t - poprzedni.czas < DWUKLIK && px(gdzie, poprzedni.gdzie) < promien(dotyk);
  poprzedni = drugiRaz ? null : { gdzie, czas: t };
  const { pioro } = ekran();

  if (drugiRaz && pioro.length > 2) return domknij(pioro);
  postawRog(cel);
}

function pioroWReku(w: Wcisniecie): RzeczNaRysunku {
  const { dotyk } = w;
  const { pioro, cel } = ekran();
  const start = pioro.length > 0 ? null : traf(w.gdzie, dotyk);

  return rzecz(w, {
    rusz: (gdzie) => { if (start) ustaw({ kursor: gdzie, pioro: [start], cel: traf(gdzie, dotyk) }); },
    pusc: (gdzie, ruszyl) => {
      const koniec = ruszyl && start ? traf(gdzie, dotyk) : null;

      if (start && koniec) domknij([start, koniec]);
      else klikPiora(gdzie, dotyk);

      if (ruszyl) poRuchu();
    },
    odwolaj: () => ustaw({ pioro, cel }),
    klawisz: (key) => (CYFRA.test(key) && ekran().pioro.length > 0 ? { co: 'oddaje', przedtem: () => ustaw(PUSTE_RECE) } : 'puszcza'),
  });
}

function pretWReku(w: Wcisniecie): RzeczNaRysunku {
  const { odWezla } = ekran();
  const z = podKursorem(w.gdzie, w.dotyk);
  const od = odWezla ?? (z?.co === 'wezel' ? z.id : naKartce(w.gdzie));

  return rzecz(w, {
    rusz: (gdzie) => ustaw({ kursor: gdzie, odWezla: od }),
    pusc: (gdzie, ruszyl) => koniecPreta(od, gdzie, w.dotyk, ruszyl),
    odwolaj: () => ustaw({ odWezla }),
  });
}

const stawianie = (w: Wcisniecie, narzedzie: NarzedzieStawiajace): RzeczNaRysunku => rzecz(w, {
  rusz: (gdzie) => {
    if (narzedzie !== 'rozlozone' || teraz().praca !== 'plyta') return;
    const [a, b] = [naKartce(w.gdzie), naKartce(gdzie)];
    if (a && b) ustaw({ prostokat: [wPlycie(a), wPlycie(b)] });
  },
  pusc: (_, ruszyl) => postaw(narzedzie, w.gdzie, ruszyl),
});

const ciagnieta = (w: Wcisniecie, co: Ciagnieta): RzeczNaRysunku => rzecz(w, {
  rusz: (gdzie, dokladnie) => ciagnij(co, w.krok, gdzie, dokladnie),
  pusc: (_, ruszyl) => {
    if (ruszyl) poRuchu();
    else zaznacz(co.z);
  },
  klawisz: (key) => (USUWA.has(key) && co.z.co !== 'naroze' ? { co: 'zamiast', zrob: () => usunRzecz(co.z) } : 'puszcza'),
});

const TLO: Tlo = { co: 'obrot', klik: () => zaznacz(null) };

function zacznij(w: Wcisniecie): RzeczNaRysunku | Tlo {
  const { gdzie, dotyk, obrazStoi } = w;
  const { narzedzie, pioro, odWezla } = ekran();
  const podpis = pioro.length === 0 && odWezla === null ? podpisPod(gdzie) : undefined;

  if (podpis) return rzecz(w, {
    pusc: (_, ruszyl) => {
      if (ruszyl) return;

      if (podpis.cel.co === 'wartosc') zaznacz({ co: 'obciazenie', id: podpis.cel.id });
      otworzWpis(podpis);
    },
  });

  if (narzedzie === 'obrys') return pioroWReku(w);

  if (narzedzie === 'pret') return pretWReku(w);

  if (narzedzie) return stawianie(w, narzedzie);
  const z = podKursorem(gdzie, dotyk);
  const q = naKartce(gdzie);

  if (!z || !q) return TLO;
  const p = teraz();

  // Podpora i siła na krawędzi mają swoje miejsce na niej, a nie w dwóch osiach.
  if (poKrawedzi(p, z)) return obrazStoi ? ciagnieta(w, { z, skad: { x: 0, y: 0 }, odsun: { x: 0, y: 0 }, otwor: null }) : TLO;
  const srodek = z.co === 'pret' ? null : miejsce(p, z);

  if (!srodek) return rzecz(w, { pusc: () => zaznacz(z) });

  return obrazStoi ? ciagnieta(w, { z, skad: q, odsun: { x: srodek.x - q.x, y: srodek.y - q.y }, otwor: p.otwory.find((o) => z.co === 'otwor' && o.id === z.id) ?? null }) : TLO;
}

function najedz(gdzie: Px, dotyk: boolean): void {
  if (dotyk) return;
  const { narzedzie } = ekran();
  const wskazane = narzedzie === null || narzedzie === 'pret' ? podKursorem(gdzie, false) : null;
  ustaw({ kursor: gdzie, cel: narzedzie === 'obrys' ? traf(gdzie, false) : null, ...(zmienioneWskazanie(wskazane) && { wskazane }) });
}

function poWpisie(gdzie: Px, dotyk: boolean): 'zuzylo klik' | 'gest zaczyna sie' {
  const { wpis, pioro } = ekran();
  if (!wpis) return 'gest zaczyna sie';
  const stawiaRog = wpis.nazwa === 'Wymiary' && pioro.length > 0;

  if (stawiaRog) ustaw({ cel: traf(gdzie, dotyk) });

  return zatwierdzWpis() && stawiaRog ? 'zuzylo klik' : 'gest zaczyna sie';
}

export const GESTY = gestyRysunku({
  element: () => podlaczony?.element ?? null,
  gotowy: () => usePowierzchnia.getState().powierzchnia !== null,
  zatwierdzWpis: poWpisie,
  zacznij,
  najedz,
  odjedz: () => ustaw({ kursor: null, wskazane: null, cel: null }),
});

// ---------------------------------------------------------------- pióro i nowe rzeczy

/** Drugi róg na ukos to od razu prostokąt, a róg w tym samym poziomie albo pionie to początek obrysu narożnik po narożniku. */
export function postawRog(q: Punkt & { zamyka?: boolean }): void {
  const { pioro } = ekran();
  const [pierwszy, ostatni] = [pioro[0], pioro.at(-1)];
  if (!pierwszy || !ostatni) return ustaw({ pioro: [{ x: q.x, y: q.y }], cel: null });
  if (q.zamyka) return domknij(pioro);
  if (odleglosc(ostatni, q) < 0.02) return;
  if (pioro.length === 1 && Math.abs(q.x - ostatni.x) > 0.02 && Math.abs(q.y - ostatni.y) > 0.02) return domknij([pierwszy, q]);
  ustaw({ pioro: [...pioro, { x: q.x, y: q.y }], cel: null });
}

/** Obrys, okno albo drzwi, zależnie od tego, gdzie powstał kształt. */
export function domknij(punkty: readonly Punkt[]): void {
  odlozPioro();
  const p = teraz();
  const n = rogi(punkty);
  if (n.length < 3) return;
  const nowy = dodajObrys(p, punkty);
  if (nowy) {
    zmienPowierzchnie(() => nowy.p);
    ustaw({ narzedzie: null, zaznaczone: nowy.otwor ? { co: 'otwor', id: nowy.otwor } : null });
    poplyn();
    if (!nowy.otwor) pokazCalosc();
    return;
  }
  const c = obszar(n);
  const drzwi = p.obrys.length > 0 && n.length === 4 ? wytnijDrzwi(p, [{ x: c.x0, y: c.y0 }, { x: c.x1, y: c.y1 }]) : null;
  if (!drzwi) return;
  zmienPowierzchnie(() => drzwi);
  ustaw({ narzedzie: null, zaznaczone: null });
  poplyn();
}

function postaw(narzedzie: NarzedzieStawiajace, od: Px, ruszyl: boolean): void {
  const { podpora, sila, rozlozone, prostokat } = ekran();
  const q = naKartce(od);
  const p = teraz();
  if (!q || p.obrys.length === 0) return;
  // Klik daleko od betonu niczego nie stawia.
  const blisko = wSrodku(p, q) || (najblizszaKrawedz(p, q)?.d ?? Infinity) * kamera().s < 40;
  if (!blisko) return zaznacz(null);
  const czesc = ruszyl && prostokat && Math.abs(prostokat[0].x - prostokat[1].x) > 0.1 && Math.abs(prostokat[0].y - prostokat[1].y) > 0.1 ? rogi(prostokat) : null;
  const r = narzedzie === 'podpora' ? dodajPodpore(p, q, podpora) : narzedzie === 'sila' ? dodajSile(p, q, sila) : dodajRozlozone(p, q, rozlozone, czesc);
  if (!r) return zaznacz(null);
  if (r.p !== p) { zmienPowierzchnie(() => r.p); poplyn(); }
  zaznacz({ co: narzedzie === 'podpora' ? 'podpora' : 'obciazenie', id: r.id });
}

function koniecPreta(od: string | Punkt | null, gdzie: Px, dotyk: boolean, ruszyl: boolean): void {
  const p = teraz();
  const k = kratownicaNaEkranie(p);
  const z = podKursorem(gdzie, dotyk);
  const koniec = z?.co === 'wezel' ? z.id : naKartce(gdzie);
  if (p.praca !== 'tarcza' || !k || !koniec || (typeof koniec !== 'string' && !wSrodku(p, koniec))) return odlozPioro();
  if (!ruszyl && ekran().odWezla === null) return ustaw({ odWezla: koniec });
  if (od === null) return odlozPioro();
  const nowa: Kratownica = dodajPretKratownicy(k, od, koniec);
  if (nowa !== k) zmienPowierzchnie(() => ({ ...p, kratownica: nowa }));
  odlozPioro();
}
