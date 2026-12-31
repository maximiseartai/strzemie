/** Model i siły z Robota jako układ Strzemienia. */
import type { IdOddzialywania, Wczytane, WierszSil, Wiez } from '@strzemie/silnik';
import {
  jestKlimatyczne, JEDEN_NARAZ, zRelacja,
  katyKierunku, OGRANICZENIA, osiePreta, RUCHY, wiersz as os, zUklad, type KoniecPreta, type ObciazenieUkladu, type PodporaWezla, type Ruch, type Uklad, type Wektor, type Wezel,
} from '@strzemie/uklady';
import { dlugosc, iloczyn, jednostkowy, obrotPrzekroju, razy, zZwPionie } from '../osie.ts';
import { nazwy } from '../nazwy.ts';
import type { UkladZPliku } from '../saf/odczyt.ts';
import { nieudane, zbierajUwagi, type Uwagi } from '../wynik.ts';
import { goraRobota, jestZero, NATURY, zRobot, type RekordRobota, type Robot } from './surowy.ts';

/** Nasze ruchy w kolejności Robota: UX, UY, UZ, RX, RY, RZ. */
const RUCHY_ROBOTA = ['x', 'z', 'y', 'wokolX', 'wokolZ', 'wokolY'] as const satisfies readonly Ruch[];

const KONCE_ROBOTA = ['wzdluz', 'bok', 'pion', 'skret', 'obrot', 'obrotWBok'] as const satisfies readonly (keyof KoniecPreta)[];

export function wczytajRobot(json: unknown): Wczytane<UkladZPliku> {
  const plik = zRobot.safeParse(json);

  if (!plik.success) return nieudane('To nie jest plik zapisany skryptem strzemie_robot.py.');
  const r = plik.data;
  const uwagi = zbierajUwagi();
  const nPrzekrojow = nazwy();
  const nMaterialow = nazwy();

  const wezly = new Map(r.wezly.map((w): [number, Wezel] => {
    const [x, y, z] = zZwPionie([w.x, w.y, w.z]);
    const p = r.podpory.find((q) => q.nazwa === w.podpora);

    return [w.nr, { id: String(w.nr), x, y, z, ...(p && { podpora: { wiezy: wiezyRobota(p) } }) }];
  }));

  for (const p of r.podpory) {
    if (p.obrot.some((k) => k !== 0)) uwagi.dodaj('ostrzezenie', 'Podpora jest w Robocie obrócona. Czytamy ją bez obrotu, więc popraw ją ręcznie.', p.nazwa);

    if (p.jednostronna) uwagi.dodaj('ostrzezenie', 'Podpora trzyma w Robocie tylko w jedną stronę. Czytamy ją jako zwykłą.', p.nazwa);
  }

  const zwolnienia = new Map(r.zwolnienia.map((z) => [z.nazwa, { koniecOd: koniecRobota(z.od, z.nazwa, uwagi), koniecDo: koniecRobota(z.do, z.nazwa, uwagi) }]));

  const uzyte = r.prety.filter((p) => {
    const jest = wezly.has(p.od) && wezly.has(p.do) && r.przekroje.some((q) => q.nazwa === p.przekroj && q.AX > 0 && q.IY > 0) && r.materialy.some((m) => m.nazwa === p.material);

    if (!jest) uwagi.dodaj('ostrzezenie', 'Pręt nie ma w Robocie przekroju albo materiału i jest pominięty.', String(p.nr));

    return jest;
  });

  if (uzyte.length === 0) return { ok: false, uwagi: [...uwagi.lista(), ...nieudane('W modelu nie ma żadnego pręta, który umiemy odczytać.').uwagi] };

  const prety = uzyte.map((p): Uklad['prety'][number] => {
    const [a, b] = [wezly.get(p.od)!, wezly.get(p.do)!];
    const obrot = obrotPrzekroju(a, b, zZwPionie(goraRobota(a, b, p.gamma))) ?? 0;
    const z = p.zwolnienie === null ? undefined : zwolnienia.get(p.zwolnienie);

    return {
      id: String(p.nr), od: a.id, do: b.id, przekroj: nPrzekrojow.dla(p.przekroj!), material: nMaterialow.dla(p.material!), ...(obrot !== 0 && { obrot }), ...(p.kratownica && { praca: 'osiowa' }),
      ...(z?.koniecOd && { koniecOd: z.koniecOd }), ...(z?.koniecDo && { koniecDo: z.koniecDo }),
    };
  });

  const materialy = r.materialy.filter((m) => nMaterialow.zna(m.nazwa)).map((m): Uklad['materialy'][number] => {
    const klasa = /C\s*(\d+)\s*\/\s*(\d+)/i.exec(m.nazwa);
    const beton = klasa && r.przekroje.some((q) => q.prostokat ?? q.teowy) ? `C${klasa[1]}/${klasa[2]}` : null;
    const zwykly = { id: nMaterialow.dla(m.nazwa), rodzaj: 'wlasny' as const, nazwa: m.nazwa.slice(0, 80), E: m.E / 1e6, ...(m.G > 0 && { G: m.G / 1e6 }), alfaT: m.LX, ciezar: m.RO / 1000 };

    if (beton === null) return zwykly;
    const wynik = zUklad.shape.materialy.element.safeParse({ id: zwykly.id, rodzaj: 'beton', beton, kruszywo: 16, ciezar: m.RO / 1000 });

    return wynik.success ? wynik.data : zwykly;
  });

  const przekroje = r.przekroje.filter((p) => nPrzekrojow.zna(p.nazwa)).map((p): Uklad['przekroje'][number] => {
    const id = nPrzekrojow.dla(p.nazwa);
    const mm = (v: number) => Math.round(v * 1e6) / 1e3;

    if (p.prostokat) return { id, rodzaj: 'ksztalt', ksztalt: { ksztalt: 'prostokat', b: mm(p.prostokat[0]!), h: mm(p.prostokat[1]!) } };

    if (p.teowy) {
      const [bw, h, bf, hf] = p.teowy.map(mm) as [number, number, number, number];

      return { id, rodzaj: 'ksztalt', ksztalt: { ksztalt: 'teowy', bw, h, bf, hf, polka: 'gora' } };
    }

    return { id, rodzaj: 'wlasny', nazwa: p.nazwa.slice(0, 80), A: p.AX * 1e4, I: p.IY * 1e8, ...(p.IZ > 0 && { Ibok: p.IZ * 1e8 }), ...(p.IX > 0 && { J: p.IX * 1e8 }) };
  });

  const przypadki: Uklad['przypadki'] = [];
  const obciazenia: ObciazenieUkladu[] = [];
  const naPretach: NaPretach = { wezly, prety: new Map(prety.map((p) => [Number(p.id), p])), ciezar: ciezary(r) };

  for (const c of r.przypadki) {
    const id = String(c.nr);

    const calyCiezar = (q: RekordRobota) => q.typ === 'I_LRT_DEAD' && q.wartosci.I_DRV_Z === -1 && (q.wartosci.I_DRV_COEFF ?? 1) === 1 && !q.wartosci.I_DRV_X && !q.wartosci.I_DRV_Y
      && (!!q.wartosci.I_DRV_ENTIRE_STRUCTURE || r.prety.every((p) => q.obiekty.includes(p.nr)));

    const [ciezar, ...drugie] = c.rekordy.filter(calyCiezar);
    const dzialanie = (NATURY as Record<string, IdOddzialywania>)[c.natura ?? ''] ?? 'A';
    przypadki.push(zRelacja({ id, nazwa: (c.nazwa || `Przypadek ${c.nr}`).slice(0, 80), ...(ciezar && { ciezarWlasny: true }) }, dzialanie, jestKlimatyczne(dzialanie) ? JEDEN_NARAZ[dzialanie] : { dowolnie: true }));
    const zwykle = c.rekordy.filter((q) => q !== ciezar);

    if (drugie.length > 0) uwagi.dodaj('ostrzezenie', 'Ciężar własny jest w tym przypadku więcej niż raz. Liczymy każdy, tak jak Robot.', c.nazwa);
    zwykle.forEach((q, i) => obciazenia.push(...obciazenieRobota(q, naPretach, uwagi).map((o, k) => ({ ...o, id: `${id}-${i + 1}${k > 0 ? `-${k + 1}` : ''}`, przypadek: id }) as ObciazenieUkladu)));
  }

  if (new Set(przypadki.flatMap((p) => p.grupa ?? [])).size < przypadki.filter((p) => p.grupa !== undefined).length) uwagi.dodaj('informacja', 'Z układów śniegu i z układów wiatru działa u nas jeden naraz.');

  if (przypadki.length === 0) przypadki.push({ id: '1', nazwa: 'Bez obciążeń', dzialanie: 'G' });

  const kombinacje = r.kombinacje.map((k) => ({
    id: String(k.nr), nazwa: k.nazwa.slice(0, 80), mnozniki: Object.fromEntries(k.skladniki.filter(([c]) => r.przypadki.some((p) => p.nr === c)).map(([c, m]) => [String(c), m])),
  }));

  const wPretach = new Set(prety.flatMap((p) => [p.od, p.do]));

  const wynik = zUklad.safeParse({
    rodzaj: 'uklad', wersja: 2, nazwa: (r.nazwa || 'Model z Robota').slice(0, 120), ...(r.plaska && { ruchy: [...OGRANICZENIA.plaski] }), wezly: [...wezly.values()].filter((w) => wPretach.has(w.id)), materialy, przekroje, prety,
    przypadki, obciazenia, ...(kombinacje.length > 0 && { kombinacje }),
  } satisfies Uklad);

  if (!wynik.success) return { ok: false, uwagi: [...uwagi.lista(), ...wynik.error.issues.slice(0, 5).map((i) => ({ poziom: 'blad' as const, pole: '', tresc: i.message }))] };

  if (r.sily.length === 0) uwagi.dodaj('informacja', 'Model nie był w Robocie policzony, więc plik nie ma jego sił.');

  const dlugosci = new Map(prety.map((p) => {
    const [a, b] = [p.od, p.do].map((w) => wezly.get(Number(w))!) as [Wezel, Wezel];

    return [Number(p.id), Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)];
  }));

  const sily = r.sily.flatMap((s): WierszSil[] => {
    const [pret, przypadek, t, FX, FY, FZ, MX, MY, MZ] = s as [number, number, number, number, number, number, number, number, number];
    const L = dlugosci.get(pret);

    if (L === undefined) return [];

    // Robot podaje działanie lewej części na prawą: N dodatnie ściska, a momenty wokół x i z kręcą odwrotnie niż nasze.
    return [{ pret: String(pret), przypadek: String(przypadek), x: t * L, N: -FX / 1000, V: FZ / 1000, M: MY / 1000, T: -MX / 1000, Vbok: FY / 1000, Mbok: -MZ / 1000 }];
  });

  return { ok: true, wartosc: { uklad: wynik.data, sily, czesci: new Map(prety.map((p) => [p.id, [p.id]])) }, uwagi: uwagi.lista() };
}

function wiezyRobota(p: Robot['podpory'][number]): PodporaWezla['wiezy'] {
  return Object.fromEntries(RUCHY.map((r): [Ruch, Wiez] => {
    const i = RUCHY_ROBOTA.indexOf(r);

    return [r, p.stale[i] ? 'zablokowany' : p.sprezyny[i]! > 0 ? { sztywnosc: p.sprezyny[i]! / 1000 } : 'wolny'];
  })) as PodporaWezla['wiezy'];
}

function koniecRobota({ stan, sprezyny }: Robot['zwolnienia'][number]['od'], kto: string, uwagi: Uwagi): KoniecPreta | undefined {
  const k: KoniecPreta = {};
  stan.forEach((s, i) => {
    if (s === 'I_BERV_NONE') return;

    if (s !== 'I_BERV_STD' && s !== 'I_BERV_ELASTIC') uwagi.dodaj('ostrzezenie', 'Zwolnienie działa w Robocie jednostronnie albo nieliniowo. Czytamy je jako zwykły przegub.', kto);
    k[KONCE_ROBOTA[i]!] = s === 'I_BERV_ELASTIC' && sprezyny[i]! > 0 ? { sztywnosc: sprezyny[i]! / 1000 } : 'wolny';
  });

  return Object.keys(k).length > 0 ? k : undefined;
}

/** kN/m na każdy pręt. */
const ciezary = (r: Robot): Map<number, number> => new Map(r.prety.map((p) => [p.nr, ((r.przekroje.find((q) => q.nazwa === p.przekroj)?.AX ?? 0) * (r.materialy.find((m) => m.nazwa === p.material)?.RO ?? 0)) / 1000]));

interface NaPretach {
  wezly: ReadonlyMap<number, Wezel>;
  prety: ReadonlyMap<number, Uklad['prety'][number]>;
  ciezar: ReadonlyMap<number, number>;
}

type BezNazwy<T> = T extends unknown ? Omit<T, 'id' | 'przypadek'> : never;

type Czesc = BezNazwy<ObciazenieUkladu>;

/** Siła skierowana w dół ma u nas dodatnią wartość, więc kierunek w górę odwracamy razem ze znakiem. */
function zeZnakiem(v: Wektor): { P: number; kat: number; pochylenie: number } {
  const znak = v[1] > 0 ? -1 : 1;

  return { P: znak * dlugosc(v), ...katyKierunku(razy(jednostkowy(v), znak)) };
}

function obciazenieRobota({ typ, obiekty, wartosci: w }: RekordRobota, { wezly, prety, ciezar }: NaPretach, uwagi: Uwagi): Czesc[] {
  const wektor = (...n: [string, string, string]): Wektor => zZwPionie(n.map((k) => (w[k] ?? 0) / 1000) as unknown as Wektor);
  const wWezlach = (f: (wezel: string) => Czesc[]) => obiekty.flatMap((n) => (wezly.has(n) ? f(String(n)) : []));

  const naPretach = (f: (p: Uklad['prety'][number], L: number) => Czesc[]) => (obiekty.length > 0 ? obiekty : [...prety.keys()]).flatMap((n) => {
    const p = prety.get(n);

    if (!p) return [];
    const [a, b] = [wezly.get(Number(p.od))!, wezly.get(Number(p.do))!];

    return f(p, Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
  });

  const wzgledem = (lokalnie: boolean) => (lokalnie ? { wzgledem: 'preta' as const } : {});

  switch (typ) {
    case 'I_LRT_DEAD': {
      const v = zZwPionie([w.I_DRV_X ?? 0, w.I_DRV_Y ?? 0, w.I_DRV_Z ?? 0].map((k) => k * (w.I_DRV_COEFF ?? 1)) as unknown as Wektor);

      return jestZero(v) ? [] : naPretach((p, L) => {
        const { P, ...k } = zeZnakiem(v);
        const q = P * ciezar.get(Number(p.id))!;

        return [{ rodzaj: 'liniowe', prety: [p.id], x1: 0, x2: L, q1: q, q2: q, ...k }];
      });
    }

    case 'I_LRT_NODE_FORCE': {
      const [f, m] = [wektor('I_NFRV_FX', 'I_NFRV_FY', 'I_NFRV_FZ'), wektor('I_NFRV_CX', 'I_NFRV_CY', 'I_NFRV_CZ')];

      return wWezlach((wezel) => [
        ...(jestZero(f) ? [] : [{ rodzaj: 'silaWezla' as const, wezel, ...zeZnakiem(f) }]),
        // Dodatni moment w dokumencie kręci zgodnie z zegarem, czyli przeciwnie do osi z i y.
        ...(jestZero(m) ? [] : [{ rodzaj: 'momentWezla' as const, wezel, M: dlugosc(m), ...katyKierunku([m[0], m[2], -m[1]]) }]),
      ]);
    }

    case 'I_LRT_NODE_DISPLACEMENT': {
      const u = zZwPionie(['UX', 'UY', 'UZ'].map((k) => (w[`I_NDRV_${k}`] ?? 0) * 1000) as unknown as Wektor);
      const o = zZwPionie(['RX', 'RY', 'RZ'].map((k) => (w[`I_NDRV_${k}`] ?? 0) * 1000) as unknown as Wektor);

      return wWezlach((wezel) => [{ rodzaj: 'osiadanie', wezel, ruch: Object.fromEntries([...u, ...o].flatMap((v, i) => (v !== 0 ? [[RUCHY[i]!, v]] : []))) }]);
    }

    case 'I_LRT_BAR_UNIFORM': {
      const v = wektor('I_BURV_PX', 'I_BURV_PY', 'I_BURV_PZ');

      return jestZero(v) ? [] : naPretach((p, L) => {
        const { P, ...k } = zeZnakiem(v);

        return [{ rodzaj: 'liniowe', prety: [p.id], x1: 0, x2: L, q1: P, q2: P, ...k, ...wzgledem(!!w.I_URV_LOCAL_SYSTEM), ...(w.I_URV_PROJECTED && { naRzut: true }) }];
      });
    }

    case 'I_LRT_BAR_TRAPEZOIDALE': {
      const [a, b] = [wektor('I_BTRV_PX1', 'I_BTRV_PY1', 'I_BTRV_PZ1'), wektor('I_BTRV_PX2', 'I_BTRV_PY2', 'I_BTRV_PZ2')];

      return naPretach((p, L) => {
        const m = w.I_BTRV_RELATIVE ? L : 1;
        const [x1, x2] = [m * (w.I_BTRV_X1 ?? 0), m * (w.I_BTRV_X2 ?? 0)];

        // Każda składowa zmienia się osobno, więc kierunek nie musi być stały.
        return ([0, 1, 2] as const).flatMap((i): Czesc[] => {
          if (a[i] === 0 && b[i] === 0) return [];
          const { P, ...k } = zeZnakiem([Number(i === 0), Number(i === 1), Number(i === 2)]);

          return [{ rodzaj: 'liniowe', prety: [p.id], x1: Math.min(x1, x2), x2: Math.max(x1, x2), q1: P * (x1 <= x2 ? a[i] : b[i]), q2: P * (x1 <= x2 ? b[i] : a[i]), ...k, ...wzgledem(!!w.I_BTRV_LOCAL), ...(w.I_BTRV_PROJECTION && { naRzut: true }) }];
        });
      });
    }

    case 'I_LRT_BAR_FORCE_CONCENTRATED': {
      const [f, m] = [wektor('I_BFCRV_FX', 'I_BFCRV_FY', 'I_BFCRV_FZ'), wektor('I_BFCRV_CX', 'I_BFCRV_CY', 'I_BFCRV_CZ')];
      const lokalnie = !!w.I_BFCRV_LOC;

      return naPretach((p, L) => {
        const x = Math.min((w.I_BFCRV_X ?? 0) * (w.I_BFCRV_REL ? L : 1), L);
        const { osie } = osiePreta(wezly.get(Number(p.od))!, wezly.get(Number(p.do))!, p.obrot);
        const [T, bok, pion] = lokalnie ? m : [iloczyn(m, os(osie, 0)), iloczyn(m, os(osie, 1)), iloczyn(m, os(osie, 2))];
        const naPrecie = { prety: [p.id], x };

        return [
          ...(jestZero(f) ? [] : [{ ...naPrecie, rodzaj: 'sila' as const, ...zeZnakiem(f), ...wzgledem(lokalnie) }]), ...(T === 0 ? [] : [{ ...naPrecie, rodzaj: 'skrecajacy' as const, T }]),
          ...(pion === 0 ? [] : [{ ...naPrecie, rodzaj: 'moment' as const, M: -pion, wzgledem: 'preta' as const }]), ...(bok === 0 ? [] : [{ ...naPrecie, rodzaj: 'moment' as const, M: -bok, kat: 90, wzgledem: 'preta' as const }]),
        ];
      });
    }

    case 'I_LRT_BAR_THERMAL':
      if (w.I_BTRV_TY || w.I_BTRV_TZ) uwagi.dodaj('ostrzezenie', 'Nierównego ogrzania pręta nie wczytujemy, bo nie wiemy, którą stronę Robot uważa za cieplejszą. Wczytaliśmy samo ogrzanie równomierne.');

      return naPretach((p) => [{ rodzaj: 'temperatura', prety: [p.id], roznica: 0, rownomierna: w.I_BTRV_TX ?? 0 }]);
    default:
      uwagi.dodaj('ostrzezenie', 'Tego rodzaju obciążenia z Robota nie umiemy wczytać, więc go nie ma.', typ);

      return [];
  }
}
