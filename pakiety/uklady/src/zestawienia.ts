/**
 * Zestawienia sił do wymiarowania rygli, słupów i stóp. Każda liczba ma swój układ obciążeń i siły, które działają w nim razem z nią.
 * Rygiel, słup i stopa pytają o te same układy, więc komórka tabeli jest zestawem, który sprawdza element.
 */
import { SILY_ZEROWE, silyZReakcji, TABELA_ODDZIALYWAN, type SilyStopy, type StanKombinacji, type Sytuacja, type ZestawSilStopy } from '@strzemie/silnik';
import { ciagiPretow } from './ciagi.ts';
import { jestSlupem } from './dlugosc.ts';
import type { PretModelu } from './model.ts';
import { miejscePreta, silyOdpowiadajace, skrajnaNaPrecie, skrajnaWMiejscu, type MiejscePreta, type SilaSkrajna } from './obwiednia.ts';
import { najgorszaWWersji, skutki, wersjeStanu, zeStrona, wKombinacji, type KombinacjaRamy, type RamaWKombinacjach, type Strona } from './rama.ts';
import type { Stan } from './statyka/rozwiaz.ts';
import { reakcjaWezla } from './wyniki.ts';
import { zKropka } from '@strzemie/silnik/zapis';

/** Skrajna siła i pozostałe dwie z tego samego układu. Znaki jak w układzie: N dodatnie rozciąga. */
export interface KomorkaZestawienia extends SilaSkrajna {
  razem: Record<'N' | 'V' | 'M', number>;
}

export interface KomorkaRygla extends KomorkaZestawienia {
  xOdPoczatkuRygla: number;
}

export interface ZestawienieRygla {
  pret: string;
  prety: readonly string[];
  /** Moment, który najmocniej rozciąga górę nad lewym i prawym słupem, w osi słupa. */
  ML: KomorkaRygla;
  MP: KomorkaRygla;
  /** Ten sam moment w licu słupa. null = na końcu nie stoi słup. */
  MLlico: KomorkaRygla | null;
  MPlico: KomorkaRygla | null;
  /** Największy moment na całym ryglu. */
  Mmax: KomorkaRygla;
  VL: KomorkaRygla;
  VP: KomorkaRygla;
}

export type SkrajnaSlupa = 'Mmax' | 'Mmin' | 'Nmax' | 'Nmin';

/** null = największy moment jest zerem w przegubie, więc żaden układ go nie wyróżnia. */
export interface ZestawienieSlupa extends Record<SkrajnaSlupa, KomorkaZestawienia | null> {
  pret: string;
  strona: Strona;
}

/** Mniejsza siła to reszta po zaokrągleniach, kN albo kNm. */
const ZERO = 1e-6;

const zRazem = (r: RamaWKombinacjach, s: SilaSkrajna): KomorkaZestawienia => ({ ...s, razem: silyOdpowiadajace(r, s.kombinacja, s, ['N', 'V', 'M']) });

const zginane = ({ rama: { model } }: RamaWKombinacjach): PretModelu[] => model.prety.filter((p) => !p.dane.praca && p.dziala.pion);

/** Połowa szerokości słupa, który stoi w węźle, m. */
function licoSlupa({ rama: { model } }: RamaWKombinacjach, wezel: number): number | null {
  const slupy = model.prety.filter((p) => (p.od === wezel || p.do === wezel) && jestSlupem(p) && p.cechy.h);

  return slupy.length > 0 ? Math.max(...slupy.map((p) => p.cechy.h!)) / 2 : null;
}

function pretyRygli(r: RamaWKombinacjach): PretModelu[][] {
  const { model } = r.rama;
  const zginaneRygle = new Set(zginane(r).filter((p) => !jestSlupem(p)).map((p) => p.dane.id));

  return [...new Set(ciagiPretow(model.uklad).values())].flatMap((ciag) => (zginaneRygle.has(ciag[0]!) ? [ciag.map((id) => model.prety[model.numerPreta.get(id)!]!)] : []));
}

/** @param stan nośność albo jedna z kombinacji użytkowalności, do rysy, ugięcia i pełzania */
export const zestawienieRygli = (r: RamaWKombinacjach, stan: StanKombinacji = 'sgn'): ZestawienieRygla[] => pretyRygli(r).map((prety) => {
  const poczatki = prety.map((_, i) => prety.slice(0, i).reduce((s, p) => s + p.L, 0));
  const L = prety.reduce((s, p) => s + p.L, 0);

  const wRyglu = (x: number, strona: 1 | -1): MiejscePreta => {
    const i = Math.max(0, poczatki.findLastIndex((od) => (strona === 1 ? od <= x + 1e-9 : od < x - 1e-9)));

    return miejscePreta(r, prety[i]!.nr, x - poczatki[i]!, strona);
  };

  const komorka = (s: SilaSkrajna): KomorkaRygla => ({ ...zRazem(r, s), xOdPoczatkuRygla: poczatki[prety.findIndex((p) => p.nr === s.nr)]! + s.x });
  const podporowy = (gdzie: MiejscePreta) => komorka(skrajnaWMiejscu(r, stan, 'M', gdzie, -1));
  // Siła poprzeczna może na końcu zmienić znak, na przykład od wiatru. Do strzemion bierze się tę większą.
  const poprzeczna = (gdzie: MiejscePreta) => komorka(([1, -1] as const).map((z) => skrajnaWMiejscu(r, stan, 'V', gdzie, z)).reduce((q, w) => (Math.abs(w.wartosc) > Math.abs(q.wartosc) ? w : q)));
  const [lewy, prawy] = [wRyglu(0, 1), wRyglu(L, -1)];
  const [a, b] = [licoSlupa(r, prety[0]!.od), licoSlupa(r, prety.at(-1)!.do)];
  const najwiekszy = prety.map(({ nr }) => skrajnaNaPrecie(r, stan, 'M', nr, 1)).reduce((q, w) => (w.wartosc > q.wartosc + ZERO ? w : q));

  return {
    pret: prety[0]!.dane.id, prety: prety.map((p) => p.dane.id), ML: podporowy(lewy), MP: podporowy(prawy), Mmax: komorka(najwiekszy), VL: poprzeczna(lewy), VP: poprzeczna(prawy),
    MLlico: a !== null && a < L ? podporowy(wRyglu(a, 1)) : null, MPlico: b !== null && b < L ? podporowy(wRyglu(L - b, -1)) : null,
  };
});

/** Każdy słup w każdej wersji ramy, więc z przechyłem trzy wiersze na słup. */
export const zestawienieSlupow = (r: RamaWKombinacjach, stan: StanKombinacji = 'sgn'): ZestawienieSlupa[] => zginane(r).filter(jestSlupem).flatMap(({ nr, dane }) => wersjeStanu(r, stan).map(({ strona }) => {
  const naj = (sila: 'M' | 'N', znak: 1 | -1) => {
    const s = skrajnaNaPrecie(r, stan, sila, nr, znak, [strona]);

    return Math.abs(s.wartosc) < ZERO ? null : zRazem(r, s);
  };

  // Słup jest ściskany, więc jego największa siła to najmniejsze N układu.
  return { pret: dane.id, strona, Mmax: naj('M', 1), Mmin: naj('M', -1), Nmax: naj('N', -1), Nmin: naj('N', 1) };
}));

// --- Stopy ---

/** Co w podstawie słupa ma być największe. V w dół, H i M dociskają dodatnią krawędź, tak jak w silniku stopy. */
export type SkrajnaStopy = 'Nmax' | 'Nmin' | 'Mmax' | 'Mmin' | 'MBmax' | 'MBmin';

const CELE_STOPY: Record<SkrajnaStopy, { nazwa: string; f: (s: SilyStopy) => number }> = {
  Nmax: { nazwa: 'Największa siła', f: (s) => s.V }, Nmin: { nazwa: 'Najmniejsza siła', f: (s) => -s.V },
  Mmax: { nazwa: 'Największy moment', f: (s) => s.M.L }, Mmin: { nazwa: 'Najmniejszy moment', f: (s) => -s.M.L },
  MBmax: { nazwa: 'Największy moment z płaszczyzny', f: (s) => s.M.B }, MBmin: { nazwa: 'Najmniejszy moment z płaszczyzny', f: (s) => -s.M.B },
};

export interface ZestawienieStopy {
  wezel: string;
  strona: Strona;
  /** Bez momentów, gdy słup stoi na przegubie. */
  zestawy: { co: SkrajnaStopy; sily: SilyStopy; kombinacja: KombinacjaRamy }[];
}

const reakcjaStopy = (r: RamaWKombinacjach, wezel: string): ((stan: Stan) => SilyStopy) => {
  const nr = r.rama.model.numerWezla.get(wezel)!;

  return (stan) => silyZReakcji(reakcjaWezla(stan, nr));
};

const UDZIAL_TARCIA = 0.3;

const PROMIEN_DOCISKU = 0.7;

const SKOS = Math.SQRT1_2;

const KATY_SILY_POZIOMEJ = [[1, 0], [-1, 0], [0, 1], [0, -1], [SKOS, SKOS], [SKOS, -SKOS], [-SKOS, SKOS], [-SKOS, -SKOS]] as const;

const zlozSily = (f: (co: (s: SilyStopy) => number) => number): SilyStopy =>
  ({ V: f((s) => s.V), H: { L: f((s) => s.H.L), B: f((s) => s.H.B) }, M: { L: f((s) => s.M.L), B: f((s) => s.M.B) }, ...skrecajacy(f((s) => s.T ?? 0)) });

const skrecajacy = (T: number): Pick<SilyStopy, 'T'> => (Math.abs(T) < ZERO ? {} : { T });

const celePrzesuwu = (r: RamaWKombinacjach): { nazwa: string; f: (s: SilyStopy) => number }[] => {
  const katy = zBokiem(r) ? KATY_SILY_POZIOMEJ : KATY_SILY_POZIOMEJ.filter(([, B]) => B === 0);
  const skrecanie = r.rama.model.ruchy[4] ? [0, 1, -1] : [0];

  return katy.flatMap(([L, B]) => skrecanie.map((t) => ({ nazwa: t === 0 ? 'Największa siła pozioma' : 'Siła pozioma ze skręcaniem', f: (s: SilyStopy) => L * s.H.L + B * s.H.B + (t * (s.T ?? 0)) / PROMIEN_DOCISKU - UDZIAL_TARCIA * s.V })));
};

const zBokiem = ({ rama: { model } }: RamaWKombinacjach): boolean => model.ruchy[2]!;

/** Węzły, w których słup stoi na podłożu. */
export const wezlyStop = ({ rama: { model } }: RamaWKombinacjach): string[] => model.wezly.flatMap((w, i) =>
  (w.podpora && w.podpora.wiezy.y !== 'wolny' && model.prety.some((p) => jestSlupem(p) && (p.od === i ? model.wezly[p.do]!.y > w.y : p.do === i && model.wezly[p.od]!.y > w.y)) ? [w.id] : []));

export function zestawienieStop(r: RamaWKombinacjach, stan: StanKombinacji = 'sgn'): ZestawienieStopy[] {
  const cele = (Object.keys(CELE_STOPY) as SkrajnaStopy[]).filter((co) => zBokiem(r) || !co.startsWith('MB'));

  return wezlyStop(r).flatMap((wezel) => {
    const sily = reakcjaStopy(r, wezel);

    return wersjeStanu(r, stan).map((w): ZestawienieStopy => ({
      wezel, strona: w.strona, zestawy: cele.flatMap((co) => {
        const dzialajace = skutki(r, w, (s) => CELE_STOPY[co].f(sily(s)));

        if (dzialajace.every((v) => Math.abs(v) < ZERO)) return [];
        const { skutek: _, ...kombinacja } = najgorszaWWersji(r, w, stan, dzialajace);

        return [{ co, kombinacja, sily: zlozSily((k) => wKombinacji(r, kombinacja, (s) => k(sily(s)))) }];
      }),
    }));
  });
}

/**
 * Wszystkie układy, które mogą zdecydować o stopie: skrajne siły i momenty, a do tego największy nacisk pod każdą krawędzią.
 * @param podstawa wymiary podstawy, ramię siły poziomej nad spodem i przesunięcie słupa, m. Brak = stopa nie ma jeszcze wymiarów
 */
export function silyNaStope(r: RamaWKombinacjach, wezel: string, podstawa?: { L: number; B: number; ramie: number; przesuniecie: { L: number; B: number } }): (ZestawSilStopy & { kombinacja: KombinacjaRamy })[] {
  const sily = reakcjaStopy(r, wezel);
  const cele = (Object.keys(CELE_STOPY) as SkrajnaStopy[]).filter((co) => zBokiem(r) || !co.startsWith('MB')).map((co) => CELE_STOPY[co]);

  cele.push(...celePrzesuwu(r));

  if (podstawa) {
    for (const [k, nazwa] of [['L', ''], ...(zBokiem(r) ? [['B', ' z płaszczyzny'] as const] : [])] as const) {
      for (const znak of [1, -1]) {
        const nacisk = (s: SilyStopy) => s.V + (znak * 6 * (s.M[k] + s.H[k] * podstawa.ramie + s.V * podstawa.przesuniecie[k])) / podstawa[k];
        cele.push({ nazwa: `Największy nacisk pod krawędzią${nazwa}`, f: nacisk }, { nazwa: `Najmniejszy nacisk pod krawędzią${nazwa}`, f: (s) => -nacisk(s) });
      }
    }
  }

  const stale = r.opis.map(({ zrodlo }) => zrodlo.dzialanie === 'G');
  const zawszeDzialaja = r.opis.map(({ osiadanie, ustawienie }, k) => stale[k]! && !osiadanie && !ustawienie);
  const staleWUkladzie = (mnozniki: readonly number[]): number[] => r.opis.map(({ ustawienie }, k) => Number(stale[k] && (!ustawienie || mnozniki[k] !== 0)));
  const wyjatkowe = r.opis.some(({ zrodlo }) => TABELA_ODDZIALYWAN[zrodlo.dzialanie].grupa === 'wyjatkowe');
  const wynik = new Map<string, ZestawSilStopy & { kombinacja: KombinacjaRamy }>();

  for (const sytuacja of (wyjatkowe ? ['trwala', 'wyjatkowa'] : ['trwala']) satisfies Sytuacja[]) {
    for (const w of wersjeStanu(r, 'sgn')) {
      for (const { nazwa, f } of cele) {
        const dzialajace = skutki(r, w, (s) => f(sily(s)));

        if (dzialajace.every((v) => Math.abs(v) < ZERO)) continue;
        const { skutek: _, ...kombinacja } = najgorszaWWersji(r, w, 'sgn', dzialajace, sytuacja);
        const klucz = `${sytuacja}/${kombinacja.strona}/${kombinacja.mnozniki.map((c) => zKropka(c, 6)).join()}`;

        if (wynik.has(klucz)) continue;
        const { mnozniki, strona } = kombinacja;
        const zMnoznikami = (m: readonly number[]) => zlozSily((co) => wKombinacji(r, { strona, mnozniki: [...m] }, (s) => co(sily(s))));
        // Grunt sprawdza się na siłach charakterystycznych, a w (6.14b) wiodące obciążenie wchodzi całe, także gdy o nośności decyduje (6.10a).
        const charakterystyczne = sytuacja === 'wyjatkowa' ? mnozniki : najgorszaWWersji(r, w, 'charakterystyczna', dzialajace).mnozniki;
        const razem = zMnoznikami(mnozniki);

        const prawieStale = zMnoznikami(najgorszaWWersji(r, w, 'quasiStala', dzialajace).mnozniki);

        // Mnożnik, z którym wchodzi większość obciążeń stałych. Bez stałych zostaje ciężar samej stopy, też stały.
        const G = najczestszy(mnozniki.filter((_, k) => zawszeDzialaja[k]), r.parametry.gammaGsup);
        wynik.set(klucz, {
          id: `r${wynik.size + 1}`, nazwa: zeStrona(r, nazwa, strona), sytuacja, kombinacja,
          sily: { rodzaj: 'charakterystyczne', stale: zMnoznikami(staleWUkladzie(mnozniki)), zmienne: zMnoznikami(charakterystyczne.map((c, k) => (stale[k] ? 0 : c))), zRamy: { razem, G, prawieStale } },
        });
      }
    }
  }

  // Rama bez obciążeń też stoi na stopie.
  if (wynik.size === 0) return [{ id: 'r1', nazwa: 'Bez obciążeń', sytuacja: 'trwala', kombinacja: { strona: 'prosta', mnozniki: r.opis.map(() => 0) }, sily: { rodzaj: 'charakterystyczne', stale: SILY_ZEROWE, zmienne: SILY_ZEROWE } }];

  return [...wynik.values()];
}

function najczestszy(t: readonly number[], brak: number): number {
  const ile = new Map<number, number>();

  for (const v of t) ile.set(v, (ile.get(v) ?? 0) + 1);

  return [...ile].reduce<[number, number]>((a, b) => (b[1] > a[1] ? b : a), [brak, 0])[0];
}
