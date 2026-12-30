/**
 * Belki z laboratoriów jako modele silnika. Dane: research/dane/badania.json, opis: research/06-badania-laboratoryjne.md.
 * Poprawki ze źródeł leżą w research/dane/poprawki-badan.json i nakładają się przy wczytaniu, więc każdy liczy z tych samych danych.
 *
 * Obciążenie modelu to dokładnie to, które zniszczyło prawdziwą belkę. Mnożnik niszczący z próby jest więc stosunkiem
 * siły obliczonej do zmierzonej, a 1 oznacza trafienie.
 */
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import {
  betonZeSredniej, nowyProjekt, poleKola, zbudujModel, type GrupaPretow, type Model, type Obciazenie, type Projekt,
} from '@strzemie/silnik';

const liczba = z.number().nullable();

const zBadanie = z.object({
  id: z.string(),
  grupa: z.enum(['zginanie', 'scinanie_bez_strzemion', 'scinanie_ze_strzemionami', 'skrecanie', 'skrecanie_ze_scinaniem_i_zginaniem']),
  zbior: z.string(), seria: z.string(), autor_badania: z.string().nullable(), rok_badania: liczba, nazwa_belki: z.string().nullable(),
  typ_zniszczenia: z.string(),
  schemat: z.object({ L_mm: liczba, a_mm: liczba, obciazenie: z.string() }),
  b: z.number(), h: liczba, d: liczba, sciana_t: liczba, fc_walec: z.number(),
  As: z.number(), fy: z.number(), As2: liczba, d2: liczba, Asw: liczba, s: liczba, fyw: liczba,
  Mu: liczba, Vu: liczba, Tu: liczba, ugiecie_przy_Pu: liczba, Mg_ciezar_wlasny: liczba,
  w_statystyce: z.boolean(), powod_poza_statystyka: z.string().nullable(),
  oryginal: z.object({
    d_kruszywa_mm: z.number().nullish(), fsu_MPa: z.number().nullish(), x1_m: z.number().nullish(), y1_m: z.number().nullish(),
  }),
  /** Źródło nie opisuje strzemion przy podporze, a belka się zgięła, więc porównujemy samo zginanie. Ustawia to poprawka. */
  strefaScinaniaNieznana: z.boolean().optional(),
});
export type Badanie = z.infer<typeof zBadanie>;

const zZbior = z.object({ tytul: z.string(), autorzy: z.string(), rok: z.number(), url: z.string(), licencja: z.string() });
const zPlik = z.object({ belki: z.array(zBadanie), zbiory: z.record(z.string(), zZbior) });

const zrodlo = { powod: z.string(), dowod: z.string(), zrodlo: z.string() };
const zPoprawki = z.object({
  poprawki: z.array(z.object({ rodzaj: z.enum(['strefaScinaniaNieznana', 'doPorownania', 'bezWyniku']), belki: z.array(z.string()), ...zrodlo })),
  poprawkiWartosci: z.array(z.object({
    pewnosc: z.string(), belki: z.record(z.string(), z.record(z.string(), z.object({ bylo: liczba, jest: z.number() }))), ...zrodlo,
  })),
});

const W_SCHEMACIE = new Set(['L_mm', 'a_mm']);
const W_ORYGINALE = new Set(['fsu_MPa', 'x1_m', 'y1_m']);

export function wczytajBadania(): z.infer<typeof zPlik> & { poprawek: number } {
  const dane = (nazwa: string): unknown => JSON.parse(readFileSync(new URL(`../../research/dane/${nazwa}.json`, import.meta.url), 'utf8'));
  const plik = zPlik.parse(dane('badania'));
  const { poprawki, poprawkiWartosci } = zPoprawki.parse(dane('poprawki-badan'));
  const poId = new Map(plik.belki.map((b) => [b.id, b]));
  const belka = (id: string): Badanie => {
    const b = poId.get(id);
    if (!b) throw new Error(`Poprawka dotyczy belki ${id}, której nie ma w danych.`);
    return b;
  };
  for (const p of poprawki) for (const b of p.belki.map(belka)) {
    if (p.rodzaj === 'strefaScinaniaNieznana') b.strefaScinaniaNieznana = true;
    else if (p.rodzaj === 'doPorownania') Object.assign(b, { w_statystyce: true, powod_poza_statystyka: null });
    else Object.assign(b, { w_statystyce: false, powod_poza_statystyka: p.powod });
  }
  for (const p of poprawkiWartosci) for (const [id, pola] of Object.entries(p.belki)) for (const [pole, { bylo, jest }] of Object.entries(pola)) {
    const b = belka(id);
    const miejsce = (W_SCHEMACIE.has(pole) ? b.schemat : W_ORYGINALE.has(pole) ? b.oryginal : b) as Record<string, unknown>;
    // Poprawka pasuje tylko do danych, na których powstała.
    if ((miejsce[pole] ?? null) !== bylo) throw new Error(`Poprawka belki ${id}: ${pole} miało być ${bylo}, a jest ${String(miejsce[pole])}.`);
    miejsce[pole] = jest;
  }
  return { ...plik, poprawek: poprawki.length + poprawkiWartosci.length };
}

/** Gdy źródło nie podaje ziarna, bierzemy 16 mm. Belki BS i VS miały 20 mm: Vecchio i Shim 2004, str. 461. */
export const kruszywo = (b: Badanie): number => b.oryginal.d_kruszywa_mm ?? (/^(BS|VS)-/.test(b.id) ? 20 : 16);

/** Zbiór D3 nie podaje wysokości belek. Wpływa ona tylko na rysę prostopadłą. */
export const wysokosc = (b: Badanie): number => b.h ?? 1.1 * b.d!;

/** Pręty o łącznym polu `As`, nie grubsze niż 32 mm, dopóki się mieszczą. */
function grupa(id: string, polozenie: 'dol' | 'gora', As: number, L: number): GrupaPretow {
  const liczbaPretow = Math.min(20, Math.max(2, Math.ceil(As / poleKola(32))));
  return { id, polozenie, warstwa: 1, liczba: liczbaPretow, srednica: Math.sqrt((4 * As) / liczbaPretow / Math.PI), odX: 0, doX: L };
}

/** Podmienia wytrzymałości na zmierzone, a pręty ustawia na zmierzonej wysokości. */
function zeZmierzonymi(projekt: Projekt, w: Badanie, wysokosciPretow: readonly number[] | null): Model {
  const model = zbudujModel(projekt);
  const fsu = w.oryginal.fsu_MPa;
  return {
    ...model,
    beton: betonZeSredniej(w.fc_walec),
    // Gdzie źródło nie podaje wzmocnienia stali, zostaje takie jak w B500SP. Pręty górne mają granicę plastyczności dolnych.
    stal: { ...model.stal, fyk: w.fy, k: fsu ? Math.max(1.001, fsu / w.fy) : model.stal.k },
    stalStrzemion: { ...model.stalStrzemion, fyk: w.fyw ?? 500 },
    sekcje: wysokosciPretow
      ? model.sekcje.map((s) => ({ ...s, prety: s.prety.map((q) => ({ ...q, y: wysokosciPretow[q.indeksGrupy]! })) }))
      : model.sekcje,
  };
}

/** Belka swobodnie podparta z jedną siłą w środku albo dwiema w odległości `a` od podpór. */
export function belkaZginana(zbadana: Badanie): Model {
  // Strzemiona tak gęste, że belka na pewno nie zniszczy się od ścinania.
  const w: Badanie = zbadana.strefaScinaniaNieznana ? { ...zbadana, Asw: 1000, s: 50, fyw: 500 } : zbadana;
  const h = wysokosc(w);
  const d = w.d!;
  const a = w.schemat.a_mm! / 1000;
  // Bez podanej rozpiętości odcinek stałego momentu ma 2d. Na ścinanie i na nośność na zginanie to nie wpływa.
  const L = (w.schemat.L_mm ?? 2 * w.schemat.a_mm! + 2 * d) / 1000;
  const jednaSila = Math.abs(L - 2 * a) < 0.01 * L;
  const p = nowyProjekt();
  p.belka.dlugosc = L;
  p.belka.podpory = [0, L].map((x, i) => ({ ...p.belka.podpory[i]!, x, szerokosc: 0 }));
  p.przekroj = { ksztalt: 'prostokat', b: w.b, h };
  p.materialy.kruszywo = kruszywo(w);
  // Zmierzona siła nie obejmuje ciężaru własnego. Doliczamy go tam, gdzie źródło podaje wymiary, z których wynika.
  p.ciezarWlasny = w.Mg_ciezar_wlasny !== null;
  const sila = (id: string, x: number, P: number): Obciazenie => ({ id, nazwa: id, dzialanie: 'A', rodzaj: 'sila', x, P, mimosrod: 0 });
  p.obciazenia = jednaSila ? [sila('P', L / 2, 2 * w.Vu!)] : [sila('P1', a, w.Vu!), sila('P2', L - a, w.Vu!)];
  const gorne = w.As2 !== null && w.d2 !== null;
  p.zbrojenie.prety = [grupa('dol', 'dol', w.As, L), ...(gorne ? [grupa('gora', 'gora', w.As2!, L)] : [])];
  p.zbrojenie.strzemiona = w.Asw && w.s
    ? [{ id: 's', odX: 0, doX: L, srednica: Math.sqrt((2 * w.Asw) / Math.PI), ramiona: 2, rozstaw: w.s }] : [];
  return zeZmierzonymi(p, w, [h - d, h - (w.d2 ?? 0)]);
}

/** Pręty w narożach i strzemiona, których oś wyznacza zmierzony rdzeń. `At` to pole stali jednej ścianki na milimetr belki. */
function projektSkrecany(w: Badanie, L: number, otulinaDoOsi: number, At: number, rozstaw: number, dol: number, gora: number): Projekt {
  const p = nowyProjekt();
  const t = w.sciana_t;
  // W skrzynce każda ścianka ma dwa ramiona, więc na jedno przypada połowa pola. Jego położenia w ściance źródło nie podaje.
  const srednica = Math.sqrt((4 * At * rozstaw) / Math.PI / (t === null ? 1 : 2));
  p.belka.dlugosc = L;
  p.belka.podpory = [0, L].map((x, i) => ({ ...p.belka.podpory[i]!, x, szerokosc: 0 }));
  p.przekroj = t === null ? { ksztalt: 'prostokat', b: w.b, h: w.h! }
    : { ksztalt: 'skrzynkowy', b: w.b, h: w.h!, tw: t, tg: t, td: t, wspornik: 0 };
  p.ciezarWlasny = false;
  p.zbrojenie = {
    otulina: Math.max(1, otulinaDoOsi - srednica / 2),
    prety: [grupa('dol', 'dol', dol, L), grupa('gora', 'gora', gora, L)],
    strzemiona: [{ id: 's', odX: 0, doX: L, srednica, ramiona: 2, rozstaw }],
    polki: null,
  };
  return p;
}

/** Czyste skręcanie: moment w środku, oba końce zablokowane, więc w każdej połowie działa zmierzony moment. */
export function belkaSkrecana(w: Badanie): Model {
  const L = 4;
  // Strzemiona są podane na metr belki. Rozstaw 100 mm to tylko sposób zapisu, liczy się Asw/s.
  const p = projektSkrecany(w, L, (w.b - w.oryginal.x1_m! * 1000) / 2, w.Asw! / w.s!, 100, w.As / 2, w.As / 2);
  p.obciazenia = [{ id: 'T', nazwa: 'T', dzialanie: 'A', rodzaj: 'skrecajacy', x: L / 2, T: 2 * w.Tu! }];
  return zeZmierzonymi(p, w, null);
}

/** Przekrój pod zmierzonym układem M, V i T. Źródło podaje siły w miejscu zniszczenia, a nie całą belkę. */
export function przekrojZlozony(w: Badanie): Model {
  const c = w.h! - w.d!;
  return zeZmierzonymi(projektSkrecany(w, 20, Math.max(10, c - 12), w.Asw! / 2 / w.s!, w.s!, w.As, w.As2!), w, [c, w.h! - c]);
}
