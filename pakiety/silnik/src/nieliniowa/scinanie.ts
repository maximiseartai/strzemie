/**
 * Najlepsze przewidywanie ścinania dla prawdziwej belki o średnich wytrzymałościach, bez zapasów normy. N, mm, MPa.
 *
 * Bez strzemion: EN 1992-1-1:2023, wzory (8.20), (8.27) do (8.30), z γ_V = 1. Zależy od kruszywa, wysokości belki i M/V.
 *   https://github.com/Blueprints-org/blueprints (FprEN 1992-1-1:2023, rozdz. 8.2)
 * Ze strzemionami: uproszczona teoria zmodyfikowanego pola ściskanego, SMCFT, wzory (18), (22), (27), (28) i granica 0,25·fc.
 *   E. C. Bentz, F. J. Vecchio, M. P. Collins, ACI Structural Journal 103 (2006) 614-624,
 *   http://www.vectoranalysisgroup.com/journal_publications/jp58.pdf
 * Odkształcenie podłużne i ramię d_v dla belki: CSA A23.3-04, wzór (11-13), za ACI 445.1R-12, rozdz. 9.5.
 *
 * Wybór z trzech modeli na 839 belkach bez strzemion i 50 ze strzemionami opisuje weryfikacja/laboratorium/modele-scinania.ts.
 */
import { zaokraglijX, type Model, type Sekcja } from '../model.ts';
import { silaPrzyPodporach } from '../sgn/przypodporze.ts';
import { polePasa } from '../sgn/skrecanie.ts';
import { polePretow, przeciwna, stosunek, wysokoscUzyteczna, type Strona } from '../sgn/wspolne.ts';
import type { StanScinania } from '../sgu/kratownica.ts';
import { niosace } from '../podpory.ts';
import { usztywnij } from '../statyka/belka.ts';
import { ostatniaStacja, pierwszaStacja, podzialZginania, type Podzial } from '../statyka/uklad.ts';
import { przygotujZgodnosc, uzgodnij } from '../statyka/zgodnosc.ts';
import type { SilyWewnetrzne, Tablica } from '../wyniki.ts';
import type { PrawoSkrecania } from './skrecanie.ts';

/** Największe odkształcenie podłużne, dla którego teoria ma sens: pręty już płyną. */
const EPS_X_MAX = 0.003;

/** Jeden przekrój ze ścinaniem. Siły w N i Nmm, bez znaku. */
export interface PrzekrojScinany {
  bw: number;
  h: number;
  d: number;
  /** Pręty rozciągane. */
  As: number;
  fy: number;
  Es: number;
  fcm: number;
  /** Największe ziarno kruszywa. */
  kruszywo: number;
  /** Pole ramion na milimetr belki razy granica plastyczności, N/mm. 0 = bez strzemion. */
  strzemiona: number;
  /** Odstęp strzemion. */
  rozstaw: number;
}

/** Ramię sił przy ścinaniu wg CSA A23.3. */
const ramie = ({ d, h }: PrzekrojScinany): number => Math.max(0.9 * d, 0.72 * h);

/**
 * Nośność belki bez strzemion, N.
 * @param bezLuku od 0 do 1: jaka część wzmocnienia przy podporze jeszcze nie działa. Łuk ściskany między siłą a podporą
 *   zaczyna nieść dopiero wtedy, gdy rysa ukośna już powstała, więc jej samej nie opóźnia.
 */
export function nosnoscBetonu({ bw, d, As, fy, fcm, kruszywo }: PrzekrojScinany, V: number, M: number, bezLuku = 0): number {
  const ddg = Math.min(40, 16 + kruszywo * Math.min(1, 60 / fcm) ** 2);
  // (8.30): blisko podpory obciążenie schodzi do niej wprost, więc belka zachowuje się jak niższa.
  const acs = Math.max(V > 0 ? M / V : Infinity, d);
  const zLukiem = acs < 4 * d ? Math.sqrt((acs / 4) * d) : d;
  const av = zLukiem + (d - zLukiem) * bezLuku;
  const tau = 0.66 * Math.cbrt(((100 * As) / (bw * d)) * fcm * (ddg / av));
  const tauMin = 11 * Math.sqrt((fcm / fy) * (ddg / d));
  return Math.max(tau, tauMin) * bw * 0.9 * d;
}

export interface PoleSciskane {
  /** Udział betonu, N. */
  Vc: number;
  /** Udział płynących strzemion, N. */
  Vs: number;
  /** Zmiażdżenie ukośnych pasm betonu, N. */
  Vmax: number;
  cotTheta: number;
}

/** SMCFT dla przekroju pod siłami `V` i `M`. Większy moment wydłuża pręty, otwiera rysy i zmniejsza oba udziały. */
export function poleSciskane(p: PrzekrojScinany, V: number, M: number): PoleSciskane {
  const { bw, As, Es, fcm, kruszywo, strzemiona, rozstaw } = p;
  const dv = ramie(p);
  const epsX = Math.min((Math.max(M / dv, V) + V) / (2 * Es * As), EPS_X_MAX);
  // Strzemiona zagęszczają rysy ukośne do najwyżej 300 mm. W betonie ponad 70 MPa rysy przecinają ziarna.
  const sxe = strzemiona > 0 ? 300 : (35 * dv) / ((fcm > 70 ? 0 : kruszywo) + 16);
  const beta = (0.4 / (1 + 1500 * epsX)) * (1300 / (1000 + sxe));
  const theta = Math.min((29 + 7000 * epsX) * (0.88 + sxe / 2500), 75);
  const cotTheta = 1 / Math.tan((theta * Math.PI) / 180);
  // Rysa o rzucie d_v·cotθ, która nie przecina żadnego strzemienia, nie ma co jej zszyć: research/08, W15.
  const Vs = rozstaw > dv * cotTheta ? 0 : strzemiona * dv * cotTheta;
  return { Vc: beta * Math.sqrt(fcm) * bw * dv, Vs, Vmax: 0.25 * fcm * bw * dv, cotTheta };
}

/**
 * Sztywność belki na odkształcenie postaciowe, N. Po rysie ukośnej zostaje z niej tyle, ile dają strzemiona i pasma betonu:
 * Simplified Evaluation of Shear Stiffness Degradation of Diagonally Cracked Reinforced Concrete Beams, Materials 16 (2023),
 * wzory (3), (14) i (15), https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10342483/. Bez strzemion wzory nie obowiązują.
 */
function sztywnoscScinania(p: PrzekrojScinany, Ec: number, fyw: number, V: number, Vrysy: number, V_R: number): number {
  const Av = (5 / 6) * p.bw * p.h;
  const Ke = (Ec / 2.4) * Av;
  if (V <= Vrysy || p.strzemiona === 0) return Ke;
  const n = p.Es / Ec;
  const roV = p.strzemiona / (fyw * p.bw);
  const roS = p.As / (p.bw * p.d);
  const tan4 = (1 + 1 / (4 * n * roS)) / (1 + 1 / (n * roV));
  const cot2 = 1 / Math.sqrt(tan4);
  const Ku = ((n * roV * cot2) / (1 + n * roV * (1 + cot2) ** 2)) * Ec * Av;
  const zapas = V_R > Vrysy ? Math.max(0, (V_R - V) / (V_R - Vrysy)) : 0;
  return Math.min(Ke, Ku + zapas ** 3 * (Ke - Ku));
}

/** Ugięcie od odkształceń postaciowych, mm. Na podporach zero, a między nimi belka może się swobodnie obrócić. */
export function ugiecieOdScinania(model: Model, gamma: Tablica): Tablica {
  const { x } = model;
  const w = new Float64Array(x.length);
  const podzial = podzialZginania(model);
  if (!podzial.ok) return w;
  if (podzial.wartosc.ogolny) return odScinaniaZPrzegubami(model, gamma, podzial.wartosc);
  for (const o of podzial.wartosc.odcinki) {
    for (let i = o.od; i < o.do; i++) w[i + 1] = w[i]! + ((x[i + 1]! - x[i]!) * (gamma[i]! + gamma[i + 1]!)) / 2 * 1000;
    const koniec = w[o.do]!;
    for (let i = o.od; i <= o.do; i++) {
      if (o.rodzaj === 'wspornikLewy') w[i]! -= koniec;
      if (o.rodzaj === 'przeslo') w[i]! -= (koniec * (x[i]! - x[o.od]!)) / o.dlugosc;
    }
  }
  return w;
}

/**
 * To samo w belce z przegubami, łyżwami albo sprężynami. Przegub i łyżwa przesuwają się razem z częściami, które łączą, więc ich ugięcie
 * trzeba dopiero znaleźć. Podpory sprężyste ugięły się już od reakcji, więc tutaj stoją.
 */
function odScinaniaZPrzegubami({ x }: Model, gamma: Tablica, podzial: Podzial): Tablica {
  const n = x.length;
  const [w, narasta, zera] = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
  const przesuniecia = Float64Array.from(podzial.odcinki, (o) => {
    for (let i = o.od; i < o.do; i++) narasta[i + 1] = narasta[i]! + ((x[i + 1]! - x[i]!) * (gamma[i]! + gamma[i + 1]!)) / 2;
    return narasta[o.do]!;
  });
  uzgodnij(przygotujZgodnosc(usztywnij(podzial), x, new Float64Array(n).fill(1)), {
    M: new Float64Array(n), V: new Float64Array(n), qa: zera, qb: zera, wymuszona: 0,
    momentyKoncow: new Float64Array(2 * podzial.odcinki.length), osiadania: new Float64Array(podzial.wezly.length), przesuniecia,
  }, w);
  return w.map((v, i) => (v + narasta[i]!) * 1000);
}

/**
 * Stan ścinania i skręcania wzdłuż belki. Interfejs jest ten sam co w `sgu/kratownica.ts`, więc próba nie wie, który model liczy.
 * @param skrecanie prawo skręcania sekcji. Wołane tylko tam, gdzie belka się skręca.
 */
export function przygotujScinanie(model: Model, skrecanie: (sekcja: number) => PrawoSkrecania) {
  const { x, sekcje, sekcjaStacji, geometria: { bw, h }, beton: { fcm, Ecm }, stal, stalStrzemion } = model;
  const n = x.length;
  const gotowe = sekcje.map((s) => przygotujSekcje(model, s));
  const wysokosci = gotowe.map((s) => s.d);
  const krytyczne = przekrojeKrytyczne(model, wysokosci);
  const luki = znajdzLuki(model, wysokosci);

  return ({ M, V, T }: SilyWewnetrzne, nosnoscM: (stacja: number) => number): StanScinania => {
    const nowa = () => new Float64Array(n);
    const wynik: StanScinania = {
      zarysowanie: nowa(), strzemiona: nowa(), pasma: nowa(), kratownica: nowa(), odSkrecania: nowa(), sigma: nowa(),
      cotTheta: nowa().fill(1), krytyczny: krytyczne,
    };
    const gamma = nowa();
    wynik.gamma = gamma;
    const przyPodporach = silaPrzyPodporach(model, { Vmin: V, Vmax: V, Mmin: M, Mmax: M, Tmin: T, Tmax: T }, wysokosci);
    const poLukach = silaPozaLukami(luki, V, przyPodporach.wOdleglosciD);
    for (let i = 0; i < n; i++) {
      const s = gotowe[sekcjaStacji[i]!]!;
      if (!s.sekcja.strzemiona) wynik.sigma[i] = NaN;
      const k = krytyczne[i]!;
      const strona = s.zPretami(M[k]! < 0 ? 'gora' : 'dol');
      if (!strona) continue;
      const Vi = poLukach[i]! * 1e3;
      const Vpelna = przyPodporach.pelna[i]! * 1e3;
      const Ti = Math.abs(T[i]!);
      if (Vi === 0 && Vpelna === 0 && Ti === 0) continue;

      const p = s.przekroj[strona]!;
      const Mk = Math.abs(M[k]!) * 1e6;
      const Vk = Math.abs(V[k]!) * 1e3;
      const Vbeton = nosnoscBetonu(p, Vk, Mk);
      // Siła skupiona bliżej niż 2d od podpory: rysa powstaje od pełnej siły, a niszczy dopiero ta, której nie przejął łuk.
      const Vrysujaca = przyPodporach.wOdleglosciD[i]! * 1e3;
      const beta = Vrysujaca > 0 ? Vi / Vrysujaca : 1;
      const Vrysy = nosnoscBetonu(p, Vk, Mk, Math.min(1, 2 * (1 - beta)));
      const prawo = Ti > 0 ? skrecanie(sekcjaStacji[i]!) : null;
      const odT = prawo ? Ti / prawo.Tcr : 0;
      wynik.odSkrecania[i] = odT;
      wynik.zarysowanie[i] = Vrysujaca / Vrysy + odT;
      const pole = poleSciskane(p, Vi, Mk);
      wynik.cotTheta[i] = pole.cotTheta;
      const odksztalcenie = (V_R: number) => (V[i]! * 1e3) / sztywnoscScinania(p, Ecm, stalStrzemion.fyk, Vrysujaca, Vrysy, V_R);
      if (p.strzemiona === 0) {
        wynik.strzemiona[i] = Infinity;
        wynik.kratownica[i] = Vi / Vbeton + odT;
        gamma[i] = odksztalcenie(Vbeton);
        continue;
      }
      const doT = prawo ? Ti / nosnoscZeZginaniem(prawo, M[i]!, nosnoscM(i), s.pasy, stal.fyk, p.d) : 0;
      if (prawo && doT > Vi / pole.Vmax) wynik.cotTheta[i] = prawo.cotTheta;
      // Tę samą ściankę obciąża ścinanie i skręcanie, więc wykorzystania się dodają.
      const V_R = pole.Vs === 0 ? Vbeton : Math.max(Vbeton, Math.min(pole.Vc + pole.Vs, pole.Vmax));
      wynik.pasma[i] = Vpelna / pole.Vmax + (prawo?.plynie === false ? doT : 0);
      wynik.kratownica[i] = Math.max(Vi / V_R + doT, wynik.pasma[i]!);
      wynik.strzemiona[i] = stosunek(Vi - pole.Vc, pole.Vs) + (prawo?.plynie === false ? 0 : doT);
      gamma[i] = odksztalcenie(V_R);
      if (wynik.zarysowanie[i]! > 1) wynik.sigma[i] = stalStrzemion.fyk * Math.min(1, wynik.strzemiona[i]!);
    }
    return wynik;
  };

  function przygotujSekcje(m: Model, sekcja: Sekcja) {
    const s = sekcja.strzemiona;
    const strony = (['dol', 'gora'] as const).map((strona) => {
      const d = wysokoscUzyteczna(m, sekcja, strona);
      const p: PrzekrojScinany = {
        bw, h, d, As: polePretow(m, sekcja, strona), fy: stal.fyk, Es: stal.Es, fcm, kruszywo: m.projekt.materialy.kruszywo,
        strzemiona: s ? (s.Asw / s.rozstaw) * stalStrzemion.fyk : 0, rozstaw: s?.rozstaw ?? Infinity,
      };
      return [strona, d > 0 ? p : null] as const;
    });
    const przekroj = Object.fromEntries(strony) as Record<Strona, PrzekrojScinany | null>;
    const niezerowe = strony.flatMap(([, p]) => (p ? [p.d] : []));
    return {
      sekcja, przekroj,
      d: niezerowe.length > 0 ? Math.min(...niezerowe) : 0,
      pasy: { dol: polePasa(m, sekcja, 'dol'), gora: polePasa(m, sekcja, 'gora') },
      /** Strona rozciągana, a gdy nie ma na niej prętów, przeciwna. null = przekrój bez głównych prętów. */
      zPretami: (strona: Strona): Strona | null => (przekroj[strona] ? strona : przekroj[przeciwna(strona)] ? przeciwna(strona) : null),
    };
  }
}

/**
 * Nośność na skręcanie, gdy część prętów zajmuje zginanie, kNm. Kratownica z płynącym zbrojeniem niesie moment proporcjonalny
 * do pierwiastka z siły podłużnej, T² ~ (Al·fy)·(At·fyt/s), a o niej decyduje pas, w którym zostało jej mniej.
 * Zginanie zabiera ją pasowi rozciąganemu, a ściskanemu dokłada.
 */
function nosnoscZeZginaniem(prawo: PrawoSkrecania, M: number, MR: number, pasy: Record<Strona, number>, fy: number, d: number): number {
  const rozciagany: Strona = M < 0 ? 'gora' : 'dol';
  const pelna = Math.min(pasy.dol, pasy.gora) * fy;
  const wolne = Math.min(
    pasy[rozciagany] * fy * Math.max(0, 1 - Math.abs(M) / MR),
    pasy[przeciwna(rozciagany)] * fy + (Math.abs(M) * 1e6) / (0.9 * d),
  );
  return prawo.TR * Math.sqrt(Math.min(1, stosunek(wolne, pelna)));
}

/** Siła skupiona bliżej niż 2d od podpory. Część siły poprzecznej między nimi schodzi do podpory ukośnym łukiem betonu. */
interface Luk {
  od: number;
  do: number;
  /** Stacje po obu stronach siły: bliżej podpory i dalej. */
  blizej: number;
  dalej: number;
  /** 1, gdy podpora stoi po lewej stronie siły, a -1, gdy po prawej. */
  znak: 1 | -1;
  /** a_v/2d z 6.2.2(6): taka część siły obciąża jeszcze rysę ukośną. */
  beta: number;
}

function znajdzLuki({ x, sekcjaStacji, projekt }: Model, wysokosci: readonly number[]): Luk[] {
  const luki: Luk[] = [];
  const podpory = niosace(projekt.belka.podpory);
  for (const a of silySkupione(projekt)) {
    for (const p of podpory) {
      const os = zaokraglijX(p.x);
      const znak = os < a ? 1 : -1;
      const miedzy = [...podpory, ...(projekt.belka.przeguby ?? []).filter((g) => g.zwalnia.pion)].some((q) => (zaokraglijX(q.x) - os) * znak > 0 && (a - zaokraglijX(q.x)) * znak >= 0);
      const [lewa, prawa] = [pierwszaStacja(x, a), ostatniaStacja(x, a)];
      if (os === a || miedzy || lewa === prawa) continue;
      const d = wysokosci[sekcjaStacji[lewa]!]! / 1000;
      const av = Math.max(Math.abs(a - os) - p.szerokosc / 2000, 0.5 * d);
      if (!(av < 2 * d)) continue;
      luki.push({
        ...(znak > 0 ? { od: ostatniaStacja(x, os), do: lewa, blizej: lewa, dalej: prawa } : { od: prawa, do: pierwszaStacja(x, os), blizej: prawa, dalej: lewa }),
        znak, beta: av / (2 * d),
      });
    }
  }
  return luki;
}

/** Siła, która obciąża rysę ukośną. Do łuku trafia tylko to, co przyszło z jego siły skupionej, a nie z dalszej części belki. */
function silaPozaLukami(luki: readonly Luk[], V: Tablica, pelna: Tablica): Tablica {
  if (luki.length === 0) return pelna;
  const wynik = pelna.slice();
  for (const { od, do: do_, blizej, dalej, znak, beta } of luki) {
    const zSily = Math.max(0, znak * V[blizej]! - Math.max(0, znak * V[dalej]!));
    for (let i = od; i <= do_; i++) wynik[i] = Math.max(0, wynik[i]! - (1 - beta) * zSily);
  }
  return wynik;
}

const silySkupione = ({ obciazenia, belka }: Model['projekt']): number[] =>
  obciazenia.flatMap((o) => (o.rodzaj === 'sila' ? [o.x] : o.rodzaj === 'pojazd' ? o.osie.map((os) => o.x + os.dx) : []))
    .map(zaokraglijX).filter((a) => a >= 0 && a <= zaokraglijX(belka.dlugosc));

/**
 * Stacja, z której bierzemy moment do oceny ścinania. Bliżej niż d od siły skupionej albo podpory nacisk zamyka rysę ukośną,
 * więc miarodajny jest przekrój w odległości d, a między siłami bliższymi niż 2d ten w połowie.
 * Tak liczą swoje belki autorzy teorii: https://www.concrete.org/publications/getarticle.aspx?m=icap&pubid=51685197
 */
function przekrojeKrytyczne({ x, sekcjaStacji, projekt }: Model, wysokosci: readonly number[]): Uint16Array {
  const n = x.length;
  const wynik = Uint16Array.from(x, (_, i) => i);
  const granice = [...new Set([...niosace(projekt.belka.podpory).map((p) => zaokraglijX(p.x)), ...silySkupione(projekt)])].sort((a, b) => a - b);
  for (let k = 0; k <= granice.length; k++) {
    const lewa = granice[k - 1] ?? -Infinity;
    const prawa = granice[k] ?? Infinity;
    const a = k === 0 ? 0 : ostatniaStacja(x, lewa);
    const b = k === granice.length ? n - 1 : pierwszaStacja(x, prawa);
    for (let i = a; i <= b; i++) {
      const d = wysokosci[sekcjaStacji[i]!]! / 1000;
      const cel = lewa + d > prawa - d ? (lewa + prawa) / 2 : Math.min(Math.max(x[i]!, lewa + d), prawa - d);
      let j = i;
      while (j < b && Math.abs(x[j + 1]! - cel) < Math.abs(x[j]! - cel)) j++;
      while (j > a && Math.abs(x[j - 1]! - cel) < Math.abs(x[j]! - cel)) j--;
      wynik[i] = j;
    }
  }
  return wynik;
}
