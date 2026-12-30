/** Belka oczami szybkiego algorytmu: wynik szybki obok dokładnego albo jedno zdanie, dlaczego algorytm jej nie zna. */
import {
  nowyProjekt, przestrzenBelki, stalGatunku, type Model, type Obciazenie, type Projekt,
} from '@strzemie/silnik';
import { szacuj, type Cecha, type Przekroczenie, type Wejscie, type Wielkosc } from '@strzemie/uproszczony';
import { zapis, type Wielkosc as Format } from '../format.ts';
import { analizaProjektu } from '../stan/analiza.ts';

export interface Porownana {
  id: Wielkosc;
  nazwa: string;
  format: Format;
  dokladnie: number;
  szybko: number;
}

export type Porownanie =
  | { zna: false; dlaczego: string }
  /** `pominiete` mówi, której wielkości algorytm dla tej belki nie poda. */
  | { zna: true; wielkosci: Porownana[]; pominiete: string | null };

const WZORCOWY = nowyProjekt();

export function porownaj(projekt: Projekt): Porownanie {
  // Algorytm zna każdą nośność osobno, a przy ścinaniu ze skręcaniem silnik dobiera jeden kąt do obu, więc porównujemy belkę bez skręcania.
  const osobno = bezSkrecania(projekt);
  const wynik = analizaProjektu(osobno);
  if (!wynik.ok) return { zna: false, dlaczego: 'Tej belki nie da się policzyć.' };
  const nieZna = czegoNieZna(osobno);
  if (nieZna) return { zna: false, dlaczego: nieZna };

  const { model, analiza } = wynik;
  const { M } = analiza.stany.quasiStala.sily;
  const srodek = najwiekszy(M);
  const warunek = (id: string) => analiza.sprawdzenia.find((s) => s.id === id)!;
  /** W miejscu, gdzie zmienia się zbrojenie, stoją dwie stacje. Bierzemy słabszą. */
  const stacja = (x: number | null, nosnosc: ArrayLike<number>): number =>
    (x === null ? srodek : najmniejszy(model.x.map((v, i) => (Math.abs(v - x) < 1e-6 ? nosnosc[i]! : Infinity))));

  const [zginanie, scinanie, rysa, ugiecie] = [warunek('zginanie'), warunek('scinanie'), warunek('sgu-rysa'), warunek('sgu-ugiecie-1')];
  const { MRdDol, VRd, TRd } = analiza.nosnosci;
  const skrecanieX = osobno === projekt ? null : xSkrecania(projekt);
  const iT = skrecanieX === null ? null : najmniejszy(model.x.map((v) => Math.abs(v - skrecanieX)));
  const [iM, iV, iW] = [stacja(zginanie.x, MRdDol), stacja(scinanie.x, VRd), stacja(rysa.x, MRdDol)];

  const wejscia = new Map<number, Wejscie>();
  for (const i of [srodek, iM, iV, iW, ...(iT === null ? [] : [iT])]) {
    const w = wejscie(model, i, i === iW ? M[iW]! : M[srodek]!);
    if (typeof w === 'string') return { zna: false, dlaczego: w };
    const szacunek = szacuj({ ...w, m_qp_knm: M[srodek]! });
    if (!szacunek.odpowiada) return { zna: false, dlaczego: zdanieZakresu(szacunek.powody[0]!, model) };
    wejscia.set(i, w);
  }
  const szybko = (i: number, w: Wielkosc): number => szacuj(wejscia.get(i)!).wyniki[w];
  const bezUgiecia = czegoNieZnaWUgieciu(osobno);
  return {
    zna: true,
    wielkosci: [
      { id: 'm_rd_knm', nazwa: 'Zginanie', format: 'moment', dokladnie: MRdDol[iM]!, szybko: szybko(iM, 'm_rd_knm') },
      { id: 'v_rd_kn', nazwa: iT === null ? 'Ścinanie' : 'Samo ścinanie', format: 'sila', dokladnie: VRd[iV]!, szybko: szybko(iV, 'v_rd_kn') },
      ...(iT === null ? [] : [{ id: 't_rd_knm', nazwa: 'Samo skręcanie', format: 'moment', dokladnie: TRd[iT]!, szybko: szybko(iT, 't_rd_knm') } as const]),
      { id: 'w_k_mm', nazwa: 'Rysa', format: 'rysa', dokladnie: rysa.wartosc, szybko: szybko(iW, 'w_k_mm') },
      ...(bezUgiecia ? [] : [{ id: 'f_mm', nazwa: 'Ugięcie', format: 'ugiecie', dokladnie: ugiecie.wartosc, szybko: szybko(srodek, 'f_mm') } as const]),
    ],
    pominiete: bezUgiecia,
  };
}

/** Różnica względem wyniku dokładnego. null = algorytm źle rozpoznał, czy belka w ogóle jest zarysowana. */
export const roznica = ({ dokladnie, szybko }: Porownana): number | null =>
  ((dokladnie > 0) === (szybko > 0) ? (dokladnie > 0 ? szybko / dokladnie - 1 : 0) : null);

/** Zdanie o tej belce razem z wynikiem testu, bo dobry wynik w jednej belce nie znaczy, że algorytm jest dobry. */
export function zdanie(p: Extract<Porownanie, { zna: true }>, belekWTescie: number): string {
  const roznice = p.wielkosci.map(roznica);
  const blad = roznice.includes(null) ? 'źle rozpoznaje rysę' : `myli się najwyżej o ${zapis(Math.max(1, Math.ceil(100 * Math.max(...roznice.map((r) => Math.abs(r!))) - 1e-9)), 0)}%`;
  return `W tej belce szybki algorytm ${blad}, ale testu na ${zapis(belekWTescie, 0)}\u00a0belkach nie zdał.`;
}

// --- Czego algorytm nie zna ---

function czegoNieZna(projekt: Projekt): string | null {
  const { belka: { dlugosc, podpory, przeguby }, przekroj, materialy: m, srodowisko: s, parametry: p, obciazenia } = projekt;
  const [a, b] = [...podpory].sort((q, r) => q.x - r.x);
  const w = WZORCOWY;
  if (przekroj.ksztalt !== 'prostokat') return 'Szybki algorytm zna tylko belki o przekroju prostokątnym.';
  if (podpory.length !== 2 || przeguby?.length || podpory.some((q) => q.wiezy.pion !== 'zablokowany' || q.wiezy.obrot !== 'wolny') || a!.x > 1e-6 || b!.x < dlugosc - 1e-6) return 'Szybki algorytm zna tylko belki oparte swobodnie na obu końcach.';
  if (przestrzenBelki(projekt) || !obciazenia.every(wDol)) return 'Szybki algorytm zna tylko siły i obciążenia rozłożone, które działają prosto w dół.';
  if (obciazenia.some((o) => o.dzialanie === 'wyjatkowe')) return 'Szybki algorytm nie zna obciążeń wyjątkowych.';
  if ([m.stalPodluzna, m.stalStrzemion].some((g) => stalGatunku(g).fyk !== 500)) return 'Szybki algorytm zna tylko stal o granicy plastyczności 500 MPa.';
  if (m.betonZBadan) return 'Szybki algorytm zna tylko klasy betonu, a tu są wyniki badań.';
  if ((['gammaC', 'gammaS', 'alfaCC', 'alfaCT', 'cotThetaMin', 'cotThetaMax', 'cotTheta'] as const).some((k) => p[k] !== w.parametry[k])) return 'Szybki algorytm zna tylko współczynniki z polskiego załącznika.';
  if (s.wilgotnosc !== w.srodowisko.wilgotnosc || s.wiekObciazenia !== w.srodowisko.wiekObciazenia || (m.cement ?? 'N') !== 'N') return 'Szybki algorytm zna tylko beton ze zwykłego cementu, obciążony po 28 dniach w suchym wnętrzu.';
  return null;
}

const wDol = (o: Obciazenie): boolean => (o.rodzaj === 'sila' ? o.P >= 0 : o.rodzaj === 'liniowe' && o.q1 >= 0 && o.q2 >= 0);

function czegoNieZnaWUgieciu({ belka: { dlugosc, strzalkaOdwrotna = 0 }, obciazenia }: Projekt): string | null {
  const rownomierne = obciazenia.every((o) => o.rodzaj === 'liniowe' && o.x1 < 1e-6 && o.x2 > dlugosc - 1e-6 && o.q1 === o.q2);
  if (!rownomierne) return 'Ugięcia nie podaje, bo zna je tylko przy obciążeniu równomiernym.';
  return strzalkaOdwrotna === 0 ? null : 'Ugięcia nie podaje, bo nie zna strzałki odwrotnej.';
}

function zdanieZakresu({ cecha, wartosc, od, do: do_ }: Przekroczenie, { beton28 }: Model): string {
  const zakres = (miejsca = 0) => `od ${zapis(od, miejsca)} do ${zapis(do_, miejsca)}`;
  const n = (miejsca = 0) => zapis(wartosc, miejsca);
  const zna: Record<Cecha, string> = {
    szerokosc: `belki o szerokości ${zakres()} mm, a ta ma ${n()} mm`,
    wysokosc: `belki o wysokości ${zakres()} mm, a ta ma ${n()} mm`,
    proporcje: wartosc < od ? 'tylko belki nie szersze niż wyższe' : `belki najwyżej ${zapis(do_, 0)} razy wyższe niż szerokie`,
    beton: `beton od C20/25 do C50/60, a tu jest ${beton28.klasa ?? 'inny'}`,
    otulina: `otulinę ${zakres()} mm, a tu jest ${n()} mm`,
    srednicaDolnych: `pręty dolne ${zakres()} mm, a tu są ${n()} mm`,
    liczbaDolnych: `${zakres()} prętów dolnych, a tu jest ich ${n()}`,
    poleGornych: 'tylko pręty górne od 2φ10 do 4φ20',
    srednicaStrzemion: `strzemiona ${zakres()} mm, a tu są ${n()} mm`,
    ramiona: `strzemiona ${zakres()} ramion, a tu jest ich ${n()}`,
    rozstaw: `strzemiona co ${zapis(od, 0)} do ${zapis(do_, 0)} mm, a tu są co ${n()} mm`,
    smuklosc: `belki o rozpiętości ${zakres()} wysokości użytecznych, a tu jest ${n(1)}`,
    obciazenie: `belki, które na co dzień dźwigają od ${zapis(100 * od, 0)} do ${zapis(100 * do_, 0)}% swojej nośności, a ta dźwiga ${zapis(100 * wartosc, 0)}%`,
  };
  return `Szybki algorytm zna ${zna[cecha]}.`;
}

// --- Piętnaście liczb ---

const JEDNA_WARSTWA = 'Szybki algorytm zna tylko jedną warstwę prętów jednej średnicy u dołu i jedną u góry.';

function wejscie({ projekt, geometria: { h }, sekcje, sekcjaStacji, beton28 }: Model, stacja: number, m_qp_knm: number): Wejscie | string {
  if (projekt.przekroj.ksztalt !== 'prostokat') throw new Error('Kształt sprawdza `czegoNieZna`.');
  const { prety, strzemiona } = sekcje[sekcjaStacji[stacja]!]!;
  if (!strzemiona) return 'Szybki algorytm zna tylko belki ze strzemionami na całej długości.';
  const grupy = Object.groupBy(prety, (p) => projekt.zbrojenie.prety[p.indeksGrupy]!.polozenie);
  const warstwa = (polozenie: 'dol' | 'gora') => {
    const [pierwszy, ...reszta] = grupy[polozenie] ?? [];
    if (!pierwszy || reszta.some((p) => p.srednica !== pierwszy.srednica || Math.abs(p.y - pierwszy.y) > 0.01)) return null;
    return { y: pierwszy.y, srednica: pierwszy.srednica, As: pierwszy.As * (reszta.length + 1) };
  };
  const [dol, gora] = [warstwa('dol'), warstwa('gora')];
  if (!dol || !gora || grupy.bok) return JEDNA_WARSTWA;
  return {
    b_mm: projekt.przekroj.b, h_mm: h, d_mm: h - dol.y, d2_mm: h - gora.y, f_ck_mpa: beton28.fck, as_dol_mm2: dol.As, as_gora_mm2: gora.As,
    asw_s_mm2_m: (1000 * strzemiona.Asw) / strzemiona.rozstaw, n_ciec_strz: strzemiona.ramiona, fi_dol_mm: dol.srednica, fi_strz_mm: strzemiona.srednica,
    s_strz_mm: strzemiona.rozstaw, c_nom_mm: projekt.zbrojenie.otulina, l_eff_mm: 1000 * projekt.belka.dlugosc, m_qp_knm,
  };
}

const bezMimosrodu = (o: Obciazenie): Obciazenie => ('mimosrod' in o && o.mimosrod !== 0 ? { ...o, mimosrod: 0 } : o);

/** Ta sama referencja, gdy belki nic nie skręca. */
function bezSkrecania(projekt: Projekt): Projekt {
  const obciazenia = projekt.obciazenia.filter((o) => o.rodzaj !== 'skrecajacy' && o.rodzaj !== 'skrecajace_liniowe').map(bezMimosrodu);
  return obciazenia.length === projekt.obciazenia.length && obciazenia.every((o, i) => o === projekt.obciazenia[i]) ? projekt : { ...projekt, obciazenia };
}

function xSkrecania(projekt: Projekt): number | null {
  const wynik = analizaProjektu(projekt);
  return wynik.ok ? wynik.analiza.sprawdzenia.find((s) => s.id === 'skrecanie')?.x ?? null : null;
}

const najwiekszy = (t: ArrayLike<number>): number => Array.from(t).reduce((a, v, i) => (v > t[a]! ? i : a), 0);
const najmniejszy = (t: ArrayLike<number>): number => Array.from(t).reduce((a, v, i) => (v < t[a]! ? i : a), 0);
