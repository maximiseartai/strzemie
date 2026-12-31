/** Zmiany stopy jako czyste funkcje na dokumencie. Każda pilnuje, żeby słup mieścił się na stopie, a stopa w gruncie, więc rysunek zawsze da się policzyć. */
import { SILY_ZEROWE, wymiarySlupa, wysokoscStopy, type KierunekStopy, type KlasaBetonu, type Parametry, type SilyStopy, type Stopa, type ZestawSilStopy } from '@strzemie/silnik';
import { nowaStopa, parametryWRamie, policzStopeUkladu, slupStopy, zmienSlupStopy, type ElementStopa, type StopaUkladu, type Uklad } from '@strzemie/uklady';
import { nowyId, zParametrami } from './uklad.ts';

export type Slup = Stopa['slup'];

export type Bryla = ElementStopa['stopa'];

/** Co się zmienia razem: płaska i schodkowa to stopy, ława to pasek ściany. */
export type Ksztalt = 'plaska' | 'schodkowa' | 'lawa';

const wyniki = new WeakMap<ElementStopa, { u: Uklad; w: StopaUkladu }>();

export const ksztalt = ({ rodzaj, stopnie }: Bryla): Ksztalt => (rodzaj === 'lawa' ? 'lawa' : stopnie.length > 1 ? 'schodkowa' : 'plaska');

export const wysokosc = wysokoscStopy;

const NAJWIEKSZY_BOK = 12;

const NAJNIZSZA = 0.2;

const zaokraglij = (v: number, krok = 1e-3): number => Math.round(Math.round(v / krok) * krok * 1e6) / 1e6;

const wZakresie = (v: number, od: number, dokad: number): number => Math.min(Math.max(v, od), Math.max(od, dokad));

/** W górę do milimetra. Koło liczy się jak kwadrat, którego bok ma dowolnie wiele cyfr. */
const wGore = (v: number): number => Math.ceil(v * 1000 - 1e-6) / 1000;

const zMomentem = (s: SilyStopy, d: { L: number; B: number }, krok: number): SilyStopy => ({ ...s, M: { L: d.L === 0 ? s.M.L : zaokraglij(s.M.L + d.L, krok) + 0, B: d.B === 0 ? s.M.B : zaokraglij(s.M.B + d.B, krok) + 0 } });

/** Moment, który przesuwa siłę o milimetr. Dokładniej nikt nie wskaże ręką. */
const krokMomentu = (V: number): number => 10 ** Math.floor(Math.log10(Math.max(V, 1)) - 3);

/** Podany opór dopuszczalny porównuje się z siłami charakterystycznymi, a wszystko inne z obliczeniowymi. Rysunek pokazuje te, które się porównuje. */
export const ktoreSily = ({ grunt }: Pick<ElementStopa, 'grunt'>): 'charakterystyczne' | 'obliczeniowe' => (grunt.rodzaj === 'opor' && grunt.wartosc === 'dopuszczalny' ? 'charakterystyczne' : 'obliczeniowe');

/** Dalej stopa się przewraca, a naprężenie rośnie bez granic. */
const NAJDALEJ = 0.46;

// ---------------------------------------------------------------- jedna stopa z dokumentu

/** Wszystko, co robi się z jedną stopą. @param wezel w ramie węzeł, w którym stoi, a null w samodzielnym dokumencie, który ma tylko jedną */
export const modelStopy = (wezel: string | null) => {
  /** Rama może mieć kilka stóp, a mowa jest zawsze o tej, którą otwarto. Samodzielny dokument ma jedną. */
  const stopaZ = (u: Uklad): ElementStopa => {
    const stopy = u.elementy!.filter((e): e is ElementStopa => e.rodzaj === 'stopa');

    return stopy.find((e) => e.wezel === wezel) ?? stopy[0]!;
  };

  const zmien = (u: Uklad, f: (e: ElementStopa) => ElementStopa): Uklad => {
    const swoja = stopaZ(u);

    return { ...u, elementy: u.elementy!.map((e) => (e === swoja ? f(swoja) : e)) };
  };

  const zmienElement = (u: Uklad, zmiana: Partial<ElementStopa>): Uklad => zmien(u, (e) => ({ ...e, ...zmiana }));
  const zmienBryle = (u: Uklad, zmiana: Partial<Bryla>): Uklad => zmien(u, (e) => ({ ...e, stopa: { ...e.stopa, ...zmiana } }));
  /** Słup, którego silnik nie zna, zastępuje kwadrat, żeby było co narysować obok zdania z powodem. */
  const slupZ = (u: Uklad): Slup => slupStopy(u, stopaZ(u)) ?? { ksztalt: 'prostokat', L: 400, B: 400 };

  /** Liczy się raz na dokument, a przy przeciąganiu w każdej klatce: trwa około milisekundy. */
  function policzona(u: Uklad): StopaUkladu {
    const e = stopaZ(u);
    const jest = wyniki.get(e);

    if (jest?.u === u) return jest.w;
    const w = policzStopeUkladu(u, e.id);
    wyniki.set(e, { u, w });

    return w;
  }

  /** Siły, z którymi stopa jest liczona. Stopa w ramie nie ma ich w dokumencie, tylko bierze z obwiedni. */
  const silyZ = (u: Uklad): readonly ZestawSilStopy[] => policzona(u).element.sily ?? [];
  /** Siły z ramy zmienia się w ramie. */
  const zRamy = (u: Uklad): boolean => stopaZ(u).sily === undefined;

  /** To, co stoi na danym stopniu: wyższy stopień albo słup, m. */
  const naStopniu = (u: Uklad, nr: number, k: KierunekStopy): number => stopaZ(u).stopa.stopnie[nr + 1]?.[k] ?? wymiarySlupa(slupZ(u))[k];

  function zakresBoku(u: Uklad, k: KierunekStopy, nr = 0): [od: number, dokad: number] {
    const { stopa } = stopaZ(u);
    const nizszy = stopa.stopnie[nr - 1];
    // Tylko podstawa może stać mimo słupa. Wyższe stopnie stoją na niej razem z nim.
    const mimo = 2 * Math.abs(stopa.przesuniecie[k]);

    return [wGore(naStopniu(u, nr, k) + (nr === 0 ? mimo : 0)), nizszy ? nizszy[k] - (nr === 1 ? mimo : 0) : NAJWIEKSZY_BOK];
  }

  /** Najwyższy stopień rośnie, więc dolne zostają. */
  function zakresWysokosci(u: Uklad, nr = stopaZ(u).stopa.stopnie.length - 1): [od: number, dokad: number] {
    const { stopa } = stopaZ(u);

    return [stopa.stopnie.length > 1 ? 0.1 : NAJNIZSZA, stopa.glebokosc - (wysokosc(stopa) - stopa.stopnie[nr]!.h)];
  }

  function zakresPrzesuniecia(u: Uklad, k: KierunekStopy): number {
    const { stopa } = stopaZ(u);

    return stopa.rodzaj === 'lawa' && k === 'L' ? 0 : Math.max(0, -wGore(-(stopa.stopnie[0]![k] - naStopniu(u, 0, k)) / 2));
  }

  const zmienStopien = (u: Uklad, nr: number, zmiana: Partial<Bryla['stopnie'][number]>): Uklad =>
    zmienBryle(u, { stopnie: stopaZ(u).stopa.stopnie.map((s, i) => (i === nr ? { ...s, ...zmiana } : s)) });

  function ustawBok(u: Uklad, k: KierunekStopy, v: number, nr = 0): Uklad {
    if (stopaZ(u).stopa.rodzaj === 'lawa' && k === 'L') return u;

    return zmienStopien(u, nr, { [k]: zaokraglij(wZakresie(v, ...zakresBoku(u, k, nr))) });
  }

  function ustawWysokosc(u: Uklad, h: number, nr = stopaZ(u).stopa.stopnie.length - 1): Uklad {
    const po = zmienStopien(u, nr, { h: zaokraglij(wZakresie(h, ...zakresWysokosci(u, nr))) });
    const { stopa } = stopaZ(po);

    // Siły podane na wierzchu stopy zostają na nim, a podane wyżej zostają tam, gdzie były.
    return stopa.poziomSil !== undefined && stopa.poziomSil < wysokosc(stopa) ? zmienBryle(po, { poziomSil: wysokosc(stopa) }) : po;
  }

  const ustawGlebokosc = (u: Uklad, D: number): Uklad => zmienBryle(u, { glebokosc: zaokraglij(wZakresie(D, wysokosc(stopaZ(u).stopa), 10)) });

  function ustawPrzesuniecie(u: Uklad, p: { L: number; B: number }): Uklad {
    const w = (k: KierunekStopy) => {
      const naj = zakresPrzesuniecia(u, k);

      return zaokraglij(wZakresie(p[k], -naj, naj)) + 0;
    };

    return zmienBryle(u, { przesuniecie: { L: w('L'), B: w('B') } });
  }

  /** Słup nie urośnie ponad stopień, na którym stoi. Najpierw trzeba powiększyć stopę. */
  function ustawSlup(u: Uklad, slup: Slup): Uklad {
    const { stopa } = stopaZ(u);
    const gora = stopa.stopnie.at(-1)!;
    const jeden = stopa.stopnie.length === 1;
    const naj = (k: KierunekStopy) => Math.floor(1000 * (gora[k] - (jeden ? 2 * Math.abs(stopa.przesuniecie[k]) : 0)) + 1e-6);
    const mm = (v: number, k: KierunekStopy) => wZakresie(Math.round(v), 50, naj(k));

    if (stopa.rodzaj === 'lawa') return zmienSlupStopy(u, stopaZ(u), { ksztalt: 'prostokat', L: 1000, B: mm(slup.ksztalt === 'kolo' ? slup.srednica : slup.B, 'B') });

    // Koło liczy się jak kwadrat o tym samym polu, ale na stopie musi zmieścić się ono samo.
    if (slup.ksztalt === 'kolo') return zmienSlupStopy(u, stopaZ(u), { ksztalt: 'kolo', srednica: Math.min(mm(slup.srednica, 'L'), mm(slup.srednica, 'B')) });

    return zmienSlupStopy(u, stopaZ(u), { ksztalt: 'prostokat', L: mm(slup.L, 'L'), B: mm(slup.B, 'B') });
  }

  /** Ława ma inne siły niż stopa, bo podaje się je na metr ściany, więc zmiana rodzaju zaczyna od typowej ławy albo stopy. Grunt i materiały zostają. */
  function ustawKsztalt(u: Uklad, na: Ksztalt): Uklad {
    const { stopa } = stopaZ(u);

    if (ksztalt(stopa) === na) return u;

    if (na === 'lawa' || stopa.rodzaj === 'lawa') {
      const wzor = na === 'lawa' ? startowaLawa() : startowaStopa();
      const { stopa: nowa, sily } = stopaZ(wzor);
      const baza = zmienSlupStopy({ ...u, elementy: u.elementy!.map((e) => (e === stopaZ(u) ? { ...stopaZ(u), stopa: { ...nowa, glebokosc: Math.max(stopa.glebokosc, wysokosc(nowa)) }, sily } : e)) }, stopaZ(u), slupZ(wzor));

      return na === 'schodkowa' ? ustawKsztalt(baza, na) : baza;
    }

    const [podstawa] = stopa.stopnie as [Bryla['stopnie'][number]];
    const h = wysokosc(stopa);

    if (na === 'plaska') return zmienBryle(u, { stopnie: [{ ...podstawa, h }] });
    const c = wymiarySlupa(slupZ(u));
    // Wyższy stopień stoi środkiem pod słupem, więc nie może być od niego mniejszy ani wystawać za krawędź podstawy.
    const polowa = (k: KierunekStopy) => zaokraglij(wZakresie(zaokraglij((podstawa[k] + c[k]) / 2, 0.05), wGore(c[k]), podstawa[k] - 2 * Math.abs(stopa.przesuniecie[k])));
    const dol = zaokraglij(h / 2, 0.05);

    return zmienBryle(u, { stopnie: [{ ...podstawa, h: dol }, { L: polowa('L'), B: polowa('B'), h: zaokraglij(h - dol) }] });
  }

  /**
   * Przesunięta siła to inny moment, M = V · e. Zmienia się ten, który w tej kombinacji jest większy: od obciążeń stałych albo zmiennych.
   * @param cel mimośród wypadkowej w podstawie w kombinacji `nr`, m
   */
  function ustawMimosrod(u: Uklad, nr: number, cel: { L: number; B: number }): Uklad {
    const r = policzona(u);
    const k = r.ok ? r.wynik.kombinacje[nr] : undefined;

    if (!k) return u;
    const e = stopaZ(u);

    if (!e.sily) return u;
    const ktore = ktoreSily(e);
    const { V, M } = k[ktore].efektywne;

    if (!(V > 0)) return u;
    const { stopnie: [podstawa], rodzaj } = e.stopa;
    const doCelu = (q: KierunekStopy) => (rodzaj === 'lawa' && q === 'L' ? 0 : wZakresie(cel[q], -NAJDALEJ * podstawa![q], NAJDALEJ * podstawa![q]) * V - M[q]);
    const d = { L: doCelu('L'), B: doCelu('B') };
    const [krok, G, Q] = [krokMomentu(V), ...(ktore === 'obliczeniowe' ? [k.mnozniki?.G ?? 1, k.mnozniki?.Q ?? 0] as const : [1, k.mnozniki?.Q ? 1 : 0] as const)];

    const naZestaw = ({ sily: zapisane, ...z }: ZestawSilStopy): ZestawSilStopy => {
      if (zapisane.rodzaj === 'obliczeniowe') {
        const sily = zapisane;
        const g = ktore === 'obliczeniowe' ? 1 : 1 / (sily.srednia ?? 1.4);

        return { ...z, sily: { ...sily, razem: zMomentem(sily.razem, { L: d.L / g, B: d.B / g }, krok) } };
      }

      // Siła przesunięta ręką nie jest już kombinacją, którą wybrała rama.
      const { zRamy: _, ...sily } = zapisane;
      const ile = ({ M: m }: SilyStopy, g: number) => g * Math.hypot(m.L, m.B);
      const zmienne = Q > 0 && ile(sily.zmienne, Q) > ile(sily.stale, G);
      const przez = (g: number) => ({ L: d.L / g, B: d.B / g });

      return { ...z, sily: zmienne ? { ...sily, zmienne: zMomentem(sily.zmienne, przez(Q), krok) } : { ...sily, stale: zMomentem(sily.stale, przez(G), krok) } };
    };

    return zmienElement(u, { sily: e.sily.map((z, i) => (i === k.zestaw ? naZestaw(z) : z)) });
  }

  const zmienSily = (u: Uklad, f: (sily: ZestawSilStopy[]) => ZestawSilStopy[]): Uklad => {
    const { sily } = stopaZ(u);

    return sily ? zmienElement(u, { sily: f(sily) }) : u;
  };

  const zmienZestaw = (u: Uklad, id: string, f: (z: ZestawSilStopy) => ZestawSilStopy): Uklad => zmienSily(u, (sily) => sily.map((z) => (z.id === id ? f(z) : z)));

  const dodajZestaw = (u: Uklad): Uklad => zmienSily(u, (sily) => {
    let nr = sily.length + 1;

    while (sily.some((z) => z.id === `z${nr}`)) nr++;

    return [...sily, { ...sily.at(-1)!, id: `z${nr}`, nazwa: `Zestaw ${nr}` }];
  });

  const usunZestaw = (u: Uklad, id: string): Uklad => zmienSily(u, (sily) => (sily.length < 2 ? sily : sily.filter((z) => z.id !== id)));

  /** Siły zmienione ręcznie nie są już tymi, które oddał słup. */
  const bezPochodzenia = (u: Uklad): Uklad => zmien(u, (e) => {
    const { skadSily: _, ...reszta } = e;

    return reszta;
  });

  /** Wymiary na pierwszy rzut oka: podstawa z samego nacisku, wysokość z wysięgu. Dokładnie dobierze je przycisk. */
  function zeWstepnymiWymiarami(u: Uklad): Uklad {
    const e = stopaZ(u);
    const q = e.grunt.rodzaj === 'opor' ? e.grunt.q : 250;
    const sily = silyZ(u).map(({ sily: s }) => (s.rodzaj === 'obliczeniowe' ? s.razem : (s.zRamy?.razem ?? { V: 1.35 * s.stale.V + 1.5 * s.zmienne.V, H: s.stale.H, M: s.stale.M })));
    const V = Math.max(...sily.map((s) => s.V), 1);
    const c = wymiarySlupa(slupZ(u));
    // Zapas 40% idzie po połowie na ciężar stopy i na mimośród.
    let bok = Math.ceil(Math.sqrt((1.4 * V) / q) / 0.1) * 0.1;
    // Pod słupem ramy moment bywa większy niż ten zapas. Nacisk na krawędzi rośnie wtedy z sześcianem boku, więc sprawdzamy go wprost.
    const naKrawedzi = (b: number) => Math.max(...sily.map((s) => (1.2 * s.V) / b ** 2 + (6 * (Math.hypot(s.M.L, s.M.B) + Math.hypot(s.H.L, s.H.B) * 0.5)) / b ** 3));

    while (e.sily === undefined && bok < 8 && naKrawedzi(bok) > q) bok += 0.1;
    bok = Math.min(Math.round(bok * 10) / 10, 8);
    const h = Math.max(Math.ceil((bok - Math.min(c.L, c.B)) / 4 / 0.05) * 0.05, 0.3);
    const plytko = zmienBryle(u, { glebokosc: Math.max(e.stopa.glebokosc, h + 0.4) });
    const po = ustawWysokosc(ustawBok(ustawBok(plytko, 'L', bok), 'B', bok), h);
    const { zbrojenie } = stopaZ(po).stopa;
    // W małej stopie gruby pręt nie zdąży się zakotwić między słupem a krawędzią.
    const [rozstaw, srednica] = e.sily === undefined && bok < 2.4 ? [0.1, bok < 1.8 ? 10 : 12] : [0.15, 16];
    const pretow = Math.max(Math.round(bok / rozstaw), 4);

    return zmienBryle(po, { zbrojenie: { ...zbrojenie, L: { liczba: pretow, srednica }, B: { liczba: pretow, srednica } } });
  }

  /** Współczynniki kombinacji ma rama, gdy jest w niej obwiednia, a inaczej sama stopa. */
  const parametryStopy = (u: Uklad): Parametry => parametryWRamie(u, stopaZ(u).parametry);

  const zmienParametry = (u: Uklad, zmiana: Partial<Parametry>): Uklad => {
    const przed = parametryStopy(u);
    const po = { ...przed, ...zmiana };

    return zParametrami(zmienElement(u, { parametry: po }), przed, po);
  };

  return {
    stopaZ, zmienElement, zmienBryle, slupZ, policzona, silyZ, zRamy, zakresBoku, zakresWysokosci, zakresPrzesuniecia, ustawBok, ustawWysokosc, ustawGlebokosc, ustawPrzesuniecie, ustawSlup, ustawKsztalt, ustawMimosrod, zmienZestaw, dodajZestaw, usunZestaw, bezPochodzenia, parametryStopy, zmienParametry, zeWstepnymiWymiarami,
  };
};

// ---------------------------------------------------------------- początek

const sily = (V: number, H: number, M: number, wzdluz: KierunekStopy = 'L'): SilyStopy => ({ ...SILY_ZEROWE, V, H: { L: 0, B: 0, [wzdluz]: H }, M: { L: 0, B: 0, [wzdluz]: M } });

const GRUNT: ElementStopa['grunt'] = { rodzaj: 'opor', q: 300, wartosc: 'obliczeniowy', tarcie: 20 };

/** Moment odsuwa siłę od środka na tyle, że od razu widać nierówny nacisk, a cała podstawa jeszcze dociska grunt. */
export const startowaStopa = (): Uklad => nowaStopa({
  nazwa: 'Stopa pod słupem', slup: { ksztalt: 'prostokat', L: 400, B: 400 },
  stopa: { rodzaj: 'stopa', stopnie: [{ L: 2.6, B: 2, h: 0.5 }], przesuniecie: { L: 0, B: 0 }, glebokosc: 1.2, zasypka: 18, zbrojenie: { otulina: 50, dolem: 'L', L: { liczba: 12, srednica: 16 }, B: { liczba: 14, srednica: 12 } } },
  grunt: GRUNT, sily: [{ id: 'z1', nazwa: 'Zestaw 1', sytuacja: 'trwala', sily: { rodzaj: 'charakterystyczne', stale: sily(480, 10, 55), zmienne: sily(170, 10, 45) } }],
});

const startowaLawa = (): Uklad => nowaStopa({
  nazwa: 'Ława pod ścianą', slup: { ksztalt: 'prostokat', L: 1000, B: 250 },
  stopa: { rodzaj: 'lawa', stopnie: [{ L: 1, B: 1.2, h: 0.4 }], przesuniecie: { L: 0, B: 0 }, glebokosc: 1.2, zasypka: 18, zbrojenie: { otulina: 50, dolem: 'B', L: { liczba: 5, srednica: 8 }, B: { liczba: 5, srednica: 12 } } },
  grunt: GRUNT, sily: [{ id: 'z1', nazwa: 'Zestaw 1', sytuacja: 'trwala', sily: { rodzaj: 'charakterystyczne', stale: sily(130, 0, 8, 'B'), zmienne: sily(35, 0, 4, 'B') } }],
});

/** Stopa pod słupem ramy. Sił nie zapisuje, bo bierze je z obwiedni. Druga stopa tej samej ramy zaczyna od gruntu i betonu pierwszej. */
export function zeStopaRamy(u: Uklad, wezel: string): Uklad {
  if (u.elementy?.some((e) => e.rodzaj === 'stopa' && e.wezel === wezel)) return u;
  const wzor = u.elementy?.find((e): e is ElementStopa => e.rodzaj === 'stopa') ?? modelStopy(null).stopaZ(startowaStopa());
  const { sily: _, skadSily: __, ...e } = wzor;
  const nowa: ElementStopa = { ...e, id: nowyId(u.elementy ?? [], 'e'), wezel, stopa: { ...e.stopa, stopnie: [{ L: 8, B: 8, h: 0.5 }], przesuniecie: { L: 0, B: 0 } } };

  return modelStopy(wezel).zeWstepnymiWymiarami({ ...u, elementy: [...(u.elementy ?? []), nowa] });
}

export interface SilyNaStope {
  /** Skąd są, na przykład „Słup AB”. */
  nazwa: string;
  /** Przekrój słupa w osiach stopy, mm: L wzdłuż osi x układu, B wzdłuż osi z. */
  slup: Stopa['slup'];
  beton: KlasaBetonu;
  /** Co najmniej jeden. Znaki jak w `silyZReakcji`: V w dół, H i M dociskają dodatnią krawędź. Siły są w podstawie słupa, czyli na wierzchu stopy. */
  zestawy: ZestawSilStopy[];
  /** Co stopa ma powiedzieć o tych siłach, jednym zdaniem. null = nic. */
  uwaga: string | null;
}

/** Stopa z siłami, które oddał słup. */
export function stopaPodSlup({ nazwa, slup, beton, zestawy, uwaga }: SilyNaStope): Uklad {
  const { ustawBok, ustawSlup, zmienElement, zeWstepnymiWymiarami } = modelStopy(null);
  // Najpierw duża podstawa, żeby zmieścił się na niej każdy słup.
  const duza = ustawBok(ustawBok({ ...startowaStopa(), nazwa: `Stopa, ${nazwa.charAt(0).toLocaleLowerCase('pl')}${nazwa.slice(1)}`.slice(0, 120) }, 'L', 8), 'B', 8);

  return zeWstepnymiWymiarami(zmienElement(ustawSlup(duza, slup), { beton, sily: zestawy, skadSily: { nazwa, ...(uwaga && { uwaga }) } }));
}
