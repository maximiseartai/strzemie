import { stosunek, wymagane } from '@strzemie/silnik/wspolne';
import { trzymanieZBoku, type KtoTrzymaPas } from './belka.ts';
import { dociskiZestawu, OPARCIE_BEZ_DANYCH, type DociskPreta, type Oparcie } from './docisk.ts';
import { mnoznikKrytyczny, type BelkaNaZwichrzenie, type KoniecZBoku } from './energia.ts';
import { E_MPA, G_MPA, GAMMA_M1, granicaPlastycznosci, type GatunekStali } from './gatunki.ts';
import { metodaDruga, metodaPierwsza, type Interakcja, type MetodaPierwsza, type WspolczynnikiMomentu } from './interakcja.ts';
import { klasaPrzySile, type Klasa, type KlasaZSila } from './klasa.ts';
import { poleWspolpracujace, type PoleWspolpracujace } from './pole-wspolpracujace.ts';
import { poleNaSile, wytezeniePrzekroju, type SilyWPrzekroju, type WytezeniePrzekroju } from './przekroj-w-silach.ts';
import type { PrzekrojStalowy } from './przekroj-stalowy.ts';
import { KN, obciazenieW, przedzialW, silaW, silySkupione, MM, type KrytyczneRamy, type ZestawSilPreta } from './sily-preta.ts';
import { rozdzielSkrecanie, type KoniecPrzySpaczeniu } from './skrecanie.ts';
import { zeSmuklymSrodnikiem, wyboczenieSrodnika, type WyboczenieSrodnika } from './srodnik.ts';
import { momentKrytycznyStaly, polaczNiezalezne, promienBiegunowy2, silaEulera, silaSkretna, wyboczenie, type Wyboczenie } from './wyboczenie.ts';
import { jestZamkniety, krzyweWyboczenia, wskaznikW } from './zasady-przekroju.ts';
import { krzywaDowolnego, rownowaznyMoment, wspolczynnikZwichrzenia, type MetodaZwichrzenia, type WspolczynnikZwichrzenia } from './zwichrzenie.ts';

export interface PretStalowy {
  przekroj: PrzekrojStalowy;
  gatunek: GatunekStali;
  dlugoscM: number;
  zestawy: readonly ZestawSilPreta[];
  ktoTrzyma: KtoTrzymaPas;
  obciazenieNa: 'gornyPas' | 'os';
  metoda: MetodaZwichrzenia;
  wyboczenieWPionie: { dlugoscM: number; przechylowe: boolean };
  konce: readonly [KoniecZBoku, KoniecZBoku];
  oparcie?: Oparcie;
}

export interface PrzekrojPreta {
  zestaw: number;
  xM: number;
  sily: SilyWPrzekroju;
  wynik: WytezeniePrzekroju;
}

export interface ZwichrzeniePreta extends WspolczynnikZwichrzenia {
  McrNmm: number;
}

export interface StatecznoscPreta {
  zestaw: number;
  klasa: KlasaZSila;
  pole: PoleWspolpracujace | null;
  sily: { N: number; My: number; Mz: number; bimoment: number };
  nosnosci: { NRd: number; MyRd: number; MzRd: number; bimoment: number };
  wPionie: Wyboczenie;
  zBoku: Wyboczenie;
  zwichrzenie: ZwichrzeniePreta | null;
  momenty: WspolczynnikiMomentu;
  spaczenie: { kw: number; kzw: number; kalfa: number; wytezenie: number };
  metodaDruga: Interakcja;
  metodaPierwsza: MetodaPierwsza | null;
  samaSila: { NRk: number; pole: PoleWspolpracujace | null; y: Wyboczenie; z: Wyboczenie };
  wyboczenie: number;
  zwichrzenieWytezenie: number;
  wytezenie: number;
}

export type RodzajPrzekroju = 'sila' | 'zginanieY' | 'zginanieZ' | 'scinanieZ' | 'scinanieY' | 'skrecanie' | 'lacznie' | 'srodnik';

export interface WynikPreta {
  fy: number;
  przekroje: Readonly<Record<RodzajPrzekroju, PrzekrojPreta & { wytezenie: number }>>;
  srodnik: WyboczenieSrodnika | null;
  statecznosc: StatecznoscPreta;
  docisk: DociskPreta | null;
}

const STACJI_W_PRZEDZIALE = 12;

const PUNKTOW_WYKRESU = 400;

const PRAWIE_NAJWIEKSZY = 0.99;

const PROSTA = 1e-6;

const BEZ_UTRATY_STATECZNOSCI = 1e4;

const NAJBLIZEJ_MOMENTU_KRYTYCZNEGO = 0.99;

export const CM_PRZY_PRZECHYLE = 0.9;

const przySpaczeniu = (koniec: KoniecZBoku): KoniecPrzySpaczeniu => (koniec === 'utwierdzony' ? 'zablokowany' : 'swobodny');

function przekrojeZestawu({ przekroj, konce }: PretStalowy, fy: number, zestaw: ZestawSilPreta, nr: number): PrzekrojPreta[] {
  const skrecany = zestaw.przedzialy.some((p) => p.sily.T.some((v) => v !== 0));
  const odcinki = zestaw.przedzialy.map((p) => ({ od: p.odM * MM, do: (p.odM + p.dlugoscM) * MM, T: (x: number) => silaW(p, 'T', x) }));
  const skrecanie = skrecany ? rozdzielSkrecanie(przekroj, { odcinki, konce: [przySpaczeniu(konce[0]), przySpaczeniu(konce[1])] }) : [];

  return zestaw.przedzialy.flatMap((p, i) => Array.from({ length: STACJI_W_PRZEDZIALE + 1 }, (_, k) => {
    const x = (p.odM + (p.dlugoscM * k) / STACJI_W_PRZEDZIALE) * MM;
    const wPrzedziale = skrecanie.slice((i * skrecanie.length) / zestaw.przedzialy.length, ((i + 1) * skrecanie.length) / zestaw.przedzialy.length);
    const t = wPrzedziale.length > 0 ? wPrzedziale.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)) : { swobodne: 0, spaczeniowe: 0, bimoment: 0, obrot: 0 };
    const My = silaW(p, 'My', x);
    const sily = { N: silaW(p, 'N', x), Vz: silaW(p, 'Vz', x), Vy: silaW(p, 'Vy', x), My, Mz: Math.abs(silaW(p, 'Mz', x)) + Math.abs(t.obrot * My), swobodne: t.swobodne, spaczeniowe: t.spaczeniowe, bimoment: t.bimoment };

    return { zestaw: nr, xM: x / MM, sily, wynik: wytezeniePrzekroju(przekroj, fy, sily) };
  }));
}

const najwiekszy = <T>(lista: readonly T[], f: (v: T) => number): T => lista.reduce((a, b) => (f(b) > f(a) ? b : a));

const segmenty = ({ ktoTrzyma, dlugoscM }: PretStalowy): readonly (readonly [number, number])[] => {
  const punkty = [0, ...(ktoTrzyma.rodzaj === 'belki' ? ktoTrzyma.gdzieM.filter((x) => x > 0 && x < dlugoscM).toSorted((a, b) => a - b) : []), dlugoscM];

  return punkty.slice(1).map((b, i) => [(punkty[i] ?? 0) * MM, b * MM] as const);
};

function momentRownowazny(moment: (x: number) => number, [a, b]: readonly [number, number]): number {
  const wartosci = Array.from({ length: PUNKTOW_WYKRESU + 1 }, (_, i) => moment(a + ((b - a) * i) / PUNKTOW_WYKRESU));

  if (wartosci.every((v) => v === 0)) return 1;
  const naKoncach = [moment(a), moment(b)] as const;
  const szczyty = wartosci.slice(1, -1).filter((v, i) => (v - (wartosci[i] ?? v)) * ((wartosci[i + 2] ?? v) - v) < 0);

  return Math.max(...[moment((a + b) / 2), ...szczyty].map((wSrodku) => rownowaznyMoment(naKoncach, wSrodku)));
}

function ugieciePrzegubowe(moment: (x: number) => number, L: number): number {
  const n = 80;
  const dx = L / n;
  let [kat, u] = [0, 0];

  const punkty = Array.from({ length: n + 1 }, (_, i) => {
    const teraz = u;
    const M = moment(Math.min(L, (i + 0.5) * dx));
    u += kat * dx + (M * dx ** 2) / 2;
    kat += M * dx;

    return teraz;
  });

  const koniec = punkty.at(-1) ?? 0;

  return Math.max(...punkty.map((v, i) => Math.abs(v - (koniec * i) / n)));
}

function cm0({ moment, L, najwiekszy: najwiekszyMoment }: { moment: (x: number) => number; L: number; najwiekszy: number }, doKrytycznej: number): number {
  if (najwiekszyMoment === 0) return 1;
  const [a, b] = [moment(0), moment(L)];

  if ([0.25, 0.5, 0.75].every((t) => Math.abs(moment(t * L) - a - (b - a) * t) < PROSTA * najwiekszyMoment)) {
    const wiekszy = Math.abs(a) >= Math.abs(b) ? a : b;
    const psi = wiekszy === 0 ? 1 : (a + b - wiekszy) / wiekszy;

    return 0.79 + 0.21 * psi + 0.36 * (psi - 0.33) * doKrytycznej;
  }

  return 1 + ((Math.PI ** 2 * ugieciePrzegubowe(moment, L)) / (L ** 2 * najwiekszyMoment) - 1) * doKrytycznej;
}

const mozeUciecWBok = (p: PrzekrojStalowy): boolean => !jestZamkniety(p) || p.h > p.b;

function nosnoscNaBimoment(p: PrzekrojStalowy, klasa: Klasa): number {
  if (p.rodzaj === 'dwuteownik') return ((p.tf * p.b ** 2) / (klasa > 2 ? 6 : 4)) * (p.h - p.tf);

  return p.rodzaj === 'ceownik' ? p.Iw / p.wycinkowa : 0;
}

export const najgrubszaScianka = (p: PrzekrojStalowy): number => ('tf' in p ? Math.max(p.tf, p.tw) : 't' in p ? p.t : p.rodzaj === 'pelny' ? Math.min(p.b, p.h) : 0);

type PrzyKrytycznych = (ramy: KrytyczneRamy | undefined) => StatecznoscPreta;

function statecznoscZestawu(pret: PretStalowy, fy: number, zestaw: ZestawSilPreta, nr: number, przekroje: readonly PrzekrojPreta[]): PrzyKrytycznych {
  const { przekroj: p, gatunek, dlugoscM, ktoTrzyma, obciazenieNa, metoda, wyboczenieWPionie, konce } = pret;
  const L = dlugoscM * MM;
  const najwieksze = (f: (s: SilyWPrzekroju) => number): number => Math.max(0, ...przekroje.map((q) => f(q.sily)));
  const [N, My, Mz, B] = [najwieksze((s) => -s.N), najwieksze((s) => Math.abs(s.My)), najwieksze((s) => s.Mz), najwieksze((s) => Math.abs(s.bimoment))];
  const klasa = klasaPrzySile(p, fy, { sciskajacaN: N, zginaWPionie: My > 0, zginaWBok: Mz > 0 || B > 0 });
  const pole = klasa.klasa === 4 ? poleWspolpracujace(p, fy) : null;
  const NRd = ((pole?.Aeff ?? p.A) * fy) / GAMMA_M1;
  const [MyRd, MzRd] = [(wskaznikW(p, klasa.klasa, { fy, os: 'y' }) * fy) / GAMMA_M1, (wskaznikW(p, klasa.klasa, { fy, os: 'z' }) * fy) / GAMMA_M1];
  const bimomentRd = (nosnoscNaBimoment(p, klasa.klasa) * fy) / GAMMA_M1;

  const w = (co: 'My' | 'Mz' | 'N') => (x: number): number => silaW(przedzialW(zestaw, x), co, x);
  const trzymanie = trzymanieZBoku(ktoTrzyma, p);
  const wysokosc = obciazenieNa === 'gornyPas' ? p.h / 2 : 0;
  const wspolne = { L, sztywnosci: { EIz: E_MPA * p.Iz, GIt: G_MPA * p.It, EIw: E_MPA * p.Iw }, trzymanie, konce } as const;
  const energia = (reszta: Pick<BelkaNaZwichrzenie, 'moment' | 'obciazenie' | 'sily' | 'sciskanie'>) => mnoznikKrytyczny({ ...wspolne, ...reszta }, BEZ_UTRATY_STATECZNOSCI);

  const krzywe = krzyweWyboczenia(p, gatunek);
  const samNaDlugosci = silaEulera(p.Iy, wyboczenieWPionie.dlugoscM * MM);
  const sciskany = N > 0 ? energia({ moment: () => 0, obciazenie: { q: () => 0, wysokosc: 0 }, sily: [], sciskanie: { N: (x) => Math.max(0, -w('N')(x)), promien2: promienBiegunowy2(p) } }) : null;
  const odcinki = segmenty(pret);
  const najdluzszy = Math.max(...odcinki.map(([a, b]) => b - a));
  const wolny = konce.includes('wolny');
  const samoMiedzyStezeniami = wolny ? 2 * najdluzszy : najdluzszy;
  const osobno = N > 0 ? (sciskany ?? BEZ_UTRATY_STATECZNOSCI) * N : silaEulera(p.Iz, samoMiedzyStezeniami);

  const zginany = My > 0 && mozeUciecWBok(p) ? energia({ moment: w('My'), obciazenie: { q: (x) => obciazenieW(przedzialW(zestaw, x), x), wysokosc }, sily: silySkupione(zestaw).map((s) => ({ ...s, wysokosc })) }) : null;
  const szczyty = odcinki.map(([a, b]) => Math.max(...Array.from({ length: PUNKTOW_WYKRESU + 1 }, (_, i) => Math.abs(w('My')(a + ((b - a) * i) / PUNKTOW_WYKRESU)))));
  const zNajwiekszym = odcinki.filter((_, i) => (szczyty[i] ?? 0) >= PRAWIE_NAJWIEKSZY * Math.max(...szczyty));
  const najostrzejszy = (co: 'My' | 'Mz'): number => Math.max(...zNajwiekszym.map((o) => momentRownowazny(w(co), o)));
  const momenty = { Cmy: Math.max(wyboczenieWPionie.przechylowe ? CM_PRZY_PRZECHYLE : 0, momentRownowazny(w('My'), [0, L])), Cmz: najostrzejszy('Mz'), CmLT: najostrzejszy('My') };
  const kc = Math.sqrt(momenty.CmLT);

  const jakLiczyc = p.rodzaj === 'dwuteownik' ? metoda : 'ogolna';
  const zwichrzenie = zginany === null ? null : { ...wspolczynnikZwichrzenia(Math.sqrt((MyRd * GAMMA_M1) / (zginany * My)), krzywaDowolnego(p, jakLiczyc), jakLiczyc, kc), McrNmm: zginany * My };

  const chiLT = zwichrzenie?.chiMod ?? 1;
  const [kw, kzw, kalfa] = [0.7 - 0.2 * stosunek(B, bimomentRd), 1 - stosunek(Mz, MzRd), 1 / (1 - (zwichrzenie ? Math.min(NAJBLIZEJ_MOMENTU_KRYTYCZNEGO, My / zwichrzenie.McrNmm) : 0))];
  const spaczenie = { kw, kzw, kalfa, wytezenie: B === 0 ? 0 : Math.max(0, kw) * Math.max(0, kzw) * kalfa * stosunek(B, bimomentRd) };
  const [skretna, LT0] = [silaSkretna(p, samoMiedzyStezeniami), zwichrzenie ? Math.sqrt((MyRd * GAMMA_M1) / momentKrytycznyStaly(p, samoMiedzyStezeniami)) : 0];
  const samaNRk = poleNaSile(p, fy, N) * fy;
  const samoPole = samaNRk < p.A * fy ? poleWspolpracujace(p, fy) : null;
  const zwichrzenieWytezenie = stosunek(My, chiLT * MyRd);

  return (ramy) => {
    const NcrY = Math.min(samNaDlugosci, (ramy?.wPionie ?? Infinity) * KN);
    const NcrZ = Math.min(osobno, (ramy?.wBok ?? Infinity) * KN, 'doSrodkaScinania' in p ? polaczNiezalezne(NcrY, skretna) : Infinity);
    const [wPionie, zBoku] = [wyboczenie(NRd * GAMMA_M1, NcrY, krzywe.y), wyboczenie(NRd * GAMMA_M1, NcrZ, krzywe.z)];

    const element = {
      przekroj: p, klasa: klasa.klasa, sily: { N, My, Mz }, nosnosci: { NRd, MyRd, MzRd }, chi: { y: wPionie.chi, z: zBoku.chi, LT: chiLT },
      lambda: { y: wPionie.lambda, z: zBoku.lambda, LT0 },
      krytyczne: { Ny: wPionie.Ncr, Nz: zBoku.Ncr, NT: Math.max(zBoku.Ncr, skretna) }, C1: 1 / kc ** 2,
    };

    const druga = metodaDruga(element, momenty);
    const pierwsza = metodaPierwsza(element, { Cmy0: cm0({ moment: w('My'), L, najwiekszy: My }, N / wPionie.Ncr), Cmz0: cm0({ moment: w('Mz'), L, najwiekszy: Mz }, N / zBoku.Ncr) });
    const samaSila = { NRk: samaNRk, pole: samoPole, y: wyboczenie(samaNRk, wPionie.Ncr, krzywe.y), z: wyboczenie(samaNRk, zBoku.Ncr, krzywe.z) };
    const wyboczenieWytezenie = stosunek(N, (Math.min(samaSila.y.chi, samaSila.z.chi) * samaNRk) / GAMMA_M1);

    return {
      zestaw: nr, klasa, pole, sily: { N, My, Mz, bimoment: B }, nosnosci: { NRd, MyRd, MzRd, bimoment: bimomentRd }, wPionie, zBoku, zwichrzenie, momenty, spaczenie, metodaDruga: druga, metodaPierwsza: pierwsza,
      samaSila, wyboczenie: wyboczenieWytezenie, zwichrzenieWytezenie, wytezenie: Math.max(wyboczenieWytezenie, zwichrzenieWytezenie, druga.wytezenie + spaczenie.wytezenie),
    };
  };
}

const najwyzejPrzyWiekszejKrytycznej = (p: PrzekrojStalowy, { wytezenie, metodaDruga: k, zwichrzenieWytezenie, spaczenie }: StatecznoscPreta): number =>
  (jestZamkniety(p) ? wytezenie : Math.max(wytezenie, k.wzgledemZ + Math.max(0, 1 - k.kzy) * zwichrzenieWytezenie + spaczenie.wytezenie));

export interface DokladneKrytyczne {
  policz: (zestaw: number) => KrytyczneRamy | undefined;
  wiekszeOd: (zestaw: number, ileRazyOstrozne: number) => boolean;
}

const NAJWIECEJ_RAZY = 1e4;

const POLOWIEN = 14;

function odIluRazyNieDecyduje(najwyzej: (ileRazy: number) => number, dotychczas: number): number | null {
  if (najwyzej(NAJWIECEJ_RAZY) > dotychczas) return null;
  let [decyduje, nieDecyduje] = [1, NAJWIECEJ_RAZY];

  for (let i = 0; i < POLOWIEN; i++) {
    const srodek = Math.sqrt(decyduje * nieDecyduje);

    if (najwyzej(srodek) > dotychczas) decyduje = srodek;
    else nieDecyduje = srodek;
  }

  return nieDecyduje;
}

function najgorszaStatecznosc({ przekroj, zestawy }: PretStalowy, przyKrytycznych: readonly PrzyKrytycznych[], dokladne: DokladneKrytyczne | undefined): StatecznoscPreta {
  const oceny = przyKrytycznych.map((policz, nr) => {
    const ostrozne = zestawy[nr]?.krytyczneRamyKN;
    const najwyzej = (ileRazy: number): number => najwyzejPrzyWiekszejKrytycznej(przekroj, policz(ostrozne && { wPionie: ileRazy * ostrozne.wPionie, wBok: ileRazy * ostrozne.wBok }));

    return { policz, nr, ostrozne, najwyzej, odGory: najwyzej(1) };
  });

  if (!dokladne) return najwiekszy(oceny.map(({ policz, ostrozne }) => policz(ostrozne)), (s) => s.wytezenie);
  let najgorsza: StatecznoscPreta | null = null;

  for (const { policz, nr, ostrozne, najwyzej, odGory } of oceny.toSorted((a, b) => b.odGory - a.odGory)) {
    if (najgorsza && odGory <= najgorsza.wytezenie) break;
    const ileRazy = najgorsza && ostrozne ? odIluRazyNieDecyduje(najwyzej, najgorsza.wytezenie) : null;

    if (ileRazy !== null && dokladne.wiekszeOd(nr, ileRazy)) continue;
    const s = policz(ostrozne && dokladne.policz(nr));

    if (!najgorsza || s.wytezenie > najgorsza.wytezenie) najgorsza = s;
  }

  return wymagane(najgorsza ?? undefined, 'zestaw sił do stateczności');
}

const WYTEZENIA = {
  sila: (w) => w.samaSila.wytezenie, zginanieY: (w, s) => stosunek(Math.abs(s.My), w.MyRd), zginanieZ: (w, s) => stosunek(s.Mz, w.MzRd), scinanieZ: (w) => w.scinanieZ.wytezenie, scinanieY: (w) => w.scinanieY.wytezenie, skrecanie: (w) => w.skrecanie.wytezenie, lacznie: (w) => w.lacznie,
} as const satisfies Record<Exclude<RodzajPrzekroju, 'srodnik'>, (w: WytezeniePrzekroju, s: SilyWPrzekroju) => number>;

export function policzPret(pret: PretStalowy, dokladneKrytyczne?: DokladneKrytyczne): WynikPreta {
  const { przekroj, gatunek, zestawy } = pret;
  const fy = granicaPlastycznosci(gatunek, najgrubszaScianka(przekroj));
  const przekroje = zestawy.map((z, nr) => przekrojeZestawu(pret, fy, z, nr));
  const dociski = zestawy.flatMap((zestaw, nr) => dociskiZestawu(przekroj, fy, { zestaw, nr, oparcie: pret.oparcie ?? OPARCIE_BEZ_DANYCH }));
  const wszystkie = przekroje.flat();

  const najgorszy = (f: (q: PrzekrojPreta) => number): PrzekrojPreta & { wytezenie: number } => {
    const q = najwiekszy(wszystkie, f);

    return { ...q, wytezenie: f(q) };
  };

  const zPrzekroju = (co: keyof typeof WYTEZENIA) => najgorszy(({ wynik, sily }) => WYTEZENIA[co](wynik, sily));

  return {
    fy, srodnik: wyboczenieSrodnika(przekroj, fy), docisk: dociski.length > 0 ? najwiekszy(dociski, (d) => d.wytezenie) : null,
    przekroje: {
      sila: zPrzekroju('sila'), zginanieY: zPrzekroju('zginanieY'), zginanieZ: zPrzekroju('zginanieZ'), scinanieZ: zPrzekroju('scinanieZ'), scinanieY: zPrzekroju('scinanieY'), skrecanie: zPrzekroju('skrecanie'), lacznie: zPrzekroju('lacznie'),
      srodnik: najgorszy(({ sily }) => zeSmuklymSrodnikiem(przekroj, fy, { V: Math.abs(sily.Vz), M: Math.abs(sily.My) })),
    },
    statecznosc: najgorszaStatecznosc(pret, zestawy.map((z, nr) => statecznoscZestawu(pret, fy, z, nr, wymagane(przekroje[nr], `przekroje zestawu ${nr}`))), dokladneKrytyczne),
  };
}
