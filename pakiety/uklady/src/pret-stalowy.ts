import { PARAMETRY_PL, type ParametryKombinacji } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import { GAMMA_M0, granicaPlastycznosci, krokiPreta, policzPret, przekrojDwuteowy, sprawdzeniaPreta, type GrupaKrokow, type KoniecZBoku, type PretStalowy, type UgieciePreta, type WynikPreta, type ZestawSilPreta } from '@strzemie/stal';
import { ktoTrzyma, policzBelkeStropowa, zalozeniaBelki, type BelkaStalowaUkladu } from './belka-stalowa.ts';
import { ramaWKombinacjach, type KombinacjaRamy, type RamaWKombinacjach } from './rama.ts';
import type { ElementBelkaStalowa, Uklad } from './schemat.ts';
import { zestawyPreta } from './sily-preta-stalowego.ts';
import { wyboczenie } from './statyka/wyboczenie.ts';
import { skrajneUgiecie } from './ugiecia.ts';
import { LICZY_WSZYSTKIE_SILY, uwagiOdmowy, ZuzyteSily, type WynikElementu } from './zuzycie-sil.ts';

export interface PretStalowyUkladu {
  rodzaj: 'dowolna';
  element: ElementBelkaStalowa;
  pret: PretStalowy;
  wynik: WynikPreta;
  ugiecie: UgieciePreta;
  kombinacje: readonly KombinacjaRamy[];
  parametry: ParametryKombinacji;
  sprawdzenia: ReturnType<typeof sprawdzeniaPreta>;
  kroki: GrupaKrokow[];
}

export type WynikBelkiStalowej = WynikElementu<BelkaStalowaUkladu | PretStalowyUkladu>;

const NAJDALSZA_UTRATA_STATECZNOSCI = 1e4;

function konceZBoku({ rama: { model } }: RamaWKombinacjach, od: number, dokad: number): readonly [KoniecZBoku, KoniecZBoku] {
  const wolny = (wezel: number): boolean => !model.uklad.wezly[wezel]?.podpora && model.prety.filter((p) => p.od === wezel || p.do === wezel).length === 1;
  const [a, b] = [wolny(od), wolny(dokad)];

  if (a) return ['wolny', 'utwierdzony'];

  return b ? ['utwierdzony', 'wolny'] : ['widelki', 'widelki'];
}

const sciskanyKN = ({ przedzialy }: ZestawSilPreta): number => Math.max(0, ...przedzialy.flatMap(({ sily: { N }, dlugoscM }) => [0, 0.5, 1].map((t) => -N.reduceRight((suma, a) => suma * t * dlugoscM + a, 0))));

function zSilaKrytycznaRamy(r: RamaWKombinacjach, zestaw: ZestawSilPreta, { strona, mnozniki }: KombinacjaRamy): ZestawSilPreta {
  const N = sciskanyKN(zestaw);

  if (N <= 0 || r.rama.model.prety.length === 1 || strona !== 'prosta') return zestaw;
  const { mnoznik } = wyboczenie(r.rama, mnozniki, { elementy: [], postac: false });

  return mnoznik === null || mnoznik > NAJDALSZA_UTRATA_STATECZNOSCI ? zestaw : { ...zestaw, silaKrytycznaRamyKN: mnoznik * N };
}

export function policzPretStalowy(u: Uklad, idElementu: string): WynikElementu<PretStalowyUkladu> {
  const element = u.elementy?.find((e) => e.id === idElementu);

  if (element?.rodzaj !== 'belkaStalowa') throw new Error(`Element ${idElementu} nie jest belką stalową.`);
  const r = ramaWKombinacjach(u, PARAMETRY_PL);

  if (!r.ok) return r;
  const { model } = r.rama;
  const prety = element.prety.map((id) => wymagane(model.prety[wymagane(model.numerPreta.get(id), `pręt ${id}`)], `pręt ${id}`));
  const [pierwszy, ostatni] = [wymagane(prety[0], 'pierwszy pręt'), wymagane(prety.at(-1), 'ostatni pręt')];
  const nazwa = u.przekroje.flatMap((p) => (p.id === pierwszy.dane.przekroj && p.rodzaj === 'wlasny' ? [p.nazwa ?? ''] : []))[0] ?? '';
  const przekroj = przekrojDwuteowy(nazwa);

  if (!przekroj) return { ok: false, uwagi: [{ poziom: 'blad', pole: 'elementy', tresc: 'Belka stalowa ma mieć profil IPE, HEA albo HEB z tablic. Wybierz go z listy.' }] };
  const nry = prety.map((p) => p.nr);
  const sily = ZuzyteSily.zRamy(r, nry, LICZY_WSZYSTKIE_SILY);

  if (!(sily instanceof ZuzyteSily)) return { ok: false, uwagi: uwagiOdmowy('belka', sily) };
  const L = prety.reduce((suma, p) => suma + p.L, 0);
  const fy = granicaPlastycznosci(element.gatunek, Math.max(przekroj.tf, przekroj.tw)) / GAMMA_M0;
  const wybrane = zestawyPreta(r, nry, { N: (przekroj.A * fy) / 1e3, My: (przekroj.WplY * fy) / 1e6, Mz: (przekroj.WplZ * fy) / 1e6, T: (przekroj.It / przekroj.tf) * (fy / 1e6) });
  const konce = konceZBoku(r, pierwszy.od, ostatni.do);
  const wspornik = konce.includes('wolny');
  const { ugiecieGraniczne, ...zalozenia } = zalozeniaBelki(element);

  const pret: PretStalowy = {
    przekroj, gatunek: element.gatunek, dlugoscM: L, zestawy: wybrane.map(({ zestaw, kombinacja }) => zSilaKrytycznaRamy(r, zestaw, kombinacja)), ktoTrzyma: ktoTrzyma(element.gornyPas, L), obciazenieNa: zalozenia.obciazenieNa, metoda: zalozenia.metoda,
    wyboczenieWPionie: { dlugoscM: wspornik ? 2 * L : L, przechylowe: wspornik }, konce,
  };

  const wynik = policzPret(pret);
  const { mm, xM: naPrecie, pret: ugiety } = skrajneUgiecie(r, 'charakterystyczna', pierwszy.dane.id);
  const przed = prety.slice(0, Math.max(0, prety.findIndex((p) => p.dane.id === ugiety))).reduce((suma, p) => suma + p.L, 0);
  const ugiecie = { mm, xM: przed + naPrecie, mianownik: ugiecieGraniczne, graniczneMm: ((wspornik ? 2 : 1) * L * 1000) / ugiecieGraniczne };

  const sprawdzenia = sprawdzeniaPreta(pret, wynik, ugiecie);

  return { ok: true, rodzaj: 'dowolna', sily, element, pret, wynik, ugiecie, kombinacje: wybrane.map((w) => w.kombinacja), parametry: r.parametry, sprawdzenia, kroki: krokiPreta(pret, wynik, ugiecie, sprawdzenia) };
}

export type OpisPretaStalowego = Pick<PretStalowy, 'przekroj' | 'gatunek' | 'dlugoscM' | 'ktoTrzyma' | 'obciazenieNa'>;

export function opisPretaStalowego(b: BelkaStalowaUkladu | PretStalowyUkladu): OpisPretaStalowego {
  if (b.rodzaj === 'dowolna') return b.pret;
  const { rozpietoscM, ...reszta } = b.belka;

  return { ...reszta, dlugoscM: rozpietoscM };
}

export function policzBelkeStalowa(u: Uklad, idElementu: string): WynikBelkiStalowej {
  const stropowa = policzBelkeStropowa(u, idElementu);

  return stropowa.ok ? stropowa : policzPretStalowy(u, idElementu);
}
