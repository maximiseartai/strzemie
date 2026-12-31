import {
  betonZNazwy, cechyZOpisu, czytajStr, dekoduj, dzialanieZNazwy, geometriaPrzekroju, KLASY_BETONU, PROFILE, prostokatZOpisu, przekrojKlockow, przekrojZNazwy, skrecanieKlockow, skrecanieSprezyste, type KlasaBetonu, type ModelStr,
  type ObciazenieStr, type RuchRobota, type Wczytane,
} from '@strzemie/silnik';
import { doCyfr } from '@strzemie/silnik/zapis';
import { cechyMaterialu, mnoznikiTeraz, policzBezOstrzezen, zbudujModel, type ObciazenieUkladu, type Uklad } from '@strzemie/uklady';
import type { UkladZPliku } from '../saf/odczyt.ts';
import { silyUkladu, sprawdzSily } from '../sily.ts';
import { doZapisu } from '../skladowe.ts';
import { nieudane, zbierajUwagi, type Uwagi } from '../wynik.ts';
import { wczytajRobot } from './odczyt.ts';
import { SLOWA_STR, type JezykRobota } from './slowa.ts';
import { liczbaStr, listyStr, maWysokoscWPliku, naszWezel, numerRazem, robotDoStr, STAL_ROBOTA } from './str-tekst.ts';
import { gammaRobota, NATURY, type RekordRobota, type Robot } from './surowy.ts';
import { zapiszRobot } from './zapis.ts';

export interface DoDopisania {
  co: 'temperatura' | 'osiadanie';
  przypadek: number;
  nazwaPrzypadku: string;
  lista: string;
  wartosci: string;
  jednostka: string;
}

export interface ZapisStr {
  tekst: string;
  bajty: Uint8Array<ArrayBuffer>;
  prety: Map<string, number>;
  wezly: Map<string, number>;
  przypadki: Map<string, number>;
  razem: number;
  recznie: DoDopisania[];
  wPliku: Uklad;
  roznicaSil: number;
}

const WINDOWS_1250: ReadonlyMap<string, number> = new Map(Object.entries({
  Ą: 0xa5, ą: 0xb9, Ć: 0xc6, ć: 0xe6, Ę: 0xca, ę: 0xea, Ł: 0xa3, ł: 0xb3, Ń: 0xd1, ń: 0xf1, Ó: 0xd3, ó: 0xf3, Ś: 0x8c, ś: 0x9c, Ź: 0x8f, ź: 0x9f, Ż: 0xaf, ż: 0xbf,
}));

const POZA_ASCII = 0x7f;

const wWindows1250 = (tekst: string): Uint8Array<ArrayBuffer> => Uint8Array.from(tekst, (z) => WINDOWS_1250.get(z) ?? (z.charCodeAt(0) <= POZA_ASCII ? z.charCodeAt(0) : 0x3f));

const RECZNE = ['temperatura', 'osiadanie'] as const satisfies readonly ObciazenieUkladu['rodzaj'][];

type Reczne = Extract<ObciazenieUkladu, { rodzaj: (typeof RECZNE)[number] }>;

const jestReczne = (o: ObciazenieUkladu): o is Reczne => o.rodzaj === 'temperatura' || o.rodzaj === 'osiadanie';

const RUCHY_W_ROBOCIE = [['x', 'UX', 1], ['z', 'UY', -1], ['y', 'UZ', 1], ['wokolX', 'RX', 1e-3], ['wokolZ', 'RY', -1e-3], ['wokolY', 'RZ', 1e-3]] as const;

const PRZEWROCONY = 180;

function wpisReczny(o: Reczne, robot: Robot, gdzie: { prety: ReadonlyMap<string, number>; wezly: ReadonlyMap<string, number> }, jezyk: JezykRobota, uwagi: Uwagi): Pick<DoDopisania, 'co' | 'lista' | 'wartosci' | 'jednostka'>[] {
  if (o.rodzaj === 'osiadanie') {
    const wartosci = RUCHY_W_ROBOCIE.flatMap(([r, u, razy]) => (o.ruch[r] ? [`${u}=${liczbaStr(razy * o.ruch[r])}`] : []));

    return wartosci.length === 0 ? [] : [{ co: 'osiadanie', lista: String(gdzie.wezly.get(o.wezel)!), wartosci: wartosci.join(' '), jednostka: wartosci.some((v) => v.startsWith('R')) ? 'mm i rad' : 'mm' }];
  }

  const wpisy = o.prety.flatMap((id) => {
    const p = robot.prety.find((q) => q.nr === gdzie.prety.get(id)!)!;
    const wysokosc = maWysokoscWPliku(robot.przekroje.find((q) => q.nazwa === p.przekroj)!, robot.materialy.find((m) => m.nazwa === p.material)!);

    if (o.roznica && !wysokosc) uwagi.dodaj('ostrzezenie', 'Przekrój jest w pliku opisany samymi liczbami, bez wysokości, więc różnicy temperatury między górą a dołem Robot nie policzy.', id);
    const roznica = wysokosc ? o.roznica * (Math.abs(Math.abs(p.gamma) - PRZEWROCONY) < 1 ? -1 : 1) : 0;
    const wartosci = [...(o.rownomierna ? [`TX=${liczbaStr(o.rownomierna)}`] : []), ...(roznica ? [`TZ=${liczbaStr(roznica)}`] : [])].join(' ');

    return wartosci === '' ? [] : [{ nr: p.nr, wartosci }];
  });

  return [...Map.groupBy(wpisy, (w) => w.wartosci)].flatMap(([wartosci, takie]) => listyStr(takie.map((w) => w.nr), SLOWA_STR[jezyk].zakres).map((lista) => ({ co: 'temperatura' as const, lista, wartosci, jednostka: '°C' })));
}

const NAJWIEKSZA_ROZNICA = 0.05;

const ZAUWAZALNA_ROZNICA = 1e-4;

const NA_PROCENTY = 100;

function roznicaPoOdczycie(wPliku: Uklad, tekst: string, prety: ReadonlyMap<string, number>, przypadki: ReadonlyMap<string, number>): number {
  const [nasz, odczyt] = [policzBezOstrzezen(wPliku), wczytajStr(tekst)];

  if (!nasz.ok || !odczyt.ok) return Infinity;
  const sily = silyUkladu(nasz, 1).map((s) => ({ ...s, pret: String(prety.get(s.pret)!), przypadek: String(przypadki.get(s.przypadek)!) }));
  const zgodnosc = sprawdzSily(odczyt.wartosc.uklad, sily);

  return zgodnosc ? zgodnosc.reduce((naj, z) => Math.max(naj, z.odwrotnyZnak ? Infinity : z.roznica), 0) : Infinity;
}

export function zapiszStr(dokument: Uklad, jezyk: JezykRobota = 'pl'): Wczytane<ZapisStr> {
  const uwagi = zbierajUwagi();
  const przygotowany = doZapisu(dokument);
  const wPliku: Uklad = { ...przygotowany, obciazenia: przygotowany.obciazenia.filter((o) => !jestReczne(o)) };
  const { prety: naszePrety } = zbudujModel(wPliku);
  const zapis = zapiszRobot(wPliku);

  if (!zapis.ok) return zapis;
  const { robot, prety, przypadki } = zapis.wartosc;

  for (const p of robot.prety) {
    if (Math.abs(p.gamma % PRZEWROCONY) > 1e-6) uwagi.dodaj('blad', 'Pręta obróconego wokół własnej osi nie zapiszemy w pliku .str.', naszePrety[p.nr - 1]!.dane.id);
  }

  const wezly = new Map(wPliku.wezly.map((w, i) => [w.id, i + 1]));
  const teraz = mnoznikiTeraz(wPliku.przypadki);
  const razem = new Set(wPliku.przypadki.flatMap((c, k) => (teraz[k] ? [przypadki.get(c.id)!] : [])));
  const tekst = robotDoStr(robot, jezyk, { wezly, prety, razem }, uwagi);

  if (uwagi.saBledy()) return { ok: false, uwagi: [...uwagi.lista(), ...zapis.uwagi] };
  const roznicaSil = roznicaPoOdczycie(wPliku, tekst, prety, przypadki);

  if (roznicaSil > NAJWIEKSZA_ROZNICA) {
    return { ok: false, uwagi: [{ poziom: 'blad', pole: '', tresc: 'Plik .str tej konstrukcji dałby w Robocie inne siły niż tutaj, więc go nie zapisujemy.' }, ...uwagi.lista(), ...zapis.uwagi] };
  }

  if (roznicaSil > ZAUWAZALNA_ROZNICA) {
    uwagi.dodaj('informacja', `Robot bierze moduł betonu i cechy profili ze swojej bazy, więc siły mogą się różnić o ${liczbaStr(doCyfr(roznicaSil * NA_PROCENTY, 1))}%.`);
  }

  const recznie = przygotowany.obciazenia.filter(jestReczne).flatMap((o) => wpisReczny(o, robot, { prety, wezly }, jezyk, uwagi).map((w): DoDopisania => {
    const c = dokument.przypadki.find((q) => q.id === o.przypadek)!;

    return { ...w, przypadek: przypadki.get(o.przypadek)!, nazwaPrzypadku: c.nazwa };
  }));

  return {
    ok: true, uwagi: [...uwagi.lista(), ...zapis.uwagi],
    wartosc: { tekst, bajty: wWindows1250(tekst), prety, wezly, przypadki, razem: numerRazem(robot), recznie, wPliku, roznicaSil },
  };
}

const MM_NA_M = 1000;

const NA_NIUTONY = 1000;

const jestKlasa = (nazwa: string | null): nazwa is KlasaBetonu => nazwa !== null && (KLASY_BETONU as readonly string[]).includes(nazwa);

const CIEZAR_BETONU = 25;

function materialZeStr(nazwa: string): Robot['materialy'][number] | null {
  const klasa = betonZNazwy(nazwa);

  if (jestKlasa(klasa)) {
    const { eMPa, gMPa, alfaT, ciezarKNm3 } = cechyMaterialu({ id: klasa, rodzaj: 'beton', beton: klasa, kruszywo: 16, ciezar: CIEZAR_BETONU });

    return { nazwa: klasa, E: eMPa * 1e6, G: gMPa * 1e6, RO: ciezarKNm3 * NA_NIUTONY, LX: alfaT };
  }

  return /S\s?(?:235|275|355|420|460)|STAL|STEEL|ACIER/i.test(nazwa) ? { ...STAL_ROBOTA, nazwa: nazwa.trim() || STAL_ROBOTA.nazwa } : null;
}

type PrzekrojRobota = Omit<Robot['przekroje'][number], 'nazwa' | 'material'>;

const zProstokata = (b: number, h: number): PrzekrojRobota => {
  const geometria = geometriaPrzekroju({ ksztalt: 'prostokat', b: b * MM_NA_M, h: h * MM_NA_M });

  return { AX: geometria.A / 1e6, IY: geometria.I / 1e12, IZ: geometria.Ibok / 1e12, IX: skrecanieSprezyste(geometria).J / 1e12, prostokat: [b, h] };
};

function zProfilu(nazwa: string): PrzekrojRobota | null {
  const znany = [...PROFILE.keys()].find((n) => n.replace(/\s/g, '').toUpperCase() === nazwa.replace(/\s/g, '').toUpperCase());
  const p = znany && przekrojKlockow([{ id: 'k', ksztalt: { rodzaj: 'profil', nazwa: znany, polowa: false }, x: 0, y: 0, obrot: 0, odbity: false, odjety: false }]);

  return p ? { AX: p.A / 1e6, IY: p.Ix / 1e12, IZ: p.Iy / 1e12, IX: (skrecanieKlockow(p)?.J ?? 0) / 1e12, profil: znany } : null;
}

function przekrojZeStr(opis: string, material: string, { dlugosc: d }: ModelStr['jednostki']): PrzekrojRobota | null {
  const cechy = cechyZOpisu(opis);
  const [A, Iy] = ['AX', 'IY'].map((k) => cechy.get(k));
  const zWymiarow = prostokatZOpisu(opis, d);

  if (zWymiarow) return zProstokata(zWymiarow.b / MM_NA_M, zWymiarow.h / MM_NA_M);

  const pole = A ?? cechy.get('SX');

  if (pole && Iy) return { AX: pole * d ** 2, IY: Iy * d ** 4, IZ: (cechy.get('IZ') ?? Iy) * d ** 4, IX: (cechy.get('IX') ?? 0) * d ** 4 };

  const prostokat = przekrojZNazwy(opis, material);

  return prostokat?.ksztalt === 'prostokat' ? zProstokata(prostokat.b / MM_NA_M, prostokat.h / MM_NA_M) : zProfilu(opis);
}

const RUCHY_ROBOTA: readonly RuchRobota[] = ['UX', 'UY', 'UZ', 'RX', 'RY', 'RZ'];

const zPrzedrostkiem = (sily: Partial<Record<string, number>>, zamien: (k: string) => string): Record<string, number> => Object.fromEntries(Object.entries(sily).map(([k, v]) => [zamien(k), (v ?? 0) * NA_NIUTONY]));

const przeciwnie = (sily: Partial<Record<string, number>>): Partial<Record<string, number>> => Object.fromEntries(Object.entries(sily).map(([k, v]) => [k, k.endsWith('X') ? v : -(v ?? 0)]));

function zOdwroconymiOsiami(o: ObciazenieStr, odwrocone: ReadonlySet<number>): ObciazenieStr[] {
  if (!('prety' in o) || o.rodzaj === 'ciezar') return [o];
  const [obrocone, zwykle] = [o.prety.filter((nr) => odwrocone.has(nr)), o.prety.filter((nr) => !odwrocone.has(nr))];

  if (obrocone.length === 0 || (o.rodzaj !== 'temperatura' && !o.lokalne)) return [o];

  const druga: ObciazenieStr = o.rodzaj === 'temperatura' ? { ...o, stopnie: przeciwnie(o.stopnie) }
    : o.rodzaj === 'sila' ? { ...o, sily: przeciwnie(o.sily) } : { ...o, punkty: o.punkty.map((p) => ({ ...p, sily: przeciwnie(p.sily) })) };

  return [...(zwykle.length > 0 ? [{ ...o, prety: zwykle }] : []), { ...druga, prety: obrocone }];
}

function rekordyZeStr(o: ObciazenieStr): RekordRobota[] {
  switch (o.rodzaj) {
    case 'ciezar': return [{ typ: 'I_LRT_DEAD', obiekty: o.prety, wartosci: { I_DRV_Z: -1, I_DRV_COEFF: o.razy, ...(o.prety.length === 0 && { I_DRV_ENTIRE_STRUCTURE: 1 }) } }];
    case 'wezel': return [{ typ: 'I_LRT_NODE_FORCE', obiekty: o.wezly, wartosci: zPrzedrostkiem(o.sily, (k) => `I_NFRV_${k.replace('M', 'C')}`) }];
    case 'sila': return [{ typ: 'I_LRT_BAR_FORCE_CONCENTRATED', obiekty: o.prety, wartosci: { ...zPrzedrostkiem(o.sily, (k) => `I_BFCRV_${k.replace('M', 'C')}`), I_BFCRV_X: o.x, I_BFCRV_REL: Number(o.wzgledne), I_BFCRV_LOC: Number(o.lokalne) } }];
    case 'temperatura': return [{ typ: 'I_LRT_BAR_THERMAL', obiekty: o.prety, wartosci: Object.fromEntries(Object.entries(o.stopnie).map(([k, v]) => [`I_BTRV_${k}`, v])) }];
    case 'ruchPodpory': return [{ typ: 'I_LRT_NODE_DISPLACEMENT', obiekty: o.wezly, wartosci: Object.fromEntries(Object.entries(o.ruch).map(([k, v]) => [`I_NDRV_${k}`, v])) }];
    case 'rozlozone': {
      const [pierwszy] = o.punkty;

      if (o.punkty.length === 1) return [{ typ: 'I_LRT_BAR_UNIFORM', obiekty: o.prety, wartosci: { ...zPrzedrostkiem(pierwszy!.sily, (k) => `I_BURV_${k}`), I_URV_LOCAL_SYSTEM: Number(o.lokalne) } }];

      return o.punkty.slice(1).map((b, i): RekordRobota => {
        const a = o.punkty[i]!;

        return {
          typ: 'I_LRT_BAR_TRAPEZOIDALE', obiekty: o.prety,
          wartosci: {
            ...zPrzedrostkiem(a.sily, (k) => `I_BTRV_${k}1`), ...zPrzedrostkiem(b.sily, (k) => `I_BTRV_${k}2`), I_BTRV_X1: a.x, I_BTRV_X2: b.x, I_BTRV_RELATIVE: Number(o.wzgledne), I_BTRV_LOCAL: Number(o.lokalne),
          },
        };
      });
    }

    default: return o satisfies never;
  }
}

function gammaNasza(m: ModelStr, p: ModelStr['prety'][number]): number {
  const [a, b] = [p.poczatek, p.koniec].map((nr) => m.wezly.find((w) => w.nr === nr));

  return a && b ? gammaRobota(naszWezel({ ...a, podpora: null }), naszWezel({ ...b, podpora: null }), undefined) : 0;
}

const ZASTEPCZY = { opis: 'B=0.3 H=0.5', beton: 'C30/37' } as const;

function strDoRobota(m: ModelStr, nazwaPliku: string, uwagi: Uwagi): Robot {
  const materialy = new Map<string, Robot['materialy'][number]>();
  const przekroje = new Map<string, Robot['przekroje'][number]>();

  const prety = m.prety.map((p): Robot['prety'][number] => {
    const opis = m.przekroje.findLast((q) => q.prety.includes(p.nr));
    let material = opis ? materialZeStr(opis.material) : null;
    let przekroj = opis ? przekrojZeStr(opis.nazwa, opis.material, m.jednostki) : null;

    if (!przekroj) {
      uwagi.dodaj('ostrzezenie', opis ? `Przekroju „${opis.nazwa}” nie znamy. Stoi prostokąt 300 × 500 mm z betonu, więc popraw go.` : 'Plik nie podaje przekroju. Stoi prostokąt 300 × 500 mm z betonu, więc popraw go.', String(p.nr));
      [przekroj, material] = [przekrojZeStr(ZASTEPCZY.opis, ZASTEPCZY.beton, { dlugosc: 1, sila: 1 })!, materialZeStr(ZASTEPCZY.beton)];
    }

    if (!material) {
      uwagi.dodaj('ostrzezenie', `Materiału „${opis?.material ?? ''}” nie znamy. ${przekroj.prostokat ? `Stoi beton ${ZASTEPCZY.beton}.` : 'Stoi stal.'}`, String(p.nr));
      material = przekroj.prostokat ? materialZeStr(ZASTEPCZY.beton)! : { ...STAL_ROBOTA };
    }

    materialy.set(material.nazwa, material);
    const nazwa = przekroj.profil ?? (przekroj.prostokat ? `${przekroj.prostokat.map((v) => Math.round(v * MM_NA_M)).join(' x ')}` : opis!.nazwa);
    przekroje.set(`${nazwa} ${material.nazwa}`, { nazwa: `${nazwa} ${material.nazwa}`, material: material.nazwa, ...przekroj });

    return { nr: p.nr, od: p.poczatek, do: p.koniec, gamma: gammaNasza(m, p), kratownica: m.kratownica, przekroj: `${nazwa} ${material.nazwa}`, material: material.nazwa, zwolnienie: m.zwolnienia.some((z) => z.prety.includes(p.nr)) ? `Zwolnienie ${p.nr}` : null };
  });

  const odwrocone = new Set(prety.filter((p) => p.gamma !== 0).map((p) => p.nr));

  const koniec = (nr: number, ktory: 'poczatek' | 'koniec') => {
    const wolne = m.zwolnienia.filter((z) => z.prety.includes(nr) && z.koniec === ktory).flatMap((z) => z.ruchy);

    return { stan: RUCHY_ROBOTA.map((r) => (wolne.includes(r) ? 'I_BERV_STD' : 'I_BERV_NONE')), sprezyny: RUCHY_ROBOTA.map(() => 0) };
  };

  const wPrzypadkach = m.przypadki.map((c): Robot['przypadki'][number] => {
    const dzialanie = dzialanieZNazwy(c.nazwa);

    if (dzialanie === null && c.obciazenia.some((o) => o.rodzaj !== 'ciezar')) uwagi.dodaj('informacja', 'Nazwa przypadku nie mówi, czym on jest. Czytamy go jako obciążenie użytkowe, a zmienisz to w „Pochodzeniu”.', c.nazwa || String(c.nr));
    const natura = Object.entries(NATURY).find(([, d]) => d === (dzialanie ?? (c.obciazenia.every((o) => o.rodzaj === 'ciezar') ? 'G' : 'A')))![0];

    return { nr: c.nr, nazwa: c.nazwa, natura, rekordy: c.obciazenia.flatMap((o) => zOdwroconymiOsiami(o, odwrocone)).flatMap(rekordyZeStr) };
  });

  const podpora = (nr: number) => m.podpory.find((p) => p.wezly.includes(nr));

  return {
    rodzaj: 'robot', wersja: 1, nazwa: nazwaPliku, plaska: m.plaski, wezly: m.wezly.map((w) => ({ nr: w.nr, x: w.x, y: w.y, z: w.z, podpora: podpora(w.nr) ? `Podpora ${w.nr}` : null })),
    podpory: m.wezly.flatMap(({ nr }) => {
      const p = podpora(nr);

      return p ? [{
        nazwa: `Podpora ${nr}`, stale: RUCHY_ROBOTA.map((r) => !p.wolne.includes(r) && !p.sprezyste[r]), sprezyny: RUCHY_ROBOTA.map((r) => (p.sprezyste[r] ?? 0) * NA_NIUTONY), obrot: [0, 0, 0],
      }] : [];
    }),
    prety, materialy: [...materialy.values()], przekroje: [...przekroje.values()],
    zwolnienia: m.prety.filter((p) => m.zwolnienia.some((z) => z.prety.includes(p.nr))).map((p) => ({ nazwa: `Zwolnienie ${p.nr}`, od: koniec(p.nr, 'poczatek'), do: koniec(p.nr, 'koniec') })),
    przypadki: wPrzypadkach, kombinacje: m.kombinacje.map((k) => ({ nr: k.nr, nazwa: k.nazwa, skladniki: k.skladniki.map((s): [number, number] => [s.przypadek, s.razy]) })), sily: [],
  };
}

const NAJWIECEJ_LINII = 3;

export function wczytajStr(plik: string | Uint8Array, nazwa = 'Model z Robota'): Wczytane<UkladZPliku> {
  const model = czytajStr(plik instanceof Uint8Array ? dekoduj(plik) : plik);

  if (!model || model.prety.length === 0) return nieudane('To nie jest plik tekstowy .str z prętami.');
  const uwagi = zbierajUwagi();
  const odczyt = wczytajRobot(strDoRobota(model, nazwa, uwagi));
  const niezrozumiane = model.niezrozumiane.slice(0, NAJWIECEJ_LINII).map((n) => ({ poziom: 'ostrzezenie' as const, pole: '', tresc: `Linia ${n.linia}: „${n.tekst}”. ${n.powod}` }));
  const reszta = model.niezrozumiane.length - NAJWIECEJ_LINII;
  const ile = reszta > 0 ? [{ poziom: 'ostrzezenie' as const, pole: '', tresc: `Nie rozumiemy jeszcze ${reszta} innych linii pliku.` }] : [];
  const wlasne = [...uwagi.lista(), ...niezrozumiane, ...ile];
  const zOdczytu = odczyt.uwagi.filter((u) => !u.tresc.startsWith('Model nie był w Robocie policzony'));

  return odczyt.ok ? { ok: true, wartosc: odczyt.wartosc, uwagi: [...wlasne, ...zOdczytu] } : { ok: false, uwagi: [...wlasne, ...zOdczytu] };
}
