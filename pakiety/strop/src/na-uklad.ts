/**
 * Słup i stopa ze stropu jako układ, czyli dokument, który otwiera się na ich ekranach i który idzie do sprawdzeń. Jest jeden, więc strop i ekran
 * nie mogą podać dwóch różnych wykorzystań. Siły w nim są zawsze ze stropu, a z powrotem wraca tylko to, co ktoś zmienił.
 */
import {
  ciezarStopy as ciezarZGruntem, nowyProjekt, SILY_ZEROWE, TABELA_ODDZIALYWAN, type CiezarStopy, type Grunt, type Projekt, type SilyStopy, type Stopa as StopaSilnika, type ZbrojenieSlupa, type ZestawSilStopy,
} from '@strzemie/silnik';
import { ID_SLUPA, ID_STOPY, nowaStopa, przykladoweZbrojenie, slupNaPodporach, type ElementSlup, type ElementStopa, type Material, type Uklad } from '@strzemie/uklady';
import { GLEBOKOSC_STOPY, ZASYPKA, zalozeniaDomyslne } from './rozstawienie.ts';
import type { Element, Slup, Stopa, Teczka, UstawieniaSlupa, UstawieniaStopy } from './schemat.ts';
import type { SilySztuki } from './sily.ts';
import { zestawySil } from './slup.ts';

/** Krótko, bo stoi w wierszu listy. Tak samo nazywają się zestawy na ekranie słupa. */
const NAZWA_ZESTAWU = { Nmax: 'N max', Mmax: 'M max', Mmin: 'M min' } as const;

/** Beton i stal, z których jest strop. */
export function materialyStropu({ elementy }: Pick<Teczka, 'elementy'>): Projekt['materialy'] {
  for (const e of elementy) if (e.rodzaj === 'plyta' || e.rodzaj === 'belka') return e.rodzaj === 'plyta' ? e.plyta.materialy : e.projekt.materialy;
  return nowyProjekt().materialy;
}

const jakiJest = <R extends Element['rodzaj']>(s: SilySztuki, rodzaj: R): Extract<Element, { rodzaj: R }> => {
  const { element } = s.sztuka;
  if (element.rodzaj !== rodzaj) throw new Error(`„${element.id}” to nie ${rodzaj}.`);
  return element as Extract<Element, { rodzaj: R }>;
};

// ---------------------------------------------------------------- słup

/**
 * Górę słupa trzyma strop, a dół stopa. Siła jest ta z podstawy, już z ciężarem słupa, bo norma i tak sprawdza go na największą.
 * @param zbrojenie pręty na początek, gdy nikt ich jeszcze nie dobrał
 */
export function ukladSlupa(t: Teczka, s: SilySztuki, zbrojenie?: ZbrojenieSlupa): Uklad {
  const { slup } = jakiJest(s, 'slup');
  const { stalPodluzna, beton: betonStropu, kruszywo: kruszywoStropu } = materialyStropu(t);
  const { beton = betonStropu, kruszywo = kruszywoStropu, wiek, cement, ...element } = slup.ustawienia ?? {};
  const prety = slup.zbrojenie ?? zbrojenie;
  const { skladanie, odpornosc } = t.ustawienia;
  const zestawy = zestawySil(s.przekroje!, skladanie, slup.parametry);
  const u = slupNaPodporach({
    nazwa: slup.nazwa, wysokosc: slup.wysokosc, przekroj: slup.przekroj, dol: slup.podstawa === 'utwierdzenie' ? 'utwierdzony' : 'przegub', gora: 'przegub',
    beton, stal: stalPodluzna, parametry: slup.parametry, ...(prety && { zbrojenie: prety }),
    // Układ liczy moment głowicy zgodnie z zegarem, a strop tak, jak działa na stopę.
    sily: zestawy.map((z) => ({ nazwa: NAZWA_ZESTAWU[z.id], N: z.Ndol, M: 0 - z.M })),
    element: { udzialDlugotrwaly: udzialDlugotrwaly(s, t), ...(odpornosc !== undefined && { odpornosc }), ...bezPustych(element) },
  });
  return { ...u, materialy: u.materialy.map((m) => (m.rodzaj === 'beton' ? { ...m, kruszywo, ...(wiek !== undefined && { wiek }), ...(cement && { cement }) } : m)) };
}

/** Jaka część siły albo momentu działa zawsze, do pełzania. Większa z obu, bo dłużej działające obciążenie bardziej wygina słup. */
function udzialDlugotrwaly({ przekroje, sztuka: { element } }: SilySztuki, { ustawienia: { skladanie } }: Teczka): number {
  const { parametry } = (element as Extract<Element, { rodzaj: 'slup' }>).slup;
  const [stale, wszystkie] = (['quasiStala', 'sgn'] as const).map((stan) => zestawySil(przekroje!, skladanie, parametry, stan)) as [ReturnType<typeof zestawySil>, ReturnType<typeof zestawySil>];
  const udzialy = wszystkie.flatMap((z, i) => [[stale[i]!.Ndol, z.Ndol], [stale[i]!.M, z.M]].flatMap(([a, b]) => (Math.abs(b!) > 1e-9 ? [Math.abs(a! / b!)] : [])));
  return Math.min(1, Math.ceil(100 * Math.max(0, ...udzialy) - 1e-9) / 100) || 1;
}

const POLA_SLUPA = ['stalPodluzna', 'stalStrzemion', 'srodowisko', 'wyboczenie', 'metoda', 'imperfekcja', 'przyblizoneAB'] as const satisfies readonly (keyof ElementSlup & keyof UstawieniaSlupa)[];
const POLA_BETONU = ['beton', 'wiek', 'cement', 'kruszywo'] as const;

/**
 * Słup po zmianach zrobionych na jego ekranie.
 * @param poczatek układ, od którego ekran zaczął
 * @param wybrane czy ktoś wybrał już pręty. Przykładowe zostają tylko na ekranie.
 */
export function slupZUkladu(slup: Slup, poczatek: Uklad, po: Uklad, wybrane: boolean): Slup {
  if (po === poczatek) return slup;
  const czesci = (u: Uklad) => ({
    e: u.elementy!.find((e): e is ElementSlup => e.id === ID_SLUPA && e.rodzaj === 'slup')!,
    m: u.materialy[0] as Extract<Material, { rodzaj: 'beton' }>, s: u.przekroje[0]!, dol: u.wezly[0]!, gora: u.wezly[1]!,
  });
  const [a, b] = [czesci(poczatek), czesci(po)];
  const { ustawienia: _, zbrojenie: __, ...reszta } = slup;
  const ustawienia = zmienione<UstawieniaSlupa>(slup.ustawienia, { ...wez(a.e, POLA_SLUPA), ...wez(a.m, POLA_BETONU) }, { ...wez(b.e, POLA_SLUPA), ...wez(b.m, POLA_BETONU) });
  return {
    ...reszta, wysokosc: b.gora.y - b.dol.y, podstawa: b.dol.podpora?.wiezy.wokolZ === 'zablokowany' ? 'utwierdzenie' : 'przegub', parametry: b.e.parametry,
    przekroj: b.s.rodzaj === 'kolo' ? { ksztalt: 'kolo', srednica: b.s.srednica } : b.s.rodzaj === 'ksztalt' && b.s.ksztalt.ksztalt === 'prostokat' ? { ksztalt: 'prostokat', b: b.s.ksztalt.b, h: b.s.ksztalt.h } : slup.przekroj,
    ...(wybrane && { zbrojenie: b.e.zbrojenie }), ...(ustawienia && { ustawienia }),
  };
}

// ---------------------------------------------------------------- stopa

/** Słup nad stopą. null = nic na niej jeszcze nie stoi. */
export function slupNad({ elementy }: Pick<Teczka, 'elementy'>, { sztuka }: Pick<SilySztuki, 'sztuka'>): Slup | null {
  const e = elementy.find((q) => q.id === sztuka.przychodzi[0]?.z.element);
  return e?.rodzaj === 'slup' ? e.slup : null;
}

/** Tak przyjmuje strop, dopóki nikt nie otworzył stopy: opór gruntu z rzutu, a obok stopy zasypka i posadzka bez obciążenia. */
export function stopaDomyslnie({ B, L, wysokosc }: Pick<Stopa, 'B' | 'L' | 'wysokosc'>) {
  const co15cm = (bok: number) => Math.max(4, Math.round(bok / 0.15) + 1);
  return {
    przesuniecie: { L: 0, B: 0 }, glebokosc: Math.max(GLEBOKOSC_STOPY, wysokosc), zasypka: ZASYPKA,
    grunt: { rodzaj: 'opor', q: zalozeniaDomyslne().oporGruntu, wartosc: 'obliczeniowy', tarcie: 20 } satisfies Grunt as Grunt,
    // Belka zgina słup w kierunku B, więc pręty wzdłuż B mają dostać większe ramię.
    zbrojenie: { otulina: 50, dolem: 'B', L: { liczba: co15cm(B), srednica: 16 }, B: { liczba: co15cm(L), srednica: 16 } } satisfies StopaSilnika['zbrojenie'] as StopaSilnika['zbrojenie'],
  };
}

const SLUP_NA_NIBY: Pick<Slup, 'przekroj'> = { przekroj: { ksztalt: 'prostokat', b: 300, h: 300 } };

/** Bryła, grunt i ciężar tak, jak czyta je silnik. Moment ze słupa działa wzdłuż B, bo w tej płaszczyźnie leży podciąg. */
export function bryla(stopa: Stopa, slup: Slup | null) {
  const { wyzszeStopnie = [], grunt, przesuniecie, glebokosc, zasypka, naziom, naziomZObuStron, przemarzanie } = stopa.ustawienia ?? {};
  const domyslne = stopaDomyslnie(stopa);
  const { przekroj: p } = slup ?? SLUP_NA_NIBY;
  const nadPodstawa = wyzszeStopnie.reduce((s, q) => s + q.h, 0);
  return {
    stopa: {
      rodzaj: 'stopa', stopnie: [{ L: stopa.L, B: stopa.B, h: zaokraglij(stopa.wysokosc - nadPodstawa) }, ...wyzszeStopnie], slup: p.ksztalt === 'kolo' ? { ksztalt: 'kolo', srednica: p.srednica } : { ksztalt: 'prostokat', L: p.b, B: p.h },
      przesuniecie: przesuniecie ?? domyslne.przesuniecie, glebokosc: glebokosc ?? domyslne.glebokosc, zasypka: zasypka ?? domyslne.zasypka, ...bezPustych({ naziom, naziomZObuStron, przemarzanie }), zbrojenie: stopa.zbrojenie ?? domyslne.zbrojenie,
    } satisfies StopaSilnika as StopaSilnika,
    grunt: grunt ?? domyslne.grunt, ciezar: stopa.ciezar,
  };
}
const zaokraglij = (v: number): number => Math.round(v * 1e6) / 1e6;

/** To, co stopa dokłada od siebie: beton, zasypka i posadzka. Liczy to `ciezarStopy` z silnika, ten sam, od którego zaczyna `policzStope`. */
export const ciezarStopy = (stopa: Stopa, slup: Slup | null): CiezarStopy => ciezarZGruntem(bryla(stopa, slup));

export function ukladStopy(t: Teczka, s: SilySztuki): Uklad {
  const { stopa } = jakiJest(s, 'stopa');
  const slup = slupNad(t, s);
  const { stopa: { slup: przekroj, ...ksztalt }, grunt, ciezar } = bryla(stopa, slup);
  const m = materialyStropu(t);
  const { beton = m.beton, stal = m.stalPodluzna, kruszywo = m.kruszywo, wspolczynniki, opcje } = stopa.ustawienia ?? {};
  return nowaStopa({
    nazwa: stopa.nazwa, slup: przekroj, betonSlupa: slup?.ustawienia?.beton ?? m.beton, stopa: ksztalt, grunt, ciezar, beton, stal, kruszywo, parametry: stopa.parametry,
    ...(wspolczynniki && { wspolczynniki: bezPustych(wspolczynniki) }), ...(opcje && { opcje: bezPustych(opcje) }), sily: silyNaStope(s, t),
    ...(slup && { pretySlupa: { zbrojenie: slup.zbrojenie ?? przykladoweZbrojenie(slup.przekroj), stal: slup.ustawienia?.stalPodluzna ?? m.stalPodluzna, wzdluzL: 'b', przyklad: slup.zbrojenie === undefined } as const }),
  });
}

/** Stałe i zmienne osobno, bo stopę sprawdza się też wtedy, gdy zmiennych nie ma. Zmienne mają już ψ₀ obciążeń, które towarzyszą. */
function silyNaStope({ przekroje, sztuka }: SilySztuki, { ustawienia: { skladanie } }: Teczka): ZestawSilStopy[] {
  const { stale, pola } = przekroje!.gora[skladanie];
  const { parametry } = (sztuka.element as Extract<Element, { rodzaj: 'stopa' }>).stopa;
  const wzdluzB = ({ R, M, H }: { R: number; M: number; H: number }): SilyStopy => ({ ...SILY_ZEROWE, V: R, H: { L: 0, B: H }, M: { L: 0, B: M } });
  return zestawySil(przekroje!, skladanie, parametry, 'charakterystyczna').map((z): ZestawSilStopy => {
    const zmienne = { R: z.N - stale.R, M: z.M - stale.M, H: z.H - stale.H };
    // W (6.10a) każde zmienne ma swoje ψ₀, a silnik stopy zna jedno dla całej sumy. Bierzemy to, przy którym żadna siła nie wyjdzie mniejsza.
    const wspolne = (ktore: 'psi0' | 'psi2'): number => {
      const zPsi = z.pola.map((k) => pola.get(k)!).map((p) => ({ p, psi: TABELA_ODDZIALYWAN[p.dzialanie].psi?.[ktore] ?? 1 }));

      return Math.min(1, Math.max(0, ...(['R', 'M'] as const).map((co) => (Math.abs(zmienne[co]) < 1e-9 ? 0 : Math.abs(zPsi.reduce((a, q) => a + q.psi * q.p[co], 0) / zmienne[co])))));
    };

    return { id: z.id, nazwa: NAZWA_ZESTAWU[z.id], sytuacja: 'trwala', sily: { rodzaj: 'charakterystyczne', stale: wzdluzB(stale), zmienne: wzdluzB(zmienne), psi0: wspolne('psi0'), psi2: wspolne('psi2') } };
  });
}

const POLA_BRYLY = ['przesuniecie', 'glebokosc', 'zasypka', 'naziom', 'naziomZObuStron', 'przemarzanie'] as const satisfies readonly PoleBryly[];

const POLA_INNYM_MIEJSCEM = ['rodzaj', 'stopnie', 'zbrojenie'] as const satisfies readonly PoleBryly[];

const POLA_KTORYCH_STROP_NIE_ZNA = ['poziomSil', 'naziomZmienny'] as const satisfies readonly PoleBryly[];

type PoleBryly = keyof ElementStopa['stopa'];

type Nic<T extends never> = T;

export type PolaZgubioneWStropie = Nic<Exclude<PoleBryly, (typeof POLA_BRYLY)[number] | (typeof POLA_INNYM_MIEJSCEM)[number] | (typeof POLA_KTORYCH_STROP_NIE_ZNA)[number]>>;

const POLA_STOPY = ['grunt', 'beton', 'stal', 'kruszywo', 'wspolczynniki', 'opcje'] as const satisfies readonly (keyof ElementStopa & keyof UstawieniaStopy)[];

/** Stopa po zmianach zrobionych na jej ekranie. Pręty są na nim zawsze widoczne, więc kto cokolwiek zmienił, przyjął także je. */
export function stopaZUkladu(stopa: Stopa, poczatek: Uklad, po: Uklad): Stopa {
  if (po === poczatek) return stopa;
  const element = (u: Uklad) => u.elementy!.find((e): e is ElementStopa => e.id === ID_STOPY && e.rodzaj === 'stopa')!;
  return zeSpisu(stopa, element(poczatek), element(po));
}
function zeSpisu(stopa: Stopa, a: ElementStopa, b: ElementStopa): Stopa {
  const { ustawienia: _, zbrojenie: __, ...reszta } = stopa;
  const stopnie = ({ stopa: { stopnie } }: ElementStopa) => ({ wyzszeStopnie: stopnie.length > 1 ? stopnie.slice(1) : undefined });
  const ustawienia = zmienione<UstawieniaStopy>(
    stopa.ustawienia, { ...stopnie(a), ...wez(a.stopa, POLA_BRYLY), ...wez(a, POLA_STOPY) }, { ...stopnie(b), ...wez(b.stopa, POLA_BRYLY), ...wez(b, POLA_STOPY) },
  );
  const [podstawa] = b.stopa.stopnie as [ElementStopa['stopa']['stopnie'][number]];
  return {
    ...reszta, B: podstawa.B, L: podstawa.L, wysokosc: zaokraglij(b.stopa.stopnie.reduce((s, q) => s + q.h, 0)), ciezar: b.ciezar, parametry: b.parametry, zbrojenie: b.stopa.zbrojenie, ...(ustawienia && { ustawienia }),
  };
}

// ---------------------------------------------------------------- tylko to, co ktoś zmienił

/** Układ z ekranu z siłami, które strop daje po ostatniej zmianie. Ten sam obiekt = siły zostały. */
export function zSilamiStropu(u: Uklad, zeStropu: Uklad): Uklad {
  const sily = ({ przypadki, obciazenia, kombinacje, elementy }: Uklad) => {
    const [e] = elementy!;
    return { przypadki, obciazenia, kombinacje, element: e?.rodzaj === 'stopa' ? { sily: e.sily } : e?.rodzaj === 'slup' ? { udzialDlugotrwaly: e.udzialDlugotrwaly } : {} };
  };
  const [stare, nowe] = [sily(u), sily(zeStropu)];
  if (teSame(stare, nowe)) return u;
  const { element, ...reszta } = nowe;
  return { ...u, ...bezPustych(reszta), elementy: u.elementy!.map((e, i) => (i === 0 ? { ...e, ...element } : e)) };
}

const wez = <T extends object, K extends keyof T>(o: T, pola: readonly K[]): Pick<T, K> => Object.fromEntries(pola.map((k) => [k, o[k]])) as Pick<T, K>;
/** Schemat pozwala zapisać pole puste, a układ odróżnia je od braku pola. */
const bezPustych = <T extends object>(o: T): { [K in keyof T]: Exclude<T[K], undefined> } => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as { [K in keyof T]: Exclude<T[K], undefined> };
const teSame = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Ustawienia po zmianach. Pole, którego nikt nie ruszył, zostaje puste, więc dalej idzie za betonem stropu i za wymiarami. */
function zmienione<T extends object>(stare: T | undefined, a: object, b: object): T | undefined {
  const nowe: Record<string, unknown> = { ...stare };
  for (const [k, v] of Object.entries(b)) {
    if (teSame(v, a[k as keyof typeof a])) continue;
    if (v === undefined) delete nowe[k]; else nowe[k] = v;
  }
  return Object.keys(nowe).length > 0 ? (nowe as T) : undefined;
}
