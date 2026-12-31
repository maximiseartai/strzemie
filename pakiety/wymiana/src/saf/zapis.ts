/** Układ zapisany w SAF, czyli w pliku Excela, który czytają między innymi SCIA, RFEM, AxisVM i SOFiSTiK. */
import { sztywnosc, trzyma, type IdOddzialywania, type Wczytane, type WierszSil, type Wiez } from '@strzemie/silnik';
import {
  kierunekSily, osMomentu, RUCHY, wiersz as os, type Material, type PodporaWezla, type Ruch, type Uklad,
} from '@strzemie/uklady';
import { dlugosc, naZwPionie, razy } from '../osie.ts';
import { doZapisu, momentWPrecie, naOsie, rozlozNaPrety, wiezyWPrzestrzeni, type NaPrecie } from '../skladowe.ts';
import { zbierajUwagi, type Uwagi } from '../wynik.ts';
import { zapiszXlsx } from '../xlsx.ts';
import { arkusz, G, RODZAJE_ZMIENNYCH, RUCH_KONCA, WERSJA_SAF, WIEZI_SAF, type Wiersz } from './arkusze.ts';
import { przekrojDoSaf, type PrzekrojSaf } from './przekroje.ts';

export interface ZapisSaf {
  bajty: Uint8Array<ArrayBuffer>;
  /** Pod jakimi nazwami stoi każdy nasz przypadek. Przypadek z ciężarem własnym i innymi obciążeniami jest w SAF dwoma. */
  przypadki: Map<string, string[]>;
}

const [KIERUNKI, MOMENTY] = [['X', 'Y', 'Z'], ['Mx', 'My', 'Mz']] as const;

/** @param sily wyniki z naszego silnika albo skądkolwiek indziej, dopisane do arkusza ResultInternalForce1D */
export async function zapiszSaf(dokument: Uklad, sily: readonly WierszSil[] = []): Promise<Wczytane<ZapisSaf>> {
  const uklad = doZapisu(dokument);
  const uwagi = zbierajUwagi();

  if (uklad.laczniki?.length) uwagi.dodaj('blad', 'SAF nie zapisze belek, które leżą na sobie i mają wspólne samo ugięcie.');
  const rozlozone = rozlozNaPrety(uklad);

  if (!rozlozone.ok) return { ok: false, uwagi: [...uwagi.lista(), ...rozlozone.uwagi] };

  for (const { poziom, tresc } of rozlozone.uwagi) uwagi.dodaj(poziom, tresc);

  const { model } = rozlozone.wynik;

  if (uklad.scinanie) uwagi.dodaj('informacja', 'SAF nie mówi, czy ścinanie wygina pręty. Ustaw to w drugim programie, inaczej siły będą się trochę różnić.');

  if (uklad.elementy?.length) uwagi.dodaj('informacja', 'SAF nie ma prętów zbrojeniowych, więc zbrojenie nie jest w tym pliku. Jest w pliku Strzemienia.');

  const przekroje = new Map<string, PrzekrojSaf & { nazwa: string }>();
  const materialy = new Map<string, Wiersz>();

  const prety = model.prety.map((p): Wiersz => {
    const { dane, cechy: c, osie } = p;
    const klucz = `${dane.przekroj}\n${dane.material}`;
    let s = przekroje.get(klucz);

    if (!s) {
      const zrodlo = uklad.przekroje.find((q) => q.id === dane.przekroj)!;
      const nazwa = przekroje.size > 0 && [...przekroje.values()].some((q) => q.nazwa === dane.przekroj) ? `${dane.przekroj} ${dane.material}` : dane.przekroj;

      if (zrodlo.rodzaj === 'sztywnosc') {
        // Zadanie podaje samą sztywność. Stal daje jej zwyczajne E, a przekrój dobieramy tak, żeby EI i EA się zgadzały.
        const [E, Gs] = [210e6, 210e6 / 2.6];
        const A = c.EA / E;
        materialy.set(nazwa, materialSaf(nazwa, { rodzaj: 'inny', E, G: Gs, alfaT: c.alfaT, ciezar: c.ciezar / A }));
        s = { nazwa, ...przekrojDoSaf(nazwa, nazwa, zrodlo, { ...c, A, I: c.I / E, Ibok: c.Ibok / E, J: c.GJ / Gs }, !uklad.ruchy, uwagi) };
      } else {
        const m = uklad.materialy.find((q) => q.id === dane.material)!;
        materialy.set(m.id, materialSaf(m.id, { ...c, ciezar: c.ciezar / c.A, rodzaj: m.rodzaj, klasa: m.rodzaj === 'beton' ? m.beton : undefined }));
        ostrzezOMateriale(m, uwagi);
        s = { nazwa, ...przekrojDoSaf(nazwa, m.id, zrodlo, c, !uklad.ruchy, uwagi) };
      }

      przekroje.set(klucz, s);
    }

    const [gx, gy, gz] = naZwPionie(os(osie, 1));

    return {
      Name: dane.id, Type: dane.praca ? 'TrussDiagonal' : 'General', 'Cross section': s.nazwa, Nodes: `${dane.od};${dane.do}`, Segments: 'Line', 'Begin node': dane.od, 'End node': dane.do,
      'Length [m]': p.L, 'Geometrical shape': 'Line', LCS: 'z by vector', 'LCS Rotation [deg]': 0, 'Coordinate X [m]': gx, 'Coordinate Y [m]': gy, 'Coordinate Z [m]': gz,
      'System line': 'Centre', 'Analysis Y Eccentricity of Beg Node [mm]': 0, 'Analysis Y Eccentricity of End Node [mm]': 0,
      'Analysis Z Eccentricity of Beg Node [mm]': 0, 'Analysis Z Eccentricity of End Node [mm]': 0, 'Behaviour in analysis': dane.praca ? 'Axial force only' : 'Standard',
    };
  });

  const nieruchome = RUCHY.filter((r) => uklad.ruchy && !uklad.ruchy.includes(r));
  const nazwaPodpory = (wezel: string) => `Sn ${wezel}`;

  const podpory = uklad.wezly.flatMap((w): Wiersz[] => {
    if (w.podpora && maZnaczacyObrot(w.podpora, nieruchome)) uwagi.dodaj('blad', 'SAF nie zna podpory pod kątem innym niż wielokrotność 90°.', w.id);
    const wiezy = wiezyWPrzestrzeni(uklad, w);

    if (!RUCHY.some((r) => trzyma(wiezy[r]))) return [];

    return [{ Name: nazwaPodpory(w.id), Type: 'Custom', 'Boundary condition': 'In node', Node: w.id, ...wiezySaf(RUCHY, (r) => wiezy[r]) }];
  });

  if (nieruchome.length > 0) uwagi.dodaj('informacja', 'W kierunkach, w których nasz układ się nie rusza, każdy węzeł dostał w pliku podporę.');

  const przeguby = uklad.prety.flatMap((p) => ([['Begin', p.koniecOd], ['End', p.koniecDo]] as const).flatMap(([gdzie, k]): Wiersz[] => (
    k && Object.keys(k).length > 0 ? [{ Name: `H ${p.id} ${gdzie}`, Member: p.id, Position: gdzie, ...wiezySaf(RUCHY, (r) => k[RUCH_KONCA[r]] ?? 'zablokowany') }] : [])));

  const obciazenia = zapiszObciazenia(uklad, rozlozone.obciazenia, new Map(model.prety.map((p) => [p.dane.id, { ...przekroje.get(`${p.dane.przekroj}\n${p.dane.material}`)!, L: p.L, hPrawdziwe: p.cechy.h, bPrawdziwe: p.cechy.b }])), nazwaPodpory);
  const przypadki = new Map<string, string[]>();
  const [grupy, wierszePrzypadkow]: [Wiersz[], Wiersz[]] = [[], []];

  for (const c of uklad.przypadki) {
    if (c.obustronny) uwagi.dodaj('ostrzezenie', 'Obciążenie działa w obie strony, a SAF zapisze tylko tę narysowaną.', c.id);
    const grupa = c.grupa === undefined ? `LG ${c.id}` : `LG jeden z ${c.grupa}`;
    const rodzaj = rodzajSaf(c.dzialanie);

    if (!grupy.some((g) => g['Name'] === grupa)) grupy.push({ Name: grupa, 'Load group type': rodzaj.grupa, Relation: c.grupa === undefined ? 'Standard' : 'Exclusive', 'Load type': rodzaj.zmienne });
    const maObciazenia = uklad.obciazenia.some((o) => o.przypadek === c.id);
    // Przypadek z ciężarem własnym drugi program liczy sam i często nie wpuszcza do niego nic więcej.
    const nazwy = [...(c.ciezarWlasny ? [maObciazenia ? `${c.id} ciężar` : c.id] : []), ...(maObciazenia || !c.ciezarWlasny ? [c.id] : [])];
    przypadki.set(c.id, nazwy);
    nazwy.forEach((Name, i) => wierszePrzypadkow.push({
      Name, Description: c.nazwa || undefined, 'Action type': rodzaj.grupa, 'Load group': grupa, 'Load type': c.ciezarWlasny && i === 0 ? 'Self weight' : rodzaj.przypadek,
      Duration: rodzaj.grupa === 'Variable' ? 'Short' : undefined,
    }));
  }

  // Siły w przypadku zapisanym jako dwa są sumą obu, więc w pliku należą do kombinacji.
  const razem = new Map([...przypadki].filter(([, n]) => n.length > 1).map(([id]) => [id, `${id} razem`]));

  const kombinacje = [
    ...[...razem].map(([id, nazwa]) => ({ id: nazwa, nazwa: '', mnozniki: { [id]: 1 } })), ...(uklad.kombinacje ?? []),
  ].map((k): Wiersz => {
    const w: Wiersz = { Name: k.id, Description: k.nazwa || undefined, Category: 'Not defined', Type: 'Linear' };
    Object.entries(k.mnozniki).flatMap(([id, m]) => przypadki.get(id)!.map((n) => [n, m] as const)).forEach(([n, m], i) => {
      Object.assign(w, { [`Load factor ${i + 1}`]: m, [`Multiplier ${i + 1}`]: 1, [`Load case name ${i + 1}`]: n });
    });

    return w;
  });

  if (uwagi.saBledy()) return { ok: false, uwagi: uwagi.lista() };

  const arkusze = [
    { nazwa: 'Project', wiersze: [['Name', uklad.nazwa]] },
    { nazwa: 'Model', wiersze: [
      ['Name', uklad.nazwa], ['Discipline', 'Load-bearing structure'], ['Source type', 'Structural analysis model'], ['Source application', 'Strzemię'], ['SAF Version', WERSJA_SAF],
      ['Global coordinate system', 'Z vertical'], ['LCS of cross-section', 'ZYX'], ['System of units', 'Metric'], ['National code', 'EC-PN-EN (Polish NA)'],
    ] },
    zNaglowkami('StructuralMaterial', [...materialy.values()]),
    zNaglowkami('StructuralCrossSection', [...przekroje.values()].map((p) => p.wiersz)),
    zNaglowkami('CompositeShapeDef', [...przekroje.values()].flatMap((p) => (p.obrys ? [p.obrys] : []))),
    zNaglowkami('StructuralPointConnection', uklad.wezly.map((w) => {
      const [x, y, z] = naZwPionie([w.x, w.y, w.z]);

      return { Name: w.id, 'Coordinate X [m]': x, 'Coordinate Y [m]': y, 'Coordinate Z [m]': z };
    })),
    zNaglowkami('StructuralCurveMember', prety),
    zNaglowkami('StructuralPointSupport', podpory),
    zNaglowkami('RelConnectsStructuralMember', przeguby),
    zNaglowkami('StructuralLoadGroup', grupy),
    zNaglowkami('StructuralLoadCase', wierszePrzypadkow),
    zNaglowkami('StructuralLoadCombination', kombinacje),
    ...Object.entries(obciazenia).map(([nazwa, wiersze]) => zNaglowkami(nazwa, wiersze)),
    zNaglowkami('ResultInternalForce1D', wynikiSaf(sily.map((s) => ({ ...s, przypadek: razem.get(s.przypadek) ?? s.przypadek })), new Set(kombinacje.map((k) => String(k.Name))))),
  ];

  return { ok: true, wartosc: { bajty: await zapiszXlsx(arkusze.filter((a) => a.wiersze.length > 0)), przypadki }, uwagi: uwagi.lista() };
}

/** Pusty arkusz znika, a nagłówki to wszystkie kolumny, których ktoś użył. */
const zNaglowkami = (nazwa: string, wiersze: readonly Wiersz[]) => (
  wiersze.length === 0 ? { nazwa, wiersze: [] } : arkusz(nazwa, [...new Set(wiersze.flatMap((w) => Object.keys(w).filter((k) => w[k] !== undefined)))], wiersze));

interface CechyMaterialu {
  rodzaj: 'beton' | 'wlasny' | 'inny';
  klasa?: string | undefined;
  /** kN/m² i kN/m³. */
  E: number;
  G: number;
  alfaT: number;
  ciezar: number;
}

const materialSaf = (Name: string, m: CechyMaterialu): Wiersz => ({
  Name, Type: m.rodzaj === 'beton' ? 'Concrete' : 'Other', Quality: m.klasa ?? Name, 'Unit mass [kg/m3]': (m.ciezar * 1000) / G, 'E modulus [MPa]': m.E / 1000, 'G modulus [MPa]': m.G / 1000,
  'Poisson Coefficient': m.E / (2 * m.G) - 1, 'Thermal expansion [1/K]': m.alfaT,
});

function ostrzezOMateriale(m: Material, uwagi: Uwagi): void {
  if (m.rodzaj === 'beton' && (m.betonZBadan || (m.wiek ?? 28) !== 28 || (m.rodzajKruszywa ?? 'kwarcyt') !== 'kwarcyt')) {
    uwagi.dodaj('informacja', 'SAF zapisze klasę betonu i jego moduł, ale nie wiek, kruszywo ani wyniki badań.', m.id);
  }
}

/** Obrót nic nie zmienia, gdy podpora trzyma tak samo we wszystkich kierunkach, które obraca. */
function maZnaczacyObrot({ obrot, wiezy }: PodporaWezla, nieruchome: readonly Ruch[]): boolean {
  if (!obrot || ![obrot.x, obrot.y, obrot.z].some((k) => (k ?? 0) % 360 !== 0)) return false;
  const jednakowe = (ruchy: readonly Ruch[]) => new Set(ruchy.filter((r) => !nieruchome.includes(r)).map((r) => sztywnosc(wiezy[r]))).size <= 1;

  return !(jednakowe(['x', 'y', 'z']) && jednakowe(['wokolX', 'wokolY', 'wokolZ']));
}

function wiezySaf(ruchy: readonly Ruch[], wiez: (r: Ruch) => Wiez): Wiersz {
  return Object.fromEntries(ruchy.flatMap((r) => {
    const [ruch, sztywnoscSaf] = WIEZI_SAF[r];
    const w = wiez(r);

    return typeof w === 'object' ? [[ruch, 'Flexible'], [sztywnoscSaf, w.sztywnosc / 1000]] : [[ruch, w === 'wolny' ? 'Free' : 'Rigid']];
  }));
}

function rodzajSaf(d: IdOddzialywania): { grupa: string; zmienne?: string; przypadek: string } {
  if (d === 'G') return { grupa: 'Permanent', przypadek: 'Others' };

  if (d === 'wyjatkowe') return { grupa: 'Accidental', przypadek: 'Static' };

  return { grupa: 'Variable', zmienne: RODZAJE_ZMIENNYCH[d], przypadek: ({ wiatr: 'Wind', snieg: 'Snow', sniegGory: 'Snow', temperatura: 'Temperature' } as Partial<Record<IdOddzialywania, string>>)[d] ?? 'Static' };
}

interface PretSaf extends PrzekrojSaf {
  L: number;
  hPrawdziwe: number | null;
  bPrawdziwe: number | null;
}

function zapiszObciazenia(uklad: Uklad, naPretach: readonly NaPrecie[], prety: ReadonlyMap<string, PretSaf>, nazwaPodpory: (wezel: string) => string): Record<string, Wiersz[]> {
  const w = {
    StructuralPointAction: [], StructuralPointMoment: [], StructuralCurveAction: [], StructuralCurveMoment: [], StructuralCurveActionThermal: [], StructuralPointSupportDef: [],
  } as Record<'StructuralPointAction' | 'StructuralPointMoment' | 'StructuralCurveAction' | 'StructuralCurveMoment' | 'StructuralCurveActionThermal' | 'StructuralPointSupportDef', Wiersz[]>;

  const ile = new Map<string, number>();

  const nazwa = (id: string): string => {
    const n = (ile.get(id) ?? 0) + 1;
    ile.set(id, n);

    return n === 1 ? id : `${id} ${n}`;
  };

  const wezly = new Map(uklad.wezly.map((q) => [q.id, q]));

  for (const { obciazenie: o, pret, x1, x2, s1, s2 } of naPretach) {
    const wspolne = { 'Load case': o.przypadek };
    const skupione = x1 === x2;
    const dane = uklad.prety.find((p) => p.id === pret)!;
    const [sila, moment] = [naOsie(dane, wezly, s1, s2), [momentWPrecie(s1), momentWPrecie(s2)] as const];
    const polozenie: Wiersz = { Origin: 'From start', 'Coordinate definition': 'Absolute' };

    for (const k of [0, 1, 2] as const) {
      const [a, b] = [sila.v1[k], sila.v2[k]];

      if (a !== 0 || b !== 0) {
        const opis = { Name: nazwa(o.id), Type: 'Standard', Direction: KIERUNKI[k], ...wspolne, 'Coordinate system': sila.lokalnie ? 'Local' : 'Global', ...polozenie };

        if (skupione) w.StructuralPointAction.push({ ...opis, 'Force action': 'On beam', 'Reference member': pret, 'Value [kN]': a, 'Position x [m]': x1, 'Repeat (n)': 1 });
        else {
          w.StructuralCurveAction.push({
            ...opis, 'Force action': 'On beam', Distribution: a === b ? 'Uniform' : 'Trapez', 'Value 1 [kN/m]': a, 'Value 2 [kN/m]': b, Member: pret, Location: 'Length', Extent: 'Full',
            'Start point [m]': x1, 'End point [m]': x2, 'Eccentricity ey [mm]': 0, 'Eccentricity ez [mm]': 0,
          });
        }
      }

      const [ma, mb] = [moment[0][k], moment[1][k]];

      if (ma !== 0 || mb !== 0) {
        const opis = { Name: nazwa(o.id), Type: 'Standard', Direction: MOMENTY[k], ...wspolne, 'Coordinate system': 'Local', ...polozenie };

        if (skupione) w.StructuralPointMoment.push({ ...opis, 'Force action': 'On beam', 'Reference member': pret, 'Value [kNm]': ma, 'Position x [m]': x1, 'Repeat (n)': 1 });
        else {
          w.StructuralCurveMoment.push({
            ...opis, 'Force action': 'On beam', Distribution: ma === mb ? 'Uniform' : 'Trapez', 'Value 1 [kNm/m]': ma, 'Value 2 [kNm/m]': mb, Member: pret, Location: 'Length', Extent: 'Full',
            'Start point [m]': x1, 'End point [m]': x2,
          });
        }
      }
    }
  }

  for (const o of uklad.obciazenia) {
    const wspolne = { 'Load case': o.przypadek };

    switch (o.rodzaj) {
      case 'silaWezla':
      case 'momentWezla': {
        const v = naZwPionie(o.rodzaj === 'silaWezla' ? razy(kierunekSily(o), o.P) : razy(osMomentu(o), o.M));
        const prog = 1e-12 * dlugosc(v);
        v.forEach((c, k) => {
          if (Math.abs(c) <= prog) return;
          const opis = { Name: nazwa(o.id), Type: 'Standard', 'Force action': 'In node', 'Reference node': o.wezel, ...wspolne, 'Coordinate system': 'Global' };

          if (o.rodzaj === 'silaWezla') w.StructuralPointAction.push({ ...opis, Direction: KIERUNKI[k], 'Value [kN]': c });
          else w.StructuralPointMoment.push({ ...opis, Direction: MOMENTY[k], 'Value [kNm]': c });
        });
        break;
      }

      case 'temperatura':
        for (const id of o.prety) {
          const p = prety.get(id)!;
          const opis = () => ({ Name: nazwa(o.id), 'Force action': 'On beam', Member: id, ...wspolne, 'Coordinate definition': 'Absolute', Origin: 'From start', 'Start point [m]': 0, 'End point [m]': p.L });

          if (o.rownomierna) w.StructuralCurveActionThermal.push({ ...opis(), Variation: 'Constant', 'deltaT [°C]': o.rownomierna });
          // Wygięcie zależy od ΔT/h. Gdy zapisany przekrój ma inną wysokość niż prawdziwy, różnica temperatur zmienia się tak samo.
          const pion = p.hPrawdziwe ? (o.roznica * p.h) / p.hPrawdziwe / 2 : 0;
          const bok = p.bPrawdziwe ? ((o.roznicaBok ?? 0) * p.b) / p.bPrawdziwe / 2 : 0;

          // Patrząc od końca pręta do początku, przód jest po lewej.
          if (pion !== 0 || bok !== 0) w.StructuralCurveActionThermal.push({ ...opis(), Variation: 'Linear', 'TempL [°C]': bok, 'TempR [°C]': -bok, 'TempT [°C]': pion, 'TempB [°C]': -pion });
        }

        break;
      case 'osiadanie': {
        const { x = 0, y = 0, z = 0, wokolX = 0, wokolY = 0, wokolZ = 0 } = o.ruch;
        naZwPionie([x, y, z]).forEach((c, k) => { if (c !== 0) w.StructuralPointSupportDef.push({ Name: nazwa(o.id), 'Point support': nazwaPodpory(o.wezel), Direction: KIERUNKI[k], 'Translation value [mm]': c, ...wspolne }); });
        naZwPionie([wokolX, wokolY, wokolZ]).forEach((c, k) => { if (c !== 0) w.StructuralPointSupportDef.push({ Name: nazwa(o.id), 'Point support': nazwaPodpory(o.wezel), Direction: `R${KIERUNKI[k]!.toLowerCase()}`, 'Rotation value [mrad]': c, ...wspolne }); });
        break;
      }

      case 'sila': case 'liniowe': case 'moment': case 'skrecajacy': case 'skrecajace_liniowe': case 'pojazd': break;
      default: o satisfies never;
    }
  }

  return w;
}

/** Znaki sił są w SAF takie same jak u nas: N rozciąga, My rozciąga dół. Skręcania opis nie rysuje, przyjmujemy prawoskrętne na końcu pręta. */
function wynikiSaf(sily: readonly WierszSil[], kombinacje: ReadonlySet<string>): Wiersz[] {
  const numer = new Map<string, number>();

  return sily.map((s): Wiersz => {
    const klucz = `${s.pret}\n${s.przypadek}`;
    const nr = (numer.get(klucz) ?? 0) + 1;
    numer.set(klucz, nr);
    const zKombinacji = kombinacje.has(s.przypadek);

    return {
      'Result on': 'On beam', Member: s.pret, 'Result for': zKombinacji ? 'Load combination' : 'Load case', [zKombinacji ? 'Load combination' : 'Load case']: s.przypadek, 'Section at [m]': s.x, Index: nr,
      'N [kN]': s.N, 'Vy [kN]': s.Vbok, 'Vz [kN]': s.V, 'Mx [kNm]': s.T, 'My [kNm]': s.M, 'Mz [kNm]': s.Mbok,
    };
  });
}
