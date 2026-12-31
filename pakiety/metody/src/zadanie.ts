/**
 * Układ przygotowany tak, jak wygląda zadanie na zajęciach: bez ciężaru własnego i współczynników, a obciążenia zebrane w trzy przyczyny,
 * bo tabela w projekcie ma dla każdej osobny wiersz.
 */
import { katyKierunku, OGRANICZENIA, rachunek, wstawWezel, type ObciazenieUkladu, type Policzony, type Rachunek, type RodzajObciazeniaUkladu, type Uklad } from '@strzemie/uklady';

export const PRZYCZYNY = ['sily', 'temperatura', 'osiadanie'] as const;
export type Przyczyna = (typeof PRZYCZYNY)[number];
export const NAZWA_PRZYCZYNY: Record<Przyczyna, string> = { sily: 'Siły', temperatura: 'Temperatura', osiadanie: 'Osiadanie' };

const PRZYCZYNA_RODZAJU = {
  sila: 'sily',
  liniowe: 'sily',
  moment: 'sily',
  skrecajacy: 'sily',
  skrecajace_liniowe: 'sily',
  pojazd: 'sily',
  silaWezla: 'sily',
  momentWezla: 'sily',
  temperatura: 'temperatura',
  osiadanie: 'osiadanie',
} as const satisfies Record<RodzajObciazeniaUkladu, Przyczyna>;

type RodzajOd<P extends Przyczyna> = { [R in RodzajObciazeniaUkladu]: (typeof PRZYCZYNA_RODZAJU)[R] extends P ? R : never }[RodzajObciazeniaUkladu];

export type ObciazenieOd<P extends Przyczyna> = Extract<ObciazenieUkladu, { rodzaj: RodzajOd<P> }>;

export const przyczynaObciazenia = ({ rodzaj }: Pick<ObciazenieUkladu, 'rodzaj'>): Przyczyna => PRZYCZYNA_RODZAJU[rodzaj];

export function obciazeniaOd<P extends Przyczyna>({ obciazenia }: Pick<Uklad, 'obciazenia'>, przyczyna: P): ObciazenieOd<P>[] {
  return obciazenia.filter((o): o is ObciazenieOd<P> => PRZYCZYNA_RODZAJU[o.rodzaj] === przyczyna);
}

/** Ten sam układ z trzema przypadkami w kolejności `PRZYCZYNY`. Bez elementów żelbetowych i kombinacji, bo zadanie ich nie ma. */
export function wedlugPrzyczyn(uklad: Uklad): Uklad {
  const { kombinacje: _k, elementy: _e, ...reszta } = uklad;
  return {
    ...reszta,
    przypadki: PRZYCZYNY.map((id) => ({ id, nazwa: NAZWA_PRZYCZYNY[id], dzialanie: 'G' })),
    obciazenia: uklad.obciazenia.map((o) => ({ ...o, przypadek: przyczynaObciazenia(o) })),
  };
}

/** Zadanie na zajęciach nie ma ciężaru własnego, chyba że ktoś położył go jako obciążenie. */
export const zdejmijCiezar = (uklad: Uklad): Uklad => ({ ...uklad, przypadki: uklad.przypadki.map((p) => ({ ...p, ciezarWlasny: false })) });

export const dzialaPrzyczyna = (uklad: Uklad, p: Przyczyna): boolean => uklad.obciazenia.some((o) => przyczynaObciazenia(o) === p);

/** Węzeł albo miejsce na pręcie, m od jego początku. */
export type Punkt = { wezel: string } | { pret: string; x: number };
const KIERUNKI = ['poziomo', 'pionowo', 'obrot'] as const;
/** W przegubie każda strona obraca się inaczej, więc przy obrocie stoi pręt, o który pytamy. Bez pręta to obrót wzajemny obu stron. */
export type StronaPrzegubu = `obrot:${string}`;
export type Kierunek = (typeof KIERUNKI)[number] | StronaPrzegubu;
export const WZAJEMNY: StronaPrzegubu = 'obrot:';
export const rodzajKierunku = (k: Kierunek): (typeof KIERUNKI)[number] => (k === 'poziomo' || k === 'pionowo' ? k : 'obrot');
/** Pręt po wybranej stronie przegubu, pusty tekst przy obrocie wzajemnym, a null, gdy przekrój w tym miejscu jest jeden. */
export const stronaKierunku = (k: Kierunek): string | null => (k.startsWith('obrot:') ? k.slice('obrot:'.length) : null);

/** Ruch w układzie współrzędnych i znak, z którym czyta go student: w prawo, w dół i zgodnie z zegarem. */
export const RUCH_KIERUNKU = { poziomo: { ruch: 'x', znak: 1 }, pionowo: { ruch: 'y', znak: -1 }, obrot: { ruch: 'wokolZ', znak: -1 } } as const;

/** Bliżej węzła punkt jest tym węzłem, m. */
const PRZY_WEZLE = 1e-3;

/** Wstawia węzeł tam, gdzie wskazano, i oddaje jego nazwę. */
export function postawPunkt(uklad: Uklad, punkt: Punkt): { uklad: Uklad; wezel: string } {
  if ('wezel' in punkt) return { uklad, wezel: punkt.wezel };
  const p = uklad.prety.find((q) => q.id === punkt.pret)!;
  if (p.praca === 'osiowa') return { uklad, wezel: p.od };
  const [a, b] = [p.od, p.do].map((id) => uklad.wezly.find((w) => w.id === id)!) as [Uklad['wezly'][number], Uklad['wezly'][number]];
  const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  if (punkt.x < PRZY_WEZLE) return { uklad, wezel: a.id };
  if (punkt.x > L - PRZY_WEZLE) return { uklad, wezel: b.id };
  const zajete = new Set(uklad.wezly.map((w) => w.id));
  const wezel = ['K', 'S', 'K1', 'K2'].find((n) => !zajete.has(n)) ?? `K-${uklad.wezly.length}`;
  const podzielony = wstawWezel(uklad, p.id, punkt.x, wezel);
  if (p.id !== `${p.od}${p.do}`) return { uklad: podzielony, wezel };
  // Pręt nazwany końcami dzieli się na dwa nazwane tak samo: z BC robi się BK i KC.
  const nazwy = new Map(podzielony.prety.flatMap((q) => (q.od === wezel || q.do === wezel ? [[q.id, `${q.od}${q.do}`]] : [])));
  const nowa = (id: string) => nazwy.get(id) ?? id;
  return {
    wezel,
    uklad: { ...podzielony, prety: podzielony.prety.map((q) => ({ ...q, id: nowa(q.id) })), obciazenia: podzielony.obciazenia.map((o) => ('prety' in o ? { ...o, prety: o.prety.map(nowa) } : o)) },
  };
}

/** Pręt kratownicy się nie zgina, więc pyta się o obrót całego pręta, a nie przekroju. */
export const jestPretemKratownicy = (uklad: Uklad, punkt: Punkt): boolean => 'pret' in punkt && uklad.prety.find((p) => p.id === punkt.pret)?.praca === 'osiowa';

/** Który obrót końca pręta leży w płaszczyźnie rysunku: przekrój obrócony o 90° zgina się w niej na szerokość. */
const wPlaszczyznie = (p: Uklad['prety'][number]): 'obrot' | 'obrotWBok' => (Math.abs((p.obrot ?? 0) % 180) === 90 ? 'obrotWBok' : 'obrot');

export interface KoniecPrzyPrzegubie { pret: string; koniec: 'od' | 'do'; zwolniony: boolean }

/** Części, które w tym węźle obracają się osobno. Pręty połączone sztywno są jedną częścią i stoi za nie pierwszy z nich. */
export function stronyPrzegubu(uklad: Uklad, wezel: string): KoniecPrzyPrzegubie[] {
  const konce = uklad.prety.flatMap((p) => (p.praca === 'osiowa' ? [] : (['od', 'do'] as const).filter((k) => p[k] === wezel).map((koniec): KoniecPrzyPrzegubie => ({ pret: p.id, koniec, zwolniony: (koniec === 'od' ? p.koniecOd : p.koniecDo)?.[wPlaszczyznie(p)] === 'wolny' }))));
  const sztywny = konce.find((k) => !k.zwolniony);
  return konce.filter((k) => k.zwolniony || k === sztywny);
}

/** Czego można szukać w tym miejscu. W węźle kratownicy moment nie ma czego zgiąć, więc nie ma tam obrotu. */
export function kierunkiPunktu(uklad: Uklad, punkt: Punkt): Kierunek[] {
  if (jestPretemKratownicy(uklad, punkt)) return ['obrot'];
  if ('pret' in punkt) return [...KIERUNKI];
  const strony = stronyPrzegubu(uklad, punkt.wezel);
  if (strony.some((q) => q.zwolniony)) return ['poziomo', 'pionowo', ...strony.map((q): StronaPrzegubu => `obrot:${q.pret}`), ...(strony.length === 2 ? [WZAJEMNY] : [])];
  return strony.length > 0 || (uklad.wezly.find((w) => w.id === punkt.wezel)?.podpora?.wiezy.wokolZ ?? 'wolny') !== 'wolny' ? [...KIERUNKI] : ['poziomo', 'pionowo'];
}

function dlugosc(uklad: Uklad, pret: string): number {
  const p = uklad.prety.find((q) => q.id === pret)!;
  const [a, b] = [p.od, p.do].map((id) => uklad.wezly.find((w) => w.id === id)!) as [Uklad['wezly'][number], Uklad['wezly'][number]];
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}

/** Końce pręta kratownicy, jego długość i kierunek, w którym koniec rusza się przy obrocie zgodnym z zegarem. */
export function obracanyPret(uklad: Uklad, id: string): { od: string; do: string; L: number; poprzek: readonly [number, number] } {
  const p = uklad.prety.find((q) => q.id === id)!;
  const [a, b] = [p.od, p.do].map((w) => uklad.wezly.find((q) => q.id === w)!) as [Uklad['wezly'][number], Uklad['wezly'][number]];
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  return { od: a.id, do: b.id, L, poprzek: [(b.y - a.y) / L, (a.x - b.x) / L] };
}

/** Obciążenie jednostkowe o zwrocie, w którym student czyta wynik. Obrót pręta kratownicy daje para sił 1/l na jego końcach. */
export function jednostkowe(uklad: Uklad, punkt: Punkt, wezel: string, kierunek: Kierunek, przypadek: string): ObciazenieUkladu[] {
  const wspolne = { id: `${przypadek}-1`, przypadek, wezel };
  const strona = stronaKierunku(kierunek);
  if (strona !== null) {
    const strony = stronyPrzegubu(uklad, wezel);
    // Moment 1 stoi tuż przy przegubie, na końcu pręta. Obrót wzajemny daje para momentów: druga strona względem pierwszej.
    const momenty = strona === '' ? strony.map((q, i) => ({ q, M: i === 0 ? -1 : 1 })) : [{ q: strony.find((k) => k.pret === strona)!, M: 1 }];
    return momenty.map(({ q, M }, i): ObciazenieUkladu => (q.zwolniony
      ? { id: `${przypadek}-${i + 1}`, przypadek, rodzaj: 'moment', prety: [q.pret], x: q.koniec === 'od' ? 0 : dlugosc(uklad, q.pret), M } : { ...wspolne, id: `${przypadek}-${i + 1}`, rodzaj: 'momentWezla', M }));
  }
  switch (rodzajKierunku(kierunek)) {
    case 'poziomo': return [{ ...wspolne, rodzaj: 'silaWezla', P: 1, pochylenie: 90 }];
    case 'pionowo': return [{ ...wspolne, rodzaj: 'silaWezla', P: 1 }];
    case 'obrot': {
      if (!('pret' in punkt) || !jestPretemKratownicy(uklad, punkt)) return [{ ...wspolne, rodzaj: 'momentWezla', M: 1 }];
      const { od, do: dokad, L, poprzek: [x, y] } = obracanyPret(uklad, punkt.pret);
      return [[od, -1], [dokad, 1]].map(([w, s], i): ObciazenieUkladu => (
        { id: `${przypadek}-${i + 1}`, przypadek, wezel: w as string, rodzaj: 'silaWezla', P: 1 / L, ...katyKierunku([(s as number) * x, (s as number) * y, 0]) }));
    }
    default: throw new Error(kierunek);
  }
}

/** Mnożniki przypadków: te przyczyny, które działają, a reszta stanów zero. */
export const mnoznikiPrzyczyn = (wynik: Policzony, przyczyny: readonly Przyczyna[]): number[] =>
  wynik.model.uklad.przypadki.map(({ id }) => Number((przyczyny as readonly string[]).includes(id)));

export const odPrzyczyn = (wynik: Policzony, przyczyny: readonly Przyczyna[]): Rachunek => rachunek(wynik, mnoznikiPrzyczyn(wynik, przyczyny));
export const odPrzypadku = (wynik: Policzony, id: string): Rachunek => rachunek(wynik, wynik.model.uklad.przypadki.map((p) => Number(p.id === id)));

/** Zadanie jest płaskie, gdy węzły ruszają się tylko w płaszczyźnie rysunku. */
export const jestPlaski = ({ ruchy }: Uklad): boolean => ruchy !== undefined && ruchy.every((r) => (OGRANICZENIA.plaski as readonly string[]).includes(r));
