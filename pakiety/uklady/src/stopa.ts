/**
 * Stopa w układzie: przekrój słupa z pręta i siły z elementu złożone w dane, które sprawdza silnik. Normę zna `policzStope` w silniku.
 *
 * W osiach układu L leży wzdłuż x, a B wzdłuż z, tak jak w `silyZReakcji`.
 */
import {
  betonKlasy, nowyProjekt, OPCJE_STOPY, PARAMETRY_PL, policzStope, stalGatunku, WSPOLCZYNNIKI_GRUNTU_PL, zStopa, type DaneStopy, type KlasaBetonu, type PrzekrojSlupa, type SlupNaStopie, type Stopa, type Uwaga, type WynikStopy, type ZestawSilStopy,
} from '@strzemie/silnik';
import { element } from './belka.ts';
import { betonMaterialu } from './cechy.ts';
import { parametryWRamie, ramaWKombinacjach, type RamaWKombinacjach } from './rama.ts';
import { zUklad, type ElementStopa, type Pret, type PrzekrojUkladu, type Uklad } from './schemat.ts';
import { przykladoweZbrojenie } from './przyklad-slupa.ts';
import { silyNaStope } from './zestawienia.ts';
import { pominieteWRamie, uwagiOdmowy } from './zuzycie-sil.ts';

export const ID_STOPY = 'stopa';
const [WEZEL, GLOWICA, SLUP] = ['podstawa', 'slup', 'slup'] as const;
/** Kawałek słupa nad stopą. Długość ma tylko dlatego, że pręt musi ją mieć: sił z niego nie bierzemy. */
const KAWALEK = 1;

type SlupStopy = Stopa['slup'];

/** Pręt, który stoi na stopie: ten, który najbardziej idzie w górę. */
function pretSlupa({ prety, wezly }: Uklad, wezel: string): Pret | null {
  const w = new Map(wezly.map((q) => [q.id, q]));
  const pion = (p: Pret) => {
    const [a, b] = p.od === wezel ? [w.get(p.od)!, w.get(p.do)!] : [w.get(p.do)!, w.get(p.od)!];
    return (b.y - a.y) / Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  };
  return prety.filter((p) => p.od === wezel || p.do === wezel).reduce<Pret | null>((naj, p) => (!naj || pion(p) > pion(naj) ? p : naj), null);
}

/** Wysokość przekroju słupa leży wzdłuż x, a obrót o 90° zamienia ją z szerokością. */
const obrocony = (p: Pret): boolean => Math.round((p.obrot ?? 0) / 90) % 2 !== 0;

/** Przekrój słupa w osiach stopy. null = słup nie jest prostokątny ani okrągły, więc silnik go nie zna. */
export function slupStopy(uklad: Uklad, { wezel }: Pick<ElementStopa, 'wezel'>): SlupStopy | null {
  const p = pretSlupa(uklad, wezel);
  const s = uklad.przekroje.find((q) => q.id === p?.przekroj);
  if (!p || !s) return null;
  if (s.rodzaj === 'kolo') return { ksztalt: 'kolo', srednica: s.srednica };
  if (s.rodzaj !== 'ksztalt' || s.ksztalt.ksztalt !== 'prostokat') return null;
  const { b, h } = s.ksztalt;
  return { ksztalt: 'prostokat', ...(obrocony(p) ? { L: b, B: h } : { L: h, B: b }) };
}

const przekrojSlupa = (id: string, slup: SlupStopy, obrot: boolean): PrzekrojUkladu =>
  (slup.ksztalt === 'kolo' ? { id, rodzaj: 'kolo', srednica: slup.srednica }
    : { id, rodzaj: 'ksztalt', ksztalt: { ksztalt: 'prostokat', ...(obrot ? { b: slup.L, h: slup.B } : { b: slup.B, h: slup.L }) } });

type PretySlupa = NonNullable<ElementStopa['pretySlupa']>;

const wOsiach = (slup: SlupStopy, wzdluzL: PretySlupa['wzdluzL']): PrzekrojSlupa =>
  (slup.ksztalt === 'kolo' ? slup : { ksztalt: 'prostokat', ...(wzdluzL === 'h' ? { h: slup.L, b: slup.B } : { h: slup.B, b: slup.L }) });

function pretySlupaNad(uklad: Uklad, { wezel, pretySlupa, sily }: Pick<ElementStopa, 'wezel' | 'pretySlupa' | 'sily'>, przekroj: SlupStopy): PretySlupa | null {
  if (pretySlupa) return pretySlupa;
  const p = pretSlupa(uklad, wezel);

  const e = uklad.elementy?.find((q) => q.rodzaj === 'slup' && p !== null && q.prety.includes(p.id));

  if (!p) return null;

  const wzdluzL = obrocony(p) ? 'b' : 'h';

  if (e?.rodzaj === 'slup') return { zbrojenie: e.zbrojenie, stal: e.stalPodluzna, wzdluzL };

  return sily ? null : { zbrojenie: przykladoweZbrojenie(wOsiach(przekroj, wzdluzL)), stal: nowyProjekt().materialy.stalPodluzna, wzdluzL, przyklad: true };
}

function slupNaStopie(uklad: Uklad, e: ElementStopa, slup: SlupStopy): SlupNaStopie | null {
  const prety = pretySlupaNad(uklad, e, slup);

  const material = uklad.materialy.find((m) => m.id === pretSlupa(uklad, e.wezel)?.material);

  if (!prety || material?.rodzaj !== 'beton') return null;
  const { zbrojenie, stal, wzdluzL, przyklad = false } = prety;

  return { wzdluzL, przyklad, dane: { przekroj: wOsiach(slup, wzdluzL), zbrojenie, beton: betonMaterialu(material).beton, stal: stalGatunku(stal), parametry: parametryWRamie(uklad, e.parametry) } };
}

/** Odwrotność `slupStopy`. */
export function zmienSlupStopy(uklad: Uklad, { wezel }: Pick<ElementStopa, 'wezel'>, slup: SlupStopy): Uklad {
  const p = pretSlupa(uklad, wezel);
  return p ? { ...uklad, przekroje: uklad.przekroje.map((s) => (s.id === p.przekroj ? przekrojSlupa(s.id, slup, obrocony(p)) : s)) } : uklad;
}

/** Stopa, o której siłach już wiadomo, także gdy dał je dopiero rachunek ramy. */
export type StopaZSilami = ElementStopa & { sily: ZestawSilStopy[] };

export type StopaUkladu =
  | { ok: true; element: StopaZSilami; dane: DaneStopy; wynik: WynikStopy }
  /** Stopa, której nie da się policzyć, na przykład mniejsza od słupa. `pole` uwagi zaczyna się od `stopa`. */
  | { ok: false; element: ElementStopa; uwagi: Uwaga[] };

export function policzStopeUkladu(uklad: Uklad, idElementu: string): StopaUkladu {
  const zapisana = element(uklad, idElementu, 'stopa');
  const blad = (pole: string, tresc: string): Uwaga => ({ poziom: 'blad', pole, tresc });
  const r = zapisana.sily ? null : ramaWKombinacjach(uklad, zapisana.parametry);
  if (r && !r.ok) return { ok: false, element: zapisana, uwagi: r.uwagi };
  const pominiete = r ? pominieteWRamie(r) : [];

  if (pominiete.length > 0) return { ok: false, element: zapisana, uwagi: uwagiOdmowy('stopa', { odmowy: [], pominiete }) };

  const e: StopaZSilami = { ...zapisana, sily: zapisana.sily ?? silyZRamy(r!, zapisana) };
  const slup = slupStopy(uklad, e);
  if (!slup) return { ok: false, element: e, uwagi: [blad('stopa.slup', 'Słup nad stopą musi być prostokątny albo okrągły.')] };
  const stopa = zStopa.safeParse({ ...e.stopa, slup });
  if (!stopa.success) return { ok: false, element: e, uwagi: stopa.error.issues.map((i) => blad(['stopa', ...i.path].join('.'), i.message)) };
  const nad = slupNaStopie(uklad, zapisana, slup);

  const dane: DaneStopy = {
    ...(nad && { slupNaStopie: nad }), stopa: stopa.data, grunt: e.grunt, beton: betonKlasy(e.beton), stal: stalGatunku(e.stal), ciezar: e.ciezar, kruszywo: e.kruszywo, parametry: parametryWRamie(uklad, e.parametry),
    wspolczynniki: { ...WSPOLCZYNNIKI_GRUNTU_PL, ...e.wspolczynniki }, opcje: { ...OPCJE_STOPY, ...e.opcje }, zestawy: e.sily,
  } as DaneStopy;
  return { ok: true, element: e, dane, wynik: policzStope(dane) };
}

/** Zestawy z obwiedni ramy dla stopy o tych wymiarach. */
export function silyZRamy(r: RamaWKombinacjach, { wezel, stopa }: Pick<ElementStopa, 'wezel' | 'stopa'>): ZestawSilStopy[] {
  const { L, B } = stopa.stopnie[0]!;
  const ramie = stopa.poziomSil ?? stopa.stopnie.reduce((s, p) => s + p.h, 0);
  return silyNaStope(r, wezel, { L, B, ramie, przesuniecie: stopa.przesuniecie }).map(({ id, nazwa, sytuacja, sily }) => ({ id, nazwa, sytuacja, sily }));
}

type Wymagane = Pick<StopaZSilami, 'stopa' | 'grunt' | 'sily'>;

/** Stopa samodzielna: układ z kawałkiem słupa, który na niej stoi. */
export function nowaStopa({ nazwa = 'Stopa', slup, betonSlupa = 'C25/30', ...e }: Wymagane & Partial<Omit<ElementStopa, 'id' | 'rodzaj' | 'wezel' | 'nazwa'>> & { nazwa?: string; slup: SlupStopy; betonSlupa?: KlasaBetonu }): Uklad {
  const { kruszywo, ciezar } = nowyProjekt().materialy;
  return zUklad.parse({
    rodzaj: 'uklad', wersja: 2, nazwa,
    wezly: [{ id: WEZEL, x: 0, y: 0, z: 0, podpora: { wiezy: { x: 'zablokowany', y: 'zablokowany', z: 'zablokowany', wokolX: 'zablokowany', wokolY: 'zablokowany', wokolZ: 'zablokowany' } } }, { id: GLOWICA, x: 0, y: KAWALEK, z: 0 }],
    materialy: [{ id: 'beton', rodzaj: 'beton', beton: betonSlupa, kruszywo, ciezar }], przekroje: [przekrojSlupa(SLUP, slup, false)],
    prety: [{ id: SLUP, od: WEZEL, do: GLOWICA, przekroj: SLUP, material: 'beton' }],
    przypadki: [{ id: 'G', nazwa: 'Stałe', dzialanie: 'G' }], obciazenia: [],
    elementy: [{ id: ID_STOPY, rodzaj: 'stopa', wezel: WEZEL, beton: 'C25/30', stal: 'B500SP', ciezar, kruszywo, parametry: PARAMETRY_PL, ...e }],
  } satisfies Uklad);
}
