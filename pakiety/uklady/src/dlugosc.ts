/**
 * Długość wyboczeniowa słupa trzema drogami obok siebie, 5.8.3.2: schemat z rysunku 5.7, wzory (5.15) i (5.16) z podatności węzłów
 * i wzór (5.17) z siły krytycznej całego układu. Osobno na wysokości przekroju i w bok.
 */
import { zeZrodlem, type Krok, type Plaszczyzna } from '@strzemie/silnik';
import { pekaniePreta, type Pekanie } from './material-preta.ts';
import { zbudujModel, type Model, type PretModelu } from './model.ts';
import { iloczyn, wiersz, type Wektor } from './osie.ts';
import { pozaPlaszczyzna } from './policz.ts';
import { RUCHY, type ElementSlup, type Ruch, type Uklad } from './schemat.ts';
import { znajdzMechanizm } from './statyka/niezmiennosc.ts';
import { sredniaN, silyPodluzne } from './statyka/podzial.ts';
import { przygotuj, rozwiazUklad } from './statyka/rozwiaz.ts';
import { zbudujSiatke } from './statyka/siatka.ts';
import { wyboczenie } from './statyka/wyboczenie.ts';
import { tex } from './kroki/zapis.ts';
import { zlozStany, type Policzony } from './wyniki.ts';
import { zapis } from '@strzemie/silnik/zapis';

/** Jak węzeł na końcu słupa daje się obrócić. */
export interface PodatnoscWezla {
  wezel: string;
  /** Obrót od momentu 1 kNm, rad/kNm. Zero = utwierdzenie, nieskończoność = przegub. */
  obrot: number;
  /** Co trzyma węzeł i jak mocno, kNm na radian. */
  trzymaja: { id: string; co: 'pret' | 'podpora'; sztywnosc: number; pekanie?: Pekanie }[];
  /** Słup z sąsiedniego piętra, który ugina się razem z tym, 5.8.3.2(4). null = nie ma. */
  sasiad: string | null;
  /** EI/l słupa, a gdy jest sąsiad, obu razem, kNm. */
  sztywnoscSlupow: number;
  /** Względna podatność k z normy, zanim podniesiemy ją do 0,1. */
  k: number;
}

/** Rysunek 5.7. */
export type SchematWyboczenia = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g';

export interface DlugoscWyboczeniowa {
  plaszczyzna: Plaszczyzna;
  /** Długość do wzorów, m. */
  l: number;
  /** Czy górę słupa trzyma coś poza nim. */
  stezony: boolean;
  /** Skąd to wiadomo: mnożnik krytyczny układu i tego samego układu z trzymanymi węzłami. null = tak podał użytkownik albo nie ma czego porównać. */
  porownanie: { swobodny: number; trzymany: number } | null;
  /** `do` jako null = bez górnej granicy. Gdy rysunek podaje sam zakres, `l0` jest null. */
  tablica: { schemat: SchematWyboczenia; od: number; do: number | null; l0: number | null };
  /** null = układ nie zna tej płaszczyzny. */
  wezly: { konce: readonly [PodatnoscWezla, PodatnoscWezla]; l0: number } | null;
  silaKrytyczna: { mnoznik: number; N: number; NB: number; EI: number; l0: number } | null;
  /** Którą drogą poszły obliczenia i co z niej wyszło, m. */
  droga: 'tablica' | 'wezly' | 'silaKrytyczna' | 'podana' | 'przyjeta';
  l0: number;
  uwagi: string[];
}

/** 5.8.3.2(5): rygiel jest zarysowany, a rysy odbierają mu około połowy sztywności. Skręcania rygli nie liczymy, bo po zarysowaniu prawie znika. */
export const SZTYWNOSC_RYGLI = 0.5;
const SKRECANIE_RYGLI = 0.01;
/** 5.8.3.2(3), uwaga. */
const K_MIN = 0.1;
/** Układ, w którym trzymanie węzłów zmienia siłę krytyczną o mniej niż tyle, jest stężony. Ta sama granica co 10% w 5.8.2(6). */
const STEZONY = 0.9;
const PIONOWY = Math.SQRT1_2;

export const jestSlupem = (p: Pick<PretModelu, 'osie'>): boolean => Math.abs(p.osie[1]!) > PIONOWY;

/** Rygle, które pękają, z mniejszą sztywnością na zginanie. Słupy zostają, bo l₀ odnosi się do sztywności samego słupa. */
export function oslabRygle(model: Model, ile: number): Model {
  return {
    ...model, prety: model.prety.map((p) => {
      if (jestSlupem(p) || pekaniePreta(model.uklad, p.dane) === 'niePeka') return p;
      const { cechy: c, podatnosc: f } = p;
      return { ...p, cechy: { ...c, I: ile * c.I, Ibok: ile * c.Ibok, D: ile * c.D, GJ: SKRECANIE_RYGLI * c.GJ }, podatnosc: { ...f, c11: f.c11 / ile, c12: f.c12 / ile, c22: f.c22 / ile } };
    }),
  };
}

/** Numer osi globalnej, wzdłuż której leży wektor. null = leży skośnie. */
const osGlobalna = (v: Wektor): 0 | 1 | 2 | null => {
  const i = v.findIndex((c) => Math.abs(c) > 1 - 1e-6);
  return i < 0 ? null : (i as 0 | 1 | 2);
};

interface SlupWUkladzie {
  wynik: Policzony;
  mnozniki: readonly number[];
  e: ElementSlup;
  prety: PretModelu[];
  /** m. */
  L: number;
  /** Największe ściskanie słupa w tym zestawie, kN, dodatnie. */
  N: number;
}

export function dlugoscWyboczeniowa(s: SlupWUkladzie, plaszczyzna: Plaszczyzna): DlugoscWyboczeniowa {
  const { wynik, mnozniki, e, prety, L, N } = s;
  const pierwszy = prety[0]!;
  const opcje = e.wyboczenie?.[plaszczyzna] ?? {};
  const l = e.wSwietle ?? L;
  const uwagi: string[] = [];
  const wUkladzie = plaszczyzna === 'pion' ? pierwszy.dziala.pion : pierwszy.dziala.bok;

  if (!wUkladzie) {
    if (opcje.l0 === undefined) uwagi.push('Układ jest płaski, więc nie wie, co trzyma słup z boku. Program przyjął przegub na obu końcach, l₀ = l. Inną długość wpisz w ustawieniach słupa.');

    return {
      plaszczyzna, l, stezony: opcje.stezony ?? true, porownanie: null, tablica: { schemat: 'a', od: 1, do: 1, l0: l }, wezly: null, silaKrytyczna: null,
      droga: opcje.l0 === undefined ? 'przyjeta' : 'podana', l0: opcje.l0 ?? l, uwagi,
    };
  }
  const plaski = tylkoWPlaszczyznie(wynik.model.uklad, pierwszy, plaszczyzna);
  const model = oslabRygle(plaski?.model ?? wynik.model, e.sztywnoscRygli ?? SZTYWNOSC_RYGLI);

  const krytyczny = (m: Model): number | null => {
    if (znajdzMechanizm(m, zbudujSiatke(m))) return null;
    const { mnoznik, uwagi: nieudane } = wyboczenie({ ...wynik, model: m }, mnozniki, { elementy: [], postac: false });
    uwagi.push(...nieudane.map((u) => u.tresc).filter((tresc) => !uwagi.includes(tresc)));

    return mnoznik;
  };
  const swobodny = N > 0 ? krytyczny(model) : null;
  const EI = pierwszy.cechy.E * (plaszczyzna === 'pion' ? pierwszy.cechy.I : pierwszy.cechy.Ibok);
  const zSily = swobodny === null ? null : { mnoznik: swobodny, N, NB: swobodny * N, EI, l0: Math.PI * Math.sqrt(EI / (swobodny * N)) };

  const konce = [koniec(s, model, plaszczyzna, 0, EI / l), koniec(s, model, plaszczyzna, 1, EI / l)] as const;
  const wahacz = konce.every((k) => k.k === Infinity);
  let porownanie: DlugoscWyboczeniowa['porownanie'] = null;
  // Słup z przegubami na obu końcach i tak niczego nie stęża, więc jego górę musi trzymać reszta układu.
  let stezony = opcje.stezony ?? wahacz;
  if (opcje.stezony === undefined && !wahacz && plaski && swobodny !== null) {
    const trzymany = krytyczny(oslabRygle(zbudujModel(trzymaneWezly(plaski.uklad, plaski.przesuw)), e.sztywnoscRygli ?? SZTYWNOSC_RYGLI));
    if (trzymany !== null) {
      porownanie = { swobodny, trzymany };
      stezony = swobodny >= STEZONY * trzymany;
    }
  }
  const [k1, k2] = konce.map((q) => Math.max(q.k, K_MIN)) as [number, number];
  const wezly = { konce, l0: l * (stezony ? stezonego(k1, k2) : przechylowego(k1, k2)) };
  const tablica = schemat(konce, stezony, l);

  if (zSily && zSily.l0 > (stezony ? 1.05 * l : 1.5 * wezly.l0)) {
    uwagi.push('O wyboczeniu całego układu decyduje inny słup, a ten jest słabo ściskany. Długość z siły krytycznej wychodzi wtedy za duża i nie opisuje tego słupa.');
  }
  let droga: DlugoscWyboczeniowa['droga'] = opcje.l0 !== undefined ? 'podana' : opcje.droga ?? 'wezly';
  if (droga === 'silaKrytyczna' && !zSily) {
    droga = 'wezly';
    uwagi.push(N > 0 ? 'Długość jest z podatności węzłów.' : 'Słup nie jest ściskany, więc nie ma siły krytycznej. Długość jest z podatności węzłów.');
  }
  if (droga === 'tablica' && tablica.l0 === null && tablica.do === null) {
    droga = 'wezly';
    uwagi.push('Rysunek 5.7 mówi tylko, że słup przechyłowy ma l₀ większe niż podana granica. Długość jest więc ze wzoru (5.16).');
  }
  const l0 = { podana: opcje.l0 ?? 0, przyjeta: l, tablica: tablica.l0 ?? (tablica.do ?? 1) * l, wezly: wezly.l0, silaKrytyczna: zSily?.l0 ?? 0 }[droga];
  return { plaszczyzna, l, stezony, porownanie, tablica, wezly, silaKrytyczna: zSily, droga, l0, uwagi };
}

/** (5.15). */
const stezonego = (k1: number, k2: number): number => 0.5 * Math.sqrt([k1, k2].reduce((s, k) => s * (k === Infinity ? 2 : 1 + k / (0.45 + k)), 1));
/** (5.16). */
function przechylowego(k1: number, k2: number): number {
  const razem = k1 === Infinity ? k2 : k2 === Infinity ? k1 : (k1 * k2) / (k1 + k2);
  return Math.max(Math.sqrt(1 + 10 * razem), [k1, k2].reduce((s, k) => s * (k === Infinity ? 2 : 1 + k / (1 + k)), 1));
}

function schemat(konce: readonly PodatnoscWezla[], stezony: boolean, l: number): DlugoscWyboczeniowa['tablica'] {
  const sztywne = konce.filter((k) => k.k === 0).length;
  const przeguby = konce.filter((k) => k.k === Infinity).length;
  const jest = (nazwa: SchematWyboczenia, beta: number) => ({ schemat: nazwa, od: beta, do: beta, l0: beta * l });
  if (sztywne + przeguby === 2) {
    if (stezony) return [jest('a', 1), jest('c', 0.7), jest('d', 0.5)][sztywne]!;
    if (sztywne > 0) return sztywne === 1 ? jest('b', 2) : jest('e', 1);
  }
  return stezony ? { schemat: 'f', od: 0.5, do: 1, l0: null } : { schemat: 'g', od: przeguby > 0 ? 2 : 1, do: null, l0: null };
}

/** Układ, w którym węzły ruszają się tylko w płaszczyźnie wyginania słupa. null = słup albo sąsiedzi leżą do niej skośnie. */
function tylkoWPlaszczyznie(uklad: Uklad, p: PretModelu, plaszczyzna: Plaszczyzna): { model: Model; uklad: Uklad; przesuw: Ruch } | null {
  const [wzdluz, wPoprzek, wokol] = [wiersz(p.osie, 0), wiersz(p.osie, plaszczyzna === 'pion' ? 1 : 2), wiersz(p.osie, plaszczyzna === 'pion' ? 2 : 1)].map(osGlobalna);
  if (wzdluz === null || wPoprzek === null || wokol === null) return null;
  const potrzebne = [RUCHY[wzdluz!]!, RUCHY[wPoprzek!]!, RUCHY[3 + wokol!]!];
  const ruchy = (uklad.ruchy ?? RUCHY).filter((r) => potrzebne.includes(r));
  const ograniczony = { ...uklad, ruchy };
  const model = zbudujModel(ograniczony);
  return pozaPlaszczyzna(model) ? null : { model, uklad: ograniczony, przesuw: RUCHY[wPoprzek!]! };
}

const BEZ_WIEZI = { x: 'wolny', y: 'wolny', z: 'wolny', wokolX: 'wolny', wokolY: 'wolny', wokolZ: 'wolny' } as const;

const trzymaneWezly = (uklad: Uklad, ...ruchy: Ruch[]): Uklad => ({
  ...uklad, wezly: uklad.wezly.map((w) => ({ ...w, podpora: { ...w.podpora, wiezy: { ...(w.podpora?.wiezy ?? BEZ_WIEZI), ...Object.fromEntries(ruchy.map((r) => [r, 'zablokowany'])) } } })),
});

/** Podatność jednego końca: słup wyjęty z układu, węzły nieprzesuwne, a w węźle moment 1 kNm. */
function koniec({ wynik, mnozniki, prety }: SlupWUkladzie, oslabiony: Model, plaszczyzna: Plaszczyzna, ktory: 0 | 1, naMetr: number): PodatnoscWezla {
  const skrajny = ktory === 0 ? prety[0]! : prety.at(-1)!;
  const w = ktory === 0 ? skrajny.od : skrajny.do;
  const { model } = wynik;
  const os = wiersz(skrajny.osie, plaszczyzna === 'pion' ? 2 : 1);
  const sily = silyPodluzne(wynik.obciazenia.granice, wynik.przedzialy, zlozStany(wynik.stany, mnozniki).W);
  const wzdluz = wiersz(skrajny.osie, 0);
  const swoje = new Set(prety.map((p) => p.nr));
  const sasiad = model.prety.find((p) => !swoje.has(p.nr) && (p.od === w || p.do === w) && Math.abs(iloczyn(wiersz(p.osie, 0), wzdluz)) > 0.99 && sredniaN(wynik.obciazenia.granice[p.nr]!, sily[p.nr]!) < 0) ?? null;
  const sztywnoscSlupow = naMetr + (sasiad ? (sasiad.cechy.E * (plaszczyzna === 'pion' ? sasiad.cechy.I : sasiad.cechy.Ibok)) / sasiad.L : 0);
  const wspolne = { wezel: model.wezly[w]!.id, sasiad: sasiad?.dane.id ?? null, sztywnoscSlupow };
  const polaczenie = skrajny.konce[(ktory === 0 ? 0 : 6) + (plaszczyzna === 'pion' ? 5 : 4)]!;
  if (polaczenie === 0) return { ...wspolne, obrot: Infinity, trzymaja: [], k: Infinity };

  const bezSlupa = oslabiony.prety.filter((p) => !swoje.has(p.nr) && p.nr !== sasiad?.nr);
  const nieprzesuwny = zbudujModel(trzymaneWezly({ ...oslabiony.uklad, prety: bezSlupa.length > 0 ? bezSlupa.map((p) => p.dane) : oslabiony.uklad.prety, obciazenia: [], elementy: [], kombinacje: [] }, 'x', 'y', 'z'));
  const reszta: Model = { ...nieprzesuwny, prety: bezSlupa.map((p, nr) => ({ ...p, nr })) };
  const { podpora } = model.wezly[w]!;
  const osPodpory = osGlobalna(os);
  const wiez = podpora && osPodpory !== null && !model.osieWezlow[w] ? podpora.wiezy[RUCHY[3 + osPodpory]!] : podpora ? undefined : 'wolny';
  const dodatkowy = polaczenie === Infinity ? 0 : 1 / polaczenie;
  const zObrotu = (obrot: number, trzymaja: PodatnoscWezla['trzymaja']): PodatnoscWezla => ({ ...wspolne, obrot: obrot + dodatkowy, trzymaja, k: (obrot + dodatkowy) * sztywnoscSlupow });
  if (wiez === 'zablokowany') return zObrotu(0, [{ id: wspolne.wezel, co: 'podpora', sztywnosc: Infinity }]);
  const przyWezle = reszta.prety.filter((p) => p.od === w || p.do === w);
  const sprezyna = typeof wiez === 'object' ? wiez.sztywnosc : 0;
  if (przyWezle.length === 0 && !model.laczniki.some((q) => q.a === w || q.b === w)) {
    return sprezyna > 0 ? zObrotu(1 / sprezyna, [{ id: wspolne.wezel, co: 'podpora', sztywnosc: sprezyna }]) : zObrotu(Infinity, []);
  }
  const wezly = new Float64Array(6 * model.wezly.length);
  wezly.set(os, 6 * w + 3);
  const { stany: [stan], nieprzejete } = rozwiazUklad(przygotuj(reszta), {
    przypadki: [{ prety: reszta.prety.map(() => null), wezly, ruchPodpor: null }], granice: reszta.prety.map((p) => Float64Array.of(0, p.L)), pominiete: [],
  });
  if (nieprzejete.length > 0) return zObrotu(Infinity, []);
  const obrot = os.reduce((s, v, i) => s + v * stan!.ruch[6 * w + 3 + i]!, 0);
  const trzymaja: PodatnoscWezla['trzymaja'] = przyWezle.map((p) => {
    const od = 12 * p.nr + (p.od === w ? 3 : 9);
    // Moment, który węzeł oddaje temu prętowi, na jednostkę obrotu.
    const M = [0, 1, 2].reduce((s, k) => s + stan!.konce[od + k]! * iloczyn(wiersz(p.osie, k as 0 | 1 | 2), os), 0);
    return { id: p.dane.id, co: 'pret' as const, sztywnosc: M / obrot, ...(!jestSlupem(p) && { pekanie: pekaniePreta(model.uklad, p.dane) }) };
  }).filter((p) => p.sztywnosc > 1e-6 / obrot);
  if (sprezyna > 0) trzymaja.push({ id: wspolne.wezel, co: 'podpora', sztywnosc: sprezyna });
  return zObrotu(obrot, trzymaja);
}

const RYGLE: Record<Pekanie, { wszystkie: (ile: string) => string; ten: (ile: string) => string }> = {
  peka: { wszystkie: (ile) => `Rygle mają ${ile} sztywności, bo są zarysowane.`, ten: (ile) => `ma ${ile} sztywności, bo jest zarysowany.` },
  niePeka: { wszystkie: () => 'Rygle nie są z betonu, więc nie pękają i mają pełną sztywność.', ten: () => 'nie jest z betonu, więc nie pęka i ma pełną sztywność.' },
  niewiadomo: {
    wszystkie: (ile) => `Rygle mają ${ile} sztywności, bo z samych liczb nie widać, czy to beton, który pęka.`, ten: (ile) => `ma ${ile} sztywności, bo z samych liczb nie widać, czy to beton, który pęka.`,
  },
};

function oSztywnosciRygli(trzymaja: PodatnoscWezla['trzymaja'], sztywnoscRygli: number): string {
  const ile = `${Math.round(100 * sztywnoscRygli)}%`;
  const rygle = trzymaja.flatMap(({ id, pekanie }) => (pekanie ? [{ id, pekanie }] : []));
  const [pierwszy] = rygle;

  if (!pierwszy) return '';

  if (rygle.every(({ pekanie }) => pekanie === pierwszy.pekanie)) return ` ${RYGLE[pierwszy.pekanie].wszystkie(ile)}`;

  return rygle.map(({ id, pekanie }) => ` ${id} ${RYGLE[pekanie].ten(ile)}`).join('');
}

const LITERA: Record<Plaszczyzna, string> = { pion: 'y', bok: 'z' };
const beta = (v: number): string => tex(v, 2);

/** Kroki wszystkich trzech dróg. Ta, którą poszły obliczenia, jest ostatnia. */
export function krokiDlugosci(d: DlugoscWyboczeniowa, sztywnoscRygli: number): { nazwa: string; wezly: string[]; prety: string[]; kroki: Krok[] }[] {
  const os = LITERA[d.plaszczyzna];
  const { tablica: t, wezly: w, silaKrytyczna: s } = d;
  const krok = (symbol: string, nazwa: string, opis: string, wynik: number, jednostka: string, wzor: string, podstawienie: string, punkt: string): Krok => zeZrodlem('EC2-1-1:2008', { symbol, nazwa, opis, wynik, jednostka, wzor, podstawienie, punkt });
  const wynik: ReturnType<typeof krokiDlugosci> = [];
  if (d.porownanie) {
    const { swobodny, trzymany } = d.porownanie;
    wynik.push({ nazwa: 'Czy układ się przechyla', wezly: [], prety: [], kroki: [krok(
      String.raw`\frac{\alpha_{cr}}{\alpha_{cr,0}}`, d.stezony ? 'Układ stężony' : 'Układ przechyłowy',
      `Program liczy siłę krytyczną dwa razy: raz tak, jak jest, i raz z węzłami, które nie mogą się przesunąć. ${d.stezony ? 'Różnica jest mniejsza niż 10%, więc górę słupa trzyma coś innego.' : 'Trzymanie węzłów dużo zmienia, więc układ może się przechylić.'}`,
      swobodny / trzymany, '', String.raw`\frac{\alpha_{cr}}{\alpha_{cr,0}} \ge 0{,}9`, String.raw`\frac{${tex(swobodny)}}{${tex(trzymany)}}`, '5.8.1, 5.8.2(6)')] });
  }
  wynik.push({ nazwa: 'Z rysunku', wezly: [], prety: [], kroki: [krok(
    String.raw`\beta`, `Schemat ${t.schemat}`, t.l0 !== null ? 'Tak jest dla końców idealnie sztywnych albo idealnie przegubowych.' : t.do === null ? 'Rysunek podaje tylko dolną granicę, bo wszystko zależy od węzłów.' : 'Rysunek podaje sam zakres, bo wszystko zależy od węzłów. Bezpieczna jest górna granica.',
    t.do ?? t.od, '', t.l0 !== null ? String.raw`l_0 = \beta \cdot l` : t.do === null ? String.raw`l_0 > ${beta(t.od)} \cdot l` : String.raw`${beta(t.od)} \cdot l < l_0 < ${beta(t.do)} \cdot l`, String.raw`${beta(t.do ?? t.od)} \cdot ${tex(d.l)}`, '5.8.3.2(2), rys. 5.7')] });
  if (w) {
    const [a, b] = w.konce.map((q) => Math.max(q.k, K_MIN)) as [number, number];
    wynik.push({
      nazwa: 'Z podatności węzłów', wezly: w.konce.map((q) => q.wezel), prety: w.konce.flatMap((q) => q.trzymaja.filter((p) => p.co === 'pret').map((p) => p.id)),
      kroki: [
        ...w.konce.map((q, i): Krok => krok(
          `k_${i + 1}`, `Podatność węzła ${q.wezel}`,
          q.k === Infinity ? 'Nic nie broni słupowi się tu obrócić, więc to przegub.'
            : `${q.trzymaja.length === 1 && q.trzymaja[0]!.sztywnosc === Infinity ? 'Słup jest tu utwierdzony.' : `Węzeł trzymają: ${q.trzymaja.map((p) => `${p.id} (${zapis(p.sztywnosc, 0)} kNm/rad)`).join(', ')}.${oSztywnosciRygli(q.trzymaja, sztywnoscRygli)}`}${
              q.sasiad ? ` ${q.sasiad} wygina się razem ze słupem, więc jego sztywność dolicza się do słupa.` : ''}${q.k < K_MIN ? ' Idealnego utwierdzenia w praktyce nie ma, więc norma zaleca co najmniej 0,1.' : ''}`,
          Math.max(q.k, K_MIN), '', String.raw`k = \frac{\theta}{M} \cdot \frac{EI}{l}`, q.k === Infinity ? String.raw`\infty` : String.raw`\max\left(${tex(q.obrot * 1e6, 2)} \cdot 10^{-6} \cdot ${tex(q.sztywnoscSlupow, 0)}; 0{,}1\right)`, '5.8.3.2(3), (4), (5)')),
        d.stezony ? krok(`l_{0,${os}}`, 'Słup stężony', 'Słup przegubowy ma l₀ = l, a obustronnie utwierdzony l₀ = 0,5·l. Ten leży pomiędzy.', w.l0, 'm',
          String.raw`l_0 = 0{,}5 \cdot l \cdot \sqrt{\left(1 + \frac{k_1}{0{,}45 + k_1}\right) \cdot \left(1 + \frac{k_2}{0{,}45 + k_2}\right)}`,
          String.raw`0{,}5 \cdot ${tex(d.l)} \cdot \sqrt{${[a, b].map((k) => (k === Infinity ? '2' : String.raw`\left(1 + \frac{${tex(k, 3)}}{0{,}45 + ${tex(k, 3)}}\right)`)).join(String.raw` \cdot `)}}`, '5.8.3.2(3) (5.15)')
          : krok(`l_{0,${os}}`, 'Słup przechyłowy', 'Góry słupa nic nie trzyma przed przesunięciem, więc długość wyboczeniowa jest większa niż jego wysokość.', w.l0, 'm',
            String.raw`l_0 = l \cdot \max\left(\sqrt{1 + 10 \cdot \frac{k_1 \cdot k_2}{k_1 + k_2}}; \left(1 + \frac{k_1}{1 + k_1}\right) \cdot \left(1 + \frac{k_2}{1 + k_2}\right)\right)`,
            String.raw`${tex(d.l)} \cdot \max\left(\sqrt{1 + 10 \cdot ${tex(a === Infinity ? b : b === Infinity ? a : (a * b) / (a + b), 3)}}; ${[a, b].map((k) => tex(k === Infinity ? 2 : 1 + k / (1 + k), 3)).join(String.raw` \cdot `)}\right)`, '5.8.3.2(3) (5.16)'),
      ],
    });
  }
  if (s) {
    wynik.push({ nazwa: 'Z siły krytycznej', wezly: [], prety: [], kroki: [
      krok('N_B', 'Siła krytyczna słupa', 'Siła w słupie wtedy, gdy wszystkie obciążenia urosną tyle razy, że układ się wyboczy.', s.NB, 'kN', String.raw`N_B = \alpha_{cr} \cdot N_{Ed}`, String.raw`${tex(s.mnoznik)} \cdot ${tex(s.N)}`, '5.8.3.2(6)'),
      krok(`l_{0,${os}}`, 'Długość wyboczeniowa', 'Tak długi słup z przegubami na końcach wyboczyłby się przy tej samej sile.', s.l0, 'm', String.raw`l_0 = \pi \cdot \sqrt{\frac{EI}{N_B}}`, String.raw`\pi \cdot \sqrt{\frac{${tex(s.EI, 0)}}{${tex(s.NB, 0)}}}`, '5.8.3.2(6) (5.17)'),
    ] });
  }
  const SKAD = { tablica: 'z rysunku 5.7', wezly: 'z podatności węzłów', silaKrytyczna: 'z siły krytycznej', podana: 'wpisana ręcznie', przyjeta: 'przyjęta, bo układ nie zna tej płaszczyzny' } as const;
  wynik.push({ nazwa: 'Do obliczeń', wezly: [], prety: [], kroki: [krok(`l_{0,${os}}`, 'Długość wyboczeniowa', `Do smukłości idzie długość ${SKAD[d.droga]}.`, d.l0, 'm', String.raw`l_0`, tex(d.l0, 3), '5.8.3.2')] });
  return wynik;
}
