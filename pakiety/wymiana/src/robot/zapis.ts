/** Układ Strzemienia jako plik, z którego `strzemie_robot.py` buduje model w Robocie. */
import { PROFILE, trzyma, type Wczytane, type Wiez } from '@strzemie/silnik';
import { kierunekSily, osMomentu, RUCHY, type KoniecPreta, type Ruch, type Uklad, type Wektor } from '@strzemie/uklady';
import { dlugosc, naZwPionie, razy } from '../osie.ts';
import { doZapisu, momentWPrecie, naOsie, rozlozNaPrety, silaWPrecie, wiezyWPrzestrzeni } from '../skladowe.ts';
import { zbierajUwagi } from '../wynik.ts';
import { gammaRobota, NATURY, type RekordRobota, type Robot } from './surowy.ts';

const RUCHY_ROBOTA = ['x', 'z', 'y', 'wokolX', 'wokolZ', 'wokolY'] as const satisfies readonly Ruch[];
const KONCE_ROBOTA = ['wzdluz', 'bok', 'pion', 'skret', 'obrot', 'obrotWBok'] as const satisfies readonly (keyof KoniecPreta)[];
const PLASKI = ['x', 'y', 'wokolZ'] as const satisfies readonly Ruch[];

export interface ZapisRobota {
  robot: Robot;
  /** Pod jakim numerem stoi w Robocie każdy nasz pręt i przypadek. */
  prety: Map<string, number>;
  przypadki: Map<string, number>;
}

export function zapiszRobot(dokument: Uklad): Wczytane<ZapisRobota> {
  const uklad = doZapisu(dokument);
  const uwagi = zbierajUwagi();
  const plaska = uklad.ruchy !== undefined && uklad.ruchy.length === PLASKI.length && PLASKI.every((r) => uklad.ruchy!.includes(r));
  if (uklad.laczniki?.length) uwagi.dodaj('blad', 'Belek, które leżą na sobie i mają wspólne samo ugięcie, do Robota nie zapiszemy.');
  if (uklad.scinanie) uwagi.dodaj('informacja', 'Sprawdź w Robocie, czy ścinanie wygina pręty, bo ustawia się to w nim osobno.');
  if (uklad.elementy?.length) uwagi.dodaj('informacja', 'Zbrojenie nie idzie do Robota, tylko sam układ i obciążenia.');
  const rozlozone = rozlozNaPrety(uklad);
  if (!rozlozone.ok) return { ok: false, uwagi: [...uwagi.lista(), ...rozlozone.uwagi] };

  for (const { poziom, tresc } of rozlozone.uwagi) uwagi.dodaj(poziom, tresc);

  const { model } = rozlozone.wynik;
  const numery = <T extends { id: string }>(lista: readonly T[], od = 1) => new Map(lista.map((v, i) => [v.id, i + od]));
  const [nWezla, nPreta, nPrzypadku] = [numery(uklad.wezly), numery(uklad.prety), numery(uklad.przypadki)];
  const wezel = new Map(uklad.wezly.map((w) => [w.id, w]));
  const sprezyna = (w: Wiez | undefined) => (typeof w === 'object' ? w.sztywnosc * 1000 : 0);

  const podpory: Robot['podpory'] = [];
  const wezly = uklad.wezly.map((w): Robot['wezly'][number] => {
    const [x, y, z] = naZwPionie([w.x, w.y, w.z]);
    if ([w.podpora?.obrot?.x, w.podpora?.obrot?.y, w.podpora?.obrot?.z].some((k) => k)) uwagi.dodaj('blad', 'Podpory pod kątem innym niż wielokrotność 90° do Robota nie zapiszemy.', w.id);
    const wiezy = plaska ? w.podpora?.wiezy : wiezyWPrzestrzeni(uklad, w);
    const podpora = wiezy && Object.values(wiezy).some(trzyma) ? `Podpora ${w.id}` : null;
    if (wiezy && podpora) podpory.push({ nazwa: podpora, stale: RUCHY_ROBOTA.map((r) => wiezy[r] === 'zablokowany'), sprezyny: RUCHY_ROBOTA.map((r) => sprezyna(wiezy[r])), obrot: [0, 0, 0] });
    return { nr: nWezla.get(w.id)!, x, y, z, podpora };
  });

  const materialy = new Map<string, Robot['materialy'][number]>();
  const przekroje = new Map<string, Robot['przekroje'][number]>();
  const zwolnienia: Robot['zwolnienia'] = [];
  const koniec = (k: KoniecPreta | undefined): Robot['zwolnienia'][number]['od'] => ({
    stan: KONCE_ROBOTA.map((r) => { const w = k?.[r] ?? 'zablokowany'; return w === 'zablokowany' ? 'I_BERV_NONE' : w === 'wolny' ? 'I_BERV_STD' : 'I_BERV_ELASTIC'; }), sprezyny: KONCE_ROBOTA.map((r) => sprezyna(k?.[r])),
  });
  const prety = model.prety.map(({ dane: p, cechy: c }): Robot['prety'][number] => {
    const zrodlo = uklad.przekroje.find((q) => q.id === p.przekroj)!;
    const m = uklad.materialy.find((q) => q.id === p.material);
    // Sama sztywność nie ma materiału, więc E = 210 GPa, a pole i momenty dobieramy do EA i EI.
    const [E, G] = zrodlo.rodzaj === 'sztywnosc' ? [210e6, 210e6 / 2.6] : [c.E, c.G];
    const [A, I, Ibok, J] = zrodlo.rodzaj === 'sztywnosc' ? [c.EA / E, c.I / E, c.Ibok / E, c.GJ / G] : [c.A, c.I, c.Ibok, c.J];
    const material = zrodlo.rodzaj === 'sztywnosc' ? `Typ ${zrodlo.id}` : m!.rodzaj === 'beton' ? m!.beton : m!.id;
    materialy.set(material, { nazwa: material, E: E * 1000, G: G * 1000, RO: (c.ciezar / A) * 1000, LX: c.alfaT });
    const nazwa = `${zrodlo.id} ${material}`;
    if (!przekroje.has(nazwa)) {
      const k = zrodlo.rodzaj === 'ksztalt' ? zrodlo.ksztalt : null;
      przekroje.set(nazwa, {
        nazwa, material, AX: A, IX: J, IY: I, IZ: Ibok, ...(k?.ksztalt === 'prostokat' && { prostokat: [k.b / 1000, k.h / 1000] }),
        ...(zrodlo.rodzaj === 'wlasny' && zrodlo.nazwa && PROFILE.has(zrodlo.nazwa) && { profil: zrodlo.nazwa }),
        ...(k?.ksztalt === 'teowy' && k.polka === 'gora' && { teowy: [k.bw / 1000, k.h / 1000, k.bf / 1000, k.hf / 1000] }),
      });
    }
    const przegub = p.koniecOd ?? p.koniecDo ? `Przegub ${p.id}` : null;
    if (przegub) zwolnienia.push({ nazwa: przegub, od: koniec(p.koniecOd), do: koniec(p.koniecDo) });
    return {
      nr: nPreta.get(p.id)!, od: nWezla.get(p.od)!, do: nWezla.get(p.do)!, gamma: gammaRobota(wezel.get(p.od)!, wezel.get(p.do)!, p.obrot), kratownica: p.praca === 'osiowa', przekroj: nazwa, material, zwolnienie: przegub,
    };
  });

  const rekordy = new Map<string, RekordRobota[]>(uklad.przypadki.map((c) => [c.id, c.ciezarWlasny ? [{ typ: 'I_LRT_DEAD', obiekty: [], wartosci: { I_DRV_Z: -1, I_DRV_COEFF: 1, I_DRV_ENTIRE_STRUCTURE: 1 } }] : []]));
  const N = (v: Wektor, nazwy: readonly [string, string, string]) => Object.fromEntries(v.flatMap((c, i) => (c !== 0 ? [[nazwy[i as 0], c * 1000]] : [])));
  for (const { obciazenie: o, pret, x1, x2, s1, s2 } of rozlozone.obciazenia) {
    const obiekty = [nPreta.get(pret)!];
    const p = uklad.prety.find((q) => q.id === pret)!;
    const { L } = model.prety[model.numerPreta.get(pret)!]!;
    const f = naOsie(p, wezel, s1, s2);
    const [m1, m2] = [momentWPrecie(s1), momentWPrecie(s2)];
    const cel = rekordy.get(o.przypadek)!;
    if (x1 === x2) {
      // Moment jest zawsze w osiach pręta, więc siła obok niego też.
      const lokalnie = f.lokalnie || dlugosc(m1) > 0;
      cel.push({ typ: 'I_LRT_BAR_FORCE_CONCENTRATED', obiekty, wartosci: { ...N(lokalnie ? silaWPrecie(s1) : f.v1, ['I_BFCRV_FX', 'I_BFCRV_FY', 'I_BFCRV_FZ']), ...N(m1, ['I_BFCRV_CX', 'I_BFCRV_CY', 'I_BFCRV_CZ']), I_BFCRV_X: x1, I_BFCRV_LOC: Number(lokalnie) } });
      continue;
    }
    if (dlugosc(m1) > 0 || dlugosc(m2) > 0) uwagi.dodaj('blad', 'Rozłożonego momentu do Robota nie zapiszemy.', o.nazwa || o.id);
    if (x1 === 0 && x2 === L && f.v1.every((v, i) => v === f.v2[i as 0])) cel.push({ typ: 'I_LRT_BAR_UNIFORM', obiekty, wartosci: { ...N(f.v1, ['I_BURV_PX', 'I_BURV_PY', 'I_BURV_PZ']), I_URV_LOCAL_SYSTEM: Number(f.lokalnie) } });
    else cel.push({ typ: 'I_LRT_BAR_TRAPEZOIDALE', obiekty, wartosci: { ...N(f.v1, ['I_BTRV_PX1', 'I_BTRV_PY1', 'I_BTRV_PZ1']), I_BTRV_X1: x1, ...N(f.v2, ['I_BTRV_PX2', 'I_BTRV_PY2', 'I_BTRV_PZ2']), I_BTRV_X2: x2, I_BTRV_LOCAL: Number(f.lokalnie) } });
  }
  for (const o of uklad.obciazenia) {
    const cel = rekordy.get(o.przypadek)!;
    if (o.rodzaj === 'silaWezla') cel.push({ typ: 'I_LRT_NODE_FORCE', obiekty: [nWezla.get(o.wezel)!], wartosci: N(naZwPionie(razy(kierunekSily(o), o.P)), ['I_NFRV_FX', 'I_NFRV_FY', 'I_NFRV_FZ']) });
    if (o.rodzaj === 'momentWezla') cel.push({ typ: 'I_LRT_NODE_FORCE', obiekty: [nWezla.get(o.wezel)!], wartosci: N(naZwPionie(razy(osMomentu(o), o.M)), ['I_NFRV_CX', 'I_NFRV_CY', 'I_NFRV_CZ']) });
    if (o.rodzaj === 'temperatura') {
      if (o.roznica || o.roznicaBok) uwagi.dodaj('blad', 'Nierównego ogrzania pręta do Robota nie zapiszemy.', o.nazwa || o.id);
      if (o.rownomierna) cel.push({ typ: 'I_LRT_BAR_THERMAL', obiekty: o.prety.map((id) => nPreta.get(id)!), wartosci: { I_BTRV_TX: o.rownomierna } });
    }
    if (o.rodzaj === 'osiadanie') {
      const [u, k] = [RUCHY.slice(0, 3), RUCHY.slice(3)].map((r) => naZwPionie(r.map((q) => (o.ruch[q] ?? 0) / 1000) as unknown as Wektor)) as [Wektor, Wektor];
      cel.push({ typ: 'I_LRT_NODE_DISPLACEMENT', obiekty: [nWezla.get(o.wezel)!], wartosci: Object.fromEntries([...u, ...k].flatMap((v, i) => (v !== 0 ? [[`I_NDRV_${['UX', 'UY', 'UZ', 'RX', 'RY', 'RZ'][i]!}`, v]] : []))) });
    }
  }
  if (uwagi.saBledy()) return { ok: false, uwagi: uwagi.lista() };
  const natura = (d: string) => Object.entries(NATURY).find(([, n]) => n === (d === 'sniegGory' ? 'snieg' : d))?.[0] ?? 'I_CN_EXPLOATATION';
  return {
    ok: true, uwagi: uwagi.lista(), wartosc: {
      prety: nPreta, przypadki: nPrzypadku,
      robot: {
        rodzaj: 'robot', wersja: 1, nazwa: uklad.nazwa, plaska, wezly, podpory, prety, materialy: [...materialy.values()], przekroje: [...przekroje.values()], zwolnienia,
        przypadki: uklad.przypadki.map((c) => ({ nr: nPrzypadku.get(c.id)!, nazwa: c.nazwa || c.id, natura: natura(c.dzialanie), rekordy: rekordy.get(c.id)! })),
        kombinacje: (uklad.kombinacje ?? []).map((k, i) => ({ nr: uklad.przypadki.length + 1 + i, nazwa: k.nazwa || k.id, skladniki: Object.entries(k.mnozniki).map(([c, m]) => [nPrzypadku.get(c)!, m]) })),
        sily: [],
      },
    },
  };
}
