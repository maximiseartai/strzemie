/**
 * Zmiany słupa w dokumencie układu. Czyste funkcje: biorą dokument i oddają nowy. Słup samodzielny i słup ramy to ten sam element, tylko w ramie
 * siły i podparcie należą do rysunku.
 *
 * Na ekranie moment jest dodatni, gdy siła leży na prawo od osi albo bliżej patrzącego. Silnik nazywa dodatnim moment, który rozciąga prawą
 * stronę, więc znak zmienia się tylko tutaj i w `wynik.ts`.
 */
import { geometriaSlupa, nowyProjekt, PARAMETRY_PL, poleKola, type PretySlupa, type PrzekrojSlupa, type ZbrojenieSlupa } from '@strzemie/silnik';
import { ID_SLUPA, slupNaPodporach, type ElementSlup, type KoniecSlupa, type Material, type ObciazenieUkladu, type Pret, type Uklad } from '@strzemie/uklady';
import { konce, nowyId, odleglosc, pret, rola } from './uklad.ts';

export { ID_SLUPA };

export const SREDNICE = [12, 14, 16, 20, 25, 28, 32] as const;

export const STRZEMIONA = [6, 8, 10, 12] as const;

export const przekrojSlupa = (u: Uklad, p: Pret): PrzekrojSlupa | null => {
  const s = u.przekroje.find((q) => q.id === p.przekroj);

  return s?.rodzaj === 'kolo' ? { ksztalt: 'kolo', srednica: s.srednica } : s?.rodzaj === 'ksztalt' && s.ksztalt.ksztalt === 'prostokat' ? s.ksztalt : null;
};

const zBetonu = (u: Uklad, p: Pret): boolean => u.materialy.find((m) => m.id === p.material)?.rodzaj === 'beton';

export const daSieOtworzycSlup = (u: Uklad, p: Pret): boolean => !p.praca && rola(u, p) === 'slup' && zBetonu(u, p) && przekrojSlupa(u, p) !== null;

// ---------------------------------------------------------------- zbrojenie na początek

const wymiary = (p: PrzekrojSlupa): [h: number, b: number] => (p.ksztalt === 'kolo' ? [p.srednica, p.srednica] : [p.h, p.b]);

const srednicePretow = (p: PretySlupa): number[] => (p.uklad === 'okrag' ? [p.srednica] : [p.dol, p.gora, ...(p.przod.liczba > 0 ? [p.przod] : []), ...(p.tyl.liczba > 0 ? [p.tyl] : [])].map((q) => q.srednica));

/** Najrzadsze strzemiona, na które pozwala 9.5.3, zaokrąglone do centymetra. */
export function strzemionaDla(przekroj: PrzekrojSlupa, prety: PretySlupa, spinki: boolean): ZbrojenieSlupa['strzemiona'] {
  const srednice = srednicePretow(prety);
  const rozstaw = Math.min(20 * Math.min(...srednice), ...wymiary(przekroj), 400);
  const wDol = (v: number) => Math.floor(v / 10 + 1e-9) * 10;

  return { srednica: STRZEMIONA.find((s) => s >= Math.max(8, Math.max(...srednice) / 4)) ?? 12, rozstaw: wDol(rozstaw), rozstawPrzyKoncach: wDol(0.6 * rozstaw), spinki };
}

/** Gotowe zbrojenie z tych prętów: najrzadsze strzemiona i spinki, gdy któryś pręt leży dalej niż 150 mm od naroża, 9.5.3(6). */
function zeStrzemionami(przekroj: PrzekrojSlupa, prety: PretySlupa, otulina: number): ZbrojenieSlupa {
  const bezSpinek: ZbrojenieSlupa = { otulina, prety, strzemiona: strzemionaDla(przekroj, prety, false) };

  if (prety.uklad === 'okrag') return bezSpinek;
  const lista = geometriaSlupa({ przekroj, zbrojenie: bezSpinek }).prety;
  const naroza = lista.filter((q) => q.narozny);
  const daleko = lista.some((q) => Math.min(...naroza.map((r) => Math.hypot(q.y - r.y, q.z - r.z))) > 150);

  return { ...bezSpinek, strzemiona: { ...bezSpinek.strzemiona, spinki: daleko } };
}

export const boki = (wzdluzB: number, wzdluzH: number, srednica: number): PretySlupa => {
  const w = (liczba: number) => ({ liczba, srednica });

  return { uklad: 'boki', dol: w(wzdluzB), gora: w(wzdluzB), przod: w(wzdluzH - 2), tyl: w(wzdluzH - 2) };
};

const OTULINA = 30;

/** Około 1% przekroju, równo na obwodzie. To punkt startu, a nie projekt. */
export function przykladoweZbrojenie(przekroj: PrzekrojSlupa): ZbrojenieSlupa {
  const [h, b] = wymiary(przekroj);
  const trzeba = 0.01 * (przekroj.ksztalt === 'kolo' ? poleKola(przekroj.srednica) : h * b);
  const ile = (wymiar: number) => Math.max(2, Math.ceil((wymiar - 100) / 250) + 1);
  let prety: PretySlupa;

  if (przekroj.ksztalt === 'kolo') {
    const liczba = Math.max(6, Math.ceil((Math.PI * (h - 100)) / 250));
    prety = { uklad: 'okrag', liczba, srednica: SREDNICE.find((d) => d >= 16 && liczba * poleKola(d) >= trzeba) ?? 32 };
  } else {
    const [nb, nh] = [ile(b), ile(h)];
    prety = boki(nb, nh, SREDNICE.find((d) => d >= 16 && (2 * nb + 2 * nh - 4) * poleKola(d) >= trzeba) ?? 32);
  }

  return zeStrzemionami(przekroj, prety, OTULINA);
}

const toSamo = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Strzemiona takie, jakie dobrał program, choćby ktoś zdjął albo dołożył spinki. */
const zwykleStrzemiona = (przekroj: PrzekrojSlupa, { prety, strzemiona }: ZbrojenieSlupa): boolean => toSamo(strzemiona, strzemionaDla(przekroj, prety, strzemiona.spinki));

/** Nowe pręty. Strzemiona, których nikt nie zmienił, idą za nimi. */
export const zPretami = (przekroj: PrzekrojSlupa, z: ZbrojenieSlupa, prety: PretySlupa): ZbrojenieSlupa =>
  ({ ...z, prety, ...(zwykleStrzemiona(przekroj, z) && { strzemiona: zeStrzemionami(przekroj, prety, z.otulina).strzemiona }) });

const zPrzekrojem = (z: ZbrojenieSlupa, stary: PrzekrojSlupa, nowy: PrzekrojSlupa): ZbrojenieSlupa =>
  (zwykleStrzemiona(stary, z) ? { ...z, strzemiona: zeStrzemionami(nowy, z.prety, z.otulina).strzemiona } : z);

export const liczbaPretow = (p: PretySlupa): number => (p.uklad === 'okrag' ? p.liczba : p.dol.liczba + p.gora.liczba + p.przod.liczba + p.tyl.liczba);

/** „8⌀20” albo „4⌀25 i 4⌀16”. */
export function opisPretow(p: PretySlupa): string {
  const wedlug = new Map<number, number>();

  for (const q of p.uklad === 'okrag' ? [p] : [p.dol, p.gora, p.przod, p.tyl]) if (q.liczba > 0) wedlug.set(q.srednica, (wedlug.get(q.srednica) ?? 0) + q.liczba);

  return [...wedlug].sort((a, b) => b[0] - a[0]).map(([d, n]) => `${n}⌀${d}`).join(' i ');
}

// ---------------------------------------------------------------- słup w dokumencie

export interface SlupDokumentu {
  /** Dokument, w którym słup na pewno jest elementem. */
  u: Uklad;
  e: ElementSlup;
  /** Nikt jeszcze nie wybrał zbrojenia. */
  przyklad: boolean;
}

const pamiec = new WeakMap<Uklad, Map<string, SlupDokumentu>>();

/** Oglądanie słupa niczego w ramie nie zmienia: element trafia do niej dopiero z pierwszą zmianą. */
export function zSlupem(u: Uklad, idPreta: string): SlupDokumentu {
  let wedlug = pamiec.get(u);

  if (!wedlug) pamiec.set(u, (wedlug = new Map()));
  let s = wedlug.get(idPreta);

  if (!s) wedlug.set(idPreta, (s = znajdz(u, idPreta)));

  return s;
}

function znajdz(u: Uklad, idPreta: string): SlupDokumentu {
  const przekroj = przekrojSlupa(u, pret(u, idPreta))!;
  const jest = u.elementy?.find((e): e is ElementSlup => e.rodzaj === 'slup' && e.prety.includes(idPreta));

  if (jest) return { u, e: jest, przyklad: toSamo(jest.zbrojenie, przykladoweZbrojenie(przekroj)) };
  const { materialy } = nowyProjekt();

  const e: ElementSlup = {
    id: nowyId(u.elementy ?? [], 'e'), rodzaj: 'slup', prety: [idPreta], stalPodluzna: materialy.stalPodluzna, stalStrzemion: materialy.stalStrzemion, srodowisko: { ekspozycja: 'XC1', wilgotnosc: 50 },
    parametry: PARAMETRY_PL, zbrojenie: przykladoweZbrojenie(przekroj),
  };

  return { u: { ...u, elementy: [...(u.elementy ?? []), e] }, e, przyklad: true };
}

export function zmienElement(u0: Uklad, idPreta: string, f: (e: ElementSlup) => ElementSlup): Uklad {
  const { u, e } = zSlupem(u0, idPreta);
  const nowy = f(e);

  return nowy === e ? u0 : { ...u, elementy: u.elementy!.map((q) => (q === e ? nowy : q)) };
}

/**
 * Zbrojenie, które ktoś wybrał, ma odchyłkę otuliny zapisaną wprost. To ta sama wartość, którą silnik przyjmuje sam, a dzięki niej wybór takich samych
 * prętów jak przykładowe zostaje wyborem.
 */
export const wybrane = (z: ZbrojenieSlupa): ZbrojenieSlupa => ({ ...z, odchylkaOtuliny: z.odchylkaOtuliny ?? 10 });

export const zmienZbrojenie = (u: Uklad, idPreta: string, f: (z: ZbrojenieSlupa) => ZbrojenieSlupa): Uklad => zmienElement(u, idPreta, (e) => {
  const zbrojenie = f(e.zbrojenie);

  return zbrojenie === e.zbrojenie ? e : { ...e, zbrojenie: wybrane(zbrojenie) };
});

/** Pręty słupa dostają własny przekrój, więc sąsiedni słup tego samego typu się nie zmienia. Przykładowe zbrojenie zostaje przykładowe. */
export function ustawPrzekroj(u0: Uklad, idPreta: string, nowy: PrzekrojSlupa): Uklad {
  const { u, e, przyklad } = zSlupem(u0, idPreta);
  const stary = przekrojSlupa(u, pret(u, idPreta))!;
  const swoje = new Set(e.prety);
  const id = pret(u, idPreta).przekroj;
  const wspolny = u.prety.some((p) => p.przekroj === id && !swoje.has(p.id));
  const rowny = u.przekroje.find((s) => (s.rodzaj === 'kolo' ? nowy.ksztalt === 'kolo' && s.srednica === nowy.srednica : s.rodzaj === 'ksztalt' && toSamo(s.ksztalt, nowy)));
  const idNowego = wspolny ? (rowny?.id ?? nowyId(u.przekroje, 'typ')) : id;
  const wpis: Uklad['przekroje'][number] = nowy.ksztalt === 'kolo' ? { id: idNowego, rodzaj: 'kolo', srednica: nowy.srednica } : { id: idNowego, rodzaj: 'ksztalt', ksztalt: nowy };
  const inny = nowy.ksztalt !== stary.ksztalt;
  const zbrojenie = przyklad || inny ? { ...przykladoweZbrojenie(nowy), otulina: e.zbrojenie.otulina } : zPrzekrojem(e.zbrojenie, stary, nowy);

  return {
    ...u, przekroje: wspolny ? (rowny ? u.przekroje : [...u.przekroje, wpis]) : u.przekroje.map((s) => (s.id === id ? wpis : s)), prety: u.prety.map((p) => (swoje.has(p.id) ? { ...p, przekroj: idNowego } : p)),
    elementy: u.elementy!.map((q) => (q === e ? { ...e, zbrojenie } : q)),
  };
}

type Beton = Extract<Material, { rodzaj: 'beton' }>;

export const betonSlupa = (u: Uklad, idPreta: string): Beton => u.materialy.find((m) => m.id === pret(u, idPreta).material) as Beton;

export function zmienBeton(u: Uklad, idPreta: string, zmiana: Partial<Omit<Beton, 'id' | 'rodzaj'>>): Uklad {
  const stary = betonSlupa(u, idPreta);
  const swoje = new Set(zSlupem(u, idPreta).e.prety);

  if (!u.prety.some((p) => p.material === stary.id && !swoje.has(p.id))) return { ...u, materialy: u.materialy.map((m) => (m === stary ? { ...stary, ...zmiana } : m)) };
  const id = nowyId(u.materialy, 'beton-');

  return { ...u, materialy: [...u.materialy, { ...stary, ...zmiana, id }], prety: u.prety.map((p) => (swoje.has(p.id) ? { ...p, material: id } : p)) };
}

export const wysokoscSlupa = (u: Uklad, { prety }: Pick<ElementSlup, 'prety'>): number => prety.reduce((s, id) => s + odleglosc(...konce(u, pret(u, id))), 0);

// ---------------------------------------------------------------- słup samodzielny: podparcie i siły

/** Schematy z rysunku 5.7, które da się postawić na dwóch końcach. */
export const PODPARCIA = {
  a: { nazwa: 'Przegub, przegub: oba końce mogą się obracać', podpis: 'Przegub, przegub', dol: 'przegub', gora: 'przegub' },
  c: { nazwa: 'Utwierdzony, przegub: dół zamurowany, góra może się obracać', podpis: 'Utwierdzony, przegub', dol: 'utwierdzony', gora: 'przegub' },
  b: { nazwa: 'Wspornik: dół zamurowany, góry nic nie trzyma', podpis: 'Wspornik', dol: 'utwierdzony', gora: 'wolny' },
  d: { nazwa: 'Oba utwierdzone: żaden koniec się nie obraca', podpis: 'Oba utwierdzone', dol: 'utwierdzony', gora: 'utwierdzony' },
  e: { nazwa: 'Góra przesuwna: odjeżdża w bok, ale się nie obraca', podpis: 'Góra przesuwna', dol: 'utwierdzony', gora: 'przesuwny' },
} as const satisfies Record<string, { nazwa: string; podpis: string; dol: 'przegub' | 'utwierdzony'; gora: KoniecSlupa }>;

export type IdPodparcia = keyof typeof PODPARCIA;

const [DOL, GORA] = ['dol', 'glowica'] as const;

export function podparcie({ wezly }: Uklad): IdPodparcia {
  const [dol, gora] = [DOL, GORA].map((id) => wezly.find((w) => w.id === id)?.podpora?.wiezy);

  if (dol?.wokolZ !== 'zablokowany') return 'a';

  if (!gora) return 'b';

  return gora.x === 'zablokowany' ? (gora.wokolZ === 'zablokowany' ? 'd' : 'c') : 'e';
}

const BEZ_SIL = [{ nazwa: '', N: 1 }];

export function ustawPodparcie(u: Uklad, id: IdPodparcia): Uklad {
  const { dol, gora } = PODPARCIA[id];
  const wzor = slupNaPodporach({ wysokosc: 3, przekroj: { ksztalt: 'kolo', srednica: 300 }, dol, gora, sily: BEZ_SIL });

  const bezSil: Uklad = {
    ...u, wezly: u.wezly.map(({ id: wezel, x, y, z }) => {
      const { podpora } = wzor.wezly.find((q) => q.id === wezel)!;

      return { id: wezel, x, y, z, ...(podpora && { podpora }) };
    }),
    // Długość wpisana ręcznie dotyczyła poprzedniego podparcia.
    elementy: u.elementy!.map((e) => (e.rodzaj === 'slup' ? { ...e, wyboczenie: { pion: { droga: 'tablica' }, bok: { droga: 'tablica' } } } as ElementSlup : e)),
  };

  // Siła albo moment, które wpadłyby wprost w podporę, znikają, żeby nikt nie szukał ich skutku.
  const m = mozliwe(bezSil);
  const zera = { ...(!m.gora && { gora: 0, goraBok: 0 }), ...(!m.dol && { dol: 0, dolBok: 0 }), ...(!m.H && { H: 0, Hbok: 0 }) };

  return [...u.przypadki.keys()].reduce((s, nr) => zmienSily(s, nr, zera), bezSil);
}

export const ustawWysokosc = (u: Uklad, h: number): Uklad => ({ ...u, wezly: u.wezly.map((w) => (w.id === GORA ? { ...w, y: h } : w)) });

/** Siły jednego zestawu, obliczeniowe. Momenty na końcach i siła pozioma na głowicy, w płaszczyźnie wysokości przekroju i w bok. */
export interface SilyZestawu {
  N: number;
  H: number;
  Hbok: number;
  gora: number;
  dol: number;
  goraBok: number;
  dolBok: number;
}

/** Które siły mają przy tym podparciu sens. Moment w utwierdzeniu jest reakcją, a nie obciążeniem. */
export const mozliwe = (u: Uklad): { gora: boolean; dol: boolean; H: boolean } => {
  const { dol, gora } = PODPARCIA[podparcie(u)] as { dol: KoniecSlupa; gora: KoniecSlupa };

  return { gora: gora === 'wolny' || gora === 'przegub', dol: dol === 'przegub', H: gora === 'wolny' || gora === 'przesuwny' };
};

export function odczytajSily({ przypadki, obciazenia }: Uklad, nr: number): SilyZestawu {
  const w: SilyZestawu = { N: 0, H: 0, Hbok: 0, gora: 0, dol: 0, goraBok: 0, dolBok: 0 };

  for (const o of obciazenia) {
    if (o.przypadek !== przypadki[nr]!.id) continue;

    if (o.rodzaj === 'silaWezla') w[o.pochylenie ? 'H' : o.kat ? 'Hbok' : 'N'] += o.P;
    else if (o.rodzaj === 'momentWezla') {
      const wBok = (o.pochylenie ?? 0) !== 0;

      if (o.wezel === GORA) w[wBok ? 'goraBok' : 'gora'] += o.M;
      else w[wBok ? 'dolBok' : 'dol'] -= o.M;
    }
  }

  return w;
}

function zapiszSily(u: Uklad, nr: number, s: SilyZestawu): Uklad {
  const przypadek = u.przypadki[nr]!.id;
  const sila = (co: string, P: number, kierunek: { kat?: number; pochylenie?: number }): ObciazenieUkladu[] => (P === 0 && co !== 'N' ? [] : [{ id: `${przypadek}-${co}`, przypadek, rodzaj: 'silaWezla', wezel: GORA, P, ...kierunek }]);
  const moment = (co: string, wezel: string, M: number, wBok: boolean): ObciazenieUkladu[] => (M === 0 ? [] : [{ id: `${przypadek}-${wezel}-${co}`, przypadek, rodzaj: 'momentWezla', wezel, M: M + 0, ...(wBok && { pochylenie: 90 }) }]);

  const nowe = [
    ...sila('N', s.N, {}), ...sila('H', s.H, { pochylenie: 90 }), ...sila('Hz', s.Hbok, { kat: 90 }),
    ...moment('M', DOL, -s.dol, false), ...moment('B', DOL, -s.dolBok, true), ...moment('M', GORA, s.gora, false), ...moment('B', GORA, s.goraBok, true),
  ];

  return { ...u, obciazenia: u.przypadki.flatMap((p) => (p.id === przypadek ? nowe : u.obciazenia.filter((o) => o.przypadek === p.id))) };
}

export const zmienSily = (u: Uklad, nr: number, zmiana: Partial<SilyZestawu>): Uklad => zapiszSily(u, nr, { ...odczytajSily(u, nr), ...zmiana });

export function dodajZestaw(u: Uklad, wzor: number): Uklad {
  const [id, idKombinacji] = [nowyId(u.przypadki, 'sily-'), nowyId(u.kombinacje ?? [], 'zestaw-')];
  const nazwa = `Zestaw ${u.przypadki.length + 1}`;
  const nowy: Uklad = { ...u, przypadki: [...u.przypadki, { id, nazwa, dzialanie: 'G' }], kombinacje: [...(u.kombinacje ?? []), { id: idKombinacji, nazwa, mnozniki: { [id]: 1 } }] };

  return zapiszSily(nowy, u.przypadki.length, odczytajSily(u, wzor));
}

export function usunZestaw(u: Uklad, nr: number): Uklad {
  const { id } = u.przypadki[nr]!;

  return { ...u, przypadki: u.przypadki.filter((p) => p.id !== id), obciazenia: u.obciazenia.filter((o) => o.przypadek !== id), kombinacje: u.kombinacje!.filter((k) => !(id in k.mnozniki)) };
}

/** Słup z zajęć: trzy zestawy z ramy. Jest na tyle smukły, że widać, ile dokłada drugi rząd. */
export function slupStartowy(): Uklad {
  const przekroj = { ksztalt: 'prostokat', b: 300, h: 400 } as const;

  const u = slupNaPodporach({
    nazwa: 'Słup', wysokosc: 5, przekroj, dol: 'przegub', gora: 'przegub', zbrojenie: zeStrzemionami(przekroj, boki(3, 3, 20), OTULINA),
    sily: [{ nazwa: 'N max', N: 1400 }, { nazwa: 'M max', N: 900 }, { nazwa: 'M min', N: 550 }],
  });

  return [{ gora: 40, dol: 20 }, { gora: 85, dol: 40 }, { gora: -70, dol: -30 }].reduce((s, m, nr) => zmienSily(s, nr, m), u);
}

/** Węzeł pod słupem, gdy stoi w nim podpora. null = słup stoi na innym słupie. */
export function podstawa(u: Uklad, prety: readonly string[]): string | null {
  const wezly = prety.flatMap((id) => konce(u, pret(u, id)));
  const najnizszy = wezly.reduce((a, b) => (b.y < a.y ? b : a));

  return najnizszy.podpora ? najnizszy.id : null;
}
