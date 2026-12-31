import { PARAMETRY_PL, type ParametryKombinacji, type Uwaga } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import { GAMMA_M0, granicaPlastycznosci, jestPubliczne, krokiPreta, najgrubszaScianka, policzPret, sprawdzeniaPreta, type DokladneKrytyczne, type DrganiaStropu, type GrupaKrokow, type KoniecZBoku, type PodporaPreta, type PretStalowy, type PrzekrojStalowy, type UgieciePreta, type WynikPreta, type ZestawSilPreta } from '@strzemie/stal';
import { ciagiPretow } from './ciagi.ts';
import { ktoTrzyma, oparcieBelki, policzBelkeStropowa, zalozeniaBelki, type BelkaStalowaUkladu } from './belka-stalowa.ts';
import { mnoznikRamy } from './mnoznik-ramy.ts';
import { rodzajMaterialuPreta } from './material-preta.ts';
import { przekrojDoSprawdzenia } from './przekroj-preta-stalowego.ts';
import type { PretModelu } from './model.ts';
import { ramaWKombinacjach, stanKombinacjiRamy, type KombinacjaRamy, type RamaWKombinacjach } from './rama.ts';
import type { ElementBelkaStalowa, Uklad } from './schemat.ts';
import { zestawyPreta, type WybranyZestaw } from './sily-preta-stalowego.ts';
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

function krytyczneRamy(r: RamaWKombinacjach, zestaw: ZestawSilPreta, mnoznik: number | null): Pick<ZestawSilPreta, 'krytyczneRamyKN'> {
  const N = sciskanyKN(zestaw);

  return N <= 0 || mnoznik === null ? {} : { krytyczneRamyKN: { wPionie: mnoznik * N, wBok: r.rama.model.ruchy.every(Boolean) ? mnoznik * N : Infinity } };
}

function dokladneKrytyczne(r: RamaWKombinacjach, wybrane: readonly WybranyZestaw[]): DokladneKrytyczne {
  const { ostrozny, dokladny, stoiPrzy } = mnoznikRamy(r);
  const wybrany = (nr: number): WybranyZestaw => wymagane(wybrane[nr], `zestaw ${nr}`);

  return {
    policz: (nr) => krytyczneRamy(r, wybrany(nr).zestaw, dokladny(wybrany(nr).kombinacja)).krytyczneRamyKN,
    wiekszeOd: (nr, ileRazy) => ostrozny === null || stoiPrzy(wybrany(nr).kombinacja, ostrozny * ileRazy),
  };
}

const LEZACY = 0.2;

function podporyPreta(r: RamaWKombinacjach, prety: readonly PretModelu[], kombinacja: KombinacjaRamy): PodporaPreta[] {
  const { model } = r.rama;
  const [pierwszy, ostatni] = [wymagane(prety[0], 'pierwszy pręt'), wymagane(prety.at(-1), 'ostatni pręt')];
  const L = prety.reduce((suma, p) => suma + p.L, 0);
  const [a, b] = [wymagane(model.wezly[pierwszy.od], `węzeł ${pierwszy.od}`), wymagane(model.wezly[ostatni.do], `węzeł ${ostatni.do}`)];

  if (Math.abs(a.y - b.y) > LEZACY * L) return [];
  const podparte = [{ nr: pierwszy.od, w: a, xM: 0 }, { nr: ostatni.do, w: b, xM: L }].flatMap(({ nr, w: { podpora }, xM }) => (podpora && podpora.wiezy.y !== 'wolny' ? [{ nr, xM, szerokosc: podpora.szerokosc }] : []));

  if (podparte.length === 0) return [];
  const stan = stanKombinacjiRamy(r, kombinacja);

  return podparte.map(({ nr, xM, szerokosc }) => ({ xM, reakcjaKN: reakcjaWezla(stan, nr).sila[1], naKoncu: model.prety.filter((p) => p.od === nr || p.do === nr).length === 1, ...(szerokosc !== undefined && { szerokoscMm: szerokosc }) }));
}

const STROPOWE = ['A', 'B', 'C', 'D', 'E'] as const;

function drganiaPreta(u: Uklad, r: RamaWKombinacjach, prety: readonly string[]): DrganiaStropu | undefined {
  const przypadki = new Map(u.przypadki.map((p) => [p.id, p.dzialanie]));
  const zeStropow = new Set(u.obciazenia.flatMap((o) => (o.rodzaj === 'liniowe' && o.zeStropu && o.prety.some((id) => prety.includes(id)) ? [przypadki.get(o.przypadek)] : [])));
  const uzytkowe = STROPOWE.filter((d) => zeStropow.has(d));
  const [pret] = prety;

  return pret === undefined || uzytkowe.length === 0 ? undefined : { publiczny: uzytkowe.some(jestPubliczne), prawieStaleMm: skrajneUgiecie(r, 'quasiStala', pret).mm };
}

const nieDaSie = (pole: string, tresc: string): Extract<WynikElementu<PretDoPoliczenia>, { ok: false }> => ({ ok: false, uwagi: [{ poziom: 'blad', pole, tresc }] });

interface PretDoPoliczenia {
  r: RamaWKombinacjach;
  prety: readonly PretModelu[];
  przekroj: PrzekrojStalowy;
}

function pretDoPoliczenia(u: Uklad, element: ElementBelkaStalowa): WynikElementu<PretDoPoliczenia> {
  const r = ramaUkladu(u);

  if (!r.ok) return r;
  const { model } = r.rama;
  const prety = element.prety.map((id) => wymagane(model.prety[wymagane(model.numerPreta.get(id), `pręt ${id}`)], `pręt ${id}`));
  const pierwszy = wymagane(prety[0], 'pierwszy pręt');
  const przekroj = przekrojDoSprawdzenia(wymagane(u.przekroje.find((p) => p.id === pierwszy.dane.przekroj), `przekrój pręta ${pierwszy.dane.id}`), pierwszy.cechy);

  if (!przekroj) return nieDaSie('przekroje', BEZ_WYMIAROW);
  const sily = ZuzyteSily.zRamy(r, prety.map((p) => p.nr), LICZY_WSZYSTKIE_SILY);

  return sily instanceof ZuzyteSily ? { ok: true, sily, r, prety, przekroj } : { ok: false, uwagi: uwagiOdmowy('belka', sily) };
}

export function czemuPretuStalowegoNieLiczy(u: Uklad, element: ElementBelkaStalowa): readonly Uwaga[] {
  const w = pretDoPoliczenia(u, element);

  return w.ok ? [] : w.uwagi;
}

export function policzPretStalowy(u: Uklad, element: ElementBelkaStalowa): WynikElementu<PretStalowyUkladu> {
  const doPoliczenia = pretDoPoliczenia(u, element);

  if (!doPoliczenia.ok) return doPoliczenia;
  const { r, prety, przekroj, sily } = doPoliczenia;
  const { model } = r.rama;
  const [pierwszy, ostatni] = [wymagane(prety[0], 'pierwszy pręt'), wymagane(prety.at(-1), 'ostatni pręt')];
  const nry = prety.map((p) => p.nr);
  const L = prety.reduce((suma, p) => suma + p.L, 0);
  const fy = granicaPlastycznosci(element.gatunek, najgrubszaScianka(przekroj)) / GAMMA_M0;
  const wybrane = zestawyPreta(r, nry, { N: (przekroj.A * fy) / 1e3, My: (przekroj.WplY * fy) / 1e6, Mz: (przekroj.WplZ * fy) / 1e6, T: (przekroj.It / Math.max(najgrubszaScianka(przekroj), 1)) * (fy / 1e6) });
  const konce = konceZBoku(r, pierwszy.od, ostatni.do);
  const wspornik = konce.includes('wolny');
  const przegubowy = pierwszy.dane.praca === 'osiowa';
  const { ugiecieGraniczne, ...zalozenia } = zalozeniaBelki(element);

  const zRamy = !przegubowy && model.prety.length > 1;

  const pret: PretStalowy = {
    przekroj, gatunek: element.gatunek, dlugoscM: L, zestawy: wybrane.map(({ zestaw, kombinacja }) => ({ ...zestaw, ...(zRamy && krytyczneRamy(r, zestaw, mnoznikRamy(r).ostrozny)), podpory: podporyPreta(r, prety, kombinacja) })), oparcie: oparcieBelki(element), ktoTrzyma: ktoTrzyma(element.gornyPas, L), obciazenieNa: zalozenia.obciazenieNa, metoda: zalozenia.metoda,
    wyboczenieWPionie: { dlugoscM: wspornik ? 2 * L : L, przechylowe: wspornik || zRamy }, konce,
  };

  const wynik = policzPret(pret, zRamy ? dokladneKrytyczne(r, wybrane) : undefined);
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
