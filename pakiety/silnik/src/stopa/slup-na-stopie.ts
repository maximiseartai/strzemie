import { poleKola } from '../przekroj/prety.ts';
import { srodekNaciskuBetonu, type MaterialyGraniczne } from '../przekroj/ukosnie.ts';
import { stosunek } from '../sgn/wspolne.ts';
import { dlugoscZakotwienia } from '../sgn/zakotwienie.ts';
import type { DaneSlupa, PretySlupa, PrzekrojSlupa } from '../slup/dane.ts';
import { najwiekszaSila, nosnoscPrzySile } from '../slup/nosnosc.ts';
import { geometriaSlupa, materialySlupa, type GeometriaSlupa } from '../slup/przekroj.ts';
import { potracenie90 } from '../wykaz/ksztalt.ts';
import { zakotwienieStartowe, type ZakotwienieStartowe } from '../wykaz/startowe.ts';
import type { Sytuacja } from '../wyniki.ts';

import { KIERUNKI_STOPY, wysokosc, type DaneStopy, type KierunekStopy, type WKierunkach } from './dane.ts';
import { ramieSil, type KombinacjaStopy } from './obciazenia.ts';
import { materialyStopy, naProstoWStopie } from './przekroje.ts';

export interface SlupNaStopie {
  readonly dane: Pick<DaneSlupa, 'przekroj' | 'zbrojenie' | 'beton' | 'stal' | 'parametry'>;
  readonly wzdluzL: 'h' | 'b';
  readonly przyklad?: boolean;
}

export interface SilyWStyku extends WKierunkach<number> {
  readonly N: number;
}

export interface DociskSlupa {
  readonly F: number;
  readonly boki: WKierunkach<number>;
  readonly mimosrod: WKierunkach<number>;
  readonly Ac0: number;
  readonly krawedz: WKierunkach<number>;
  readonly rozdzial: number;
  readonly sigma: number;
  readonly granica: number;
  readonly fcd: number;
  readonly zPretami: boolean;
  readonly wytezenie: number;
}

export interface Rozszczepienie {
  readonly kierunek: KierunekStopy;
  readonly F: number;
  readonly a: number;
  readonly b: number;
  readonly h: number;
  readonly czesciowe: boolean;
  readonly T: number;
  readonly As: number;
  readonly sigma: number;
  readonly fcd: number;
  readonly grunt: number;
  readonly zeStrzemionami: boolean;
  readonly wytezenie: number;
}

export interface StrzemionaStartowe {
  readonly liczba: number;
  readonly srednica: number;
  readonly rozstaw: number;
}

export interface StykSlupa {
  readonly sily: SilyWStyku;
  readonly fcd: number;
  readonly sciskanie: number;
  readonly NRd: number;
  readonly MEd: number;
  readonly MRd: number;
  readonly wytezenie: number;
  readonly samSlup: number;
}

export interface ZakotwieniePretaSlupa {
  readonly srednica: number;
  readonly rozciagany: boolean;
  readonly sigma: number;
  readonly potrzeba: number;
  readonly jest: number;
  readonly wytezenie: number;
}

export interface ZakladPretaSlupa {
  readonly srednica: number;
  readonly sigma: number;
  readonly potrzeba: number;
  readonly jest: number;
  readonly wytezenie: number;
}

export interface PolaczenieSlupa {
  readonly docisk: DociskSlupa | null;
  readonly rozszczepienie: Rozszczepienie | null;
  readonly styk: StykSlupa;
  readonly zakotwienie: ZakotwieniePretaSlupa;
  readonly zaklad: ZakladPretaSlupa;
}

const PRZYJETE = { otulina: 35, strzemie: 8, srednice: [12, 16, 20, 25, 32], najwiecejNaBoku: 6 } as const;

const MINIMUM = { odSily: 0.1, odPola: 0.002 } as const;

const NAJWIEKSZY_ROZDZIAL = 3;

const STARTOWE = { srednice: [8, 10, 12], najmniej: 2, odWierzchu: 50, najgesciej: 50 } as const;

const MM = 1e3;

const wKierunkach = (f: (k: KierunekStopy) => number): WKierunkach<number> => ({ L: f('L'), B: f('B') });

export function silyWStyku(dane: DaneStopy, k: KombinacjaStopy): SilyWStyku {
  const { V, H, M } = k.obliczeniowe.slup;

  const ramie = ramieSil(dane) - wysokosc(dane.stopa);

  return { N: V, ...wKierunkach((q) => M[q] + H[q] * ramie) };
}

const wOsiachSlupa = ({ wzdluzL }: Pick<SlupNaStopie, 'wzdluzL'>, { L, B }: WKierunkach<number>): readonly [M: number, Mbok: number] => (wzdluzL === 'h' ? [-L, -B] : [-B, -L]);

const wOsiachStopy = ({ wzdluzL }: Pick<SlupNaStopie, 'wzdluzL'>, { y, z }: { readonly y: number; readonly z: number }): WKierunkach<number> => (wzdluzL === 'h' ? { L: -y / MM, B: z / MM } : { L: z / MM, B: -y / MM });

interface SlupZGeometria {
  readonly slup: SlupNaStopie;
  readonly geometria: GeometriaSlupa;
}

interface PrzekrojStyku extends SlupZGeometria {
  readonly materialy: MaterialyGraniczne;
}

export interface SlupDoPolaczenia extends SlupZGeometria {
  readonly startowe: readonly ZakotwienieStartowe[];
}

function wytezeniePrzekroju({ slup, geometria, materialy }: PrzekrojStyku, { N, L, B }: SilyWStyku) {
  const NRd = najwiekszaSila(geometria, materialy, N >= 0 ? 'sciskanie' : 'rozciaganie');

  const MEd = Math.hypot(L, B);

  const [M, Mbok] = MEd > 0 ? wOsiachSlupa(slup, { L, B }) : [1, 0];

  const nosnosc = nosnoscPrzySile(geometria, materialy, N, M, Mbok);

  return { NRd, MEd, nosnosc, wytezenie: Math.max(stosunek(Math.abs(N), NRd), MEd > 0 ? stosunek(MEd, nosnosc.MRd) : 0) };
}

const wystarcza = (przekroj: PrzekrojStyku, sily: SilyWStyku): boolean => wytezeniePrzekroju(przekroj, sily).wytezenie <= 1;

const DOKLADNOSC_NAPREZENIA = 0.01;

function najmniejsze(najwyzej: number, dosc: (naprezenie: number) => boolean): number {
  if (!dosc(najwyzej)) return najwyzej;

  let [zaMalo, starcza] = [0, najwyzej];

  while (starcza - zaMalo > DOKLADNOSC_NAPREZENIA) {
    const srodek = (zaMalo + starcza) / 2;

    if (dosc(srodek)) starcza = srodek;
    else zaMalo = srodek;
  }

  return starcza;
}

export function przygotujSlup(dane: DaneStopy, slup: SlupNaStopie): SlupDoPolaczenia {
  const geometria = geometriaSlupa(slup.dane);

  return { slup, geometria, startowe: pretyStartowe(dane, { slup, geometria }) };
}

function pretyStartowe(dane: DaneStopy, { slup: { dane: { beton, stal, parametry } }, geometria }: SlupZGeometria): ZakotwienieStartowe[] {
  const naProsto = naProstoWStopie(dane);

  return [...new Set(geometria.prety.map((p) => p.srednica))].map((srednica) => zakotwienieStartowe({ betonStopy: dane.beton, betonSlupa: beton, stal, parametry, srednica, naProsto }));
}

function naStyku(dane: DaneStopy, { startowe, slup, geometria }: SlupDoPolaczenia, sytuacja: Sytuacja): PrzekrojStyku {
  const materialy = materialySlupa(slup.dane, sytuacja);

  const { boki } = powierzchniaDocisku(dane, W_SRODKU);

  const fcd = Math.min(materialy.fcd, rozdzialDocisku(dane, boki, W_SRODKU) * materialyStopy(dane, sytuacja).fcd);

  const sciskanie = Math.min(materialy.fyd, ...startowe.map((s) => s.sciskanie));

  return { slup, geometria, materialy: { ...materialy, fcd, fydSciskania: sciskanie } };
}

type RodzajPodpartego = 'okragly' | 'prostokatny' | 'sciana';

const uklad = (rodzaj: RodzajPodpartego, ile: number, srednica: number): PretySlupa => {
  const [rzad, bok] = [{ liczba: ile, srednica }, { liczba: rodzaj === 'sciana' ? 0 : ile - 2, srednica }];

  return rodzaj === 'okragly' ? { uklad: 'okrag', liczba: 4 * ile - 4, srednica } : { uklad: 'boki', dol: rzad, gora: rzad, przod: bok, tyl: bok };
};

const ukladyPrzyjete = (rodzaj: RodzajPodpartego): PretySlupa[] =>
  Array.from({ length: PRZYJETE.najwiecejNaBoku - 1 }, (_, i) => (rodzaj === 'sciana' ? i + 4 : i + 2)).flatMap((ile) => PRZYJETE.srednice.map((srednica) => uklad(rodzaj, ile, srednica)));

const poleUkladu = (prety: PretySlupa): number => (prety.uklad === 'okrag' ? prety.liczba * poleKola(prety.srednica) : [prety.dol, prety.gora, prety.przod, prety.tyl].reduce((s, q) => s + q.liczba * poleKola(q.srednica), 0));

export function przyjetySlup(dane: DaneStopy, kombinacje: readonly KombinacjaStopy[]): SlupNaStopie {
  const { stopa: { slup: ksztalt, rodzaj }, beton, stal, parametry } = dane;

  const sciana = rodzaj === 'lawa';

  const przekrojSlupa = (): PrzekrojSlupa => {
    if (ksztalt.ksztalt === 'kolo') return ksztalt;

    return sciana ? { ksztalt: 'prostokat', h: ksztalt.B, b: ksztalt.L } : { ksztalt: 'prostokat', h: ksztalt.L, b: ksztalt.B };
  };

  const zPretami = (prety: PretySlupa): SlupNaStopie => ({
    wzdluzL: sciana ? 'b' : 'h',
    dane: {
      beton, stal, parametry, przekroj: przekrojSlupa(),
      zbrojenie: { otulina: PRZYJETE.otulina, prety, strzemiona: { srednica: PRZYJETE.strzemie, rozstaw: 150, rozstawPrzyKoncach: 100, spinki: true } },
    },
  });

  const wedlugPola = ukladyPrzyjete(sciana ? 'sciana' : ksztalt.ksztalt === 'kolo' ? 'okragly' : 'prostokatny').toSorted((a, b) => poleUkladu(a) - poleUkladu(b));

  const udzwignie = (slup: SlupNaStopie, zeStykiem: boolean): boolean => {
    const gotowy = przygotujSlup(dane, slup);

    const { geometria } = gotowy;

    return kombinacje.every((k) => {
      const [sily, materialy] = [silyWStyku(dane, k), materialySlupa(slup.dane, k.sytuacja)];

      const minimum = Math.max((MINIMUM.odSily * sily.N * MM) / materialy.fyd, MINIMUM.odPola * geometria.A);

      const przekroj: PrzekrojStyku = { slup, geometria, materialy };

      return geometria.As >= minimum && wystarcza(przekroj, sily) && (!zeStykiem || wystarcza(naStyku(dane, gotowy, k.sytuacja), sily));
    });
  };

  const slupy = wedlugPola.map(zPretami);

  return slupy.find((slup) => udzwignie(slup, true)) ?? slupy.find((slup) => udzwignie(slup, false)) ?? slupy.reduce((_, najmocniejszy) => najmocniejszy);
}

const W_SRODKU: WKierunkach<number> = { L: 0, B: 0 };

const poleSoczewki = (R: number, e: number): number => (e >= R ? 0 : 2 * (R ** 2 * Math.acos(e / R) - e * Math.sqrt(R ** 2 - e ** 2)));

interface PowierzchniaDocisku {
  readonly boki: WKierunkach<number>;
  readonly Ac0: number;
}

function powierzchniaDocisku({ stopa: { slup } }: DaneStopy, e: WKierunkach<number>): PowierzchniaDocisku {
  if (slup.ksztalt === 'prostokat') {
    const boki = wKierunkach((k) => Math.max(0, slup[k] / MM - 2 * Math.abs(e[k])));

    return { boki, Ac0: boki.L * boki.B };
  }

  const [R, mimosrod] = [slup.srednica / 2 / MM, Math.hypot(e.L, e.B)];

  const Ac0 = poleSoczewki(R, mimosrod);

  const wezszy = 2 * Math.max(0, R - mimosrod);

  const dluzszy = wezszy > 0 ? Ac0 / wezszy : 0;

  return { boki: Math.abs(e.L) >= Math.abs(e.B) ? { L: wezszy, B: dluzszy } : { L: dluzszy, B: wezszy }, Ac0 };
}

const gornyStopien = ({ stopnie }: DaneStopy['stopa']): DaneStopy['stopa']['stopnie'][number] => stopnie.reduce((_, stopien) => stopien);

function doKrawedzi({ stopa }: DaneStopy, e: WKierunkach<number>): WKierunkach<number> {
  const { stopnie, przesuniecie } = stopa;

  const gorny = gornyStopien(stopa);

  const srodek = stopnie.length > 1 ? { L: 0, B: 0 } : przesuniecie;

  return wKierunkach((k) => gorny[k] / 2 - Math.abs(srodek[k] + e[k]));
}

function rozdzialDocisku(dane: DaneStopy, boki: WKierunkach<number>, e: WKierunkach<number>): number {
  const { h } = gornyStopien(dane.stopa);

  const krawedz = doKrawedzi(dane, e);

  const najwyzej = (k: KierunekStopy): number => Math.min(NAJWIEKSZY_ROZDZIAL, 1 + h / boki[k], (2 * krawedz[k]) / boki[k]);

  if (dane.stopa.rodzaj === 'lawa') {
    return Math.sqrt(Math.max(1, najwyzej('B')));
  }

  return Math.max(1, Math.min(najwyzej('L'), najwyzej('B')));
}

interface Docisniete {
  readonly powierzchnia: PowierzchniaDocisku;
  readonly mimosrod: WKierunkach<number>;
  readonly sigma: number;
  readonly zPretami: boolean;
}

function docisniety(dane: DaneStopy, fcd: number, { powierzchnia: { boki, Ac0 }, mimosrod, sigma, zPretami }: Docisniete): DociskSlupa {
  const rozdzial = rozdzialDocisku(dane, boki, mimosrod);

  const granica = rozdzial * fcd;

  return { F: sigma * Ac0 * MM, boki, mimosrod, Ac0, krawedz: doKrawedzi(dane, mimosrod), rozdzial, sigma, granica, fcd, zPretami, wytezenie: sigma / granica };
}

export function dociskSlupa(dane: DaneStopy, sytuacja: Sytuacja, sily: SilyWStyku, przekroj: PrzekrojStyku): DociskSlupa | null {
  const { fcd } = materialyStopy(dane, sytuacja);

  const { N } = sily;

  const odSily = N > 0 ? wKierunkach((k) => sily[k] / N) : null;

  const podSila = odSily && { mimosrod: odSily, powierzchnia: powierzchniaDocisku(dane, odSily) };

  if (podSila && podSila.powierzchnia.Ac0 > 0) {
    const sigma = N / MM / podSila.powierzchnia.Ac0;

    if (sigma <= przekroj.materialy.fcd) {
      return docisniety(dane, fcd, { ...podSila, sigma, zPretami: false });
    }
  }

  if (N <= 0 && sily.L === 0 && sily.B === 0) {
    return null;
  }

  const sigma = najmniejsze(przekroj.materialy.fcd, (fcdSlupa) => wystarcza({ ...przekroj, materialy: { ...przekroj.materialy, fcd: fcdSlupa } }, sily));

  const materialy: MaterialyGraniczne = { ...przekroj.materialy, fcd: sigma };

  const { nosnosc: { stan } } = wytezeniePrzekroju({ ...przekroj, materialy }, sily);

  const srodek = stan && srodekNaciskuBetonu(przekroj.geometria.ukosny, materialy, stan);

  const odRownowagi = srodek ? wOsiachStopy(przekroj.slup, srodek) : W_SRODKU;

  const zRownowagi = { mimosrod: odRownowagi, powierzchnia: powierzchniaDocisku(dane, odRownowagi) };

  const wieksza = podSila && podSila.powierzchnia.Ac0 > zRownowagi.powierzchnia.Ac0 ? podSila : zRownowagi;

  return docisniety(dane, fcd, { ...wieksza, sigma, zPretami: true });
}

export function silaRozszczepiajaca({ F, a, b, h }: Pick<Rozszczepienie, 'F' | 'a' | 'b' | 'h'>): Pick<Rozszczepienie, 'czesciowe' | 'T'> {
  const czesciowe = b <= h;

  return { czesciowe, T: Math.max(0, czesciowe ? (F * (b - a)) / b / 4 : (F * (1 - (0.7 * a) / h)) / 4) };
}

export const NACISK_GRUNTU_BEZ_STRZEMION_MPA = 5;

export function rozszczepienie(dane: DaneStopy, { sytuacja, obliczeniowe }: KombinacjaStopy, { F, boki, mimosrod, sigma, fcd }: DociskSlupa): Omit<Rozszczepienie, 'wytezenie'> {
  const { fyd } = materialyStopy(dane, sytuacja);

  const grunt = (obliczeniowe.efektywne.odpor?.max ?? 0) / MM;

  const zeStrzemionami = sigma > fcd || grunt > NACISK_GRUNTU_BEZ_STRZEMION_MPA;

  const [h, krawedz] = [wysokosc(dane.stopa), doKrawedzi(dane, mimosrod)];

  const wKierunku = (kierunek: KierunekStopy) => {
    const [a, b] = [boki[kierunek], 2 * krawedz[kierunek]];

    const { czesciowe, T } = silaRozszczepiajaca({ F, a, b, h });

    return { kierunek, F, a, b, h, czesciowe, T, As: zeStrzemionami ? (T * MM) / fyd : 0, sigma, fcd, grunt, zeStrzemionami };
  };

  return (dane.stopa.rodzaj === 'lawa' ? (['B'] as const) : KIERUNKI_STOPY).map(wKierunku).reduce((x, y) => (y.T > x.T ? y : x));
}

const polePary = (srednica: number): number => 2 * poleKola(srednica);

export function dobierzStrzemionaStartowe({ As, naProsto }: { readonly As: number; readonly naProsto: number }): StrzemionaStartowe {
  const miejsce = Math.max(0, naProsto - 2 * STARTOWE.odWierzchu);

  const najwiecej = Math.max(STARTOWE.najmniej, Math.floor(miejsce / STARTOWE.najgesciej) + 1);

  const zLiczba = (srednica: number): StrzemionaStartowe => {
    const liczba = Math.min(najwiecej, Math.max(STARTOWE.najmniej, Math.ceil(As / polePary(srednica) - 1e-9)));

    return { liczba, srednica, rozstaw: miejsce / (liczba - 1) };
  };

  const kandydaci = STARTOWE.srednice.map(zLiczba);

  return kandydaci.find(({ liczba, srednica }) => liczba * polePary(srednica) >= As) ?? kandydaci.reduce((_, najgrubsze) => najgrubsze);
}

export const poleStrzemionStartowych = ({ liczba, srednica }: StrzemionaStartowe): number => liczba * polePary(srednica);

export type PotrzebyPolaczenia = Omit<PolaczenieSlupa, 'rozszczepienie'> & { readonly rozszczepienie: Omit<Rozszczepienie, 'wytezenie'> | null };

export function polaczenieSlupa(dane: DaneStopy, k: KombinacjaStopy, gotowy: SlupDoPolaczenia): PotrzebyPolaczenia {
  const { sytuacja } = k;

  const { slup, geometria, startowe } = gotowy;

  const sily = silyWStyku(dane, k);

  const materialy = materialySlupa(slup.dane, sytuacja);

  const pelny: PrzekrojStyku = { slup, geometria, materialy };

  const wStyku = naStyku(dane, gotowy, sytuacja);

  const { fcd, fydSciskania: sciskanie = materialy.fyd } = wStyku.materialy;

  const docisk = dociskSlupa(dane, sytuacja, sily, { ...pelny, materialy: { ...materialy, fydSciskania: sciskanie } });

  const { NRd, MEd, nosnosc, wytezenie } = wytezeniePrzekroju(wStyku, sily);

  const wSlupie = wytezeniePrzekroju(pelny, sily);

  const zginane = MEd > 0 ? stosunek(MEd, nosnosc.MRd) : stosunek(Math.max(0, -sily.N), NRd);

  const rozciaganie = nosnosc.opis && (MEd > 0 || sily.N < 0) ? Math.max(0, Math.min(materialy.fyd, materialy.Es * nosnosc.opis.epsStali)) * Math.min(1, zginane) : 0;

  const zeSciskaniem = (fydSciskania: number): boolean => wystarcza({ ...wStyku, materialy: { ...wStyku.materialy, fydSciskania } }, sily);

  const potrzebne = zeSciskaniem(0) ? 0 : najmniejsze(sciskanie, zeSciskaniem);

  const wKolejnosci = startowe.flatMap((s) => zakotwieniaPreta(dane, slup, s, { rozciaganie, sciskanie: potrzebne, przeciazenie: Math.max(1, wytezenie) }));

  return {
    docisk, rozszczepienie: docisk && rozszczepienie(dane, k, docisk),
    styk: { sily, fcd, sciskanie, NRd, MEd, MRd: nosnosc.MRd, wytezenie, samSlup: wSlupie.wytezenie },
    zakotwienie: wKolejnosci.reduce((x, y) => (y.wytezenie > x.wytezenie ? y : x)),
    zaklad: startowe.map((s) => zakladPreta(slup, s, materialy.fyd * Math.min(1, wSlupie.wytezenie))).reduce((x, y) => (y.wytezenie > x.wytezenie ? y : x)),
  };
}

interface NaprezeniaPretow {
  readonly rozciaganie: number;
  readonly sciskanie: number;
  readonly przeciazenie: number;
}

function zakotwieniaPreta({ beton }: DaneStopy, { dane: { stal, parametry } }: SlupNaStopie, { srednica, naProsto, ramie }: ZakotwienieStartowe, s: NaprezeniaPretow): ZakotwieniePretaSlupa[] {
  const dlugosc = (sigmaSd: number) => dlugoscZakotwienia({ beton, stal, projekt: { parametry } }, srednica, { przyczepnosc: 'dobra', sigmaSd });

  const zagiety = naProsto + ramie - potracenie90(srednica);

  const [ciagniety, sciskany] = [dlugosc(s.rozciaganie).lbd, s.przeciazenie * Math.max(dlugosc(s.sciskanie).lbrqd, 10 * srednica, 100)];

  const rozciagany: ZakotwieniePretaSlupa = { srednica, rozciagany: true, sigma: s.rozciaganie, potrzeba: ciagniety, jest: zagiety, wytezenie: ciagniety / zagiety };

  return s.sciskanie > 0 ? [rozciagany, { srednica, rozciagany: false, sigma: s.sciskanie, potrzeba: sciskany, jest: naProsto, wytezenie: stosunek(sciskany, naProsto) }] : [rozciagany];
}

function zakladPreta({ dane: { beton, stal, parametry } }: SlupNaStopie, { srednica, zaklad }: ZakotwienieStartowe, sigma: number): ZakladPretaSlupa {
  const { l0 } = dlugoscZakotwienia({ beton, stal, projekt: { parametry } }, srednica, { przyczepnosc: 'dobra', sigmaSd: sigma });

  return { srednica, sigma, potrzeba: l0, jest: zaklad, wytezenie: l0 / zaklad };
}
