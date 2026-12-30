/**
 * Złącze: wszystko, co trzyma dwie części belki w miejscu pęknięcia. Beton przenosi docisk i tarcie, pręty ciągną i pracują jak kołki,
 * strzemiona zszywają rysę ukośną. Każdy z tych oporów słabnie zgodnie z własnym prawem, więc moment przegubu maleje sam,
 * bez osobnej krzywej M-κ. To ten sam sposób co sztywne elementy połączone sprężynami: metoda elementu stosowanego
 * (K. Meguro, H. Tagel-Din, J. Natural Disaster Science 24, 2002, https://www.jsnds.org/jnds/24_1_3.pdf). SI: N, m, s.
 */

/** Pręt albo ramię strzemienia w pęknięciu. Siła zależy od rozwarcia, czyli od poślizgu pręta po obu stronach rysy. */
export interface Wiez {
  /** Pręty tej wiązki: indeks grupy i numery. Strzemię ma grupę -1. */
  grupa: number;
  nry: number[];
  /** Miejsce w belce przed ruchem. */
  x: number;
  y: number;
  /** Kierunek pręta: 1 = wzdłuż belki, 0 = pionowo (strzemię). */
  poziomy: boolean;
  sztywnosc: number;
  Fy: number;
  Fu: number;
  /** Rozwarcie przy płynięciu i przy zerwaniu. */
  wy: number;
  wu: number;
  /** Rozwarcie, które istniało już w chwili zniszczenia. */
  w0: number;
  /** Trwałe wydłużenie. */
  trwale: number;
  /** Długość, na której pręt nie jest otoczony betonem. Od niej zależy, jak się wygina. */
  wolny: number;
  /** Ile z tego to odcinek oderwany od betonu: ujemny po lewej stronie rysy, dodatni po prawej. */
  oderwany: number;
  dolny: boolean;
  /** Wydłużenie stali przy zerwaniu. */
  wydluzenie: number;
  /** Moment, przy którym pręt sam staje się przegubem. */
  Mp: number;
  sztywnoscKolka: number;
  trwalyKolek: number;
  /** Długość, na której pręt jeszcze siedzi w betonie po lewej i prawej stronie, oraz ile jej potrzebuje do pełnej siły. */
  zakotwienie: [number, number];
  potrzebne: number;
  /** Część siły, jaką utrzyma krótsze z zakotwień. */
  kotwi: number;
  /** Siła w poprzek pręta, która wydziera go z betonu razem z otuliną i strzemieniem. */
  wydziera: number;
  /** Ile pręta zostało wydarte po lewej i prawej stronie. */
  wydarte: [number, number];
  tZerwania: number | null;
  tWysuniecia: number | null;
  sila: number;
}

export interface Zlacze {
  /** Numery części. Numer równy liczbie części to lewa ściana, o jeden większy to prawa. */
  lewa: number;
  prawa: number;
  naScianie: boolean;
  /** Części minęły się tak, że przełomy już do siebie nie pasują. */
  rozdzielone: boolean;
  x: number;
  /** Złącze, od którego zaczyna się zniszczenie. Pozostałe czekają z własną nośnością. */
  glowne: boolean;
  /** Cięciwa rysy: początek, długość, kierunek styczny i normalny (od lewej części do prawej). */
  x0: number;
  y0: number;
  dl: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
  // Beton: włókna wzdłuż cięciwy.
  n: number;
  /** Położenie włókna wzdłuż cięciwy i jego pole. */
  eta: Float64Array;
  pole: Float64Array;
  /** Rozwarcie w chwili zniszczenia, dodatnie = otwarte. */
  g0: Float64Array;
  /** Największe wciśnięcie, trwały poślizg i chwila pokruszenia. */
  wcisniecie: Float64Array;
  poslizg: Float64Array;
  tKruszenia: Float64Array;
  fc: number;
  /** Wciśnięcie, przy którym beton osiąga wytrzymałość, i dalsze, po którym jest pokruszony. */
  dEl: number;
  dKr: number;
  /** O ile części mogą się w tym miejscu zbliżyć, zanim pokruszony beton nie ma już dokąd wypaść i znowu niesie. */
  luka: Float64Array;
  tarcie: number;
  /** Nierówność rysy: o tyle części muszą się rozsunąć, żeby się przesunąć. */
  klin: number;
  klinPo: number;
  /**
   * Opór betonu, którego włókna nie opisują: nieprzecięta strefa i zazębienie kruszywa. Siły w środku cięciwy (Fx, Fy, Mz na prawą część)
   * na początku i trwałe przesunięcia. Zanika z rozwarciem.
   */
  spojne: Spojne | null;
  /** Tłumienie względem sztywności, s. */
  tlumienie: number;
  prety: Wiez[];
  strzemiona: Wiez[];
  skret: Skrecanie | null;
  /** Nośność i moment na początku, Nm. Do śledzenia, kiedy przegub rezerwowy puścił. */
  M0: number;
  Mmax: number;
  /** Moment w ostatnim kroku. */
  M: number;
  /** Położenie jednej części względem drugiej w chwili zniszczenia. Opór zależy od tego, o ile się od niego oddaliły. */
  start: { x: number; y: number; wzdluz: number; kat: number };
  t: number | null;
}

export interface Spojne {
  /** Największe siły, jakie przeniesie, dopóki rysa jest zamknięta. */
  granica: [number, number, number];
  /** Sztywność na przesunięcie i na obrót. */
  K: [number, number];
  p: [number, number, number];
  /** Położenie sprężyn na początku, żeby liczyć trwałe rozwarcie `w`. Nieskończone = beton już nic nie trzyma. */
  p0: [number, number, number];
  w: number;
  zanik: Zanik;
}

/** Jak opór betonu zależy od rozwarcia `w`. */
export type Zanik =
  /** Pęknięcie od rozciągania: prosta do zera, energia pękania betonu. */
  | { rodzaj: 'rozciaganie'; wKoniec: number }
  /** Zazębienie kruszywa w rysie: 1 / (0,31 + 24w/(dg + 16)), F. J. Vecchio, M. P. Collins 1986. */
  | { rodzaj: 'zazebienie'; w0: number; dg: number; nagle: boolean };

export interface Skrecanie {
  /** Moment na początku, Nm, ze znakiem, na prawą część. */
  T0: number;
  K: number;
  p: number;
  kat: number;
  /** Rozwarcie każdego przeciętego strzemienia na radian skręcenia i jego udział w momencie. */
  ramiona: { naRadian: number; udzial: number; wu: number; x: number; t: number | null }[];
  beton: number;
  /** Pręty podłużne, które nawijają się na oś belki. */
  prety: { r: number; Fy: number; Es_A: number; Mp: number; wolny: number }[];
  T: number;
}

export const G = 9.81;

/** Pęknięcie otuliny wzdłuż pręta biegnie wolniej niż rysa, bo musi po drodze zerwać strzemiona. */
const PREDKOSC_WYDZIERANIA = 30;

/** Rysa w betonie biegnie kilkaset metrów na sekundę, więc belkę wysokości 0,5 m przecina w ok. 2 ms. */
const PREDKOSC_RYSY = 400;
/** Reszta siły poprzecznej to strefa ściskana i praca kołkowa, które znikają razem z przecięciem belki. */
const UDZIAL_ZAZEBIENIA = 0.5;

/** Pokruszony beton jeszcze trochę przenosi, dopóki nie wypadnie. */
const RESZTKA = 0.12;

/** Naprężenie docisku przy pierwszym wciśnięciu na głębokość `v`. */
function obwiednia(fc: number, dEl: number, dKr: number, v: number): number {
  if (v <= dEl) return (fc * v) / dEl;
  if (v <= dEl + dKr) return fc * (1 - ((1 - RESZTKA) * (v - dEl)) / dKr);
  const koniec = 12 * (dEl + dKr);
  return v < koniec ? (fc * RESZTKA * (koniec - v)) / (11 * (dEl + dKr)) : 0;
}

/** Naprężenie docisku przy wciśnięciu `d`, gdy największe dotąd to `naj`. */
export function docisk(fc: number, dEl: number, dKr: number, luka: number, d: number, naj: number): number {
  const wciesnione = naj > d ? naj : d;
  let s = obwiednia(fc, dEl, dKr, wciesnione);
  if (wciesnione > luka) s = Math.min(fc, s + (0.25 * fc * (wciesnione - luka)) / dEl);
  if (d >= naj) return s;
  s -= (fc * (naj - d)) / dEl;
  return s > 0 ? s : 0;
}

export function silaWiezi(w: Wiez, rozwarcie: number): number {
  const granica = rozwarcie <= w.wy ? w.Fy : w.Fy + (w.Fu - w.Fy) * Math.min(1, (rozwarcie - w.wy) / (w.wu - w.wy));
  // Pręt ściskany bez otuliny wybacza się, więc szybko traci siłę.
  const sciskany = -w.Fy * Math.max(0.15, 1 + (rozwarcie + w.wy) / (4 * w.wy));
  let N = w.sztywnosc * (rozwarcie - w.trwale);
  if (N > granica) {
    w.trwale = rozwarcie - granica / w.sztywnosc;
    N = granica;
  } else if (N < sciskany) {
    w.trwale = rozwarcie - sciskany / w.sztywnosc;
    N = sciskany;
  }
  return N;
}

export const zanik = (z: Zanik, w: number): number =>
  z.rodzaj === 'rozciaganie' ? Math.max(0, 1 - w / z.wKoniec)
    : w > z.dg / 2 ? 0 : ((0.31 + (24 * z.w0) / (z.dg + 0.016)) / (0.31 + (24 * (z.w0 + w)) / (z.dg + 0.016))) * (1 - w / (z.dg / 2));

/** Ruch części w chwili, dla której liczymy siły. Dwa ostatnie elementy to ściany, lewa i prawa. */
export interface Stan {
  /** Środek masy przed ruchem. */
  cx: Float64Array;
  cy: Float64Array;
  x: Float64Array;
  y: Float64Array;
  th: Float64Array;
  /** Kosinus i sinus obrotu. */
  c: Float64Array;
  s: Float64Array;
  vx: Float64Array;
  vy: Float64Array;
  om: Float64Array;
  fx: Float64Array;
  fy: Float64Array;
  mz: Float64Array;
}

/** Wynik skrócony ostatniego wywołania `silyZlacza`: tylko do odczytu tuż po nim. */
export const ostatnie = { sprezysta: 0, rozwarcie: 0, kat: 0, przesuniecie: 0 };

/**
 * Dolicza siły złącza do obu części. Zwraca moment, jaki przenosi, Nm (dodatni rozciąga dół).
 * Wołane kilkanaście tysięcy razy, więc bez tworzenia obiektów.
 */
export function silyZlacza(z: Zlacze, s: Stan, t: number, krok: number): void {
  const a = z.lewa;
  const b = z.prawa;
  const ax = s.x[a]!;
  const ay = s.y[a]!;
  const ath = s.th[a]!;
  const avx = s.vx[a]!;
  const avy = s.vy[a]!;
  const aom = s.om[a]!;
  const acx = s.cx[a]!;
  const acy = s.cy[a]!;
  const bx = s.x[b]!;
  const by = s.y[b]!;
  const bth = s.th[b]!;
  const bvx = s.vx[b]!;
  const bvy = s.vy[b]!;
  const bom = s.om[b]!;
  const bcx = s.cx[b]!;
  const bcy = s.cy[b]!;
  const ca = s.c[a]!;
  const sa = s.s[a]!;
  const cb = s.c[b]!;
  const sb = s.s[b]!;
  // Połowa sumy kątów bez liczenia sinusów: suma wektorów kierunkowych obu części.
  const dlm = Math.sqrt((ca + cb) * (ca + cb) + (sa + sb) * (sa + sb));
  const cm = (ca + cb) / dlm;
  const sm = (sa + sb) / dlm;
  const nx = z.nx * cm - z.ny * sm;
  const ny = z.nx * sm + z.ny * cm;
  const tx = z.tx * cm - z.ty * sm;
  const ty = z.tx * sm + z.ty * cm;

  let fbx = 0;
  let fby = 0;
  let mb = 0;
  let ma = 0;
  let sprezysta = 0;

  // Środek cięciwy: od niego liczymy przesunięcie wzdłuż rysy.
  const mx = z.x0 + (z.tx * z.dl) / 2;
  const my = z.y0 + (z.ty * z.dl) / 2;
  const amx = ax + ca * (mx - acx) - sa * (my - acy);
  const amy = ay + sa * (mx - acx) + ca * (my - acy);
  const bmx = bx + cb * (mx - bcx) - sb * (my - bcy);
  const bmy = by + sb * (mx - bcx) + cb * (my - bcy);
  const dmx = bmx - amx;
  const dmy = bmy - amy;
  const przesuniecie = dmx * tx + dmy * ty;
  const ux = dmx - z.start.x;
  const uy = dmy - z.start.y;
  const kat = bth - ath - z.start.kat;

  // --- Docisk i tarcie betonu ---
  const Kn = z.fc / z.dEl;
  const Kt = 0.4 * Kn;
  const atx = ca * z.tx - sa * z.ty;
  const aty = sa * z.tx + ca * z.ty;
  const btx = cb * z.tx - sb * z.ty;
  const bty = sb * z.tx + cb * z.ty;
  // Rozwarcie zmienia się wzdłuż cięciwy liniowo, więc gdy oba końce są otwarte, żadne włókno się nie dotyka.
  const pol = z.dl / 2;
  const naSrodku = (dmx - btx * przesuniecie) * nx + (dmy - bty * przesuniecie) * ny - z.klin - 0.02 * z.dl;
  const naKoncu = ((btx - atx) * nx + (bty - aty) * ny) * pol;
  const otwarte = naSrodku - naKoncu + z.g0[0]! > 0 && naSrodku + naKoncu + z.g0[z.n - 1]! > 0;
  for (let k = otwarte || z.rozdzielone ? z.n : 0; k < z.n; k++) {
    // Na włókno lewej części trafia to miejsce prawej, które się naprzeciw niego przesunęło.
    const ea = z.eta[k]! - z.dl / 2;
    const eb = ea - przesuniecie;
    if (!z.naScianie && (eb < -z.dl / 2 || eb > z.dl / 2)) continue;
    const px = amx + atx * ea;
    const py = amy + aty * ea;
    const qx = bmx + btx * eb;
    const qy = bmy + bty * eb;
    const dn = (qx - px) * nx + (qy - py) * ny;
    const poslizg = przesuniecie - z.start.wzdluz;
    const kw = poslizg * poslizg;
    const uniesienie = z.klin > 0 ? (z.klin * kw) / (kw + z.klinPo * z.klinPo) : 0;
    const wcisk = uniesienie - dn - z.g0[k]!;
    if (wcisk <= 0) {
      z.poslizg[k] = poslizg;
      continue;
    }
    if (wcisk > z.wcisniecie[k]!) {
      z.wcisniecie[k] = wcisk;
      if (wcisk > z.dEl + z.dKr && Number.isNaN(z.tKruszenia[k])) z.tKruszenia[k] = t;
    }
    const sigma = docisk(z.fc, z.dEl, z.dKr, z.luka[k]!, wcisk, z.wcisniecie[k]!);
    if (sigma === 0) {
      z.poslizg[k] = poslizg;
      continue;
    }
    const A = z.pole[k]!;
    const rax = px - ax;
    const ray = py - ay;
    const rbx = px - bx;
    const rby = py - by;
    const vrx = bvx - bom * rby - (avx - aom * ray);
    const vry = bvy + bom * rbx - (avy + aom * rax);
    let F = sigma * A;
    sprezysta += (sigma * sigma * A) / (2 * Kn);
    F = Math.max(0, F - z.tlumienie * Kn * A * (vrx * nx + vry * ny));
    let q = -Kt * A * (poslizg - z.poslizg[k]!);
    const granica = z.tarcie * F;
    if (Math.abs(q) > granica) {
      q = Math.sign(q) * granica;
      z.poslizg[k] = poslizg + q / (Kt * A);
    }
    sprezysta += (q * q) / (2 * Kt * A);
    // Klin zamienia przesunięcie w rozsuwanie: siła styczna z tej samej energii co docisk.
    if (uniesienie > 0) q -= (F * z.klin * 2 * poslizg * z.klinPo * z.klinPo) / (kw + z.klinPo * z.klinPo) ** 2;
    const gx = F * nx + q * tx;
    const gy = F * ny + q * ty;
    fbx += gx;
    fby += gy;
    mb += rbx * gy - rby * gx;
    ma -= rax * gy - ray * gx;
  }

  // --- Opór, który zanika z rozwarciem ---
  const c = z.spojne;
  if (c && c.w < Infinity) {
    const p0 = c.p[0] - c.p0[0];
    const p1 = c.p[1] - c.p0[1];
    const w = Math.sqrt(p0 * p0 + p1 * p1) + 0.25 * z.dl * Math.abs(c.p[2] - c.p0[2]);
    if (w > c.w) c.w = w;
    // Rysa bez strzemion przecina strefę ściskaną w kilka milisekund. Potem zostaje tylko zazębienie kruszywa, które niesie samo ścinanie.
    const cala = c.zanik.rodzaj === 'zazebienie' && c.zanik.nagle ? Math.max(0, 1 - (t * PREDKOSC_RYSY) / z.dl) : 1;
    const bezScinania = zanik(c.zanik, c.w) * cala;
    const czesc = zanik(c.zanik, c.w) * (UDZIAL_ZAZEBIENIA + (1 - UDZIAL_ZAZEBIENIA) * cala);
    if (czesc <= 0) c.w = Infinity;
    else {
      const rbx = (amx + bmx) / 2 - bx;
      const rby = (amy + bmy) / 2 - by;
      const rax = (amx + bmx) / 2 - ax;
      const ray = (amy + bmy) / 2 - ay;
      const Fx = spojna(c, 0, c.K[0], ux, bezScinania);
      const Fy = spojna(c, 1, c.K[0], uy, czesc);
      const Mz = spojna(c, 2, c.K[1], kat, bezScinania);
      sprezysta += (Fx * Fx + Fy * Fy) / (2 * c.K[0]) + (Mz * Mz) / (2 * c.K[1]);
      const tFx = -z.tlumienie * c.K[0] * czesc * (bvx - bom * rby - (avx - aom * ray));
      const tFy = -z.tlumienie * c.K[0] * czesc * (bvy + bom * rbx - (avy + aom * rax));
      const tM = -z.tlumienie * c.K[1] * czesc * (bom - aom);
      fbx += Fx + tFx;
      fby += Fy + tFy;
      mb += rbx * (Fy + tFy) - rby * (Fx + tFx) + Mz + tM;
      ma -= rax * (Fy + tFy) - ray * (Fx + tFx) + Mz + tM;
    }
  }

  // --- Pręty i strzemiona ---
  for (let g = 0; g < 2; g++) {
    const lista = g === 0 ? z.prety : z.strzemiona;
    for (let i = 0; i < lista.length; i++) {
      const w = lista[i]!;
      if (w.tZerwania !== null || w.tWysuniecia !== null) continue;
      const px = ax + ca * (w.x - acx) - sa * (w.y - acy);
      const py = ay + sa * (w.x - acx) + ca * (w.y - acy);
      const qx = bx + cb * (w.x - bcx) - sb * (w.y - bcy);
      const qy = by + sb * (w.x - bcx) + cb * (w.y - bcy);
      // Oś pręta od części, której trzyma się początek, do części, w której jest koniec. Strzemię biegnie od dolnej do górnej.
      const zwrot = w.poziomy ? 1 : z.ny < 0 ? -1 : 1;
      const ox = w.poziomy ? cm : -sm;
      const oy = w.poziomy ? sm : cm;
      const dx = (qx - px) * zwrot;
      const dy = (qy - py) * zwrot;
      const wx = ox * w.wolny + dx;
      const wy = oy * w.wolny + dy;
      const dl = Math.sqrt(wx * wx + wy * wy);
      const rozwarcie = dl - w.wolny + w.w0;
      if (rozwarcie > w.wu && w.kotwi === 1) {
        w.tZerwania = t;
        w.sila = 0;
        continue;
      }
      let F = silaWiezi(w, rozwarcie);
      if (w.kotwi < 1) {
        const granica = w.kotwi * w.Fy * (1 - rozwarcie / Math.max(Math.min(w.zakotwienie[0], w.zakotwienie[1]), 1e-3));
        if (granica <= 0) {
          w.tWysuniecia = t;
          w.sila = 0;
          continue;
        }
        if (F > granica) {
          F = granica;
          w.trwale = rozwarcie - F / w.sztywnosc;
        }
      }
      w.sila = F;
      sprezysta += (F * F) / (2 * w.sztywnosc);
      const ex = wx / dl;
      const ey = wy / dl;
      // Kołek: pręt zgina się w szczelinie jak belka z przegubami na obu końcach.
      const poprzek = -dx * oy + dy * ox;
      const graniczna = (2 * w.Mp) / (w.wolny + 2 * Math.abs(poprzek));
      let D = w.sztywnoscKolka * (poprzek - w.trwalyKolek);
      if (Math.abs(D) > graniczna) {
        D = Math.sign(D) * graniczna;
        w.trwalyKolek = poprzek - D / w.sztywnoscKolka;
      }
      sprezysta += (D * D) / (2 * w.sztywnoscKolka);
      if (w.poziomy && Math.abs(F * (ey * ox - ex * oy)) + Math.abs(D) > w.wydziera) wydrzyj(w, dx * ox + dy * oy, poprzek, krok);
      const srx = (px + qx) / 2;
      const sry = (py + qy) / 2;
      const rax = srx - ax;
      const ray = sry - ay;
      const rbx = srx - bx;
      const rby = sry - by;
      const vrx = (bvx - bom * rby - (avx - aom * ray)) * zwrot;
      const vry = (bvy + bom * rbx - (avy + aom * rax)) * zwrot;
      const Ft = F + 0.3 * z.tlumienie * w.sztywnosc * (vrx * ex + vry * ey);
      const gx = -(Ft * ex - D * oy) * zwrot;
      const gy = -(Ft * ey + D * ox) * zwrot;
      fbx += gx;
      fby += gy;
      mb += rbx * gy - rby * gx;
      ma -= rax * gy - ray * gx;
    }
  }

  s.fx[b]! += fbx;
  s.fy[b]! += fby;
  s.mz[b]! += mb;
  s.fx[a]! -= fbx;
  s.fy[a]! -= fby;
  s.mz[a]! += ma;
  // Moment w środku cięciwy, dodatni rozciąga dół: na prawą część działa zgodnie z ruchem wskazówek.
  z.M = -(mb - ((bmx - bx) * fby - (bmy - by) * fbx));
  ostatnie.sprezysta = sprezysta;
  ostatnie.rozwarcie = ux * nx + uy * ny + (Math.abs(kat) * z.dl) / 2;
  ostatnie.kat = kat;
  ostatnie.przesuniecie = przesuniecie - z.start.wzdluz;
}

/**
 * Dolny pręt wydziera się z części, która została wyżej, bo pod nim jest tylko otulina i ramię strzemienia, a górny z tej, która opadła.
 * Odcinek bez betonu rośnie, więc pręt łatwiej się rozciąga, a gdy skończy się zakotwienie, wychodzi z betonu.
 */
function wydrzyj(w: Wiez, wzdluz: number, poprzek: number, krok: number): void {
  const strona = (poprzek < 0) === w.dolny ? 0 : 1;
  if (w.zakotwienie[strona] === Infinity) return;
  const d = Math.min(PREDKOSC_WYDZIERANIA * krok, w.zakotwienie[strona]);
  w.zakotwienie[strona] -= d;
  w.wydarte[strona] += d;
  w.wolny += d;
  w.wu += w.wydluzenie * d;
  // Dłuższy swobodny odcinek układa się prościej, więc pręt wydłużony na trwałe robi się luźny. Nie może przez to zacząć pchać.
  const rozwarcie = Math.sqrt((w.wolny + wzdluz) ** 2 + poprzek ** 2) - w.wolny + w.w0;
  if (rozwarcie < w.trwale) w.trwale = rozwarcie;
  w.kotwi = Math.max(0.02, Math.min(1, Math.min(w.zakotwienie[0], w.zakotwienie[1]) / w.potrzebne));
}

/** Sprężyna napięta od początku, której siła nie może przekroczyć zanikającej granicy. */
function spojna(c: Spojne, i: 0 | 1 | 2, K: number, u: number, czesc: number): number {
  const granica = c.granica[i] * czesc;
  let F = K * (c.p[i] - u);
  if (F > granica) F = granica;
  else if (F < -granica) F = -granica;
  else return F;
  c.p[i] = u + F / K;
  return F;
}

/**
 * Ustawia złącze tak, żeby w położeniu `s` miało siły policzone dla chwili zniszczenia. Rozwarcia i siły prętów są wcześniej podane
 * dla nieruszonej belki, a części startują już obrócone, więc od każdej miary odejmujemy jej wartość początkową.
 */
export function ustawPoczatek(z: Zlacze, s: Stan): void {
  const punkt = (i: number, x: number, y: number): [number, number] => {
    const [c, sn] = [Math.cos(s.th[i]!), Math.sin(s.th[i]!)];
    const [rx, ry] = [x - s.cx[i]!, y - s.cy[i]!];
    return [s.x[i]! + c * rx - sn * ry, s.y[i]! + sn * rx + c * ry];
  };
  const sr = (s.th[z.lewa]! + s.th[z.prawa]!) / 2;
  const [cm, sm] = [Math.cos(sr), Math.sin(sr)];
  const [nx, ny] = [z.nx * cm - z.ny * sm, z.nx * sm + z.ny * cm];
  const [tx, ty] = [z.tx * cm - z.ty * sm, z.tx * sm + z.ty * cm];
  const [mx, my] = [z.x0 + (z.tx * z.dl) / 2, z.y0 + (z.ty * z.dl) / 2];
  const [a, b] = [punkt(z.lewa, mx, my), punkt(z.prawa, mx, my)];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const wzdluz = dx * tx + dy * ty;
  z.start = { x: dx, y: dy, wzdluz, kat: s.th[z.prawa]! - s.th[z.lewa]! };
  for (let k = 0; k < z.n; k++) {
    const e = z.eta[k]!;
    const p = punkt(z.lewa, z.x0 + z.tx * e, z.y0 + z.ty * e);
    const q = punkt(z.prawa, z.x0 + z.tx * (e - wzdluz), z.y0 + z.ty * (e - wzdluz));
    z.g0[k]! -= (q[0] - p[0]) * nx + (q[1] - p[1]) * ny;
  }
  for (const w of [...z.prety, ...z.strzemiona]) {
    const zwrot = w.poziomy ? 1 : z.ny < 0 ? -1 : 1;
    const [ox, oy] = w.poziomy ? [cm, sm] : [-sm, cm];
    const [p, q] = [punkt(z.lewa, w.x, w.y), punkt(z.prawa, w.x, w.y)];
    const [ex, ey] = [(q[0] - p[0]) * zwrot, (q[1] - p[1]) * zwrot];
    w.w0 -= Math.hypot(ox * w.wolny + ex, oy * w.wolny + ey) - w.wolny;
    w.trwalyKolek = -ex * oy + ey * ox;
  }
}

/** Moment skręcający na prawą część przy względnym obrocie `psi`, Nm. */
export function momentSkretu(k: Skrecanie, psi: number, predkosc: number, t: number): number {
  const modul = Math.abs(psi);
  if (modul > k.kat) {
    k.kat = modul;
    for (const r of k.ramiona) if (r.t === null && modul * r.naRadian > r.wu) r.t = t;
  }
  let granica = k.beton * Math.max(0, 1 - k.kat / 0.004);
  for (const r of k.ramiona) if (r.t === null) granica += r.udzial;
  for (const p of k.prety) {
    const v = p.r * k.kat;
    const dl = Math.sqrt(p.wolny * p.wolny + v * v);
    const N = Math.min(p.Fy, (p.Es_A * (dl - p.wolny)) / p.wolny);
    granica += p.r * (((2 * p.Mp) / p.wolny) * Math.min(1, v / 0.0035) + (N * v) / dl);
  }
  let T = k.K * (k.p - psi);
  if (Math.abs(T) > granica) {
    T = Math.sign(T) * granica;
    k.p = psi + T / k.K;
  } else T -= 0.02 * k.K * 0.004 * predkosc;
  k.T = T;
  return T;
}
