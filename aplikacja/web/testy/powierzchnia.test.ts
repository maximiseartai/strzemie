/** Ściana i płyta: zmiany kształtu, które nie mogą zepsuć dokumentu, zapis i liczby, które stoją na ekranie. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nowyProjekt } from '@strzemie/silnik';
import { bladKsztaltu, policzKratownice, zPowierzchnia, type Kratownica, type Plyta, type Powierzchnia, type Tarcza } from '@strzemie/powierzchnie';
import { sprawdzTresc } from '../src/api/klient.ts';
import { nowaBelka, nowaPowierzchnia, otworzZapisany, zapisz } from '../src/api/zapis.ts';
import { cofnijNaEkranie, dokument, naEkraniePowierzchnia, otworzTresc, ponowNaEkranie, zmienNazwe } from '../src/stan/dokument.ts';
import { odwolajGestPowierzchni, usePowierzchnia, zakonczGestPowierzchni, zmienPowierzchnie } from '../src/stan/powierzchnia.ts';
import { otworzProjekt } from '../src/stan/projekt.ts';
import { useUklad } from '../src/stan/uklad.ts';
import { ILE_NITEK, jestPoliczone, licz, podpowiedz, wPodporze, type WynikPlyty, type WynikTarczy } from '@strzemie/edycja/powierzchnia-wynik';
import {
  dodajObrys, dodajPodpore, dodajPretKratownicy, dodajRozlozone, dodajSile, NAJWEZSZY_PAS_BETONU_M, obszar, obszarOtworu, podeprzyjZwykle, przesunNaroze, przesunOtwor, przesunPoKrawedzi, przesunWezel, rozsun, uporzadkuj, ustawLezenie, ustawOtwor, ustawPochodzenie, usun, usunZKratownicy, wytnijDrzwi, zCiezarem,
} from '@strzemie/edycja/powierzchnia';
import { policzonaKratownica, pretDoRownowagi } from '../src/powierzchnia/wynik.ts';
import { plytaKwadratowa, pusta, scianaZOknem } from '@strzemie/edycja/powierzchnia-wzory';
import { zbudujZaczatek } from '@strzemie/edycja/zaczatki';

const poprawny = <P extends Powierzchnia>(p: P): P => { expect(zPowierzchnia.parse(JSON.parse(JSON.stringify(p)))).toEqual(p); return p; };
const okno = (p: Powierzchnia) => obszarOtworu(p.otwory[0]!);
const policz = (p: Powierzchnia) => { const w = licz({ powierzchnia: p, wReku: false, gestosc: 1, kratownica: true, kombinacje: null }); if (!jestPoliczone(w)) throw new Error(w.uwagi[0]!.tresc); return w; };

describe('otwór w ręku', () => {
  it('idzie za ręką, a na krawędzi się opiera i ślizga wzdłuż niej', () => {
    const p = scianaZOknem();
    const [stary] = p.otwory;
    expect(okno(przesunOtwor(p, stary!, -0.5, 0.2))).toEqual({ x0: 1.5, x1: 2.9, y0: 1.2, y1: 2.3 });
    const wRogu = przesunOtwor(p, stary!, -9, 0.3);
    expect(okno(wRogu).x0).toBeCloseTo(NAJWEZSZY_PAS_BETONU_M, 1);
    expect(okno(wRogu).y0).toBeCloseTo(1.3, 9);
    expect(okno(wRogu).x1 - okno(wRogu).x0).toBeCloseTo(1.4, 9);
    poprawny(wRogu);
  });

  it('nigdy nie wychodzi z betonu, gdziekolwiek pójdzie ręka', () => {
    const [stary] = scianaZOknem().otwory;
    let p = scianaZOknem();
    for (let i = 0; i < 200; i++) {
      p = przesunOtwor(p, stary!, 7 * Math.sin(i * 1.7), 4 * Math.cos(i * 2.3));
      expect(bladKsztaltu(p)).toBeNull();
    }
    poprawny(p);
  });

  it('ciągnięty za róg zostaje prostokątem, a wpisany za duży wymiar niczego nie psuje', () => {
    const p = przesunNaroze(scianaZOknem(), 'O1c', { x: 4, y: 2.5 });
    expect(p.otwory[0]).toMatchObject({ naroza: [{ x: 2, y: 1 }, { x: 4, y: 1 }, { x: 4, y: 2.5 }, { x: 2, y: 2.5 }] });
    expect(ustawOtwor(p, 'O1', { b: 9 })).toBe(p);
    expect(okno(ustawOtwor(p, 'O1', { x: 0.5, h: 1 }))).toEqual({ x0: 0.5, x1: 2.5, y0: 1, y1: 2 });
  });
});

describe('pióro', () => {
  it('dwa rogi dają prostokąt w dowolnej kolejności, a ten sam gest w środku wycina otwór', () => {
    const sciana = dodajObrys(pusta('tarcza'), [{ x: 6, y: 3 }, { x: 0, y: 0 }])!.p;
    expect(sciana.obrys.map((v) => [v.id, v.x, v.y])).toEqual([['A', 0, 0], ['B', 6, 0], ['C', 6, 3], ['D', 0, 3]]);
    const { p, otwor } = dodajObrys(sciana, [{ x: 1, y: 1 }, { x: 2, y: 2 }])!;
    expect(otwor).toBe('O1');
    poprawny(p);
    expect(dodajObrys(p, [{ x: 1.5, y: 1.5 }, { x: 4, y: 2 }])).toBeNull();
  });

  it('obrys z trzydziestoma narożami ma trzydzieści różnych nazw, także wtedy, gdy litery zajęło coś innego', () => {
    // Siódme naroże nazywało się kiedyś tak samo jak przypadek obciążenia i ściana się nie zapisywała.
    const kolo = Array.from({ length: 30 }, (_, i) => ({ x: 3 + 3 * Math.cos((i * Math.PI) / 15), y: 3 + 3 * Math.sin((i * Math.PI) / 15) }));
    for (const id of ['G', 'z1']) poprawny(dodajObrys({ ...pusta('tarcza'), przypadki: [{ id, nazwa: '', dzialanie: 'G' }] }, kolo)!.p);
  });

  it('obrys róg po rogu, zgodnie z zegarem albo przeciwnie, daje tę samą ścianę z uskokiem', () => {
    const rogi = [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 2 }, { x: 3, y: 2 }, { x: 3, y: 4 }, { x: 0, y: 4 }];
    for (const n of [rogi, rogi.toReversed()]) expect(obszar(dodajObrys(pusta('tarcza'), n)!.p.obrys)).toEqual({ x0: 0, x1: 6, y0: 0, y1: 4 });
  });

  it('prostokąt przez dolną krawędź to drzwi: słup zostaje przy swoim końcu, a obciążenie po obu stronach', () => {
    const p = wytnijDrzwi({ ...scianaZOknem(), otwory: [] }, [{ x: 2.2, y: -0.5 }, { x: 3.2, y: 2 }])!;
    poprawny(p);
    expect(p.obrys.map((v) => [v.x, v.y])).toEqual([[0, 0], [2.2, 0], [2.2, 2], [3.2, 2], [3.2, 0], [5.4, 0], [5.4, 3], [0, 3]]);
    const [lewy, prawy] = p.podpory.map((v) => ('s' in v ? { krawedz: v.krawedz, s: v.s } : null));
    expect(lewy).toEqual({ krawedz: 'A', s: 0.2 });
    expect(prawy!.krawedz).toBe(p.obrys[4]!.id);
    expect(prawy!.s).toBeCloseTo(2, 9);
    // Dołem wisiało 5,4 m po 150 kN/m, a drzwi zabrały metr.
    expect((policz(p) as WynikTarczy).reakcje.reduce((s, r) => s + r.y, 0)).toBeCloseTo(150 * (5.4 + 4.4), 3);
    expect(wytnijDrzwi(p, [{ x: 10, y: 10 }, { x: 11, y: 11 }])).toBeNull();
  });
});

describe('podpory i obciążenia', () => {
  it('zwężona ściana zabiera ze sobą słup i obciążenie, zamiast zostawić je w powietrzu', () => {
    const p = przesunNaroze({ ...scianaZOknem(), otwory: [] }, 'B', { x: 4, y: 0 });
    expect(p.podpory[1]).toMatchObject({ s: 4 });
    poprawny(uporzadkuj(p));
    const r = rozsun(scianaZOknem(), 'x', 0, 6);
    expect(obszar(r.obrys).x1).toBe(6);
  });

  it('klik stawia słup, siłę i obciążenie na najbliższej krawędzi, a drugi raz to samo obciążenie nie powstaje', () => {
    const p = { ...scianaZOknem(), podpory: [], obciazenia: [] } as Tarcza;
    const slup = dodajPodpore(p, { x: 5.39, y: 0.02 }, 'przesuwna')!;
    // Słup przy samym rogu mieści się na krawędzi cały.
    expect(slup.p.podpory[0]).toMatchObject({ krawedz: 'A', s: 5.2, x: 'wolny' });
    const sila = dodajSile(slup.p, { x: 2, y: 2.98 }, 500)!;
    expect(sila.p.obciazenia[0]).toMatchObject({ rodzaj: 'sila', krawedz: 'C', P: 500 });
    const q = dodajRozlozone(sila.p, { x: 1, y: 3 }, 20, null)!;
    expect(dodajRozlozone(q.p, { x: 3, y: 3 }, 99, null)).toEqual({ p: q.p, id: q.id });
    poprawny(q.p);
    expect(przesunPoKrawedzi(q.p, sila.id, { x: 1, y: 2.9 }).obciazenia[0]).toMatchObject({ krawedz: 'C', s: 4.4 });
  });

  it('inne pochodzenie to osobny przypadek, a po usunięciu ostatniego obciążenia dokument jest dalej ważny', () => {
    let p: Powierzchnia = ustawPochodzenie(zCiezarem(scianaZOknem(), true), 'q1', 'A');
    expect(p.przypadki.map((v) => v.dzialanie).sort()).toEqual(['A', 'G', 'G']);
    poprawny(p);
    for (const id of ['q1', 'q2']) p = usun(p, id);
    poprawny(zCiezarem(p, false));
    expect(podeprzyjZwykle({ ...p, podpory: [] }).podpory).toHaveLength(2);
  });
});

describe('kombinacje', () => {
  /** Płyta 10 × 4 m na trzech ścianach, z ciężarem i obciążeniem użytkowym na każdym przęśle. */
  const dwuprzeslowa = (): Plyta => {
    const p = plytaKwadratowa();
    const pole = (x: number) => [{ x, y: 0 }, { x: x + 5, y: 0 }, { x: x + 5, y: 4 }, { x, y: 4 }];
    return {
      ...p, obrys: [[0, 0], [10, 0], [10, 4], [0, 4]].map(([x, y], i) => ({ id: 'ABCD'[i]!, x: x!, y: y! })), przypadki: [{ id: 'z1', nazwa: '', dzialanie: 'G' }],
      podpory: [...['B', 'D'].map((krawedz) => ({ id: `S${krawedz}`, rodzaj: 'krawedz' as const, krawedz, ugiecie: 'zablokowany' as const, obrot: 'wolny' as const })), { id: 'S', rodzaj: 'linia', a: { x: 5, y: 0 }, b: { x: 5, y: 4 }, ugiecie: 'zablokowany' }],
      obciazenia: [{ id: 'g', rodzaj: 'powierzchniowe', przypadek: 'z1', q: 4 }, ...[0, 5].map((x) => ({ id: `q${x}`, rodzaj: 'powierzchniowe' as const, przypadek: 'z1', q: 6, obszar: pole(x) }))],
    };
  };

  it('obciążenia stałe działają razem, a każde zmienne ma własny przypadek', () => {
    let p: Powierzchnia = dwuprzeslowa();
    for (const id of ['q0', 'q5']) p = ustawPochodzenie(p, id, 'A');
    expect(p.przypadki.map((v) => v.dzialanie)).toEqual(['G', 'A', 'A']);
    expect(new Set(p.obciazenia.map((o) => o.przypadek)).size).toBe(3);
    // Drugi raz to samo niczego nie dokłada, a powrót do stałych sprząta po sobie.
    expect(ustawPochodzenie(p, 'q5', 'A').przypadki).toHaveLength(3);
    p = ustawPochodzenie(ustawPochodzenie(p, 'q0', 'G'), 'q5', 'G');
    expect(p.przypadki).toHaveLength(1);
    poprawny(p);
  });

  it('pręty w przęśle biorą się z układu, w którym działa tylko ono, a nad podporą z obu naraz', () => {
    let osobno: Powierzchnia = dwuprzeslowa();
    for (const id of ['q0', 'q5']) osobno = ustawPochodzenie(osobno, id, 'A');
    const razem = { ...osobno, obciazenia: osobno.obciazenia.map((o) => (o.id === 'q5' ? { ...o, przypadek: osobno.obciazenia[1]!.przypadek } : o)) } as Plyta;
    const [a, b] = [policz(osobno), policz(razem)].map((w) => (w as WynikPlyty).zbrojenie!.najwieksze);
    // Pasmo dwuprzęsłowe: w przęśle 0,0957 zamiast 0,0703 dla obciążenia zmiennego. (6.10b): 1,1475·4·0,0703 + 1,5·6·0,0957 wobec 0,0703.
    expect(a!.dolX.As / b!.dolX.As).toBeGreaterThan(1.15);
    expect(a!.dolX.As / b!.dolX.As).toBeLessThan(1.32);
    expect(a!.goraX.As / b!.goraX.As).toBeCloseTo(1, 2);
  });

  it('ściągi ściany obejmują wszystkie kombinacje, w których kratownica stoi', () => {
    const p = ustawPochodzenie(scianaZOknem(), scianaZOknem().obciazenia[1]!.id, 'A') as Tarcza;
    const zNormy = { ...p, parametry: { ...p.parametry, gammaGsup: 1.35, gammaQ: 1.5 } };
    const w = policz(zNormy) as WynikTarczy;
    const { kratownica, masa } = podpowiedz(zNormy)!;
    const q = policzonaKratownica(zNormy, kratownica, w)!;
    expect(q.nieStoi).toBeNull();
    expect(q.masaSciagow).toBeCloseTo(masa, 6);
    for (const m of w.kombinacje) for (const [i, r] of policzKratownice(zNormy, m, kratownica).prety.entries()) expect(q.prety[i]!.sciag?.sila ?? 0).toBeGreaterThanOrEqual(Math.max(r.N, 0) - 1e-3);
  });
});

describe('kratownica w dokumencie', () => {
  const k = podpowiedz(scianaZOknem())!.kratownica;
  it('nowy pręt tworzy węzeł tylko tam, gdzie go nie ma, a drugi taki sam nie powstaje', () => {
    const z = dodajPretKratownicy(k, k.wezly[0]!.id, { x: 2.7, y: 2.6 });
    expect([z.wezly.length, z.prety.length]).toEqual([k.wezly.length + 1, k.prety.length + 1]);
    expect(dodajPretKratownicy(z, z.wezly.at(-1)!.id, k.wezly[0]!.id)).toBe(z);
    poprawny({ ...scianaZOknem(), kratownica: z });
    expect(usunZKratownicy(z, 'pret', z.prety.at(-1)!.id)).toEqual(k);
  });

  it('podniesiony węzeł bierze ze sobą cały pas, więc kratownica zostaje w równowadze, a sam jeden ją psuje', () => {
    const p = scianaZOknem();
    const w = policz(p) as WynikTarczy;
    const rowna = (q: Kratownica) => policzonaKratownica({ ...p, kratownica: q }, q, w)!;
    const gorny = k.wezly.reduce((a, b) => (b.y > a.y ? b : a));
    const nizej = przesunWezel(p, k, gorny.id, { x: gorny.x, y: 2.25 });
    expect(nizej.wezly.filter((v, i) => v.y !== k.wezly[i]!.y)).toHaveLength(2);
    expect(rowna(nizej).wRownowadze).toBe(true);
    // Stal to siła razy długość: moment 931,5 kNm na ramieniu z daje w pasie dolnym 5 m · 931,5/z, a wieszaki po 405 kN mają razem 810·z.
    // Najmniej wychodzi przy z = 2,40 m, więc podpowiedź jest prawie najlżejsza, a niższy pas ma trochę więcej stali.
    const dolny = Math.min(...k.wezly.map((v) => v.y));
    const [z1, z2] = [gorny.y - dolny, 2.25 - dolny].map((q) => (5 * 931.5) / q + 810 * q) as [number, number];
    expect(rowna(nizej).masaSciagow / rowna(k).masaSciagow).toBeCloseTo(z2 / z1, 2);
    expect(z2).toBeGreaterThan(z1);
    expect(rowna(przesunWezel(p, k, gorny.id, { x: gorny.x, y: gorny.y - 0.3 }, true)).wRownowadze).toBe(false);
    // Poza ścianę ani w okno pas nie wejdzie.
    expect(przesunWezel(p, k, gorny.id, { x: gorny.x, y: 3.4 })).toBe(k);
  });

  it('wieszak odsunięty w bok potrzebuje przekątnej w środkowym polu: jeden pręt wystarcza, chyba że stoi tam okno', () => {
    const odsun = (p: Tarcza) => {
      const { kratownica: q } = podpowiedz(p)!;
      const gorny = q.wezly.reduce((a, b) => (b.y > a.y ? b : a));
      const w = policz(p) as WynikTarczy;
      const z = przesunWezel(p, q, gorny.id, { x: gorny.x + 0.3, y: gorny.y });
      expect(policzonaKratownica({ ...p, kratownica: z }, z, w)!.wRownowadze).toBe(false);
      return { z, w, pret: pretDoRownowagi(p, z, w) };
    };
    const bezOkna: Tarcza = { ...scianaZOknem(), otwory: [] };
    const { z, w, pret } = odsun(bezOkna);
    const cala = { ...z, prety: [...z.prety, pret!] };
    expect(policzonaKratownica({ ...bezOkna, kratownica: cala }, cala, w)!.wRownowadze).toBe(true);
    expect(odsun(scianaZOknem()).pret).toBeNull();
  });

  it('usunięta podpora znika też z węzłów, które przejmowały jej siłę', () => {
    poprawny(usun({ ...scianaZOknem(), kratownica: k }, 'P1'));
  });
});

describe('liczby na ekranie', () => {
  it('ściana z ECP 6.8: 20 nitek po 81 kN, po 10 w każdej podporze, a w niej 810 kN', () => {
    for (const otwory of [[], scianaZOknem().otwory]) {
      const w = policz({ ...scianaZOknem(), otwory }) as WynikTarczy;
      expect(w.nitki).toHaveLength(ILE_NITEK);
      for (const n of w.naNitke) expect(n).toBeCloseTo(81, 9);
      for (const r of w.reakcje) {
        expect(r.y).toBeCloseTo(810, 2);
        expect(w.nitki.filter((q) => q.idPodpory === r.idPodpory)).toHaveLength(10);
      }
    }
  });

  it('wiatr i siła z góry: w podporze nitki liczy się osobno w pionie i w poziomie, i każda grupa daje swoją reakcję', () => {
    const p: Tarcza = { ...scianaZOknem(), podpory: [{ id: 'P', rodzaj: 'krawedz', krawedz: 'A', x: 'zablokowany', y: 'zablokowany' }], obciazenia: [{ id: 'w', rodzaj: 'krawedziowe', przypadek: 'z1', krawedz: 'D', q: 40, pochylenie: 90 }, { id: 'F', rodzaj: 'sila', przypadek: 'z1', krawedz: 'C', s: 3, P: 90, szerokosc: 300 }] };
    const w = policz(p) as WynikTarczy;
    const wiersze = wPodporze(w, 'P');
    expect(wiersze.map((q) => [q.kierunek, Math.round(q.sila)])).toEqual([['pion', 90], ['poziom', 120]]);
    for (const q of wiersze) expect(Math.abs(q.ile * w.naNitke[1] - q.sila)).toBeLessThan(1.1 * w.naNitke[1]);
    expect(wiersze[0]!.ile + wiersze[1]!.ile).toBe(w.nitki.length);
  });

  it('płyta z zadania 15: moment w środku 0,0368·q·l², a naroże, którego nic nie trzyma, unosi się i zwiększa moment', () => {
    const p = plytaKwadratowa();
    const w = policz(p) as WynikPlyty;
    const naj = (v: WynikPlyty) => { let m = 0; for (let i = 0; i < 3 * v.siatka.wierzcholki; i += 3) m = Math.max(m, v.momenty[i]!); return m; };
    expect(naj(w) / (10 * 36)).toBeCloseTo(0.0368, 3);
    expect(w.uniesione).toEqual([]);
    // W narożu płyty Naviera przy ν = 0 siła 0,0926·q·l².
    for (const q of w.naroza) expect(-q.R / 360).toBeCloseTo(0.0926, 2);
    const lezy = policz(poprawny(ustawLezenie(p, true))) as WynikPlyty;
    expect(lezy.uniesione.length).toBeGreaterThan(10);
    expect(lezy.naroza).toEqual([]);
    expect(naj(lezy)).toBeGreaterThan(1.1 * naj(w));
    expect(ustawLezenie(ustawLezenie(p, true), false)).toEqual(p);
  });

  it('pręty płyty stoją co najwyżej tak rzadko, jak trzeba', () => {
    const { zbrojenie } = policz(plytaKwadratowa()) as WynikPlyty;
    const q = zbrojenie!.prety.dolX;
    if (!q || q === 'zaGesto') throw new Error();
    expect(q.As).toBeGreaterThanOrEqual(zbrojenie!.najwieksze.dolX.As);
    expect(zbrojenie!.kroki.dolX.at(-1)!.wynik).toBe(q.rozstaw);
  });

  it('w trakcie ciągnięcia nie liczy tego, czego nie widać, a ściana na rolkach mówi, że odjedzie', () => {
    const w = licz({ powierzchnia: scianaZOknem(), wReku: true, gestosc: 0.6, kratownica: true, kombinacje: null }) as WynikTarczy;
    expect([w.trajektorie, w.zbrojenie]).toEqual([null, null]);
    expect(w.nitki).toHaveLength(ILE_NITEK);
    const p = scianaZOknem();
    const naRolkach = licz({ powierzchnia: { ...p, podpory: p.podpory.map((v) => ({ ...v, x: 'wolny' as const })) }, wReku: false, gestosc: 1, kratownica: false, kombinacje: null });
    expect(naRolkach).toMatchObject({ ok: false, ruch: { x: 1 }, uwagi: [{ tresc: expect.stringContaining('odjechać w bok') }] });
  });
});

describe('zapis', () => {
  let baza: Map<string, { id: string; rewizja: number; nazwa: string; zmieniono: string; projekt: { nazwa: string } }>;
  const json = (tresc: unknown) => new Response(JSON.stringify(tresc));
  beforeEach(() => {
    baza = new Map();
    vi.stubGlobal('fetch', async (adres: string, { method = 'GET', body }: RequestInit = {}) => {
      const id = adres.split('/')[3];
      if (method === 'GET') return json(id ? baza.get(id) : [...baza.values()]);
      const { projekt } = JSON.parse(body as string);
      const nowy = { id: id ?? `p${baza.size + 1}`, rewizja: (baza.get(id ?? '')?.rewizja ?? 0) + 1, nazwa: projekt.nazwa, zmieniono: '2026-12-30T00:00:00Z', projekt };
      baza.set(nowy.id, nowy);
      return json(nowy);
    });
    otworzProjekt(nowyProjekt(), null);
  });

  it('ściana, płyta, rama i belka leżą na jednej liście i wracają takie, jakie były', async () => {
    await nowaPowierzchnia(scianaZOknem());
    zmienNazwe('Moja ściana');
    const sciana = usePowierzchnia.getState().powierzchnia;
    await nowaPowierzchnia(plytaKwadratowa());
    zmienNazwe('Moja płyta');
    const plyta = usePowierzchnia.getState().powierzchnia;
    await nowaBelka();
    expect(naEkraniePowierzchnia()).toBe(false);
    expect([...baza.values()].map((w) => w.nazwa)).toEqual(['Moja ściana', 'Moja płyta']);
    await otworzZapisany('p1');
    expect(dokument().tresc).toEqual(sciana);
    await otworzZapisany('p2');
    expect(dokument().tresc).toEqual(plyta);
    otworzTresc(zbudujZaczatek('rama'), null);
    expect([naEkraniePowierzchnia(), useUklad.getState().uklad?.nazwa]).toEqual([false, 'Rama']);
  });

  it('pusta kartka nie trafia na listę, a pierwszy obrys tak', async () => {
    await nowaPowierzchnia(pusta('tarcza'));
    await zapisz();
    expect(baza.size).toBe(0);
    zmienPowierzchnie((p) => dodajObrys(p, [{ x: 0, y: 0 }, { x: 4, y: 3 }])!.p);
    await zapisz();
    expect([...baza.values()].map((w) => w.nazwa)).toEqual(['Ściana']);
  });

  it('plik i link przechodzą przez schemat, a zepsuta ściana mówi zdaniem, co jest nie tak', () => {
    for (const p of [scianaZOknem(), plytaKwadratowa()]) expect(sprawdzTresc(JSON.parse(JSON.stringify(p)))).toEqual({ ok: true, tresc: p, zmiany: [] });
    expect(sprawdzTresc({ ...scianaZOknem(), obrys: scianaZOknem().obrys.slice(0, 3) })).toMatchObject({ ok: false, powod: expect.stringMatching(/\.$/) });
    expect(sprawdzTresc({ rodzaj: 'powierzchnia', praca: 'plyta' })).toEqual({ ok: false, powod: 'To nie jest płyta ze Strzemienia.' });
  });

  it('całe przeciągnięcie to jedno cofnięcie, a przerwane nie zostawia śladu', () => {
    otworzTresc(scianaZOknem(), null);
    const przed = dokument().tresc;
    for (const dx of [0.1, 0.2, 0.3]) zmienPowierzchnie((p) => przesunOtwor(p, p.otwory[0]!, dx, 0), 'otwor');
    zakonczGestPowierzchni();
    const po = dokument().tresc;
    cofnijNaEkranie();
    expect(dokument().tresc).toBe(przed);
    ponowNaEkranie();
    expect(dokument().tresc).toBe(po);
    zmienPowierzchnie((p) => przesunOtwor(p, p.otwory[0]!, 0.4, 0), 'drugi');
    odwolajGestPowierzchni();
    expect(dokument().tresc).toBe(po);
  });
});

it('gotowe przykłady są ważnymi dokumentami', () => {
  poprawny<Tarcza>(scianaZOknem());
  poprawny<Plyta>(plytaKwadratowa());
});
