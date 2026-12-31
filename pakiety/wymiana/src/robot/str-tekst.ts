import { KLASY_BETONU } from '@strzemie/silnik';
import { miejscaDlaCyfr, zKropka } from '@strzemie/silnik/zapis';
import type { Wektor, Wezel } from '@strzemie/uklady';
import { plus, razy, wektorowo, zZwPionie } from '../osie.ts';
import type { Uwagi } from '../wynik.ts';
import { SLOWA_STR, type JezykRobota, type SlowaStr } from './slowa.ts';
import { goraRobota, NATURY, type RekordRobota, type Robot } from './surowy.ts';

export const STAL_ROBOTA = { nazwa: 'S235', E: 210e9, G: 81e9, RO: 78_500, LX: 1.2e-5 } as const;

const PRZEDROSTEK: Record<(typeof NATURY)[keyof typeof NATURY], string> = { G: 'STA', A: 'EKSP', snieg: 'SN', wiatr: 'WIATR', temperatura: 'TEMP', wyjatkowe: 'WYJ' };

const Z_BAZY_ROBOTA = /^(?:IPE|HEA|HEB) \d+$/;

const CYFR = 12;

const NAJDLUZSZA_LISTA = 100;

const MIEJSC_BEZ_WYKLADNIKA = 20;

export const liczbaStr = (v: number): string => zKropka(v, miejscaDlaCyfr(v, CYFR, MIEJSC_BEZ_WYKLADNIKA)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');

export function listyStr(numery: readonly number[], zakres: string): string[] {
  const przedzialy: [number, number][] = [];

  for (const nr of [...new Set(numery)].toSorted((a, b) => a - b)) {
    const ostatni = przedzialy.at(-1);

    if (ostatni && nr === ostatni[1] + 1) ostatni[1] = nr;
    else przedzialy.push([nr, nr]);
  }

  const wiersze: string[][] = [[]];

  for (const [a, b] of przedzialy) {
    const przedzial = a === b ? String(a) : b === a + 1 ? `${a} ${b}` : `${a}${zakres}${b}`;

    if (wiersze.at(-1)!.join(' ').length + przedzial.length > NAJDLUZSZA_LISTA) wiersze.push([]);
    wiersze.at(-1)!.push(przedzial);
  }

  return wiersze.map((w) => w.join(' '));
}

type PrzekrojRobota = Robot['przekroje'][number];

type MaterialRobota = Robot['materialy'][number];

export const maWysokoscWPliku = (p: PrzekrojRobota, m: MaterialRobota): boolean => (jestKlasaBetonu(m.nazwa) && p.prostokat !== undefined) || jestZBazy(p, m);

const jestKlasaBetonu = (nazwa: string): boolean => (KLASY_BETONU as readonly string[]).includes(nazwa);

const jestZBazy = (p: PrzekrojRobota, m: MaterialRobota): boolean => p.profil !== undefined && Z_BAZY_ROBOTA.test(p.profil) && Math.abs(m.E / STAL_ROBOTA.E - 1) < 1e-9;

interface PrzekrojWPliku {
  material: string;
  opis: string;
  brakuje?: string;
}

const BEZ_WYMIAROW = 'Beton jest w pliku bez kształtu, samymi liczbami: polem i momentami bezwładności. Siły będą dobre, ale zbrojenia Robot z tego nie policzy.';

const ZASTEPCZY = 'Przekrój jest w pliku zastępczy: stal S235 o tej samej sztywności. Siły i przesunięcia będą dobre, ale naprężeń z Robota nie bierz.';

function przekrojStr(p: PrzekrojRobota, m: MaterialRobota): PrzekrojWPliku {
  const zCech = (E: number, G: number) => [['AX', p.AX * E], ['IX', p.IX * G], ['IY', p.IY * E], ['IZ', p.IZ * E]].map(([k, v]) => `${k}=${liczbaStr(v as number)}`).join(' ');

  if (jestKlasaBetonu(m.nazwa)) return p.prostokat ? { material: m.nazwa, opis: `B=${liczbaStr(p.prostokat[0]!)} H=${liczbaStr(p.prostokat[1]!)}` } : { material: m.nazwa, opis: zCech(1, 1), brakuje: BEZ_WYMIAROW };

  if (jestZBazy(p, m)) return { material: STAL_ROBOTA.nazwa, opis: p.profil! };

  return { material: STAL_ROBOTA.nazwa, opis: zCech(m.E / STAL_ROBOTA.E, m.G / STAL_ROBOTA.G), brakuje: ZASTEPCZY };
}

const RUCHY = ['UX', 'UY', 'UZ', 'RX', 'RY', 'RZ'] as const;

const W_PLASZCZYZNIE: readonly string[] = ['UX', 'UZ', 'RY'];

interface KoniecPretaStr {
  pret: number;
  gdzie: 'od' | 'do';
  wezel: number;
}

const jestKratownicaPrzestrzenna = (robot: Robot): boolean => !robot.plaska && robot.prety.every((p) => p.kratownica);

function zwolnieniaPretow(robot: Robot, uwagi: Uwagi): Map<number, Record<'od' | 'do', Set<string>>> {
  if (jestKratownicaPrzestrzenna(robot)) return new Map();
  const czynne = RUCHY.filter((r) => !robot.plaska || W_PLASZCZYZNIE.includes(r));
  const wynik = new Map<number, Record<'od' | 'do', Set<string>>>();

  for (const p of robot.prety) {
    const z = robot.zwolnienia.find((q) => q.nazwa === p.zwolnienie);

    const koniec = (gdzie: 'od' | 'do') => new Set(czynne.filter((r) => {
      const stan = z?.[gdzie].stan[RUCHY.indexOf(r)];

      if (stan === 'I_BERV_ELASTIC') uwagi.dodaj('blad', 'Połączenia podatnego nie zapiszemy w pliku .str. Zrób w tym miejscu sztywne albo przegub.', String(p.nr));

      return stan === 'I_BERV_STD' || (p.kratownica && (r === 'RY' || r === 'RZ'));
    }));

    wynik.set(p.nr, { od: koniec('od'), do: koniec('do') });
  }

  const konce = robot.prety.flatMap((p): KoniecPretaStr[] => [{ pret: p.nr, gdzie: 'od', wezel: p.od }, { pret: p.nr, gdzie: 'do', wezel: p.do }]);

  for (const [wezel, wWezle] of Map.groupBy(konce, (k) => k.wezel)) {
    if (!robot.plaska) continue;
    const podpora = robot.podpory.find((s) => s.nazwa === robot.wezly.find((w) => w.nr === wezel)!.podpora);
    const i = RUCHY.indexOf('RY');
    const trzymaObrot = podpora !== undefined && (podpora.stale[i]! || podpora.sprezyny[i]! > 0);

    if (!trzymaObrot && wWezle.every((k) => wynik.get(k.pret)![k.gdzie].has('RY'))) wynik.get(wWezle[0]!.pret)![wWezle[0]!.gdzie].delete('RY');
  }

  return wynik;
}

const SKLADOWE = ['X', 'Y', 'Z'] as const;

const kilo = (v: number): number => v / 1000;

const doTekstu = (przedrostek: string, v: Wektor): string => SKLADOWE.flatMap((k, i) => (Math.abs(v[i as 0]) > 0 ? [`${przedrostek}${k}=${liczbaStr(kilo(v[i as 0]))}`] : [])).join(' ');

interface WierszObciazenia {
  gdzie: 'prety' | 'wezly';
  numery: number[];
  tekst: string;
}

function wierszeRekordu({ typ, obiekty, wartosci: w }: RekordRobota, robot: Robot, s: SlowaStr, uwagi: Uwagi): WierszObciazenia[] {
  const wektor = (przedrostek: string, przyrostek = ''): Wektor => SKLADOWE.map((k) => w[`${przedrostek}${k}${przyrostek}`] ?? 0) as [number, number, number];
  const [pret] = robot.prety.filter((p) => p.nr === obiekty[0]);
  const lokalnie = Boolean(w.I_URV_LOCAL_SYSTEM ?? w.I_BTRV_LOCAL ?? w.I_BFCRV_LOC);
  const osie = lokalnie && pret ? osieLokalne(robot, pret) : null;
  const wUkladzie = (v: Wektor): Wektor => (osie ? wyczysc(plus(plus(razy(osie[0], v[0]), razy(osie[1], v[1])), razy(osie[2], v[2]))) : v);
  const naPretach = (tekst: string): WierszObciazenia[] => (tekst === '' ? [] : [{ gdzie: 'prety', numery: obiekty, tekst }]);

  switch (typ) {
    case 'I_LRT_DEAD': {
      const ciezar = new Map(robot.prety.map((p) => [p.nr, robot.przekroje.find((q) => q.nazwa === p.przekroj)!.AX * robot.materialy.find((m) => m.nazwa === p.material)!.RO]));

      return [...Map.groupBy([...ciezar.keys()], (nr) => liczbaStr(-kilo(ciezar.get(nr)!)))].flatMap(([q, numery]): WierszObciazenia[] => (q === '0' ? [] : [{ gdzie: 'prety', numery, tekst: `PZ=${q}` }]));
    }

    case 'I_LRT_NODE_FORCE': return [{ gdzie: 'wezly', numery: obiekty, tekst: [doTekstu('F', wektor('I_NFRV_F')), doTekstu('C', wektor('I_NFRV_C'))].filter(Boolean).join(' ') }];
    case 'I_LRT_BAR_UNIFORM': return naPretach(doTekstu('P', wUkladzie(wektor('I_BURV_P'))));
    case 'I_LRT_BAR_TRAPEZOIDALE': {
      const [a, b] = ['1', '2'].map((k) => wUkladzie(wektor('I_BTRV_P', k))) as [Wektor, Wektor];
      const obie = (v: Wektor, inny: Wektor) => SKLADOWE.flatMap((k, i) => (v[i as 0] !== 0 || inny[i as 0] !== 0 ? [`P${k}=${liczbaStr(kilo(v[i as 0]))}`] : [])).join(' ');

      return naPretach(`X=${liczbaStr(w.I_BTRV_X1 ?? 0)} ${obie(a, b)} ${s.doMiejsca} X=${liczbaStr(w.I_BTRV_X2 ?? 0)} ${obie(b, a)}`);
    }

    case 'I_LRT_BAR_FORCE_CONCENTRATED':
      return naPretach([doTekstu('F', wUkladzie(wektor('I_BFCRV_F'))), doTekstu('C', wUkladzie(wektor('I_BFCRV_C'))), `X=${liczbaStr(w.I_BFCRV_X ?? 0)}`].filter(Boolean).join(' '));
    default:
      uwagi.dodaj('blad', 'Tego rodzaju obciążenia nie zapiszemy w pliku .str.', typ);

      return [];
  }
}

const RESZTA = 1e-12;

const wyczysc = (v: Wektor): Wektor => {
  const skala = Math.hypot(...v);

  return v.map((c) => (Math.abs(c) < RESZTA * skala ? 0 : c)) as [number, number, number];
};

function osieLokalne(robot: Robot, p: Robot['prety'][number]): readonly [Wektor, Wektor, Wektor] {
  const [a, b] = [p.od, p.do].map((nr) => robot.wezly.find((w) => w.nr === nr)!) as [Robot['wezly'][number], Robot['wezly'][number]];
  const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  const wzdluz: Wektor = [(b.x - a.x) / L, (b.y - a.y) / L, (b.z - a.z) / L];

  const gora = goraRobota(naszWezel(a), naszWezel(b), p.gamma);

  return [wzdluz, wektorowo(gora, wzdluz), gora];
}

export function naszWezel(w: Robot['wezly'][number]): Wezel {
  const [x, y, z] = zZwPionie([w.x, w.y, w.z]);

  return { id: String(w.nr), x, y, z };
}

export function nazwyPrzypadkow(robot: Robot): Map<number, string> {
  const ile = new Map<string, number>();

  return new Map(robot.przypadki.map((c) => {
    const przedrostek = PRZEDROSTEK[NATURY[(c.natura ?? 'I_CN_EXPLOATATION') as keyof typeof NATURY] ?? 'A'];
    const nr = (ile.get(przedrostek) ?? 0) + 1;
    ile.set(przedrostek, nr);

    return [c.nr, `${przedrostek}${nr}${c.nazwa && !c.nazwa.startsWith(przedrostek) ? ` ${c.nazwa}` : ''}`];
  }));
}

const wciecie = (tekst: string): string => `  ${tekst}`;

const jednaLinia = (tekst: string): string => tekst.replace(/[\r\n;"]+/g, ' ').trim();

function przekrojePretow(robot: Robot, s: SlowaStr, uwagi: Uwagi): string[] {
  const grupy = Map.groupBy(robot.prety, (p) => {
    const { material, opis, brakuje } = przekrojStr(robot.przekroje.find((q) => q.nazwa === p.przekroj)!, robot.materialy.find((m) => m.nazwa === p.material)!);

    if (brakuje) uwagi.dodaj('informacja', brakuje, p.przekroj ?? undefined);

    return `"${material}"\n${opis}`;
  });

  return [...grupy].flatMap(([klucz, prety]) => {
    const [material, opis] = klucz.split('\n') as [string, string];

    return [material, ...listyStr(prety.map((p) => p.nr), s.zakres).map((l) => wciecie(`${l} ${opis}`))];
  });
}

function podporyStr(robot: Robot): string[] {
  return robot.podpory.flatMap((p) => {
    const wezly = robot.wezly.filter((w) => w.podpora === p.nazwa).map((w) => w.nr);

    const ruchy = RUCHY.flatMap((r, i) => {
      if ((robot.plaska && !W_PLASZCZYZNIE.includes(r)) || (jestKratownicaPrzestrzenna(robot) && r.startsWith('R')) || p.stale[i]) return [];

      return p.sprezyny[i]! > 0 ? [`${r.startsWith('U') ? 'K' : 'H'}${r[1]!}=${liczbaStr(kilo(p.sprezyny[i]!))}`] : [r];
    });

    return wezly.map((nr) => wciecie(`${nr} ${ruchy.join(' ')}`.trim()));
  });
}

function obciazeniaStr(robot: Robot, s: SlowaStr, uwagi: Uwagi): string[] {
  const nazwy = nazwyPrzypadkow(robot);

  return robot.przypadki.flatMap((c) => {
    const wiersze = c.rekordy.flatMap((r) => wierszeRekordu(r, robot, s, uwagi));

    const grupa = (gdzie: WierszObciazenia['gdzie'], slowo: string) => {
      const swoje = wiersze.filter((w) => w.gdzie === gdzie);

      return swoje.length === 0 ? [] : [slowo, ...swoje.flatMap((w) => listyStr(w.numery, s.zakres).map((l) => wciecie(`${l} ${w.tekst}`)))];
    };

    return ['', `${s.przypadek} # ${c.nr} ${jednaLinia(nazwy.get(c.nr)!)}`, ...grupa('prety', s.prety), ...grupa('wezly', s.wezly)];
  });
}

export const numerRazem = (robot: Robot): number => robot.przypadki.length + robot.kombinacje.length + 1;

export interface NazwyWStrzemieniu {
  razem: ReadonlySet<number>;
  wezly: ReadonlyMap<string, number>;
  prety: ReadonlyMap<string, number>;
}

export function robotDoStr(robot: Robot, jezyk: JezykRobota, nasze: NazwyWStrzemieniu, uwagi: Uwagi): string {
  const s = SLOWA_STR[jezyk];

  const zwolnienia = [...zwolnieniaPretow(robot, uwagi)].flatMap(([nr, { od, do: dokad }]) => {
    const czesci = [...(od.size > 0 ? [`${s.poczatek} ${[...od].join(' ')}`] : []), ...(dokad.size > 0 ? [`${s.koniec} ${[...dokad].join(' ')}`] : [])];

    return czesci.length > 0 ? [`${s.prety} ${nr} ${czesci.join(' ')}`] : [];
  });

  const kombinacje: Robot['kombinacje'] = [...robot.kombinacje, { nr: numerRazem(robot), nazwa: s.razem, skladniki: robot.przypadki.filter((c) => nasze.razem.has(c.nr)).map((c): [number, number] => [c.nr, 1]) }];

  return [
    `; ${jednaLinia(robot.nazwa)}`, ...[...nasze.wezly].map(([id, nr]) => `; ${s.wezly} ${nr} = ${jednaLinia(id)}`), ...[...nasze.prety].map(([id, nr]) => `; ${s.prety} ${nr} = ${jednaLinia(id)}`),
    'ROBOT97', '', robot.plaska ? s.plaska : jestKratownicaPrzestrzenna(robot) ? s.kratownicaPrzestrzenna : s.przestrzenna, '', s.numeracja, '', `${s.wezly} ${robot.wezly.length}  ${s.prety} ${robot.prety.length}`, '', s.jednostki, s.metrIKiloniuton, '',
    s.wezly, ...robot.wezly.map((w) => wciecie([w.nr, ...(robot.plaska ? [w.x, w.z] : [w.x, w.y, w.z]).map(liczbaStr)].join('  '))), '',
    s.prety, ...robot.prety.map((p) => wciecie(`${p.nr}  ${p.od}  ${p.do}`)), '',
    s.charakterystyki, ...przekrojePretow(robot, s, uwagi), '', s.podpory, ...podporyStr(robot), '', ...(zwolnienia.length > 0 ? [s.zwolnienia, ...zwolnienia, ''] : []),
    s.obciazenia, ...obciazeniaStr(robot, s, uwagi), ...kombinacje.flatMap((k) => ['', `${s.kombinacja} # ${k.nr} ${jednaLinia(k.nazwa)}`, s.nosnosc, wciecie(k.skladniki.map(([nr, m]) => `${nr} ${liczbaStr(m)}`).join(' '))]), '', s.koniecPliku, '',
  ].join('\r\n');
}
