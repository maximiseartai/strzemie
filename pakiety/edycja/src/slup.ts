import type { Json } from './json.ts';
import { nowyProjekt, PARAMETRY_PL, type PretySlupa, type PrzekrojSlupa, type ZbrojenieSlupa } from '@strzemie/silnik';
import { ID_SLUPA, OTULINA_SLUPA, pretyNaBokach, przykladoweZbrojenie, slupNaPodporach, SREDNICE, STRZEMIONA, strzemionaDla, zeStrzemionami, type ElementSlup, type KoniecSlupa, type Material, type ObciazenieUkladu, type Pret, type Uklad } from '@strzemie/uklady';
import { konce, nowyId, odleglosc, pret, rola } from './uklad.ts';

export { ID_SLUPA };

export { przykladoweZbrojenie, SREDNICE, STRZEMIONA, strzemionaDla };

export const boki = (wzdluzB: number, wzdluzH: number, srednica: number): PretySlupa => pretyNaBokach({ wzdluzB, wzdluzH, srednica });

export const przekrojSlupa = (u: Uklad, p: Pret): PrzekrojSlupa | null => {
  const s = u.przekroje.find((q) => q.id === p.przekroj);

  return s?.rodzaj === 'kolo' ? { ksztalt: 'kolo', srednica: s.srednica } : s?.rodzaj === 'ksztalt' && s.ksztalt.ksztalt === 'prostokat' ? s.ksztalt : null;
};

const zBetonu = (u: Uklad, p: Pret): boolean => u.materialy.find((m) => m.id === p.material)?.rodzaj === 'beton';

export const daSieOtworzycSlup = (u: Uklad, p: Pret): boolean => !p.praca && rola(u, p) === 'slup' && zBetonu(u, p) && przekrojSlupa(u, p) !== null;

const toSamo = (a: Json, b: Json): boolean => JSON.stringify(a) === JSON.stringify(b);

const zwykleStrzemiona = (przekroj: PrzekrojSlupa, { prety, strzemiona }: ZbrojenieSlupa): boolean => toSamo(strzemiona, strzemionaDla(przekroj, prety, strzemiona.spinki));

export const zPretami = (przekroj: PrzekrojSlupa, z: ZbrojenieSlupa, prety: PretySlupa): ZbrojenieSlupa =>
  ({ ...z, prety, ...(zwykleStrzemiona(przekroj, z) && { strzemiona: zeStrzemionami(przekroj, prety, z.otulina).strzemiona }) });

const zPrzekrojem = (z: ZbrojenieSlupa, stary: PrzekrojSlupa, nowy: PrzekrojSlupa): ZbrojenieSlupa =>
  (zwykleStrzemiona(stary, z) ? { ...z, strzemiona: zeStrzemionami(nowy, z.prety, z.otulina).strzemiona } : z);

export const liczbaPretow = (p: PretySlupa): number => (p.uklad === 'okrag' ? p.liczba : p.dol.liczba + p.gora.liczba + p.przod.liczba + p.tyl.liczba);

export function opisPretow(p: PretySlupa): string {
  const wedlug = new Map<number, number>();

  for (const q of p.uklad === 'okrag' ? [p] : [p.dol, p.gora, p.przod, p.tyl]) if (q.liczba > 0) wedlug.set(q.srednica, (wedlug.get(q.srednica) ?? 0) + q.liczba);

  return [...wedlug].toSorted((a, b) => b[0] - a[0]).map(([d, n]) => `${n}⌀${d}`).join(' i ');
}

export interface SlupDokumentu {
  u: Uklad;
  e: ElementSlup;
  przyklad: boolean;
}

const pamiec = new WeakMap<Uklad, Map<string, SlupDokumentu>>();

export function zSlupem(u: Uklad, idPreta: string): SlupDokumentu {
  let wedlug = pamiec.get(u);

  if (!wedlug) pamiec.set(u, (wedlug = new Map<string, SlupDokumentu>()));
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

export const wybrane = (z: ZbrojenieSlupa): ZbrojenieSlupa => ({ ...z, odchylkaOtuliny: z.odchylkaOtuliny ?? 10 });

export const zmienZbrojenie = (u: Uklad, idPreta: string, f: (z: ZbrojenieSlupa) => ZbrojenieSlupa): Uklad => zmienElement(u, idPreta, (e) => {
  const zbrojenie = f(e.zbrojenie);

  return zbrojenie === e.zbrojenie ? e : { ...e, zbrojenie: wybrane(zbrojenie) };
});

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
    elementy: u.elementy!.map((e) => (e.rodzaj === 'slup' ? { ...e, wyboczenie: { pion: { droga: 'tablica' }, bok: { droga: 'tablica' } } } : e)),
  };

  const m = mozliwe(bezSil);
  const zera = { ...(!m.gora && { gora: 0, goraBok: 0 }), ...(!m.dol && { dol: 0, dolBok: 0 }), ...(!m.H && { H: 0, Hbok: 0 }) };

  return [...u.przypadki.keys()].reduce((s, nr) => zmienSily(s, nr, zera), bezSil);
}

export const ustawWysokosc = (u: Uklad, h: number): Uklad => ({ ...u, wezly: u.wezly.map((w) => (w.id === GORA ? { ...w, y: h } : w)) });

export interface SilyZestawu {
  N: number;
  H: number;
  Hbok: number;
  gora: number;
  dol: number;
  goraBok: number;
  dolBok: number;
}

export interface MozliweSily {
  readonly gora: boolean;
  readonly dol: boolean;
  readonly H: boolean;
}

export const mozliwe = (u: Uklad): MozliweSily => {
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

export function slupStartowy(): Uklad {
  const przekroj = { ksztalt: 'prostokat', b: 300, h: 400 } as const;

  const u = slupNaPodporach({
    nazwa: 'Słup', wysokosc: 5, przekroj, dol: 'przegub', gora: 'przegub', zbrojenie: zeStrzemionami(przekroj, boki(3, 3, 20), OTULINA_SLUPA),
    sily: [{ nazwa: 'N max', N: 1400 }, { nazwa: 'M max', N: 900 }, { nazwa: 'M min', N: 550 }],
  });

  return [{ gora: 40, dol: 20 }, { gora: 85, dol: 40 }, { gora: -70, dol: -30 }].reduce((s, m, nr) => zmienSily(s, nr, m), u);
}

export function podstawa(u: Uklad, prety: readonly string[]): string | null {
  const wezly = prety.flatMap((id) => konce(u, pret(u, id)));
  const najnizszy = wezly.reduce((a, b) => (b.y < a.y ? b : a));

  return najnizszy.podpora ? najnizszy.id : null;
}
