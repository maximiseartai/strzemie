/** Opór złącza w chwili zniszczenia: siły z próby rozłożone na beton, pręty i strzemiona. SI: N, m. */
import { zaokraglijX, type Model } from '../model.ts';
import { krzywaMK } from '../nieliniowa/krzywa-mk.ts';
import { oparta } from '../podpory.ts';
import { kawalkiW, type Zakonczenie } from '../przekroj/kawalki.ts';
import type { PretWPrzekroju } from '../przekroj/prety.ts';
import { najdluzszeRamie } from '../sgn/zakotwienie-podpory.ts';
import type { PolaStanu, Proba } from '../wyniki.ts';
import type { Cialo, Ladunek } from './czesci.ts';
import type { MiejsceZlacza } from './miejsca.ts';
import { polowaZmiazdzenia, srodekPekniecia } from './pekniecie.ts';
import type { Mechanizm, Pekniecie } from './typy.ts';
import { MM, odspojoneDo, sekcjaW, strzemionaW, wartosc, szerokosc, szerokoscSrodnikow } from './wspolne.ts';
import { docisk, silaWiezi, type Skrecanie, type Spojne, type Wiez, type Zlacze } from './zlacze.ts';

/** Przekroje w jednej belce różnią się trochę wytrzymałością, więc najsłabszy pęka pierwszy, a nie wszystkie naraz. */
const ROZRZUT = [0.005, 0.02] as const;

/** W innych przęsłach rozrzut jest większy: to inny beton i inne pręty. */
const ROZRZUT_DALEJ = [0.06, 0.12] as const;

const KROKI_OSI = 60;

/** Granica częstości drgań złącza, rad/s. Przy niej krok ma jeszcze ok. 60 µs. */
const NAJSZYBSZE = 11_000;

/** Pokruszony beton względem wysokości belki: średnia długość z filmów i największa głębokość. */
const DLUGOSC_SOCZEWKI = 0.75;

export const NAJGLEBIEJ = 0.6;

interface Kontekst {
  ciala: Cialo[];
  mechanizm: Mechanizm;
  obciazenia: Ladunek[];
  /** Pęknięcia z tego samego przęsła, w którym zaczęło się zniszczenie. */
  sasiednie: Set<Pekniecie>;
  los: () => number;
}

/**
 * Poślizg pręta przy płynięciu i przy zerwaniu, m, po jednej stronie rysy. J. Zhao, S. Sritharan, ACI Structural Journal 104 (2007) 133-141,
 * wzór na s_y przy α = 0,4 i s_u = 30 do 40 s_y. Stal mniej ciągliwa zrywa się wcześniej.
 */
function poslizg(srednica: number, fy: number, fc: number, epsUk: number): { sy: number; su: number } {
  const sy = (2.54 * ((srednica / 8437) * (fy / Math.sqrt(fc)) * 1.8) ** 2.5 + 0.34) * MM;
  return { sy, su: 35 * sy * Math.min(Math.max(epsUk / 0.08, 0.2), 1) };
}

export function utworzZlacze(model: Model, proba: Proba, pola: PolaStanu, { pekniecie: p, glowne, skret }: MiejsceZlacza, a: number, b: number, k: Kontekst): Zlacze {
  const { geometria, beton, stal } = model;
  const h = geometria.h * MM;
  const ukosne = p.ksztalt === 'ukosne';
  const sciskana = p.strona === 'dol' ? h : 0;
  // Cięciwa biegnie od dołu do góry, żeby normalna zawsze wskazywała prawą część.
  let [x0, y0, x1, y1] = ukosne ? [p.odX, p.yPretow, p.doX, sciskana] : [p.x, 0, p.x, h];
  if (y1 < y0) [x0, y0, x1, y1] = [x1, y1, x0, y0];
  const dl = Math.hypot(x1 - x0, y1 - y0);
  const [tx, ty] = [(x1 - x0) / dl, (y1 - y0) / dl];
  const n = ukosne ? 14 : glowne ? 22 : 14;
  const fc = beton.fcm * 1e6;
  const dEl = ukosne ? h / 700 : glowne ? h / 2000 : h / 1000;
  // Energia zmiażdżenia 30 N/mm przy fc = 40 MPa: A. Carpinteri i in., https://staff.polito.it/alberto.carpinteri/papers/956_CARPINTERI__MOD.pdf
  const dKr = (2 * 30e3) / 40e6;
  // Strefa ściskana bywa cieńsza niż 2 cm, więc włókna są gęstsze przy krawędzi ściskanej.
  const granica = (i: number) => (ukosne ? i / n : p.strona === 'dol' ? 1 - (1 - i / n) ** 1.8 : (i / n) ** 1.8) * dl;
  const eta = Float64Array.from({ length: n }, (_, i) => (granica(i) + granica(i + 1)) / 2);
  const pole = Float64Array.from(eta, (e, i) => szerokosc(model, y0 + ty * e) * (granica(i + 1) - granica(i)));

  // Pokruszony beton wypada z soczewki, która może sięgnąć najwyżej do NAJGLEBIEJ wysokości. Niżej trzymają go strzemiona.
  const najwieksza: Pekniecie = { ...p, zmiazdzenie: { dlugosc: DLUGOSC_SOCZEWKI * h, glebokosc: NAJGLEBIEJ * h } };
  const luka = Float64Array.from(eta, (e) => Math.max(dEl + dKr, (p.naPodporze ? 1 : 2) * polowaZmiazdzenia(najwieksza, h, y0 + ty * e)));
  const zlacze: Zlacze = {
    lewa: a < 0 ? k.ciala.length : a, prawa: b < 0 ? k.ciala.length + 1 : b, naScianie: a < 0 || b < 0, rozdzielone: false, x: p.x, glowne, x0, y0, dl, tx, ty, nx: ty, ny: -tx,
    n, eta, pole, g0: new Float64Array(n), wcisniecie: new Float64Array(n), poslizg: new Float64Array(n), tKruszenia: new Float64Array(n).fill(NaN),
    fc, dEl, dKr, luka: ukosne ? new Float64Array(n).fill(dEl + dKr) : luka, tarcie: 0.7, klin: ukosne ? (model.projekt.materialy.kruszywo * MM) / 6 : 0, klinPo: (model.projekt.materialy.kruszywo * MM) / 3,
    spojne: null, tlumienie: 0, prety: [], strzemiona: [], skret: null, M0: 0, Mmax: 0, M: 0, t: null, start: { x: 0, y: 0, wzdluz: 0, kat: 0 },
  };

  // Siły, które złącze przenosi w chwili nośności: z wykresów próby, poprawione o ładunki leżące między pionem a rysą.
  const xs = zaokraglijX(ukosne ? p.xSrodka : p.x);
  const nadPodpora = model.projekt.belka.podpory.some((q) => oparta(q) && Math.abs(q.x - xs) < 1e-6);
  let V = nadPodpora ? 0 : wartosc(model.x, pola.sily.V, xs, 'lewa') * 1000;
  let M = wartosc(model.x, pola.sily.M, xs, 'lewa') * 1000;
  if (!nadPodpora && a >= 0 && b >= 0) {
    const gora = srodekPekniecia(p, h, szerokosc(model, h), h, 0);
    for (const o of k.obciazenia) {
      const naLewej = Math.abs(o.x - gora) <= 0.08 * h ? 0.5 : o.x < gora ? 1 : 0;
      const w = o.P * (naLewej - (o.x < xs - 1e-9 ? 1 : 0));
      V -= w;
      M += w * (o.x - xs);
    }
  }
  zlacze.M0 = M;

  const krucha = glowne && !proba.zdarzenia.some((z) => (z.rodzaj === 'uplastycznienie' || z.rodzaj === 'uplastycznienieGora') && z.mnoznik < proba.mnoznikGraniczny * (1 - 1e-6))
    && (k.mechanizm === 'zerwaniePretow' || k.mechanizm === 'pekniecieBezPretow');

  const doMiejsca = odspojoneDo(model, proba);
  zlacze.prety = wiazki(sekcjaW(model, p.x).prety).map(({ pret: q, nry }): Wiez => {
    const g = model.projekt.zbrojenie.prety[q.indeksGrupy]!;
    const ile = nry.length;
    const x = ukosne ? srodekPekniecia(p, h, szerokoscSrodnikow(model), q.y * MM, 0) : p.x;
    const { sy, su } = poslizg(q.srednica, stal.fyk, beton.fcm, stal.epsUk);
    const pas = p.strona === 'dol' ? q.y < geometria.h / 2 : q.y > geometria.h / 2;
    // Oderwane pręty mają długi odcinek bez betonu, więc rozciągają się na nim swobodnie.
    const oderwany = ukosne && pas && doMiejsca !== null ? Math.abs(doMiejsca - p.odX) : 0;
    const Fy = ile * q.As * stal.fyk;
    const obok = sekcjaW(model, p.x).prety.filter((r) => r.y === q.y).reduce((s, r) => s + r.srednica, 0);
    // Przy przegubie pręt jest zagięty w głąb belki, a łyżwa i teleskop trzymają go tak samo jak ściana.
    const kawalek = kawalkiW(model.kawalki[q.indeksGrupy]!, p.x)[0] ?? { od: g.odX, do: g.doX, lewy: 'wBelce', prawy: 'wBelce' };
    const zaKoncem = (z: Zakonczenie) => (z === 'polaczenie' ? Infinity : z === 'przegub' ? Math.max(0, najdluzszeRamie(model, q.srednica)) * MM : 0);
    const naLewo = (a < 0 ? Infinity : x - kawalek.od + zaKoncem(kawalek.lewy)) - (doMiejsca !== null && doMiejsca < p.odX ? oderwany : 0);
    const naPrawo = (b < 0 ? Infinity : kawalek.do - x + zaKoncem(kawalek.prawy)) - (doMiejsca !== null && doMiejsca > p.odX ? oderwany : 0);
    const kotwienie = Math.min(naLewo, naPrawo);
    const potrzebne = ((q.srednica * MM) * stal.fyk) / (4 * (stal.zebrowana ? 2.5 : 1) * Math.sqrt(beton.fcm));
    const kotwi = Math.max(0.02, Math.min(1, Math.max(0, kotwienie) / potrzebne));
    const wy = 2 * sy + (oderwany * stal.fyk) / stal.Es;
    const fi = q.srednica * MM;
    return {
      grupa: q.indeksGrupy, nry, x, y: q.y * MM, poziomy: true, Fy, Fu: Fy * stal.k, sztywnosc: Fy / wy, wy,
      // Pręty nie są identyczne, więc zrywają się po kolei.
      wu: wy + (2 * (su - sy) + oderwany * stal.epsUk) * (0.94 + 0.12 * k.los()),
      w0: 0, trwale: 0, wolny: 6 * fi + oderwany, oderwany: doMiejsca !== null && doMiejsca < p.odX ? -oderwany : oderwany,
      dolny: q.y < geometria.h / 2, wydluzenie: stal.epsUk, wydziera: (wydziera(model, p.x) * ile * q.srednica) / obok, wydarte: [0, 0], Mp: (ile * stal.fyk * 1e6 * fi ** 3) / 6,
      sztywnoscKolka: (ile * 12 * stal.Es * 1e6 * Math.PI * fi ** 4) / 64 / (6 * fi + oderwany) ** 3, trwalyKolek: 0,
      kotwi, zakotwienie: [Math.max(naLewo, 0.001), Math.max(naPrawo, 0.001)], potrzebne, tZerwania: null, tWysuniecia: null, sila: 0,
    };
  });

  const F0: [number, number, number] = [0, V, -M];
  const K: [number, number] = [(0.15 * fc * dl * szerokosc(model, h / 2)) / dEl, 0];
  K[1] = (K[0] * dl * dl) / 6;
  const spojne = (granica: [number, number, number], zanik: Spojne['zanik']): Spojne => {
    const p0: [number, number, number] = [F0[0] / K[0], F0[1] / K[0], F0[2] / K[1]];
    return { granica, K, p: [...p0], p0, w: 0, zanik };
  };

  if (ukosne) {
    const z = proba.zniszczenie;
    zlacze.strzemiona = strzemionaWRysie(model, p, k.los);
    // Strzemiona płynęły już przed końcem. Resztę siły poprzecznej niósł beton: strefa ściskana i zazębienie kruszywa.
    const Vs = zlacze.strzemiona.reduce((s, w) => s + w.Fy, 0);
    const czescStrzemion = Vs > 0 ? Math.min(1, (0.85 * Math.abs(V)) / Vs) * (z.rodzaj === 'rysaUkosna' && z.zmiazdzonePasma ? 0.5 : 1) : 0;
    for (const w of zlacze.strzemiona) ustawSile(w, czescStrzemion * w.Fy);
    // Rozciągane pręty mają w rysie siłę z wykresu momentów. Ta sama siła, ściskająca, jest w betonie nad rysą.
    const d = Math.abs(sciskana - p.yPretow);
    const rozciagane = zlacze.prety.filter((w) => (p.strona === 'dol' ? w.y < h / 2 : w.y > h / 2));
    const Fy = rozciagane.reduce((s, w) => s + w.Fy * w.kotwi, 0);
    const N = Math.min(Math.abs(M) / (0.9 * d), 0.98 * Fy);
    for (const w of rozciagane) ustawSile(w, Fy > 0 ? (N * w.Fy * w.kotwi) / Fy : 0);
    odejmij(F0, zlacze, [...zlacze.strzemiona, ...rozciagane]);
    const dg = model.projekt.materialy.kruszywo * MM;
    const potrzebne = Math.abs(V) / (szerokosc(model, h / 2) * dl);
    const w0 = Math.min(Math.max(((0.18e6 * Math.sqrt(beton.fcm)) / potrzebne - 0.31) * ((dg + 0.016) / 24), 0), 0.004);
    zlacze.spojne = spojne(F0.map(Math.abs) as [number, number, number], { rodzaj: 'zazebienie', w0, dg, nagle: zlacze.strzemiona.length === 0 });
  } else if (krucha || zlacze.prety.length === 0) {
    const nosnosc = glowne ? 1 : Math.max(1, krzywaMK(model, sekcjaW(model, p.x), p.strona, proba.materialy).Mcr * 1000 / Math.max(Math.abs(M), 1));
    zlacze.spojne = spojne([Math.abs(F0[0]), Math.max(Math.abs(V), 0.02 * fc * pole.reduce((s, A) => s + A, 0)), Math.abs(M) * nosnosc], { rodzaj: 'rozciaganie', wKoniec: 2.5e-4 });
    if (glowne) zlacze.spojne.granica[1] = Math.abs(V);
    p.yOsi = sciskana;
  } else {
    p.yOsi = zginanyPrzekroj(model, zlacze, p, M, V, glowne && !skret, proba, k);
  }

  zlacze.skret = skret ? skrecanieZlacza(model, pola, p, glowne, k) : skretBezGranic(model, pola, xs, p.x);
  // Lekka część drga szybciej, niż nadąża krok czasu, więc jej docisk jest bardziej miękki: to nadal ułamek milimetra.
  const omega = czestosc(zlacze, k.ciala);
  if (omega > NAJSZYBSZE) {
    const s = (omega / NAJSZYBSZE) ** 2;
    zlacze.dEl *= s;
    zlacze.luka = zlacze.luka.map((v) => Math.max(v, zlacze.dEl + zlacze.dKr));
    if (zlacze.spojne) {
      const { p, p0, K } = zlacze.spojne;
      zlacze.spojne.K = [K[0] / s, K[1] / s];
      p0.forEach((v, i) => { p0[i] = v * s; p[i] = v * s; });
    }
  }
  zlacze.tlumienie = 0.12 / Math.min(omega, NAJSZYBSZE);
  return zlacze;
}

/** Przekrój, którego skręcanie nie niszczy, i przegub przenoszą je dalej bez ograniczeń. null = belka się nie skręca. */
export function skretBezGranic(model: Model, pola: PolaStanu, xs: number, x = xs): Skrecanie | null {
  if (!pola.sily.T.some((T) => T !== 0)) return null;
  const T = wartosc(model.x, pola.sily.T, xs, 'lewa') * 1000;
  const K = Math.max(...pola.sily.T.map(Math.abs)) * 1000 / 0.004;
  return { T0: -T, K, p: -T / K, kat: 0, ramiona: [{ naRadian: 0, udzial: Infinity, wu: 1, x, t: null }], beton: 0, prety: [], T: -T };
}

/** Siła, która wydziera całą warstwę prętów przez otulinę, N: jedno strzemię naraz i rozciągany beton obok prętów na długości dwóch średnic. */
function wydziera(model: Model, x: number): number {
  const { strzemiona: s, prety } = sekcjaW(model, x);
  const dolne = prety.filter((q) => q.y < model.geometria.h / 2);
  const srednice = dolne.map((q) => q.srednica);
  const b = szerokosc(model, Math.min(...dolne.map((q) => q.y), model.geometria.h) * MM) / MM;
  const netto = Math.max(b - srednice.reduce((s, fi) => s + fi, 0), 0.2 * b);
  return (s ? s.Asw * model.stalStrzemion.k * model.stalStrzemion.fyk : 0) + model.beton.fctm * netto * 2 * Math.max(...srednice, 10);
}

const NAJWIECEJ_WIAZEK = 3;

/** Pręty jednej warstwy zrywają się w najwyżej trzech wiązkach. Więcej nie widać, a każda kosztuje obliczenia w każdym kroku. */
function wiazki(prety: readonly PretWPrzekroju[]): { pret: PretWPrzekroju; nry: number[] }[] {
  const warstwy = new Map<string, PretWPrzekroju[]>();
  for (const q of prety) {
    const klucz = `${q.indeksGrupy}/${q.y}`;
    warstwy.set(klucz, [...(warstwy.get(klucz) ?? []), q]);
  }
  return [...warstwy.values()].flatMap((w) => {
    const ile = Math.min(NAJWIECEJ_WIAZEK, w.length);
    return Array.from({ length: ile }, (_, k) => ({ pret: w[k]!, nry: w.filter((_, i) => i % ile === k).map((q) => q.nr) }));
  });
}

/** Pręt, który w chwili zniszczenia ma już podaną siłę. */
function ustawSile(w: Wiez, F: number): void {
  if (F <= w.Fy) {
    w.w0 = F / w.sztywnosc;
    w.trwale = 0;
    // Strzemię u kresu sprężystości zaczyna płynąć od pierwszego dalszego rozwarcia.
  } else {
    w.w0 = w.wy + ((w.wu - w.wy) * (F - w.Fy)) / Math.max(w.Fu - w.Fy, 1);
    w.trwale = w.w0 - F / w.sztywnosc;
  }
  w.sila = F;
}

/** Od sił złącza odejmuje to, co niosą pręty. Zostaje opór betonu. */
export function odejmij(F0: [number, number, number], z: Zlacze, wiezi: Wiez[]): void {
  const [mx, my] = [z.x0 + (z.tx * z.dl) / 2, z.y0 + (z.ty * z.dl) / 2];
  for (const w of wiezi) {
    const zwrot = w.poziomy ? 1 : z.ny < 0 ? -1 : 1;
    const [fx, fy] = w.poziomy ? [-w.sila, 0] : [0, -w.sila * zwrot];
    F0[0] -= fx;
    F0[1] -= fy;
    F0[2] -= (w.x - mx) * fy - (w.y - my) * fx;
  }
}

function strzemionaWRysie(model: Model, p: Pekniecie, los: () => number): Wiez[] {
  const h = model.geometria.h * MM;
  const { stalStrzemion: stal, beton } = model;
  const [od, do_] = [Math.min(p.odX, p.doX), Math.max(p.odX, p.doX)];
  const wynik: Wiez[] = [];
  let i = 0;
  while (i < model.sekcje.length) {
    const s = model.sekcje[i]!.strzemiona;
    const odX = model.sekcje[i]!.odX;
    while (s && model.sekcje[i + 1]?.strzemiona?.indeksStrefy === s.indeksStrefy) i++;
    const doX = model.sekcje[i]!.doX;
    i++;
    if (!s) continue;
    // Rozstawienie takie samo jak na rysunku: równo przez całą strefę.
    const r = s.rozstaw * MM;
    const ile = Math.max(1, Math.floor((doX - odX) / r + 1e-6));
    const start = odX + (doX - odX - (ile - 1) * r) / 2;
    for (let k = 0; k < ile; k++) {
      const x = start + k * r;
      if (x <= od + 0.02 * h || x >= do_ - 0.02 * h) continue;
      const y = wysokoscRysy(p, h, x);
      const { sy, su } = poslizg(s.srednica, stal.fyk, beton.fcm, stal.epsUk);
      const fi = s.srednica * MM;
      const Fy = s.Asw * stal.fyk;
      wynik.push({
        grupa: -1, nry: [], x, y, poziomy: false, Fy, Fu: Fy * stal.k, sztywnosc: Fy / (2 * sy), wy: 2 * sy, wu: 2 * su * (0.94 + 0.12 * los()), w0: 0, trwale: 0,
        wolny: 6 * fi, oderwany: 0, dolny: false, wydluzenie: 0, wydziera: Infinity, wydarte: [0, 0], Mp: (s.ramiona * stal.fyk * 1e6 * fi ** 3) / 6, sztywnoscKolka: (s.ramiona * 12 * stal.Es * 1e6 * Math.PI * fi ** 4) / 64 / (6 * fi) ** 3,
        trwalyKolek: 0, kotwi: 1, zakotwienie: [Infinity, Infinity], potrzebne: 1, tZerwania: null, tWysuniecia: null, sila: 0,
      });
    }
  }
  return wynik;
}

/** Na jakiej wysokości rysa ukośna przecina pion w `x`. */
function wysokoscRysy(p: Pekniecie, h: number, x: number): number {
  let [a, b] = [p.yPretow, p.strona === 'dol' ? h : 0];
  const rosnie = p.doX > p.odX;
  for (let i = 0; i < 40; i++) {
    const y = (a + b) / 2;
    if (srodekPekniecia(p, h, 1, y, 0) < x === rosnie) a = y;
    else b = y;
  }
  return (a + b) / 2;
}

/**
 * Stan przekroju zginanego w chwili zniszczenia: włókna betonu i pręty mają siły, które dają moment z próby. Złącze główne stoi na szczycie
 * swojej krzywej moment-obrót, więc każdy dalszy obrót je osłabia. Rezerwowe mają jeszcze zapas do własnej nośności.
 * Zwraca wysokość osi obojętnej.
 */
function zginanyPrzekroj(model: Model, z: Zlacze, p: Pekniecie, M: number, V: number, glowne: boolean, proba: Proba, k: Kontekst): number {
  const h = model.geometria.h * MM;
  const odSciskanej = (y: number) => (p.strona === 'dol' ? h - y : y);
  const u = Float64Array.from(z.eta, (e) => odSciskanej(z.y0 + e));
  const v = z.prety.map((w) => odSciskanej(w.y));
  // Historia przekroju: beton pamięta największe wciśnięcie, a pręty trwałe wydłużenie.
  const naj = new Float64Array(z.n);
  const trwale = new Float64Array(z.prety.length);
  const przy = (fi: number, os: number, zapisz: boolean) => {
    let [N, m] = [0, 0];
    for (let i = 0; i < z.n; i++) {
      const d = fi * (os - u[i]!);
      if (d <= 0) continue;
      const C = docisk(z.fc, z.dEl, z.dKr, z.luka[i]!, d, Math.max(d, naj[i]!)) * z.pole[i]!;
      if (zapisz && d > naj[i]!) naj[i] = d;
      N -= C;
      m -= C * u[i]!;
    }
    z.prety.forEach((w, i) => {
      const r = fi * (v[i]! - os);
      w.trwale = trwale[i]!;
      const sila = r > w.wu ? 0 : silaWiezi(w, r);
      const F = w.kotwi < 1 ? Math.min(sila, w.kotwi * w.Fy * Math.max(0, 1 - r / Math.max(Math.min(...w.zakotwienie), 1e-3))) : sila;
      if (zapisz) trwale[i] = w.trwale;
      N += F;
      m += F * v[i]!;
    });
    return { N, m };
  };
  /** Oś obojętna, przy której suma sił jest zerem, szukana od krawędzi ściskanej w głąb. */
  const osPrzy = (fi: number) => {
    let a = 0;
    let b = h;
    for (let i = 1; i <= KROKI_OSI; i++) {
      b = h * (i / KROKI_OSI) ** 1.5;
      if (przy(fi, b, false).N <= 0) break;
      a = b;
    }
    for (let i = 0; i < 24; i++) {
      const s = (a + b) / 2;
      if (przy(fi, s, false).N > 0) a = s;
      else b = s;
    }
    return (a + b) / 2;
  };
  const zerwanie = k.mechanizm === 'zerwaniePretow' && glowne;
  /** Stan w chwili zniszczenia według próby: beton zaczyna się kruszyć albo pręty zaraz się zerwą. */
  let start: { fi: number; os: number } | null = null;
  let szczyt = 0;
  const sciezka: { fi: number }[] = [];
  for (let f = 2e-4; f < 0.2; f *= 1.1) {
    const os = osPrzy(f);
    const { m } = przy(f, os, true);
    sciezka.push({ fi: f });
    if (start === null && (zerwanie ? z.prety.some((w, i) => f * 1.1 * (v[i]! - os) > w.wu) : f * os >= z.dEl)) start = { fi: f, os };
    if (m > szczyt) szczyt = m;
    if (start !== null && m < 0.6 * szczyt) break;
  }
  const Mu = Math.abs(krzywaMK(model, sekcjaW(model, p.x), p.strona, proba.materialy).Mu) * 1000;
  const cel = Math.abs(M);
  const [najmniej, najwiecej] = k.sasiednie.has(p) ? ROZRZUT : ROZRZUT_DALEJ;
  const nosnosc = glowne ? cel : Math.max(Mu, cel) * (1 + najmniej + (najwiecej - najmniej) * k.los());
  // Największy moment na całej drodze ma być nośnością z próby. Wzory na poślizg i docisk dają kilka procent różnicy, a rządzi próba.
  const skala = nosnosc / szczyt;
  z.fc *= skala;
  for (const w of z.prety) {
    w.Fy *= skala;
    w.Fu *= skala;
    w.sztywnosc *= skala;
  }
  // Od nowa, bez historii: stan w chwili zniszczenia ma dokładnie zerową siłę podłużną.
  const odNowa = (f: number) => {
    naj.fill(0);
    trwale.fill(0);
    const o = osPrzy(f);
    return { fi: f, os: o, m: przy(f, o, false).m };
  };
  let stan = odNowa((start ?? sciezka.at(-1)!).fi);
  if (!glowne && stan.m > cel) {
    // Przekrój rezerwowy jest na swojej krzywej tam, gdzie wskazuje jego moment.
    let [a, b] = [0, stan.fi];
    for (let i = 0; i < 24; i++) {
      stan = odNowa((a + b) / 2);
      if (stan.m < cel) a = stan.fi;
      else b = stan.fi;
    }
  }
  const { fi, os } = stan;
  let C = 0;
  for (let i = 0; i < z.n; i++) {
    z.g0[i] = fi * (u[i]! - os);
    if (z.g0[i]! >= 0) continue;
    z.wcisniecie[i] = -z.g0[i]!;
    C += docisk(z.fc, z.dEl, z.dKr, z.luka[i]!, -z.g0[i]!, -z.g0[i]!) * z.pole[i]!;
  }
  z.prety.forEach((w, i) => {
    w.w0 = fi * (v[i]! - os);
    w.trwale = 0;
    w.sila = silaWiezi(w, w.w0);
  });
  // Siłę poprzeczną niesie tarcie w strefie ściskanej, rozłożone tak jak docisk.
  z.tarcie = C > 0 ? Math.max(0.7, (1.3 * Math.abs(V)) / C) : 0.7;
  const Kt = 0.4 * (z.fc / z.dEl);
  for (let i = 0; i < z.n; i++) {
    const d = -z.g0[i]!;
    if (d > 0 && C > 0) z.poslizg[i] = (V * docisk(z.fc, z.dEl, z.dKr, z.luka[i]!, d, d)) / C / Kt;
  }
  z.Mmax = nosnosc;
  return p.strona === 'dol' ? h - os : os;
}

function skrecanieZlacza(model: Model, pola: PolaStanu, p: Pekniecie, glowne: boolean, k: Kontekst): Skrecanie {
  const { geometria, stal, stalStrzemion, beton } = model;
  const h = geometria.h * MM;
  const b = szerokoscSrodnikow(model);
  const T = wartosc(model.x, pola.sily.T, zaokraglijX(p.x), 'lewa') * 1000;
  // Środek spirali może wypaść w miejscu, gdzie moment przechodzi przez zero, ale rysa i tak ma jakąś wytrzymałość.
  const najwiekszy = pola.sily.T.reduce((m, v) => Math.max(m, Math.abs(v)), 0) * 1000;
  const nosnosc = Math.max(Math.abs(T), 0.05 * najwiekszy, 1) * (glowne ? 1 : 1 + ROZRZUT[0] + (ROZRZUT[1] - ROZRZUT[0]) * k.los());
  const s = strzemionaW(model, p.x);
  const doOsi = (model.projekt.zbrojenie.otulina + (s ? s.srednica / 2 : 0)) * MM;
  const ramiona: Skrecanie['ramiona'] = [];
  if (s) {
    const { sy, su } = poslizg(s.srednica, stalStrzemion.fyk, beton.fcm, stalStrzemion.epsUk);
    const ile = Math.max(1, Math.round((2 * Math.abs(p.doX - p.odX)) / (s.rozstaw * MM)));
    for (let i = 0; i < ile; i++) {
      // Rysa otwiera się najbardziej w środku spirali, więc tam strzemiona zrywają się pierwsze.
      const odSrodka = ile === 1 ? 0 : Math.abs((2 * i) / (ile - 1) - 1);
      const r = i % 2 === 0 ? b / 2 - doOsi : h / 2 - doOsi;
      ramiona.push({ naRadian: Math.max(r, 0.02) * (1.15 - 0.5 * odSrodka) * (0.95 + 0.1 * k.los()), udzial: (0.85 * nosnosc) / ile, wu: 2 * su - sy, x: Math.min(p.odX, p.doX) + ((i + 0.5) * Math.abs(p.doX - p.odX)) / ile, t: null });
    }
  }
  const wolny = 0.5 * Math.abs(p.doX - p.odX);
  return {
    T0: -T, K: nosnosc / 0.004, p: (-T * 0.004) / nosnosc, kat: 0, ramiona, beton: ramiona.length > 0 ? 0.15 * nosnosc : nosnosc,
    prety: sekcjaW(model, p.x).prety.map((q) => {
      const fi = q.srednica * MM;
      return {
        r: Math.hypot(q.y * MM - h / 2, q.z * MM), Fy: q.As * stal.fyk, Es_A: q.As * stal.Es, Mp: (stal.fyk * 1e6 * fi ** 3) / 6, wolny,
      };
    }),
    T: -T,
  };
}

/** Najszybsze drgania złącza, rad/s. Od nich zależy krok czasu i tłumienie. */
export function czestosc(z: Zlacze, ciala: readonly Cialo[]): number {
  let K = 0;
  // Gdy przełomy się rozeszły, beton już się w nich nie styka, a zerwany albo wysunięty pręt nic nie trzyma.
  if (!z.rozdzielone) for (let i = 0; i < z.n; i++) K += (0.35 * z.pole[i]! * z.fc) / z.dEl;
  for (const w of [...z.prety, ...z.strzemiona]) if (w.tZerwania === null && w.tWysuniecia === null) K += w.sztywnosc;
  if (z.spojne && z.spojne.w < Infinity) K += z.spojne.K[0];
  const odwrotnosc = (i: number) => {
    const c = ciala[i];
    if (!c || c.nieruchome) return 0;
    return 1 / (c.masa + c.masaObciazenia) + ((z.x - c.cx) ** 2 + (z.dl / 2) ** 2) / c.J;
  };
  return Math.sqrt(K * Math.max(odwrotnosc(z.lewa) + odwrotnosc(z.prawa), 1e-9));
}
