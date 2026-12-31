/** Układ i siły z pliku SAF. Czyta pręty, podpory, przeguby, obciążenia i wyniki. Płyty i ściany pomija i mówi o tym. */
import { KLASY_BETONU, type IdOddzialywania, type Wczytane, type WierszSil, type Wiez } from '@strzemie/silnik';
import {
  jestKlimatyczne, JEDEN_NARAZ, zRelacja, type Relacja,
  katyKierunku, OGRANICZENIA, osiePreta, RUCHY, wiersz as os, zUklad, type KoniecPreta, type Material, type ObciazenieUkladu, type PodporaWezla, type Pret, type Ruch,
  type Uklad, type Wektor, type Wezel,
} from '@strzemie/uklady';
import { dlugosc, iloczyn, jednostkowy, obrotPrzekroju, plus, razy, wektorowo, zZwPionie } from '../osie.ts';
import { nazwy } from '../nazwy.ts';
import { nieudane, zbierajUwagi, type Uwagi } from '../wynik.ts';
import { czytajXlsx, type Arkusz } from '../xlsx.ts';
import { G, RODZAJE_ZMIENNYCH, RUCH_KONCA, wierszeSaf, WIEZI_SAF, wlasciwosci, type WierszSaf } from './arkusze.ts';
import { przekrojZSaf } from './przekroje.ts';

export interface UkladZPliku {
  uklad: Uklad;
  /** Siły zapisane w pliku, z naszymi znakami. Pusta lista = plik ma sam model. */
  sily: WierszSil[];
  /** Pręt z pliku jako ciąg naszych prętów. Dzielą go węzły, w których dochodzą inne pręty. */
  czesci: Map<string, string[]>;
}

const POMINIETE: Record<string, string> = {
  StructuralSurfaceMember: 'Płyty i ściany', StructuralCurveMemberRib: 'Żebra płyt', StructuralSurfaceAction: 'Obciążenia powierzchni', StructuralSurfaceActionFree: 'Obciążenia powierzchni',
  StructuralPointActionFree: 'Obciążenia bez pręta', StructuralCurveActionFree: 'Obciążenia bez pręta', StructuralCurveConnection: 'Podpory liniowe', StructuralSurfaceConnection: 'Podłoże gruntowe',
  StructuralEdgeConnection: 'Podpory krawędzi płyt', RelConnectsRigidLink: 'Sztywne połączenia węzłów', RelConnectsRigidCross: 'Połączenia krzyżujących się prętów', RelConnectsRigidMember: 'Połączenia prętów z płytami',
};

/** Węzeł leży na pręcie, gdy jest od niego bliżej niż tyle, m. */
const NA_PRECIE = 1e-4;

const BEZ_PRZYPADKU = '';

export async function wczytajSaf(bajty: Uint8Array<ArrayBuffer>): Promise<Wczytane<UkladZPliku>> {
  let arkusze: Arkusz[];
  try {
    arkusze = await czytajXlsx(bajty);
  } catch (e) {
    return nieudane(e instanceof Error ? e.message : 'Nie da się odczytać pliku.');
  }
  const model = wlasciwosci(arkusze, 'Model');
  if (!model || !arkusze.some((a) => a.nazwa === 'StructuralCurveMember')) return nieudane('To nie jest plik SAF z prętami: brakuje arkusza Model albo StructuralCurveMember.');
  const uwagi = zbierajUwagi();
  const uklad = (model.get('globalcoordinatesystem') ?? '').replace(/\s+/g, '').toLowerCase() || 'zvertical';
  if (uklad !== 'zvertical') return nieudane('Umiemy czytać tylko modele, w których oś Z idzie w górę.');
  if ((model.get('systemofunits') || 'Metric').toLowerCase() !== 'metric') return nieudane('Plik ma jednostki imperialne. Zapisz go z metrycznymi.');
  if ((model.get('lcsofcross-section') || 'ZYX').toUpperCase() !== 'ZYX') uwagi.dodaj('ostrzezenie', 'Plik inaczej układa osie przekroju. Sprawdź, czy przekroje nie są obrócone o 90°.');
  const wiersze = (nazwa: string) => wierszeSaf(arkusze, nazwa);
  for (const [nazwa, co] of Object.entries(POMINIETE)) if (wiersze(nazwa).length > 0) uwagi.dodaj('ostrzezenie', `${co} pomijamy, bo czytamy tylko układ prętów. Siły policzone bez nich będą inne.`);

  const { wezly, prety, czesci, wezelPodpory, material, przekroj } = wczytajPrety(wiersze, uwagi);
  if (prety.length === 0) return { ok: false, uwagi: [...uwagi.lista(), { poziom: 'blad', pole: '', tresc: 'W pliku nie ma żadnego pręta, który umiemy odczytać.' }] };
  wczytajPrzeguby(wiersze('RelConnectsStructuralMember'), prety, czesci, uwagi);
  const nieruchome = zdejmijPlaszczyzne(wezly);
  const { przypadki, idPrzypadku } = wczytajPrzypadki(wiersze, uwagi);
  const obciazenia = wczytajObciazenia(wiersze, { wezly, prety, czesci, wezelPodpory, idPrzypadku }, uwagi);
  const kombinacje = wczytajKombinacje(wiersze('StructuralLoadCombination'), idPrzypadku, uwagi);
  const nazwa = (model.get('name') || wlasciwosci(arkusze, 'Project')?.get('name') || 'Układ z pliku SAF').slice(0, 120);
  const wynik = zUklad.safeParse({
    rodzaj: 'uklad', wersja: 2, nazwa, ...(nieruchome.length > 0 && { ruchy: RUCHY.filter((r) => !nieruchome.includes(r)) }), wezly: [...wezly.values()], materialy: material, przekroje: przekroj, prety,
    przypadki, obciazenia, ...(kombinacje.lista.length > 0 && { kombinacje: kombinacje.lista }),
  } satisfies Uklad);
  if (!wynik.success) return { ok: false, uwagi: [...uwagi.lista(), ...wynik.error.issues.slice(0, 5).map((i) => ({ poziom: 'blad' as const, pole: '', tresc: i.message }))] };
  const sily = wczytajSily(wiersze('ResultInternalForce1D'), (p) => idPrzypadku.get(p), (k) => kombinacje.id.get(k));
  return { ok: true, wartosc: { uklad: wynik.data, sily, czesci }, uwagi: uwagi.lista() };
}

type Wiersze = (nazwa: string) => WierszSaf[];

function wczytajMaterial(id: string, w: WierszSaf, uwagi: Uwagi): Material | null {
  const [E, Gs, masa, alfaT] = [w.liczba('E modulus [MPa]'), w.liczba('G modulus [MPa]'), w.liczba('Unit mass [kg/m3]'), w.liczba('Thermal expansion [1/K]')];
  const klasa = KLASY_BETONU.find((k) => [w.tekst('Quality'), w.tekst('Name')].some((t) => t.replace(/\s+/g, '').toUpperCase().includes(k)));
  if (w.wybor('Type') === 'concrete' && klasa) {
    return { id, rodzaj: 'beton', beton: klasa, kruszywo: 16, ciezar: masa ? (masa * G) / 1000 : 25 };
  }
  if (!E) { uwagi.dodaj('blad', 'Plik nie podaje modułu sprężystości materiału.', w.tekst('Name')); return null; }
  return { id, rodzaj: 'wlasny', nazwa: w.tekst('Name').slice(0, 80), E, ...(Gs && { G: Gs }), ...(alfaT !== undefined && { alfaT }), ...(masa && { ciezar: (masa * G) / 1000 }) };
}

function wczytajPrety(wiersze: Wiersze, uwagi: Uwagi) {
  const [nWezlow, nPretow, nMaterialow, nPrzekrojow] = [nazwy(), nazwy(), nazwy(), nazwy()];
  const punkty = new Map<string, Wektor>();
  for (const w of wiersze('StructuralPointConnection')) {
    const v = [w.liczba('Coordinate X'), w.liczba('Coordinate Y'), w.liczba('Coordinate Z')];
    if (v.every((c) => c !== undefined)) punkty.set(w.tekst('Name'), zZwPionie(v as unknown as Wektor));
  }
  const material: Material[] = [];
  const materialPrzekroju = new Map<string, string>();
  const przekroj: Uklad['przekroje'] = [];
  const zMaterialow = new Map(wiersze('StructuralMaterial').map((w) => [w.tekst('Name'), w]));
  for (const w of wiersze('StructuralCrossSection')) {
    const nazwa = w.tekst('Name');
    const zrodlo = w.lista('Material')[0] ?? '';
    const m = zMaterialow.get(zrodlo);
    const s = przekrojZSaf(nPrzekrojow.dla(nazwa), w, m?.wybor('Type') === 'concrete');
    if (!s) { uwagi.dodaj('ostrzezenie', 'Plik nie podaje pola ani momentów bezwładności przekroju, a tego kształtu nie znamy.', nazwa); continue; }
    if (!m) { uwagi.dodaj('ostrzezenie', 'Przekrój nie ma w pliku materiału.', nazwa); continue; }
    if (!nMaterialow.zna(zrodlo)) {
      const nowy = wczytajMaterial(nMaterialow.dla(zrodlo), m, uwagi);
      if (nowy) material.push(nowy);
    }
    przekroj.push(s);
    materialPrzekroju.set(nazwa, nMaterialow.dla(zrodlo));
  }

  const czlony = wiersze('StructuralCurveMember').flatMap((w) => {
    const nazwa = w.tekst('Name');
    const lista = w.lista('Nodes');
    const [pierwszy, ostatni] = [lista[0], lista.at(-1)];
    if (lista.length < 2 || lista.some((n) => !punkty.has(n))) { uwagi.dodaj('ostrzezenie', 'Pręt wskazuje węzeł, którego nie ma, i jest pominięty.', nazwa); return []; }
    if (!materialPrzekroju.has(w.tekst('Cross section'))) { uwagi.dodaj('ostrzezenie', 'Pręt nie ma przekroju, który umiemy odczytać, i jest pominięty.', nazwa); return []; }
    if (w.lista('Segments').some((s) => s.toLowerCase() !== 'line')) uwagi.dodaj('ostrzezenie', 'Pręt zakrzywiony czytamy jako prosty.', nazwa);
    if (w.tekst('Arbitrary definition') !== '') uwagi.dodaj('ostrzezenie', 'Pręt o zmiennym przekroju czytamy tak, jakby miał jeden.', nazwa);
    if (!['', 'centre', 'center'].includes(w.wybor('System line')) || ['Y', 'Z'].some((k) => ['Beg', 'End'].some((e) => (w.liczba(`Analysis ${k} Eccentricity of ${e} Node`) ?? 0) !== 0))) {
      uwagi.dodaj('ostrzezenie', 'Oś pręta jest w pliku odsunięta od środka przekroju. Czytamy ją bez odsunięcia.', nazwa);
    }
    return [{ w, nazwa, wezly: lista, A: punkty.get(pierwszy!)!, B: punkty.get(ostatni!)! }];
  });
  // Podpora w środku pręta potrzebuje własnego węzła.
  const naPrecie = new Set<string>();
  const podpory = wiersze('StructuralPointSupport').flatMap((w) => {
    if (w.wybor('Boundary condition') !== 'onbeam') return [{ w, wezel: w.tekst('Node') }];
    const c = czlony.find((q) => q.nazwa === w.tekst('Member'));
    if (!c) return [];
    if (w.wybor('Coordinate system') === 'local') uwagi.dodaj('ostrzezenie', 'Podpora na pręcie jest w pliku ustawiona według pręta. Czytamy ją według osi układu.', w.tekst('Name'));
    const L = dlugosc(plus(c.B, c.A, -1));
    const x = polozenie(w, 'Position x', L);
    const wezel = [...punkty].find(([, p]) => dlugosc(plus(p, plus(c.A, plus(c.B, c.A, -1), x / L), -1)) < NA_PRECIE)?.[0] ?? `${w.tekst('Name')} węzeł`;
    if (!punkty.has(wezel)) punkty.set(wezel, plus(c.A, plus(c.B, c.A, -1), x / L));
    naPrecie.add(wezel);
    return [{ w, wezel }];
  });
  const uzyte = new Set([...czlony.flatMap((c) => c.wezly), ...podpory.map((p) => p.wezel)]);

  const wezly = new Map<string, Wezel>();
  const wezel = (obca: string): Wezel => {
    let q = wezly.get(obca);
    if (!q) { const [x, y, z] = punkty.get(obca)!; wezly.set(obca, (q = { id: nWezlow.dla(obca), x, y, z })); }
    return q;
  };
  const prety: Pret[] = [];
  const czesci = new Map<string, string[]>();
  for (const { w, nazwa, wezly: lista } of czlony) {
    const wewnetrzne = new Set(w.lista('Internal nodes'));
    const ciag: string[] = [];
    const kolejne = lista.slice(1).flatMap((n, i): [string, string][] => {
      const [a, b] = [punkty.get(lista[i]!)!, punkty.get(n)!];
      const ab = plus(b, a, -1);
      const L = dlugosc(ab);
      const srodki = [...uzyte].flatMap((k): [string, number][] => {
        const p = punkty.get(k);
        if (!p) return [];
        const t = iloczyn(plus(p, a, -1), ab) / L;
        if (t < 1e-3 || t > L - 1e-3 || dlugosc(plus(p, plus(a, ab, t / L), -1)) > NA_PRECIE) return [];
        if (wewnetrzne.has(k) || naPrecie.has(k)) return [[k, t]];
        uwagi.dodaj('ostrzezenie', 'Na pręcie leży węzeł innego pręta, ale plik ich nie łączy, więc my też nie. Jeżeli mają być połączone, popraw to w programie, z którego jest plik.', nazwa);
        return [];
      }).sort((p, q) => p[1] - q[1]).map(([k]) => k);
      const wszystkie = [lista[i]!, ...srodki, n];
      return wszystkie.slice(1).map((k, j) => [wszystkie[j]!, k]);
    });
    for (const [od, dokad] of kolejne) {
      const [a, b] = [wezel(od), wezel(dokad)];
      const id = kolejne.length === 1 ? nPretow.dla(nazwa) : nPretow.nowa(`${nazwa}.${ciag.length + 1}`);
      const obrot = obrotZSaf(w, a, b);
      const zachowanie = w.wybor('Behaviour in analysis');
      if (['compressiononly', 'tensiononly'].includes(zachowanie)) uwagi.dodaj('ostrzezenie', 'Pręt przenosi w pliku tylko ściskanie albo tylko rozciąganie. Czytamy go jak zwykły pręt kratownicy.', nazwa);
      prety.push({
        id, od: a.id, do: b.id, przekroj: nPrzekrojow.dla(w.tekst('Cross section')), material: materialPrzekroju.get(w.tekst('Cross section'))!, ...(obrot && { obrot }),
        ...(['axialforceonly', 'compressiononly', 'tensiononly'].includes(zachowanie) && { praca: 'osiowa' }),
      });
      ciag.push(id);
    }
    czesci.set(nazwa, ciag);
  }
  /** Osiadanie wskazuje podporę po nazwie, a u nas należy do węzła. */
  const wezelPodpory = new Map<string, string>();
  for (const { w, wezel: n } of podpory) {
    const q = wezly.get(n);
    if (!q) continue;
    q.podpora = { wiezy: Object.fromEntries(RUCHY.map((r) => [r, wiezZSaf(w, r, uwagi)])) as PodporaWezla['wiezy'] };
    wezelPodpory.set(w.tekst('Name'), q.id);
  }
  const [przekrojeW, materialyW] = [new Set(prety.map((p) => p.przekroj)), new Set(prety.map((p) => p.material))];
  return { wezly, prety, czesci, wezelPodpory, material: material.filter((m) => materialyW.has(m.id)), przekroj: przekroj.filter((p) => przekrojeW.has(p.id)) };
}

/** Miejsce na pręcie w metrach od jego początku. */
function polozenie(w: WierszSaf, naglowek: string, L: number, domyslne = 0): number {
  const v = w.liczba(naglowek);
  if (v === undefined) return domyslne;
  const x = w.wybor('Coordinate definition') === 'relative' ? v * L : v;
  return Math.min(Math.max(w.wybor('Origin') === 'fromend' ? L - x : x, 0), L);
}

function obrotZSaf(w: WierszSaf, a: Wezel, b: Wezel): number {
  const v = zZwPionie([w.liczba('Coordinate X') ?? 0, w.liczba('Coordinate Y') ?? 0, w.liczba('Coordinate Z') ?? 0]);
  const lcs = w.wybor('LCS');
  const kierunek = lcs.includes('point') ? plus(v, [a.x, a.y, a.z], -1) : v;
  const os0 = jednostkowy([b.x - a.x, b.y - a.y, b.z - a.z]);
  // Ich z to góra przekroju, a ich y ucieka od czytelnika, więc góra to y razy x w odwrotnej kolejności: z = x × y.
  let gora = dlugosc(kierunek) === 0 ? null : lcs.startsWith('y') ? wektorowo(os0, kierunek) : kierunek;
  if (gora) {
    const kat = ((w.liczba('LCS Rotation') ?? 0) * Math.PI) / 180;
    if (kat !== 0) {
      const prosto = plus(gora, os0, -iloczyn(gora, os0));
      gora = plus(razy(prosto, Math.cos(kat)), wektorowo(os0, prosto), Math.sin(kat));
    }
  }
  return gora ? obrotPrzekroju(a, b, gora) ?? 0 : 0;
}

function wiezZSaf(w: WierszSaf, r: Ruch, uwagi: Uwagi): Wiez {
  const [ruch, sztywnoscSaf] = WIEZI_SAF[r];
  const [co, k] = [w.wybor(ruch), w.liczba(sztywnoscSaf)];
  if (!['', 'free', 'rigid', 'flexible'].includes(co)) uwagi.dodaj('ostrzezenie', 'Więź działa w pliku tylko w jedną stronę albo nieliniowo. Czytamy ją jako zwykłą.', w.tekst('Name'));
  if (co === 'free' || co === '') return 'wolny';
  return !co.startsWith('rigid') && k !== undefined && k > 0 ? { sztywnosc: k * 1000 } : co === 'flexible' ? 'wolny' : 'zablokowany';
}

function wczytajPrzeguby(wiersze: readonly WierszSaf[], prety: Pret[], czesci: ReadonlyMap<string, string[]>, uwagi: Uwagi): void {
  for (const w of wiersze) {
    const ciag = czesci.get(w.tekst('Member'));
    if (!ciag) continue;
    const koniec: KoniecPreta = {};
    for (const r of RUCHY) {
      const v = wiezZSaf(w, r, uwagi);
      if (v !== 'zablokowany') koniec[RUCH_KONCA[r]] = v;
    }
    const gdzie = w.wybor('Position');
    const pret = (id: string) => prety.find((p) => p.id === id)!;
    if (gdzie !== 'end') pret(ciag[0]!).koniecOd = { ...koniec };
    if (gdzie !== 'begin') pret(ciag.at(-1)!).koniecDo = { ...koniec };
  }
}

/**
 * Układ jest płaski, gdy żaden węzeł nie wychodzi z płaszczyzny, a choć jeden jest podparty tylko po to. Belka z dwiema prawdziwymi podporami
 * też z niej nie wychodzi, ale może się między nimi skręcać. Oddaje ruchy, których układ nie ma, i zdejmuje podpory, które służyły tylko temu.
 */
function zdejmijPlaszczyzne(wezly: ReadonlyMap<string, Wezel>): Ruch[] {
  const wszystkie = [...wezly.values()];
  const wspolne = RUCHY.filter((r) => wszystkie.every((w) => w.podpora?.wiezy[r] === 'zablokowany'));
  const plaskie = Object.values(OGRANICZENIA).find((o: readonly Ruch[]) => RUCHY.every((r) => o.includes(r) || wspolne.includes(r)));
  if (!plaskie || wspolne.length === RUCHY.length) return [];
  const nieruchome = RUCHY.filter((r) => !(plaskie as readonly Ruch[]).includes(r));
  const tylkoZPlaszczyzny = wszystkie.filter((w) => RUCHY.every((r) => nieruchome.includes(r) || w.podpora!.wiezy[r] === 'wolny'));
  if (tylkoZPlaszczyzny.length === 0) return [];
  for (const w of tylkoZPlaszczyzny) delete w.podpora;
  return nieruchome;
}

function wczytajPrzypadki(wiersze: Wiersze, uwagi: Uwagi) {
  const n = nazwy();
  const grupy = new Map(wiersze('StructuralLoadGroup').map((w) => [w.tekst('Name'), w]));
  const idPrzypadku = new Map<string, string>();
  const przypadki = wiersze('StructuralLoadCase').map((w): Uklad['przypadki'][number] => {
    const nazwa = w.tekst('Name');
    const id = n.dla(nazwa);
    idPrzypadku.set(nazwa, id);
    const rodzaj = w.wybor('Load type');
    if (rodzaj === 'prestress') uwagi.dodaj('ostrzezenie', 'Sprężenie czytamy jako zwykłe obciążenie stałe.', nazwa);
    const grupa = grupy.get(w.tekst('Load group'));
    const dzialanie = dzialanieZSaf(w, grupa);
    const jedenNaraz: Relacja = jestKlimatyczne(dzialanie) ? JEDEN_NARAZ[dzialanie] : { grupa: w.tekst('Load group').slice(0, 40) };
    return zRelacja({ id, nazwa: (w.tekst('Description') || nazwa).slice(0, 80), ...(rodzaj === 'selfweight' && { ciezarWlasny: true }) }, dzialanie, grupa?.wybor('Relation') === 'exclusive' ? jedenNaraz : { dowolnie: true });
  });
  if (przypadki.length === 0) przypadki.push({ id: n.nowa('bez obciążeń'), nazwa: 'Bez obciążeń', dzialanie: 'G' });
  return { przypadki, idPrzypadku };
}

function dzialanieZSaf(w: WierszSaf, grupa: WierszSaf | undefined): IdOddzialywania {
  if (w.wybor('Action type') === 'permanent') return 'G';
  if (w.wybor('Action type') === 'accidental') return 'wyjatkowe';
  const zGrupy = grupa?.wybor('Load type');
  const znane = Object.entries(RODZAJE_ZMIENNYCH).find(([, r]) => r.replace(/\s+/g, '').toLowerCase() === zGrupy)?.[0] as IdOddzialywania | undefined;
  return znane ?? ({ wind: 'wiatr', snow: 'snieg', temperature: 'temperatura' } as Record<string, IdOddzialywania>)[w.wybor('Load type')] ?? 'A';
}

interface Gdzie {
  wezly: ReadonlyMap<string, Wezel>;
  prety: readonly Pret[];
  czesci: ReadonlyMap<string, string[]>;
  wezelPodpory: ReadonlyMap<string, string>;
  idPrzypadku: ReadonlyMap<string, string>;
}

function wczytajObciazenia(wiersze: Wiersze, { wezly, prety, czesci, wezelPodpory, idPrzypadku }: Gdzie, uwagi: Uwagi): ObciazenieUkladu[] {
  const n = nazwy();
  const wynik: ObciazenieUkladu[] = [];
  const poId = new Map([...wezly.values()].map((w) => [w.id, w]));
  const wspolne = (w: WierszSaf) => ({ id: n.nowa(w.tekst('Name')), przypadek: idPrzypadku.get(w.tekst('Load case')) ?? BEZ_PRZYPADKU });
  const pomin = (w: WierszSaf) => uwagi.dodaj('ostrzezenie', 'Obciążenie leży na czymś, czego nie wczytaliśmy, więc go nie ma.', w.tekst('Name'));
  const czlon = (nazwa: string) => {
    const ciag = czesci.get(nazwa);
    if (!ciag) return null;
    const [a, b] = [prety.find((p) => p.id === ciag[0])!, prety.find((p) => p.id === ciag.at(-1))!];
    const L = ciag.reduce((s, id) => { const p = prety.find((q) => q.id === id)!; const [c, d] = [poId.get(p.od)!, poId.get(p.do)!]; return s + Math.hypot(d.x - c.x, d.y - c.y, d.z - c.z); }, 0);
    return { ciag, L, osie: osiePreta(poId.get(a.od)!, poId.get(b.do)!, a.obrot).osie };
  };
  /** Kierunek i wartość ze znakiem. Pionowe obciążenie w dół ma u nas wartość dodatnią, więc kierunek w górę odwracamy. */
  const zKierunkiem = (w: WierszSaf, wartosci: readonly (number | undefined)[], wektory: readonly string[]): { v: Wektor; q: number[] } | null => {
    const k = ['x', 'y', 'z'].indexOf(w.wybor('Direction'));
    if (k >= 0) {
      const v = zZwPionie([Number(k === 0), Number(k === 1), Number(k === 2)]);
      const znak = v[1] > 0 ? -1 : 1;
      return { v: razy(v, znak), q: wartosci.map((c) => znak * (c ?? 0) + 0) };
    }
    const lista = wektory.map((h) => zZwPionie(w.tekst(h).replace(/[()]/g, '').split(';').map(Number) as unknown as Wektor));
    const najdluzszy = lista.reduce((p, q) => (dlugosc(q) > dlugosc(p) ? q : p));
    if (!lista.flat().every(Number.isFinite) || dlugosc(najdluzszy) === 0) return null;
    const v = jednostkowy(najdluzszy);
    return { v, q: lista.map((p) => iloczyn(p, v)) };
  };
  const powtorzenia = (w: WierszSaf, L: number): number[] => {
    const ile = Math.max(1, w.liczba('Repeat (n)') ?? 1);
    const krok = (w.liczba('Delta x') ?? 0) * (w.wybor('Coordinate definition') === 'relative' ? L : 1) * (w.wybor('Origin') === 'fromend' ? -1 : 1);
    return Array.from({ length: ile }, (_, i) => polozenie(w, 'Position x', L) + i * krok);
  };

  for (const w of wiersze('StructuralPointAction')) {
    const s = zKierunkiem(w, [w.liczba('Value')], ['Vector']);
    if (!s) continue;
    if (w.wybor('Force action') === 'innode') {
      const q = wezly.get(w.tekst('Reference node'));
      if (q) wynik.push({ ...wspolne(w), rodzaj: 'silaWezla', wezel: q.id, P: s.q[0]!, ...katyKierunku(s.v) }); else pomin(w);
      continue;
    }
    const c = czlon(w.tekst('Reference member'));
    if (!c) { pomin(w); continue; }
    for (const x of powtorzenia(w, c.L)) wynik.push({ ...wspolne(w), rodzaj: 'sila', prety: c.ciag, x, P: s.q[0]!, ...katyKierunku(s.v), ...(w.wybor('Coordinate system') === 'local' && { wzgledem: 'preta' }) });
  }

  for (const w of wiersze('StructuralPointMoment')) {
    const k = ['mx', 'my', 'mz'].indexOf(w.wybor('Direction'));
    const v = razy(zZwPionie([Number(k === 0), Number(k === 1), Number(k === 2)]), w.liczba('Value') ?? 0);
    if (w.wybor('Force action') === 'innode') {
      const q = wezly.get(w.tekst('Reference node'));
      // Dodatni moment w dokumencie kręci zgodnie z zegarem, czyli przeciwnie do osi z i y.
      if (q) wynik.push({ ...wspolne(w), rodzaj: 'momentWezla', wezel: q.id, M: dlugosc(v), ...katyKierunku([v[0], v[2], -v[1]]) }); else pomin(w);
      continue;
    }
    const c = czlon(w.tekst('Reference member'));
    if (!c) { pomin(w); continue; }
    const wPrecie: Wektor = w.wybor('Coordinate system') === 'local' ? v : [iloczyn(v, os(c.osie, 0)), iloczyn(v, os(c.osie, 1)), iloczyn(v, os(c.osie, 2))];
    for (const x of powtorzenia(w, c.L)) {
      const [T, bok, pion] = wPrecie;
      if (T !== 0) wynik.push({ ...wspolne(w), rodzaj: 'skrecajacy', prety: c.ciag, x, T });
      if (pion !== 0) wynik.push({ ...wspolne(w), rodzaj: 'moment', prety: c.ciag, x, M: -pion, wzgledem: 'preta' });
      if (bok !== 0) wynik.push({ ...wspolne(w), rodzaj: 'moment', prety: c.ciag, x, M: -bok, kat: 90, wzgledem: 'preta' });
    }
  }

  for (const w of wiersze('StructuralCurveAction')) {
    const c = w.wybor('Force action') === 'onbeam' ? czlon(w.tekst('Member')) : null;
    if (!c) { pomin(w); continue; }
    const jednostajne = w.wybor('Distribution') !== 'trapez';
    const v2 = jednostajne ? 1 : 2;
    const s = zKierunkiem(w, [w.liczba('Value 1'), w.liczba(`Value ${v2}`)], ['Vector 1', `Vector ${v2}`]);
    if (!s) continue;
    if (w.wybor('Extent') === 'span' && c.ciag.length > 1) uwagi.dodaj('ostrzezenie', 'Obciążenie leży w pliku tylko na jednym przęśle pręta. Czytamy je tak, jakby leżało na całym.', w.tekst('Name'));
    const lokalnie = w.wybor('Coordinate system') === 'local';
    const [x1, x2] = [polozenie(w, 'Start point', c.L), polozenie(w, 'End point', c.L, c.L)];
    const [q1, q2] = s.q as [number, number];
    const naRzut = w.wybor('Location') === 'projection' && !lokalnie;
    wynik.push({ ...wspolne(w), rodzaj: 'liniowe', prety: c.ciag, x1: Math.min(x1, x2), x2: Math.max(x1, x2), q1: x1 <= x2 ? q1 : q2, q2: x1 <= x2 ? q2 : q1, ...katyKierunku(s.v), ...(lokalnie && { wzgledem: 'preta' }), ...(naRzut && { naRzut: true }) });
    const [ey, ez] = [w.liczba('Eccentricity ey') ?? 0, w.liczba('Eccentricity ez') ?? 0];
    if (ey !== 0 || ez !== 0) {
      // Skręca siła razy ramię, w osiach pręta SAF: ey·Fz − ez·Fy. Ich y to nasze −z, a ich z to nasze y.
      const f: Wektor = lokalnie ? s.v : [0, iloczyn(s.v, os(c.osie, 1)), iloczyn(s.v, os(c.osie, 2))];
      const ramie = (ey * f[1] + ez * f[2]) / 1000;
      if (ramie !== 0) wynik.push({ ...wspolne(w), rodzaj: 'skrecajace_liniowe', prety: c.ciag, x1: Math.min(x1, x2), x2: Math.max(x1, x2), t1: (x1 <= x2 ? q1 : q2) * ramie, t2: (x1 <= x2 ? q2 : q1) * ramie });
    }
  }

  for (const w of wiersze('StructuralCurveMoment')) {
    const c = w.wybor('Force action') === 'onbeam' ? czlon(w.tekst('Member')) : null;
    if (!c) { pomin(w); continue; }
    if (w.wybor('Direction') !== 'mx' || w.wybor('Coordinate system') !== 'local') { uwagi.dodaj('ostrzezenie', 'Rozłożonego momentu zginającego nie umiemy wczytać, więc go nie ma.', w.tekst('Name')); continue; }
    const [x1, x2] = [polozenie(w, 'Start point', c.L), polozenie(w, 'End point', c.L, c.L)];
    const t1 = w.liczba('Value 1') ?? 0;
    const t2 = w.wybor('Distribution') === 'trapez' ? w.liczba('Value 2') ?? t1 : t1;
    wynik.push({ ...wspolne(w), rodzaj: 'skrecajace_liniowe', prety: c.ciag, x1: Math.min(x1, x2), x2: Math.max(x1, x2), t1: x1 <= x2 ? t1 : t2, t2: x1 <= x2 ? t2 : t1 });
  }

  for (const w of wiersze('StructuralCurveActionThermal')) {
    const c = w.wybor('Force action') === 'onbeam' ? czlon(w.tekst('Member')) : null;
    if (!c) { pomin(w); continue; }
    if (Math.abs(polozenie(w, 'End point', c.L, c.L) - polozenie(w, 'Start point', c.L)) < 0.999 * c.L) { uwagi.dodaj('ostrzezenie', 'Ogrzania części pręta nie umiemy wczytać, więc go nie ma.', w.tekst('Name')); continue; }
    const t = (h: string) => w.liczba(h) ?? 0;
    const stale = w.wybor('Variation') !== 'linear';
    const [pion, bok] = [(t('TempT') + t('TempB')) / 2, (t('TempL') + t('TempR')) / 2];
    const maBok = w.liczba('TempL') !== undefined && w.liczba('TempR') !== undefined;
    if (!stale && maBok && Math.abs(pion - bok) > 1e-6) uwagi.dodaj('informacja', 'Średnia temperatura z góry i z dołu jest inna niż z boków. Bierzemy średnią z czterech stron.', w.tekst('Name'));
    wynik.push({ ...wspolne(w), rodzaj: 'temperatura', prety: c.ciag, roznica: stale ? 0 : t('TempT') - t('TempB'), roznicaBok: stale ? 0 : t('TempL') - t('TempR'), rownomierna: stale ? t('deltaT') : maBok ? (pion + bok) / 2 : pion });
  }

  for (const w of wiersze('StructuralPointSupportDef')) {
    const wezel = wezelPodpory.get(w.tekst('Point support'));
    if (wezel === undefined) { pomin(w); continue; }
    const kier = w.wybor('Direction');
    const k = ['x', 'y', 'z'].indexOf(kier.at(-1) ?? '');
    const obrot = kier.startsWith('r');
    const v = razy(zZwPionie([Number(k === 0), Number(k === 1), Number(k === 2)]), w.liczba(obrot ? 'Rotation value' : 'Translation value') ?? 0);
    const ruchy = RUCHY.slice(obrot ? 3 : 0, obrot ? 6 : 3);
    wynik.push({ ...wspolne(w), rodzaj: 'osiadanie', wezel, ruch: Object.fromEntries(ruchy.flatMap((r, i) => (v[i as 0] !== 0 ? [[r, v[i as 0]]] : []))) });
  }
  return wynik.filter((o) => {
    if (o.przypadek !== BEZ_PRZYPADKU) return true;
    uwagi.dodaj('ostrzezenie', 'Obciążenie należy do przypadku, którego nie ma w pliku, więc go nie ma.', o.id);
    return false;
  });
}

function wczytajKombinacje(wiersze: readonly WierszSaf[], idPrzypadku: ReadonlyMap<string, string>, uwagi: Uwagi) {
  const n = nazwy();
  const id = new Map<string, string>();
  const lista = wiersze.flatMap((w): NonNullable<Uklad['kombinacje']> => {
    if (w.wybor('Category') === 'accordingnationalstandard' || w.wybor('Type') === 'envelope') {
      uwagi.dodaj('informacja', 'Kombinacja normowa nie ma w pliku współczynników. Strzemię ułoży ją samo.', w.tekst('Name'));
      return [];
    }
    const mnozniki: Record<string, number> = {};
    for (let i = 1; w.tekst(`Load case name ${i}`) !== ''; i++) {
      const p = idPrzypadku.get(w.tekst(`Load case name ${i}`));
      if (p !== undefined) mnozniki[p] = (mnozniki[p] ?? 0) + (w.liczba(`Load factor ${i}`) ?? 1) * (w.liczba(`Multiplier ${i}`) ?? 1);
    }
    const nazwa = w.tekst('Name');
    const nowe = n.dla(nazwa);
    id.set(nazwa, nowe);
    return [{ id: nowe, nazwa: (w.tekst('Description') || nazwa).slice(0, 80), mnozniki }];
  });
  return { lista, id };
}

function wczytajSily(wiersze: readonly WierszSaf[], przypadek: (nazwa: string) => string | undefined, kombinacja: (nazwa: string) => string | undefined): WierszSil[] {
  return wiersze.flatMap((w): WierszSil[] => {
    const id = w.wybor('Result for') === 'loadcombination' ? kombinacja(w.tekst('Load combination')) : przypadek(w.tekst('Load case'));
    if (id === undefined || w.wybor('Result on') !== 'onbeam') return [];
    const [N, Vbok, V, T, M, Mbok] = ['N', 'Vy', 'Vz', 'Mx', 'My', 'Mz'].map((h) => w.liczba(h));
    return [{
      pret: w.tekst('Member'), przypadek: id, x: w.liczba('Section at') ?? 0, ...(N !== undefined && { N }), ...(V !== undefined && { V }), ...(M !== undefined && { M }),
      ...(T !== undefined && { T }), ...(Vbok !== undefined && { Vbok }), ...(Mbok !== undefined && { Mbok }),
    }];
  });
}
