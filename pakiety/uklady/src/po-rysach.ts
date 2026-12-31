import { sztywnosc } from '@strzemie/silnik';
import { wymagane } from '@strzemie/silnik/wspolne';
import { iloczynMacierzy, iloczynSkalarny, macierzRazyWektor, odwrotna, rozkladSymetryczny, transponowana, type Macierz } from './macierze.ts';
import { obrotWPlaszczyznie, type Model, type PretModelu } from './model.ts';
import { NA_PRZEDZIAL, WIELKOSCI, WSPOLCZYNNIKI, type Wielkosc } from './statyka/pret.ts';
import type { Stan } from './statyka/rozwiaz.ts';
import { przedzialyPreta, wartosc, type Policzony, type Przedzial } from './wyniki.ts';

export interface PunktPreta {
  readonly xM: number;
  readonly wagaM: number;
  readonly podatnosc1M_KNm: number;
  readonly krzywiznaBezMomentu1M: number;
}

export interface PretPoRysach {
  readonly punkty: readonly PunktPreta[];
  readonly podatnoscWzdluz1KN: number;
  readonly skrocenieOdSkurczu: number;
}

export interface MomentyKoncow {
  readonly poczatekKNm: number;
  readonly koniecKNm: number;
}

export interface RamaPoRysach {
  odObciazenia(stan: Stan): ReadonlyMap<number, MomentyKoncow>;
  odSkurczu(): ReadonlyMap<number, MomentyKoncow>;
}

const ZERO = 1e-9;

const RUCHOW = 3;

const OBROT_KONCA = { obrot: [5, 11], obrotWBok: [4, 10] } as const;

const WZDLUZ = [0, 6] as const;

const POPRZECZNIE = [1, 2, 7, 8] as const;

const wzdluzOsi = ({ osie }: PretModelu): boolean => [osie[8], osie[5]].some((v) => Math.abs(Math.abs(v ?? 0) - 1) < ZERO);

export function wPlaszczyznie({ wezly, prety, osieWezlow, laczniki }: Model): boolean {
  const z0 = wymagane(wezly[0], 'węzeł').z;

  return laczniki.length === 0 && osieWezlow.every((o) => o === null) && wezly.every((w) => Math.abs(w.z - z0) < ZERO) && prety.every((p) => wzdluzOsi(p) && POPRZECZNIE.every((k) => p.konce[k] !== 0));
}

interface ElementRamy {
  readonly pret: PretModelu;
  readonly stopnie: readonly number[];
  readonly A: Macierz;
  readonly sztywnosc: Macierz;
  readonly strona: 1 | -1;
  readonly moment: 'M' | 'Mbok';
  readonly rysy: PretPoRysach | undefined;
}

function wydluzeniaOdRuchow({ L, osie }: PretModelu): number[][] {
  const [c, s] = [wymagane(osie[0], 'oś pręta'), wymagane(osie[1], 'oś pręta')];

  return [[-c, -s, 0, c, s, 0], [s / L, -c / L, -1, -s / L, c / L, 0], [-s / L, c / L, 0, s / L, -c / L, 1]];
}

function podatnoscPreta({ L, cechy, konce, osie }: PretModelu, rysy: PretPoRysach | undefined): number[][] {
  const plaszczyzna = obrotWPlaszczyznie(osie);
  const EI = cechy.E * (plaszczyzna === 'obrot' ? cechy.I : cechy.Ibok);
  const suma = (f: (ksi: number) => number): number => (rysy?.punkty ?? []).reduce((s, p) => s + p.wagaM * p.podatnosc1M_KNm * f(p.xM / L), 0);
  const calka = rysy ? [suma((k) => (1 - k) ** 2), suma((k) => k * (1 - k)), suma((k) => k ** 2)] as const : [L / (3 * EI), L / (6 * EI), L / (3 * EI)] as const;
  const [zlaczePoczatku, zlaczeKonca] = OBROT_KONCA[plaszczyzna].map((k) => 1 / wymagane(konce[k], 'połączenie'));
  const wzdluz = (rysy ? rysy.podatnoscWzdluz1KN : 1 / cechy.EA) * L + WZDLUZ.reduce<number>((s, k) => s + 1 / wymagane(konce[k], 'połączenie'), 0);

  const odScinania = 1 / (cechy.G * (plaszczyzna === 'obrot' ? cechy.Av : cechy.AvBok) * L);
  const sprzezenie = calka[1] - odScinania;

  return [[wzdluz, 0, 0], [0, calka[0] + odScinania + wymagane(zlaczePoczatku, 'połączenie'), sprzezenie], [0, sprzezenie, calka[2] + odScinania + wymagane(zlaczeKonca, 'połączenie')]];
}

function sztywnoscZPodatnosci(F: Macierz): number[][] {
  const czynne = F.flatMap((wiersz, i) => (wiersz[i] === Infinity ? [] : [i]));
  const zero = F.map((wiersz) => wiersz.map(() => 0));

  if (czynne.length === 0) return zero;

  const K = odwrotna(czynne.map((i) => czynne.map((j) => wymagane(F[i]?.[j], 'podatność'))));

  return zero.map((wiersz, i) => wiersz.map((_, j) => K[czynne.indexOf(i)]?.[czynne.indexOf(j)] ?? 0));
}

const poPunktach = (rysy: PretPoRysach, L: number, krzywizna: (p: PunktPreta) => number): [number, number] => [
  rysy.punkty.reduce((s, p) => s + p.wagaM * krzywizna(p) * (1 - p.xM / L), 0), rysy.punkty.reduce((s, p) => s + p.wagaM * krzywizna(p) * (p.xM / L), 0),
];

interface SilyWPunktach {
  readonly suma: number;
  readonly doPoczatku: number;
  readonly doKonca: number;
}

function calkaSil(przedzialy: readonly Przedzial[], { punkty }: PretPoRysach, L: number, mnoznik: (p: PunktPreta) => number): SilyWPunktach {
  let nr = 0;
  let [suma, doKonca] = [0, 0];

  for (const p of punkty) {
    while (nr + 1 < przedzialy.length && p.xM > wymagane(przedzialy[nr], 'przedział').do) nr++;

    const { a, od } = wymagane(przedzialy[nr], 'przedział');
    const wklad = p.wagaM * mnoznik(p) * wartosc(a, p.xM - od);

    suma += wklad;
    doKonca += (wklad * p.xM) / L;
  }

  return { suma, doPoczatku: suma - doKonca, doKonca };
}

export function ramaPoRysach(wynik: Policzony, prety: ReadonlyMap<number, PretPoRysach>): RamaPoRysach | null {
  const { model } = wynik;

  if (!wPlaszczyznie(model)) return null;

  const elementy = model.prety.map((pret): ElementRamy => {
    const rysy = prety.get(pret.nr);
    const [c = 0, s = 0, , y1 = 0, y2 = 0, , z1 = 0, z2 = 0] = pret.osie;
    const wPionie = obrotWPlaszczyznie(pret.osie) === 'obrot';
    const odRozciaganej = wPionie ? [y1, y2] as const : [-z1, -z2] as const;

    return {
      pret, rysy, A: wydluzeniaOdRuchow(pret), stopnie: [pret.od, pret.do].flatMap((w) => [0, 1, 2].map((k) => RUCHOW * w + k)),
      sztywnosc: sztywnoscZPodatnosci(podatnoscPreta(pret, rysy)), strona: odRozciaganej[1] * c - odRozciaganej[0] * s > 0 ? 1 : -1, moment: wPionie ? 'M' : 'Mbok',
    };
  });

  const n = RUCHOW * model.wezly.length;
  const K = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));

  const dodaj = ({ i, j }: { readonly i: number; readonly j: number }, v: number): void => {
    const wiersz = wymagane(K[i], 'równanie');

    wiersz[j] = wymagane(wiersz[j], 'wyraz') + v;
  };

  for (const { A, sztywnosc: k, stopnie } of elementy) {
    for (const [i, wiersz] of iloczynMacierzy(transponowana(A), iloczynMacierzy(k, A)).entries()) for (const [j, v] of wiersz.entries()) dodaj({ i: wymagane(stopnie[i], 'stopień'), j: wymagane(stopnie[j], 'stopień') }, v);
  }

  const podparcie = model.wezly.flatMap(({ podpora }) => (['x', 'y', 'wokolZ'] as const).map((r) => (podpora ? sztywnosc(podpora.wiezy[r]) : 0)));

  for (const [i, k] of podparcie.entries()) if (Number.isFinite(k)) dodaj({ i, j: i }, k);

  const najsztywniej = Math.max(...K.map((wiersz, i) => wymagane(wiersz[i], 'przekątna')));
  const wolne = podparcie.flatMap((k, i) => (Number.isFinite(k) && wymagane(K[i]?.[i], 'przekątna') > ZERO * ZERO * najsztywniej ? [i] : []));
  const rozwiaz = wolne.length === 0 ? null : rozkladSymetryczny(wolne.map((i) => wolne.map((j) => wymagane(K[i]?.[j], 'wyraz'))));

  const uzgodnij = (niezgodnosc: (e: ElementRamy, rysy: PretPoRysach) => readonly [number, number, number]): Map<number, MomentyKoncow> => {
    const v = elementy.map((e) => (e.rysy ? niezgodnosc(e, e.rysy) : [0, 0, 0]));
    const P = Array.from({ length: n }, () => 0);

    for (const [nr, e] of elementy.entries()) {
      const sily = macierzRazyWektor(transponowana(e.A), macierzRazyWektor(e.sztywnosc, wymagane(v[nr], 'niezgodność')));

      for (const [i, stopien] of e.stopnie.entries()) P[stopien] = wymagane(P[stopien], 'siła') + wymagane(sily[i], 'siła');
    }

    const ruchy = new Map((rozwiaz?.(wolne.map((i) => wymagane(P[i], 'siła'))) ?? []).map((u, k) => [wolne[k], u]));

    return new Map(elementy.map((e, nr) => {
      const u = e.stopnie.map((i) => ruchy.get(i) ?? 0);
      const reszta = e.A.map((wiersz, i) => iloczynSkalarny(wiersz, u) - wymagane(v[nr]?.[i], 'niezgodność'));
      const [, M1 = 0, M2 = 0] = macierzRazyWektor(e.sztywnosc, reszta);

      return [e.pret.nr, { poczatekKNm: e.strona * M1, koniecKNm: e.strona * M2 }] as const;
    }));
  };

  return {
    odObciazenia: (stan) => uzgodnij(({ pret: { nr, L, cechy }, strona, moment }, rysy) => {
      const EI = cechy.E * (moment === 'M' ? cechy.I : cechy.Ibok);
      const N = calkaSil(przedzialyPreta(wynik, stan, nr, 'N'), rysy, L, () => rysy.podatnoscWzdluz1KN - 1 / cechy.EA);
      const M = calkaSil(przedzialyPreta(wynik, stan, nr, moment), rysy, L, (p) => strona * (p.podatnosc1M_KNm - 1 / EI));

      return [N.suma, M.doPoczatku, M.doKonca];
    }),
    odSkurczu: () => uzgodnij(({ pret: { L }, strona }, rysy) => [-rysy.skrocenieOdSkurczu * L, ...poPunktach(rysy, L, (p) => strona * p.krzywiznaBezMomentu1M)]),
  };
}

const wspolczynniki = (przedzial: number, co: Wielkosc): number => przedzial * NA_PRZEDZIAL + WIELKOSCI.indexOf(co) * WSPOLCZYNNIKI;

export function zPoprawkaMomentow({ model, przedzialy, obciazenia }: Policzony, stan: Stan, zmiana: ReadonlyMap<number, MomentyKoncow>): Stan {
  const W = Float64Array.from(stan.W);

  const dodaj = (gdzie: number, v: number): void => {
    W[gdzie] = wymagane(W[gdzie], 'współczynnik wielomianu') + v;
  };

  for (const { nr, L, osie } of model.prety) {
    const m = zmiana.get(nr);

    if (!m) continue;

    const nachylenie = (m.koniecKNm - m.poczatekKNm) / L;
    const [moment, poprzeczna] = obrotWPlaszczyznie(osie) === 'obrot' ? ['M', 'V'] as const : ['Mbok', 'Vbok'] as const;

    for (const [j, od] of wymagane(obciazenia.granice[nr], 'granice pręta').subarray(0, -1).entries()) {
      const przedzial = wymagane(przedzialy[nr], 'przedziały pręta') + j;

      dodaj(wspolczynniki(przedzial, moment), m.poczatekKNm + nachylenie * od);
      dodaj(wspolczynniki(przedzial, moment) + 1, nachylenie);
      dodaj(wspolczynniki(przedzial, poprzeczna), nachylenie);
    }
  }

  return { ...stan, W };
}
