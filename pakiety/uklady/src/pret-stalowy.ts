import { PARAMETRY_PL, type ParametryKombinacji, type Uwaga } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import { GAMMA_M0, granicaPlastycznosci, jestPubliczne, krokiPreta, najgrubszaScianka, policzPret, sprawdzeniaPreta, type DrganiaStropu, type GrupaKrokow, type KoniecZBoku, type PodporaPreta, type PretStalowy, type UgieciePreta, type WynikPreta, type ZestawSilPreta } from '@strzemie/stal';
import { ciagiPretow } from './ciagi.ts';
import { ktoTrzyma, oparcieBelki, policzBelkeStropowa, zalozeniaBelki, type BelkaStalowaUkladu } from './belka-stalowa.ts';
import { rodzajMaterialuPreta } from './material-preta.ts';
import { przekrojDoSprawdzenia } from './przekroj-preta-stalowego.ts';
import type { PretModelu } from './model.ts';
import { ramaWKombinacjach, stanKombinacjiRamy, type KombinacjaRamy, type RamaWKombinacjach } from './rama.ts';
import type { ElementBelkaStalowa, Uklad } from './schemat.ts';
import { zestawyPreta } from './sily-preta-stalowego.ts';
import { wyboczenie } from './statyka/wyboczenie.ts';
import { skrajneUgiecie } from './ugiecia.ts';
import { reakcjaWezla } from './wyniki.ts';
import { LICZY_WSZYSTKIE_SILY, uwagiOdmowy, ZuzyteSily, type WynikElementu } from './zuzycie-sil.ts';

export interface PretStalowyUkladu {
  rodzaj: 'dowolna';
  element: ElementBelkaStalowa;
  pret: PretStalowy;
  wynik: WynikPreta;
  ugiecie: UgieciePreta;
  kombinacje: readonly KombinacjaRamy[];
  parametry: ParametryKombinacji;
  pominiete: readonly Uwaga[];
  sprawdzenia: ReturnType<typeof sprawdzeniaPreta>;
  kroki: GrupaKrokow[];
}

export type WynikBelkiStalowej = WynikElementu<BelkaStalowaUkladu | PretStalowyUkladu>;

const NAJDALSZA_UTRATA_STATECZNOSCI = 1e4;

const DOMYSLNY_GATUNEK = 'S235';

const BEZ_WYMIAROW = 'Przekrój ma pole i momenty bezwładności, ale nie ma wysokości. Wpisz h, a program policzy, czy pręt wytrzyma.';

const ramy = new WeakMap<Uklad, ReturnType<typeof ramaWKombinacjach>>();

function ramaUkladu(u: Uklad): ReturnType<typeof ramaWKombinacjach> {
  const r = ramy.get(u) ?? ramaWKombinacjach(u, PARAMETRY_PL);
  ramy.set(u, r);

  return r;
}

export const elementStalowyCiagu = (prety: readonly string[]): ElementBelkaStalowa => ({ id: `stal ${prety[0] ?? ''}`, rodzaj: 'belkaStalowa', prety: [...prety], gatunek: DOMYSLNY_GATUNEK, gornyPas: { trzyma: 'nikt' } });

export function elementyStalowe(u: Uklad): ElementBelkaStalowa[] {
  const wlasne = (u.elementy ?? []).filter((e) => e.rodzaj === 'belkaStalowa');
  const zajete = new Set(wlasne.flatMap((e) => e.prety));
  const samaSztywnosc = new Set(u.przekroje.flatMap((p) => (p.rodzaj === 'sztywnosc' ? [p.id] : [])));
  const stalowe = new Set(u.prety.flatMap((p) => (rodzajMaterialuPreta(u, p) === 'stal' && !samaSztywnosc.has(p.przekroj) && !zajete.has(p.id) ? [p.id] : [])));
  const ciagi = [...new Set(ciagiPretow(u).values())].filter((ciag) => ciag.every((id) => stalowe.has(id)));

  return [...wlasne, ...ciagi.map(elementStalowyCiagu)];
}

const wolnyKoniec = ({ rama: { model } }: RamaWKombinacjach, wezel: number): boolean =>
  !model.uklad.wezly[wezel]?.podpora && model.laczniki.every((l) => l.a !== wezel && l.b !== wezel) && model.prety.filter((p) => p.od === wezel || p.do === wezel).length === 1;

function konceZBoku(r: RamaWKombinacjach, od: number, dokad: number): readonly [KoniecZBoku, KoniecZBoku] {
  const [a, b] = [wolnyKoniec(r, od), wolnyKoniec(r, dokad)];

  if (a) return ['wolny', 'utwierdzony'];

  return b ? ['utwierdzony', 'wolny'] : ['widelki', 'widelki'];
}

const sciskanyKN = ({ przedzialy }: ZestawSilPreta): number => Math.max(0, ...przedzialy.flatMap(({ sily: { N }, dlugoscM }) => [0, 0.5, 1].map((t) => -N.reduceRight((suma, a) => suma * t * dlugoscM + a, 0))));

const mnoznikiKrytyczne = new WeakMap<RamaWKombinacjach['rama'], Map<string, number | null>>();

function mnoznikKrytyczny({ rama }: RamaWKombinacjach, mnozniki: readonly number[]): number | null {
  const policzone = mnoznikiKrytyczne.get(rama) ?? new Map<string, number | null>();
  mnoznikiKrytyczne.set(rama, policzone);
  const klucz = mnozniki.join();
  const jest = policzone.get(klucz);

  if (jest !== undefined) return jest;
  const { mnoznik } = wyboczenie(rama, mnozniki, { elementy: [], postac: false });
  policzone.set(klucz, mnoznik);

  return mnoznik;
}

const LEZACY = 0.2;

function podporyPreta(r: RamaWKombinacjach, prety: readonly PretModelu[], kombinacja: KombinacjaRamy): PodporaPreta[] {
  const { model } = r.rama;
  const [pierwszy, ostatni] = [wymagane(prety[0], 'pierwszy pręt'), wymagane(prety.at(-1), 'ostatni pręt')];
  const L = prety.reduce((suma, p) => suma + p.L, 0);
  const [a, b] = [pierwszy.od, ostatni.do].map((nr) => wymagane(model.wezly[nr], `węzeł ${nr}`));

  if (!a || !b || Math.abs(a.y - b.y) > LEZACY * L) return [];
  const stan = stanKombinacjiRamy(r, kombinacja);

  return [{ nr: pierwszy.od, w: a, xM: 0 }, { nr: ostatni.do, w: b, xM: L }].flatMap(({ nr, w, xM }) => {
    if (!w.podpora || w.podpora.wiezy.y === 'wolny') return [];
    const { szerokosc } = w.podpora;

    return [{ xM, reakcjaKN: reakcjaWezla(stan, nr).sila[1], naKoncu: model.prety.filter((p) => p.od === nr || p.do === nr).length === 1, ...(szerokosc !== undefined && { szerokoscMm: szerokosc }) }];
  });
}

const STROPOWE = ['A', 'B', 'C', 'D', 'E'] as const;

function drganiaPreta(u: Uklad, r: RamaWKombinacjach, prety: readonly string[]): DrganiaStropu | undefined {
  const przypadki = new Map(u.przypadki.map((p) => [p.id, p.dzialanie]));
  const zeStropow = new Set(u.obciazenia.flatMap((o) => (o.rodzaj === 'liniowe' && o.zeStropu && o.prety.some((id) => prety.includes(id)) ? [przypadki.get(o.przypadek)] : [])));
  const uzytkowe = STROPOWE.filter((d) => zeStropow.has(d));
  const [pret] = prety;

  return pret === undefined || uzytkowe.length === 0 ? undefined : { publiczny: uzytkowe.some(jestPubliczne), prawieStaleMm: skrajneUgiecie(r, 'quasiStala', pret).mm };
}

function zSilaKrytycznaRamy(r: RamaWKombinacjach, zestaw: ZestawSilPreta, { mnozniki }: KombinacjaRamy): ZestawSilPreta {
  const N = sciskanyKN(zestaw);

  if (N <= 0 || r.rama.model.prety.length === 1) return zestaw;
  const mnoznik = mnoznikKrytyczny(r, mnozniki);

  if (mnoznik === null || mnoznik > NAJDALSZA_UTRATA_STATECZNOSCI) return zestaw;
  const wPrzestrzeni = r.rama.model.ruchy.every(Boolean);

  return { ...zestaw, krytyczneRamyKN: { wPionie: mnoznik * N, wBok: wPrzestrzeni ? mnoznik * N : Infinity } };
}

const nieDaSie = (pole: string, tresc: string): Extract<WynikElementu<PretStalowyUkladu>, { ok: false }> => ({ ok: false, uwagi: [{ poziom: 'blad', pole, tresc }] });

export function policzPretStalowy(u: Uklad, element: ElementBelkaStalowa): WynikElementu<PretStalowyUkladu> {
  const r = ramaUkladu(u);

  if (!r.ok) return r;
  const { model } = r.rama;
  const prety = element.prety.map((id) => wymagane(model.prety[wymagane(model.numerPreta.get(id), `pręt ${id}`)], `pręt ${id}`));
  const [pierwszy, ostatni] = [wymagane(prety[0], 'pierwszy pręt'), wymagane(prety.at(-1), 'ostatni pręt')];
  const przekroj = przekrojDoSprawdzenia(wymagane(u.przekroje.find((p) => p.id === pierwszy.dane.przekroj), `przekrój pręta ${pierwszy.dane.id}`), pierwszy.cechy);

  if (!przekroj) return nieDaSie('przekroje', BEZ_WYMIAROW);
  const nry = prety.map((p) => p.nr);
  const sily = ZuzyteSily.zRamy(r, nry, LICZY_WSZYSTKIE_SILY);

  if (!(sily instanceof ZuzyteSily)) return { ok: false, uwagi: uwagiOdmowy('belka', sily) };
  const L = prety.reduce((suma, p) => suma + p.L, 0);
  const fy = granicaPlastycznosci(element.gatunek, najgrubszaScianka(przekroj)) / GAMMA_M0;
  const wybrane = zestawyPreta(r, nry, { N: (przekroj.A * fy) / 1e3, My: (przekroj.WplY * fy) / 1e6, Mz: (przekroj.WplZ * fy) / 1e6, T: (przekroj.It / Math.max(najgrubszaScianka(przekroj), 1)) * (fy / 1e6) });
  const konce = konceZBoku(r, pierwszy.od, ostatni.do);
  const wspornik = konce.includes('wolny');
  const przegubowy = pierwszy.dane.praca === 'osiowa';
  const { ugiecieGraniczne, ...zalozenia } = zalozeniaBelki(element);

  const pret: PretStalowy = {
    przekroj, gatunek: element.gatunek, dlugoscM: L, zestawy: wybrane.map(({ zestaw, kombinacja }) => ({ ...(przegubowy ? zestaw : zSilaKrytycznaRamy(r, zestaw, kombinacja)), podpory: podporyPreta(r, prety, kombinacja) })), oparcie: oparcieBelki(element), ktoTrzyma: ktoTrzyma(element.gornyPas, L), obciazenieNa: zalozenia.obciazenieNa, metoda: zalozenia.metoda,
    wyboczenieWPionie: { dlugoscM: wspornik ? 2 * L : L, przechylowe: wspornik || (!przegubowy && model.prety.length > 1) }, konce,
  };

  const wynik = policzPret(pret);
  const { mm, xM: naPrecie, pret: ugiety } = skrajneUgiecie(r, 'charakterystyczna', pierwszy.dane.id);
  const przed = prety.slice(0, Math.max(0, prety.findIndex((p) => p.dane.id === ugiety))).reduce((suma, p) => suma + p.L, 0);
  const ugiecie = { drgania: drganiaPreta(u, r, element.prety), mm, xM: przed + naPrecie, mianownik: ugiecieGraniczne, graniczneMm: ((wspornik ? 2 : 1) * L * 1000) / ugiecieGraniczne };
  const sprawdzenia = sprawdzeniaPreta(pret, wynik, ugiecie);

  return { ok: true, rodzaj: 'dowolna', sily, element, pret, wynik, ugiecie, kombinacje: wybrane.map((w) => w.kombinacja), parametry: r.parametry, pominiete: sily.pominiete, sprawdzenia, kroki: krokiPreta(pret, wynik, ugiecie, sprawdzenia) };
}

export type OpisPretaStalowego = Pick<PretStalowy, 'przekroj' | 'gatunek' | 'dlugoscM' | 'ktoTrzyma' | 'obciazenieNa'>;

export function opisPretaStalowego(b: BelkaStalowaUkladu | PretStalowyUkladu): OpisPretaStalowego {
  if (b.rodzaj === 'dowolna') return b.pret;
  const { rozpietoscM, ...reszta } = b.belka;

  return { ...reszta, dlugoscM: rozpietoscM };
}

export function policzBelkeStalowa(u: Uklad, idElementu: string): WynikBelkiStalowej {
  const element = elementyStalowe(u).find((e) => e.id === idElementu);

  if (!element) throw new Error(`Element ${idElementu} nie jest prętem stalowym.`);
  const stropowa = u.elementy?.includes(element) ? policzBelkeStropowa(u, idElementu) : null;

  return stropowa?.ok ? stropowa : policzPretStalowy(u, element);
}
