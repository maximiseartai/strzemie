/**
 * Ruch części po utracie nośności: równania Newtona dla sztywnych części, całkowane stałym krokiem metodą Eulera z niejawnym położeniem,
 * która nie dodaje energii. Podpory i podłoga działają jednostronnie: pchają, ale nie trzymają. Podpora sprężysta ma własną podkładkę,
 * która ugina się pod belką i wraca, gdy belka ją puści. SI.
 */
import type { UkladRuchu } from './budowa.ts';
import type { Cialo } from './czesci.ts';
import { czestosc } from './opor.ts';
import { nowePolaczenie, przygotujPolaczenie, rozwiazPolaczenie, trwaly, UZGODNIONE, type Lekkosc } from './polaczenia.ts';
import type { Chwila } from './typy.ts';
import { G, momentSkretu, ostatnie, silyZlacza, ustawPoczatek, type Stan, type Zlacze } from './zlacze.ts';

export interface OpcjeCalkowania {
  krok: number;
  /**
   * Do tylu wolno wydłużyć krok w belce z połączeniami, gdy przełomy już się rozeszły i nie ma sztywnych złączy, dla których musi być krótki.
   * Brak = krok jest stały. Tak liczą się zwykłe belki.
   */
  najdluzszy?: number;
  /** Liczba kroków na klatkę i największa liczba klatek. */
  naKlatke: number;
  klatki: number;
  podloga: number;
  h: number;
  /** Prędkość tłoka siłownika. Nie dotyczy ciężarów. */
  predkoscTloka: number;
}

export interface Zapis {
  klatki: number;
  /** Dla każdej części po cztery liczby na klatkę: dx, dy, obrót, skręcenie. */
  ruch: Float64Array[];
  /** Moment złącza względem początkowego, w każdej klatce. */
  momenty: Float64Array[];
  skrety: Float64Array[];
  energia: { ruchu: Float64Array; polozenia: Float64Array; sprezysta: Float64Array };
  chwile: Chwila[];
  /** O ile podkładka sprężystej podpory jest wciśnięta, a wózek łyżwy opadł, m, w każdej klatce. */
  podpory: { id: string; opadla: Float64Array }[];
}

const TARCIE_PODPORY = 0.5;
const TARCIE_WALKA = 0.03;
const TARCIE_PODLOGI = 0.6;
/** Wałek toczy się najwyżej o tę część połowy podkładki, a potem opiera się o jej brzeg. */
const DROGA_WALKA = 0.6;
/** Najszybciej, jak wypychamy część, która mimo wszystko weszła w podporę, m/s. Szybciej dodawałoby energii. */
const WYPYCHANIE = 0.01;
/** Ugięta belka prostuje się w czasie rzędu ćwierci okresu swoich drgań, s. */
const CZAS_ODBICIA = 0.12;
/** Tłumienie części, która leży na podłodze, 1/s. */
const TLUMIENIE_LEZACEJ = 4;
const ITERACJE = 8;
/** Części połączone przegubem popychają się nawzajem, więc siły podpór i połączeń uzgadniamy dłużej. */
const ITERACJE_POLACZONYCH = 14;
/** Podkładka na sprężynie waży tyle, co mały ułamek ciężaru, który na niej leży, a jej ruch gaśnie jak w gumowym łożysku. */
const MASA_PODKLADKI = 0.02;
const TLUMIENIE_SPREZYNY = 0.05;
const KONTAKTY_CZESCI = 16;
/** Miejsca, w których część może się o coś oprzeć: 8 naroży o podłogę, a pod każdą z najwyżej 8 podpór 8 naroży i 3 punkty podkładki. */
const KLUCZY = 8 + 8 * (8 + 3);
/** Pochylenie, przy którym ciężar pokonuje tarcie o beton (współczynnik ok. 0,55) i spada, rad. */
const ZSUWA_SIE = 0.5;
/** Powyżej tego przesunięcia wzdłuż rysy (względem jej długości) albo obrotu części zderzają się narożami, a nie przełomem. */
const ZSUNIETE = 0.25;
const ROZWARTE = 0.9;

export function calkuj(u: UkladRuchu, o: OpcjeCalkowania): Zapis {
  const n = u.ciala.length;
  const { podloga: H } = o;
  let { krok: dt, naKlatke } = o;
  const nowa = () => new Float64Array(n + 2);
  const s: Stan = {
    cx: Float64Array.from([...u.ciala.map((c) => c.cx), 0, 0]), cy: Float64Array.from([...u.ciala.map((c) => c.cy), 0, 0]),
    x: nowa(), y: nowa(), th: nowa(), c: nowa().fill(1), s: nowa(), vx: nowa(), vy: nowa(), om: nowa(), fx: nowa(), fy: nowa(), mz: nowa(),
  };
  u.ciala.forEach(({ start }, i) => {
    s.x[i] = s.cx[i]! + start.dx;
    s.y[i] = s.cy[i]! + start.dy;
    s.th[i] = start.obrot;
    s.c[i] = Math.cos(start.obrot);
    s.s[i] = Math.sin(start.obrot);
  });
  /** Najdalszy punkt części od jej środka. Dopóki środek jest wyżej, nic nie dotyka podłogi. */
  const promien = u.ciala.map((c) => Math.max(...c.naroza.map((q) => Math.hypot(q.x - c.cx, q.y - c.cy))));
  const wZasiegu = u.ciala.map((c) => u.podpory.filter((p) => p.x + p.polowa > c.odX - 2 * o.h && p.x - p.polowa < c.doX + 2 * o.h));
  /** Sąsiednia podpora, na której część nie leżała, zatrzymuje ją tylko z boku. */
  const wlasna = u.ciala.map((c, i) => wZasiegu[i]!.map((p) => p.x > c.odX - 1e-6 && p.x < c.doX + 1e-6));
  const wLyzwie = u.zlacza.filter((z) => (u.wozki.lewy !== null && z.lewa === n) || (u.wozki.prawy !== null && z.prawa === n + 1));
  for (const z of wLyzwie) odbijWLyzwie(s, z, n);
  for (const z of u.zlacza) ustawPoczatek(z, s);
  const startX = s.x.slice();
  const masa = u.ciala.map((c) => c.masa + c.masaObciazenia);
  const bezwladnosc = u.ciala.map((c) => c.J);
  /** Części, z których obciążenie już spadło, i energia, którą ze sobą zabrało. */
  const bezObciazenia = u.ciala.map((c) => c.masaObciazenia === 0 && c.sily.length === 0);
  let zabrana = 0;
  const wM = Float64Array.from(u.ciala, (c, i) => (c.nieruchome ? 0 : 1 / masa[i]!));
  const wJ = Float64Array.from(u.ciala, (c) => (c.nieruchome || c.prowadzona ? 0 : 1 / c.J));
  const lekkosc: Lekkosc = { x: wM.slice(), y: wM, j: wJ };
  u.ciala.forEach((c, i) => { if (c.prowadzona?.wzdluz) lekkosc.x[i] = 0; });
  const masaSciany = u.ciala.reduce((m, c) => m + c.masa, 0);
  const fi = nowa();
  const vfi = nowa();
  const mfi = nowa();
  const skrecane = [...u.zlacza, ...u.polaczenia].filter((z) => z.skret !== null);
  if (u.przesuwnaSciana && u.ciala.at(-1)!.nieruchome) lekkosc.x[n - 1] = 1 / masaSciany;
  const polaczenia = u.polaczenia.map((p) => nowePolaczenie(p, s));
  const iteracje = polaczenia.length > 0 ? ITERACJE_POLACZONYCH : ITERACJE;
  const drga = polaczenia.length > 0 || u.podpory.some((p) => p.sprezyna);

  // Podkładki na sprężynach. Pod sztywną podporą nie ma się co ruszać.
  const sprezynujace = u.podpory.map((p) => {
    if (!p.sprezyna) return null;
    const { k, start } = p.sprezyna;
    const m = Math.max((MASA_PODKLADKI * k * Math.abs(start)) / G, 10);
    const c = 2 * TLUMIENIE_SPREZYNY * Math.sqrt((k * m) / MASA_PODKLADKI);
    return { k, m, c, start, u: start, v: 0, lekkosc: 1 / (m + dt * c + dt * dt * k) };
  });

  const czesciOsobno = polaczenia.length === 0 && sprezynujace.every((q) => q === null);

  const odbicia = u.odbicia.map((q) => ({ ...q, uniesienie: 0, start: opuszczenie(s, q.cialo, q.x, 0) }));
  const naPretach = u.naPretach && { ...u.naPretach, trwale: 0, start: opuszczenie(s, u.naPretach.cialo, u.naPretach.x, u.naPretach.y) };
  const startSily = u.ciala.map((c, i) => c.sily.map((q) => opuszczenie(s, i, q.x, q.y)));

  const zapis: Zapis = {
    klatki: 0, ruch: u.ciala.map(() => new Float64Array(4 * o.klatki)), momenty: u.zlacza.map(() => new Float64Array(o.klatki)),
    skrety: u.zlacza.map(() => new Float64Array(o.klatki)),
    energia: { ruchu: new Float64Array(o.klatki), polozenia: new Float64Array(o.klatki), sprezysta: new Float64Array(o.klatki) }, chwile: [], podpory: [],
  };
  const zderzenia = u.zlacza.map((z) => przygotujZderzenie(u.ciala[z.lewa], u.ciala[z.prawa]));
  const uderzyla = u.ciala.map(() => false);
  /** Podpory, na których część wciąż leży. */
  const naPodporze = u.ciala.map((c) => u.podpory.filter((p) => p.x >= c.odX - 1e-6 && p.x <= c.doX + 1e-6));

  // Kontakty wszystkich części w jednym kroku.
  const KONTAKTY = KONTAKTY_CZESCI * n;
  const krx = new Float64Array(KONTAKTY);
  const kry = new Float64Array(KONTAKTY);
  const knx = new Float64Array(KONTAKTY);
  const kny = new Float64Array(KONTAKTY);
  const kcel = new Float64Array(KONTAKTY);
  const kln = new Float64Array(KONTAKTY);
  const klt = new Float64Array(KONTAKTY);
  const kmi = new Float64Array(KONTAKTY);
  const kobustronny = new Uint8Array(KONTAKTY);
  const kcialo = new Uint8Array(KONTAKTY);
  /** Podkładka, na której leży ten punkt. -1 = podłoga albo podpora, która się nie ugina. */
  const kpod = new Int8Array(KONTAKTY);
  const kklucz = new Int16Array(KONTAKTY);
  /** Ramiona normalnej i stycznej oraz podatność w obu kierunkach. W jednym kroku się nie zmieniają. */
  const krn = new Float64Array(KONTAKTY);
  const krt = new Float64Array(KONTAKTY);
  const kwn = new Float64Array(KONTAKTY);
  const kwt = new Float64Array(KONTAKTY);
  let ile = 0;
  /** Od którego kontaktu zaczyna się bieżąca część. */
  let odCzesci = 0;
  /** Dalej od podpory niż tyle, m, część w tym kroku na pewno się o nią nie oprze. Bez połączeń i sprężyn sprawdzamy wszystko, co jest w pobliżu. */
  let dojdzie = Infinity;
  /** Siły z poprzedniego kroku, od których zaczynamy uzgadnianie w belce z połączeniami. */
  let [poprzednie, wczesniejsze] = [new Float64Array(2 * n * KLUCZY), new Float64Array(2 * n * KLUCZY)];
  /** O ile ugięta część wchodzi w podkładkę już na starcie, m: w prawdziwej belce o tyle podkładka jest wtedy przechylona. */
  const zaglebienie = wZasiegu.map((p) => new Float64Array(p.length));
  const margines = 0.02 * o.h;

  /** Naroże, które w tym kroku dojdzie do podłogi. Pytamy przed policzeniem uderzenia, bo ciężar musi osiąść, zanim podłoga pchnie część. */
  function dotknie(i: number): { x: number; y: number } | undefined {
    if (s.y[i]! - promien[i]! + H + Math.min(0, s.vy[i]!) * dt - Math.abs(s.om[i]!) * promien[i]! * dt > 1e-4) return undefined;
    return u.ciala[i]!.naroza.find((q) => {
      const [rx, ry] = [q.x - s.cx[i]!, q.y - s.cy[i]!];
      const wPoziomie = s.c[i]! * rx - s.s[i]! * ry;
      return s.y[i]! + s.s[i]! * rx + s.c[i]! * ry + H + (s.vy[i]! + s.om[i]! * wPoziomie) * dt < 1e-4;
    });
  }

  /**
   * Obie części tworzą po uderzeniu zagłębienie, a ciężar ma szerokość, więc opiera się o nie brzegami, dalej od rysy. Punkt dokładnie nad rysą
   * stałby po drugiej stronie naroża, które oparło się o podłogę, i jak na huśtawce podrywałby drugi koniec z podpory.
   */
  function osiadz(i: number): void {
    const c = u.ciala[i]!;
    const energia = () => (masa[i]! * (s.vx[i]! ** 2 + s.vy[i]! ** 2) + bezwladnosc[i]! * s.om[i]! ** 2) / 2;
    const ruchu = energia();
    const rx = c.osiadle.cx - s.cx[i]!;
    const wyzej = masa[i]! * G * s.s[i]! * rx;
    s.x[i]! += s.c[i]! * rx;
    s.y[i]! += s.s[i]! * rx;
    s.vx[i]! -= s.om[i]! * s.s[i]! * rx;
    s.vy[i]! += s.om[i]! * s.c[i]! * rx;
    s.cx[i] = c.osiadle.cx;
    bezwladnosc[i] = c.osiadle.J;
    if (!c.prowadzona) wJ[i] = 1 / c.osiadle.J;
    promien[i] = Math.max(...c.naroza.map((q) => Math.hypot(q.x - s.cx[i]!, q.y - s.cy[i]!)));
    // Brzeg zagłębienia leży wyżej niż jego dno. Energię na podniesienie ciężaru daje ruch, który uderzenie i tak zatrzymuje.
    const zostaje = Math.sqrt(Math.min(1, Math.max(0, ruchu - wyzej) / Math.max(energia(), 1e-9)));
    s.vx[i]! *= zostaje;
    s.vy[i]! *= zostaje;
    s.om[i]! *= zostaje;
  }

  /** Obciążenie zsuwa się z pochylonej części. Zostaje sam beton, z własnym środkiem masy i prędkością, jaką w nim miał. */
  function zrzuc(i: number, t: number): void {
    const c = u.ciala[i]!;
    const energia = () => (masa[i]! * (s.vx[i]! ** 2 + s.vy[i]! ** 2) + bezwladnosc[i]! * s.om[i]! ** 2) / 2 + masa[i]! * G * (s.y[i]! - s.cy[i]!)
      - (bezObciazenia[i] ? 0 : c.sily.reduce((e, q, k) => e + q.P * pracaTloka(q.suw, opuszczenie(s, i, q.x, q.y) - startSily[i]![k]! - o.predkoscTloka * t), 0));
    const przed = energia();
    const [nx, ny] = [c.beton.cx - s.cx[i]!, c.beton.cy - s.cy[i]!];
    const [rx, ry] = [s.c[i]! * nx - s.s[i]! * ny, s.s[i]! * nx + s.c[i]! * ny];
    s.x[i]! += rx;
    s.y[i]! += ry;
    s.vx[i]! -= s.om[i]! * ry;
    s.vy[i]! += s.om[i]! * rx;
    s.cx[i] = c.beton.cx;
    s.cy[i] = c.beton.cy;
    masa[i] = c.masa;
    bezwladnosc[i] = c.beton.J;
    wM[i] = 1 / c.masa;
    if (lekkosc.x[i] !== 0) lekkosc.x[i] = 1 / c.masa;
    wJ[i] = 1 / c.beton.J;
    promien[i] = Math.max(...c.naroza.map((q) => Math.hypot(q.x - s.cx[i]!, q.y - s.cy[i]!)));
    bezObciazenia[i] = true;
    zabrana += przed - energia();
  }

  const numery = wZasiegu.map((lista) => lista.map((p) => u.podpory.indexOf(p)));
  /** Jak wysoko jest teraz wierzch podpory, m. Sztywna stoi na zerze, a sprężysta ugina się pod belką. */
  const wierzch = (pod: number): number => {
    const q = sprezynujace[pod];
    return q ? -q.u : 0;
  };
  const popchnij = (k: number, dl: number, dt_: number): void => {
    const i = kcialo[k]!;
    const pod = kpod[k]! < 0 ? null : sprezynujace[kpod[k]!]!;
    s.vx[i]! += (dl * knx[k]! + dt_ * kny[k]!) * lekkosc.x[i]!;
    s.vy[i]! += (dl * kny[k]! - dt_ * knx[k]!) * wM[i]!;
    s.om[i]! += (dl * krn[k]! - dt_ * krt[k]!) * wJ[i]!;
    if (pod) pod.v += dl * kny[k]! * pod.lekkosc;
  };
  const zapisPodpory = sprezynujace.map(() => new Float64Array(o.klatki));
  /** Wózki łyżew: jadą z częścią, którą łyżwa prowadzi, albo z pękniętym końcem belki. */
  const jadace = [
    ...u.ciala.flatMap((c, i) => (c.prowadzona ? [{ id: c.prowadzona.id, opadla: new Float64Array(o.klatki), y: () => s.cy[i]! - s.y[i]! }] : [])),
    ...wLyzwie.map((z) => {
      const i = z.lewa === n ? z.prawa : z.lewa;
      return { id: (z.lewa === n ? u.wozki.lewy : u.wozki.prawy)!, opadla: new Float64Array(o.klatki), y: () => opuszczenie(s, i, z.x, o.h / 2) };
    }),
  ];
  zapis.podpory = [...u.podpory.flatMap((p, k) => (p.sprezyna ? [{ id: p.id, opadla: zapisPodpory[k]! }] : [])), ...jadace];

  const dodajKontakt = (i: number, px: number, py: number, nx: number, ny: number, luz: number, mi: number, obustronny: 0 | 1, klucz = -1, pod = -1): void => {
    if (ile - odCzesci === KONTAKTY_CZESCI || luz > dojdzie) return;
    const rx = px - s.x[i]!;
    const ry = py - s.y[i]!;
    // Zanim część dotknie podpory, wolno jej się zbliżyć najwyżej o luz. Połowy belki na filmie LTH-1 zostają tam, gdzie upadły,
    // bo obciążony koniec kruszy się przy uderzeniu, więc części się nie odbijają.
    const cel = luz >= 0 ? -luz / dt : Math.min((Math.max(0, -luz - 2e-4) * 0.05) / dt, WYPYCHANIE);
    krx[ile] = rx;
    kry[ile] = ry;
    knx[ile] = nx;
    kny[ile] = ny;
    kcel[ile] = obustronny ? Math.min(Math.max((-luz * 0.05) / dt, -WYPYCHANIE), WYPYCHANIE) : cel;
    kmi[ile] = mi;
    kln[ile] = 0;
    klt[ile] = 0;
    kobustronny[ile] = obustronny;
    kcialo[ile] = i;
    kpod[ile] = pod;
    kklucz[ile] = klucz;
    ile++;
  };

  /** Nowy krok, tak żeby na klatkę przypadała ich całkowita liczba. Siły z poprzedniego kroku to impulsy, więc zmieniają się razem z nim. */
  function zmienKrok(kroki: number): void {
    const razy = naKlatke / kroki;
    dt *= razy;
    naKlatke = kroki;
    for (const t of [poprzednie, wczesniejsze, ...polaczenia.flatMap((p) => [p.l, p.przedtem])]) for (let i = 0; i < t.length; i++) t[i]! *= razy;
    for (const q of sprezynujace) if (q) q.lekkosc = 1 / (q.m + dt * q.c + dt * dt * q.k);
  }
  const klatkaCzasu = dt * naKlatke;

  for (let krokNr = 0, klatka = 0, wKlatce = 0; ; krokNr++, wKlatce = (wKlatce + 1) % naKlatke) {
    // Przy stałym kroku mnożymy, bo dodawanie zbierałoby błąd zaokrągleń.
    const t = o.najdluzszy === undefined ? krokNr * dt : (klatka - (wKlatce === 0 ? 0 : 1)) * klatkaCzasu + wKlatce * dt;
    s.fx.fill(0);
    s.fy.fill(0);
    s.mz.fill(0);
    mfi.fill(0);
    let sprezysta = 0;

    for (let j = 0; j < u.zlacza.length; j++) {
      const z = u.zlacza[j]!;
      const symetryczne = wLyzwie.length > 0 && wLyzwie.includes(z);
      if (symetryczne) odbijWLyzwie(s, z, n);
      silyZlacza(z, s, t, dt);
      // Drugą połowę tego, co zmagazynowało pęknięcie, ma odbicie.
      sprezysta += symetryczne ? ostatnie.sprezysta / 2 : ostatnie.sprezysta;
      if (!z.rozdzielone && z.lewa < n && z.prawa < n) z.rozdzielone = Math.abs(ostatnie.przesuniecie) > ZSUNIETE * z.dl || Math.abs(ostatnie.kat) > ROZWARTE;
      if (z.rozdzielone) sprezysta += zderzenie(s, z.lewa, z.prawa, zderzenia[j]!);
      if (z.t === null) {
        const otwarte = z.glowne || ostatnie.rozwarcie > 0.004 * o.h + 0.002;
        if (otwarte) z.t = t;
      }
    }
    for (const z of skrecane) {
      const k = z.skret!;
      const T = momentSkretu(k, fi[z.prawa]! - fi[z.lewa]!, vfi[z.prawa]! - vfi[z.lewa]!, t);
      mfi[z.prawa]! += T;
      mfi[z.lewa]! -= T;
      sprezysta += (T * T) / (2 * k.K);
    }

    // --- Zapis klatki ---
    if (wKlatce === 0) {
      let [Ek, Ep] = [0, 0];
      for (let i = 0; i < n; i++) {
        const c = u.ciala[i]!;
        const r = zapis.ruch[i]!;
        const [ox, oy] = [c.cx - s.cx[i]!, c.cy - s.cy[i]!];
        r[4 * klatka] = s.x[i]! + s.c[i]! * ox - s.s[i]! * oy - c.cx;
        r[4 * klatka + 1] = s.y[i]! + s.s[i]! * ox + s.c[i]! * oy - c.cy;
        r[4 * klatka + 2] = s.th[i]!;
        r[4 * klatka + 3] = fi[i]!;
        if (c.nieruchome) continue;
        for (const p of naPodporze[i]!) {
          // Miejsce spodu nad podporą. Część z niej spadła, gdy to miejsce wyszło poza spód albo zeszło poniżej jej wierzchu.
          const lx = s.c[i]! * (p.x - s.x[i]!) - s.s[i]! * s.y[i]! + s.cx[i]!;
          const ly = -s.s[i]! * (p.x - s.x[i]!) - s.c[i]! * s.y[i]! + s.cy[i]!;
          if (lx > c.spod[0] - p.polowa && lx < c.spod[1] + p.polowa && ly < 0.2 * o.h) continue;
          naPodporze[i] = naPodporze[i]!.filter((q) => q !== p);
          zapis.chwile.push({ t, rodzaj: 'zsuniecie', x: p.x, opis: 'Część belki zsuwa się z podpory.' });
          break;
        }
        Ek += (masa[i]! * (s.vx[i]! ** 2 + s.vy[i]! ** 2) + bezwladnosc[i]! * s.om[i]! ** 2 + c.Jx * vfi[i]! ** 2) / 2;
        Ep += masa[i]! * G * (s.y[i]! - s.cy[i]!) + c.moment * Math.sin(s.th[i]!) - c.skret * Math.sin(fi[i]!);
        if (!bezObciazenia[i]) c.sily.forEach((q, k) => {
          const d = opuszczenie(s, i, q.x, q.y) - startSily[i]![k]!;
          Ep -= q.P * pracaTloka(q.suw, d - o.predkoscTloka * t);
        });
      }
      for (const q of odbicia) sprezysta += (gasnie(t) * q.R * Math.max(0, q.skok - q.uniesienie) ** 2) / (2 * q.skok);
      for (const q of sprezynujace) if (q) {
        Ek += (q.m * q.v * q.v) / 2;
        sprezysta += (q.k * q.u * q.u) / 2;
      }
      for (const [k, q] of sprezynujace.entries()) if (q) zapisPodpory[k]![klatka] = q.u;
      for (const { opadla, y } of jadace) opadla[klatka] = y();
      zapis.energia.ruchu[klatka] = Ek;
      zapis.energia.polozenia[klatka] = Ep + zabrana;
      zapis.energia.sprezysta[klatka] = sprezysta;
      u.zlacza.forEach((z, j) => {
        zapis.momenty[j]![klatka] = z.M;
        zapis.skrety[j]![klatka] = z.skret?.T ?? 0;
      });
      klatka++;
      zapis.klatki = klatka;
      if (klatka === o.klatki || spoczywa(zapis, klatka, o, drga)) break;
      if (o.najdluzszy !== undefined) {
        const omega = u.zlacza.reduce((m, z) => Math.max(m, czestosc(z, u.ciala)), 0);
        const kroki = Math.max(1, Math.ceil(klatkaCzasu / Math.min(o.najdluzszy, 0.5 / omega) - 1e-9));
        if (kroki < naKlatke) zmienKrok(kroki);
      }
    }

    // --- Ciężar i siły ---
    for (let i = 0; i < n; i++) {
      const c = u.ciala[i]!;
      if (c.nieruchome) continue;
      s.fy[i]! -= masa[i]! * G;
      if (c.moment !== 0) s.mz[i]! -= c.moment * s.c[i]!;
      if (c.skret !== 0) mfi[i]! += c.skret * Math.cos(fi[i]!);
      for (let k = bezObciazenia[i] ? c.sily.length : 0; k < c.sily.length; k++) {
        const q = c.sily[k]!;
        const d = opuszczenie(s, i, q.x, q.y) - startSily[i]![k]!;
        const F = q.P * silaTloka(q.suw, d - o.predkoscTloka * t);
        const cosT = s.c[i]!;
        const sinT = s.s[i]!;
        s.fy[i]! -= F;
        s.mz[i]! -= F * (cosT * (q.x - s.cx[i]!) - sinT * (q.y - s.cy[i]!));
      }
    }
    for (const q of odbicia) {
      const d = q.start - opuszczenie(s, q.cialo, q.x, 0);
      if (d > q.uniesienie) q.uniesienie = d;
      const F = q.uniesienie < q.skok && d > q.uniesienie - 1e-5 ? gasnie(t) * q.R * (1 - q.uniesienie / q.skok) : 0;
      if (F <= 0) continue;
      s.fy[q.cialo]! += F;
      s.mz[q.cialo]! += F * (s.c[q.cialo]! * (q.x - s.cx[q.cialo]!) + s.s[q.cialo]! * s.cy[q.cialo]!);
    }
    if (naPretach) {
      const i = naPretach.cialo;
      const d = opuszczenie(s, i, naPretach.x, naPretach.y) - naPretach.start;
      let F = naPretach.sztywnosc * (d - naPretach.trwale);
      // Ugięte pręty ślizgają się po krawędzi podpory i w końcu z niej spadają.
      const granica = naPretach.sila * Math.max(0, 1 - (d / naPretach.droga) ** 2);
      if (F > granica) {
        F = granica;
        naPretach.trwale = d - F / naPretach.sztywnosc;
      }
      if (F > 0) {
        s.fy[i]! += F;
        s.mz[i]! += F * (s.c[i]! * (naPretach.x - s.cx[i]!) - s.s[i]! * (naPretach.y - s.cy[i]!));
      }
    }

    // --- Prędkości, podpory, położenia ---
    if (u.przesuwnaSciana) {
      const m = u.ciala.at(-1)!.nieruchome ? n - 1 : n + 1;
      s.vx[m]! += (dt * s.fx[m]!) / masaSciany;
      s.vx[m]! *= 1 - 20 * dt;
      s.x[m]! += dt * s.vx[m]!;
    }
    for (const q of sprezynujace) if (q) q.v = q.lekkosc * (q.m * q.v - dt * q.k * q.u);
    ile = 0;
    for (let i = 0; i < n; i++) {
      const c = u.ciala[i]!;
      if (!c.blokuje) {
        vfi[i]! += (dt * mfi[i]!) / c.Jx;
        fi[i]! += dt * vfi[i]!;
      }
      if (c.nieruchome) continue;
      s.vx[i]! += dt * s.fx[i]! * lekkosc.x[i]!;
      s.vy[i]! += dt * s.fy[i]! * wM[i]!;
      s.om[i]! += dt * s.mz[i]! * wJ[i]!;

      if (uderzyla[i]) {
        // Część, która już uderzyła o podłogę, traci resztę ruchu w pokruszonych narożach.
        const f = 1 - TLUMIENIE_LEZACEJ * dt;
        s.vx[i]! *= f;
        s.om[i]! *= f;
      }
      if (!uderzyla[i]) {
        const naroze = dotknie(i);
        if (naroze) {
          uderzyla[i] = true;
          if (!bezObciazenia[i]) osiadz(i);
          zapis.chwile.push({ t, rodzaj: 'uderzenie', x: naroze.x, opis: 'Belka uderza o podłogę.' });
        }
      }
      odCzesci = ile;
      if (drga && krokNr > 0) dojdzie = 1e-4 + 4 * dt * (Math.abs(s.vx[i]!) + Math.abs(s.vy[i]!) + Math.abs(s.om[i]!) * promien[i]! + 0.1);
      const cosT = s.c[i]!;
      const sinT = s.s[i]!;
      const X = s.x[i]!;
      const Y = s.y[i]!;
      const cx = s.cx[i]!;
      const cy = s.cy[i]!;
      const zapas = margines - Math.min(0, s.vy[i]!) * dt * 2 + Math.abs(s.om[i]!) * promien[i]! * dt * 2;
      const podpory = wZasiegu[i]!;
      const przejechane = Math.abs(X - startX[i]!);
      const nisko = Y - promien[i]! + H < zapas;
      for (let k = 0; k < c.naroza.length; k++) {
        const q = c.naroza[k]!;
        const px = X + cosT * (q.x - cx) - sinT * (q.y - cy);
        const py = Y + sinT * (q.x - cx) + cosT * (q.y - cy);
        if (nisko && py + H < zapas) {
          dodajKontakt(i, px, py, 0, 1, py + H, TARCIE_PODLOGI, 0, k);
        }
        if (q.y > 0.5 * o.h) continue;
        for (let m = 0; m < podpory.length; m++) {
          const p = podpory[m]!;
          const pod = numery[i]![m]!;
          const klucz = 8 + 11 * pod + k;
          const nadPodpora = py - wierzch(pod);
          const wGlab = p.polowa - Math.abs(px - p.x);
          if (wGlab <= 0 || nadPodpora > zapas || py < -H + 1e-3) continue;
          if (!wlasna[i]![m]) {
            if (krokNr === 0) zaglebienie[i]![m] = Math.max(zaglebienie[i]![m]!, wGlab);
            else if (nadPodpora < 0) dodajKontakt(i, px, py, Math.sign(px - p.x), 0, zaglebienie[i]![m]! - wGlab, TARCIE_PODPORY, 0);
            continue;
          }
          // Naroże nad podporą opiera się na niej, a naroże, które minęło jej wierzch, ślizga się po boku.
          const luz = nadPodpora + zaglebienie[i]![m]!;
          if (krokNr === 0 && luz < 0) zaglebienie[i]![m]! -= luz;
          if (-nadPodpora < wGlab + 0.01 * o.h) dodajKontakt(i, px, py, 0, 1, Math.max(luz, krokNr === 0 ? 0 : -Infinity), p.przesuwna && przejechane < DROGA_WALKA * p.polowa ? TARCIE_WALKA : TARCIE_PODPORY, 0, klucz, pod);
          else dodajKontakt(i, px, py, Math.sign(px - p.x), 0, -wGlab, TARCIE_PODPORY, 0);
        }
      }
      for (let m = 0; m < podpory.length; m++) {
        const p = podpory[m]!;
        const pod = numery[i]![m]!;
        for (let k = -1; k <= 1; k++) {
          const klucz = 8 + 11 * pod + 9 + k;
          const px = p.x + k * p.polowa;
          const py = wierzch(pod) - Math.abs(k) * p.przechyl * p.polowa;
          // Punkt podpory w układzie części.
          const lx = cosT * (px - X) + sinT * (py - Y) + cx;
          const ly = -sinT * (px - X) + cosT * (py - Y) + cy;
          if (lx < c.spod[0] - 1e-9 || lx > c.spod[1] + 1e-9 || ly > 0.5 * o.h || ly < -margines) continue;
          const odKonca = Math.min(lx - c.spod[0], c.spod[1] - lx);
          if (ly > odKonca + 0.02 * o.h || (!wlasna[i]![m] && (k === 0 || odKonca < 0.3 * o.h))) continue;
          const luz = -ly / cosT + zaglebienie[i]![m]!;
          // Podpora z kotwą trzyma też od góry, więc jej położenie początkowe jest zerem w obie strony.
          if (krokNr === 0 && (luz < 0 || (k === 0 && p.kotwiona))) zaglebienie[i]![m]! -= luz;
          const odPodpory = krokNr === 0 ? Math.max(luz, 0) : luz;
          if (k === 0) {
            // Podkładka przechyla się razem z belką, a wałek przenosi tylko siłę pionową.
            dodajKontakt(i, px, py, drga ? -sinT : 0, drga ? cosT : 1, odPodpory, p.przesuwna && przejechane < DROGA_WALKA * p.polowa ? TARCIE_WALKA : TARCIE_PODPORY, p.kotwiona ? 1 : 0, klucz, pod);
            continue;
          }
          dodajKontakt(i, px, py, -sinT, cosT, odPodpory, TARCIE_PODPORY, 0, klucz, pod);
        }
      }
      // Tłok siłownika stoi nad belką, więc miejsce, które naciskał, nie może pójść w górę.
      for (let k = 0; k < c.sily.length; k++) {
        const q = c.sily[k]!;
        if (q.suw === Infinity || bezObciazenia[i]) continue;
        const rx = q.x - cx;
        const ry = q.y - cy;
        const px = X + cosT * rx - sinT * ry;
        const py = Y + sinT * rx + cosT * ry;
        const luz = q.y - py - startSily[i]![k]! - o.predkoscTloka * t;
        if (luz < margines) dodajKontakt(i, px, py, 0, -1, luz, TARCIE_WALKA, 0);
      }
    }

    // Części rozdzielone pęknięciem nie popychają się przez podpory, więc każda uzgadnia się sama. Połączenia wiążą je w jeden układ.
    for (const p of polaczenia) przygotujPolaczenie(p, s, lekkosc, dt);
    for (let k = 0; k < ile; k++) {
      const i = kcialo[k]!;
      const pod = kpod[k]! < 0 ? null : sprezynujace[kpod[k]!]!;
      const [rx, ry, nx, ny] = [krx[k]!, kry[k]!, knx[k]!, kny[k]!];
      const rn = krn[k] = rx * ny - ry * nx;
      const rt = krt[k] = rx * nx + ry * ny;
      const { prowadzona } = u.ciala[i]!;
      kwn[k] = pod || prowadzona ? nx * nx * lekkosc.x[i]! + ny * ny * (wM[i]! + (pod ? pod.lekkosc : 0)) + wJ[i]! * rn * rn : wM[i]! + wJ[i]! * rn * rn;
      kwt[k] = prowadzona ? ny * ny * lekkosc.x[i]! + nx * nx * wM[i]! : wM[i]! + wJ[i]! * rt * rt;
      if (polaczenia.length === 0 || kklucz[k]! < 0) continue;
      const nr = 2 * (i * KLUCZY + kklucz[k]!);
      kln[k] = trwaly(poprzednie[nr]!, wczesniejsze[nr]!);
      klt[k] = trwaly(poprzednie[nr + 1]!, wczesniejsze[nr + 1]!);
      popchnij(k, kln[k]!, klt[k]!);
    }
    if (czesciOsobno) uzgodnijKazdaOsobno({ ile, cialo: kcialo, nx: knx, ny: kny, rn: krn, rt: krt, wn: kwn, wt: kwt, cel: kcel, mi: kmi, obustronny: kobustronny, ln: kln, lt: klt }, s, lekkosc);
    else for (let it = 0; it < iteracje; it++) {
      let brakuje = polaczenia.length === 0 ? Infinity : 0;
      for (const p of polaczenia) brakuje = Math.max(brakuje, rozwiazPolaczenie(p, s, lekkosc));
      for (let k = 0; k < ile; k++) {
        const i = kcialo[k]!;
        const pod = kpod[k]! < 0 ? null : sprezynujace[kpod[k]!]!;
        const nx = knx[k]!;
        const ny = kny[k]!;
        const rn = krn[k]!;
        const rt = krt[k]!;
        const vn = s.vx[i]! * nx + s.vy[i]! * ny + s.om[i]! * rn;
        let dl = (kcel[k]! - vn - (pod ? pod.v * ny : 0)) / kwn[k]!;
        if (!kobustronny[k]) {
          const nowe = Math.max(0, kln[k]! + dl);
          dl = nowe - kln[k]!;
          kln[k] = nowe;
        } else kln[k]! += dl;
        if (Math.abs(dl) * kwn[k]! > brakuje) brakuje = Math.abs(dl) * kwn[k]!;
        s.vx[i]! += dl * nx * lekkosc.x[i]!;
        s.vy[i]! += dl * ny * wM[i]!;
        s.om[i]! += dl * rn * wJ[i]!;
        if (pod) pod.v += dl * ny * pod.lekkosc;
        // Styczna to normalna obrócona o -90 stopni.
        const vt = s.vx[i]! * ny - s.vy[i]! * nx - s.om[i]! * rt;
        const granica = kmi[k]! * Math.abs(kln[k]!);
        const nowe = kwt[k]! > 0 ? Math.min(Math.max(klt[k]! - vt / kwt[k]!, -granica), granica) : 0;
        const dt_ = nowe - klt[k]!;
        klt[k] = nowe;
        s.vx[i]! += dt_ * ny * lekkosc.x[i]!;
        s.vy[i]! -= dt_ * nx * wM[i]!;
        s.om[i]! -= dt_ * rt * wJ[i]!;
      }
      if (brakuje < UZGODNIONE) break;
    }
    if (polaczenia.length > 0) {
      [poprzednie, wczesniejsze] = [wczesniejsze, poprzednie];
      poprzednie.fill(0);
      for (let k = 0; k < ile; k++) {
        if (kklucz[k]! < 0) continue;
        const nr = 2 * (kcialo[k]! * KLUCZY + kklucz[k]!);
        poprzednie[nr] = kln[k]!;
        poprzednie[nr + 1] = klt[k]!;
      }
    }

    for (const q of sprezynujace) if (q) q.u += dt * q.v;
    for (let i = 0; i < n; i++) {
      if (u.ciala[i]!.nieruchome) continue;
      s.x[i]! += dt * s.vx[i]!;
      s.y[i]! += dt * s.vy[i]!;
      s.th[i]! += dt * s.om[i]!;
      if (!bezObciazenia[i] && Math.abs(s.th[i]!) > ZSUWA_SIE) zrzuc(i, t);
      s.c[i] = Math.cos(s.th[i]!);
      s.s[i] = Math.sin(s.th[i]!);
    }
  }
  return zapis;
}

interface KontaktyKroku {
  readonly ile: number;
  readonly cialo: Uint8Array;
  readonly nx: Float64Array;
  readonly ny: Float64Array;
  readonly rn: Float64Array;
  readonly rt: Float64Array;
  readonly wn: Float64Array;
  readonly wt: Float64Array;
  readonly cel: Float64Array;
  readonly mi: Float64Array;
  readonly obustronny: Uint8Array;
  readonly ln: Float64Array;
  readonly lt: Float64Array;
}

function uzgodnijKazdaOsobno({ ile, cialo, nx, ny, rn, rt, wn, wt, cel, mi, obustronny, ln, lt }: KontaktyKroku, s: Stan, lekkosc: Lekkosc): void {
  for (let od = 0, za = 0; od < ile; od = za) {
    const i = cialo[od]!;

    while (za < ile && cialo[za] === i) za++;

    const [lx, ly, lj] = [lekkosc.x[i]!, lekkosc.y[i]!, lekkosc.j[i]!];

    let [vx, vy, om] = [s.vx[i]!, s.vy[i]!, s.om[i]!];

    for (let it = 0; it < ITERACJE; it++) {
      for (let k = od; k < za; k++) {
        const x = nx[k]!;

        const y = ny[k]!;

        const przedtemN = ln[k]!;

        const przedtemT = lt[k]!;

        const zmianaN = (cel[k]! - (vx * x + vy * y + om * rn[k]!)) / wn[k]!;

        const n = obustronny[k] ? przedtemN + zmianaN : Math.max(0, przedtemN + zmianaN);

        const dn = obustronny[k] ? zmianaN : n - przedtemN;

        ln[k] = n;
        vx += dn * x * lx;
        vy += dn * y * ly;
        om += dn * rn[k]! * lj;

        const granica = mi[k]! * Math.abs(n);

        const t = wt[k]! > 0 ? Math.min(Math.max(przedtemT - (vx * y - vy * x - om * rt[k]!) / wt[k]!, -granica), granica) : 0;

        const dt = t - przedtemT;

        lt[k] = t;
        vx += dt * y * lx;
        vy -= dt * x * ly;
        om -= dt * rt[k]! * lj;
      }
    }

    s.vx[i] = vx;
    s.vy[i] = vy;
    s.om[i] = om;
  }
}

/**
 * Pęknięcie w łyżwie na końcu belki. Łyżwa jest osią symetrii, więc po drugiej stronie stoi lustrzane odbicie pękniętej części: obraca się
 * przeciwnie i opada tak samo. Dzięki temu połowa belki pęka jak cała, a siła poprzeczna w osi sama wychodzi zerowa.
 */
function odbijWLyzwie(s: Stan, z: Zlacze, n: number): void {
  const [belka, odbicie] = z.lewa === n ? [z.prawa, n] : [z.lewa, n + 1];
  s.cx[odbicie] = 2 * z.x - s.cx[belka]!;
  s.cy[odbicie] = s.cy[belka]!;
  s.x[odbicie] = 2 * z.x - s.x[belka]!;
  s.y[odbicie] = s.y[belka]!;
  s.th[odbicie] = -s.th[belka]!;
  s.c[odbicie] = s.c[belka]!;
  s.s[odbicie] = -s.s[belka]!;
  s.vx[odbicie] = -s.vx[belka]!;
  s.vy[odbicie] = s.vy[belka]!;
  s.om[odbicie] = -s.om[belka]!;
}

interface Zderzenie {
  /** Głębiej siła już nie rośnie, bo naroże się kruszy, i to wciśnięcie zostaje. */
  najglebiej: number;
  K: number;
  c: number;
  /** Naroża obu części przeciwnie do ruchu wskazówek. */
  obrysy: [Naroza, Naroza];
  /** O ile naroże było już w środku, gdy zaczęliśmy sprawdzać. Tylko maleje. */
  luz: [Float64Array, Float64Array];
}
type Naroza = Cialo['naroza'];

/** Sprężyna na tyle twarda, że naroże wchodzi w drugą część o milimetry, i na tyle miękka, że krok czasu ją nadąża. */
const CZESTOSC_ZDERZENIA = 1500;

function przygotujZderzenie(a: Cialo | undefined, b: Cialo | undefined): Zderzenie | null {
  if (!a || !b) return null;
  const m = 1 / ((a.nieruchome ? 0 : 4 / a.masa) + (b.nieruchome ? 0 : 4 / b.masa) + 1e-12);
  const K = m * CZESTOSC_ZDERZENIA ** 2;
  const obrysy: [Naroza, Naroza] = [otoczka(a.naroza), otoczka(b.naroza)];
  return { najglebiej: 0.01, K, c: m * CZESTOSC_ZDERZENIA, obrysy, luz: [new Float64Array(obrysy[0].length).fill(Infinity), new Float64Array(obrysy[1].length).fill(Infinity)] };
}

/** Otoczka wypukła przeciwnie do ruchu wskazówek (A. M. Andrew). */
function otoczka(punkty: Naroza): Naroza {
  const p = [...punkty].sort((a, b) => a.x - b.x || a.y - b.y);
  const polowa = (kolejne: Naroza): Naroza => {
    const w: Naroza = [];
    for (const q of kolejne) {
      while (w.length > 1 && (w.at(-1)!.x - w.at(-2)!.x) * (q.y - w.at(-2)!.y) - (w.at(-1)!.y - w.at(-2)!.y) * (q.x - w.at(-2)!.x) <= 1e-12) w.pop();
      w.push(q);
    }
    return w.slice(0, -1);
  };
  return [...polowa(p), ...polowa(p.toReversed())];
}

/** Dwie części, które zsunęły się z siebie wzdłuż rysy: naroża jednej odpychają się od ścian drugiej. Zwraca energię sprężystą. */
function zderzenie(s: Stan, a: number, b: number, z: Zderzenie | null): number {
  if (!z) return 0;
  let energia = 0;
  for (let strona = 0; strona < 2; strona++) {
    const [i, j] = strona === 0 ? [a, b] : [b, a];
    const punkty = z.obrysy[strona]!;
    const sciany = z.obrysy[1 - strona]!;
    const luz = z.luz[strona]!;
    for (let k = 0; k < punkty.length; k++) {
      const rx = punkty[k]!.x - s.cx[i]!;
      const ry = punkty[k]!.y - s.cy[i]!;
      const px = s.x[i]! + s.c[i]! * rx - s.s[i]! * ry;
      const py = s.y[i]! + s.s[i]! * rx + s.c[i]! * ry;
      const lx = s.c[j]! * (px - s.x[j]!) + s.s[j]! * (py - s.y[j]!) + s.cx[j]!;
      const ly = -s.s[j]! * (px - s.x[j]!) + s.c[j]! * (py - s.y[j]!) + s.cy[j]!;
      let wGlab = Infinity;
      let nx = 0;
      let ny = 0;
      for (let m = 0; m < sciany.length && wGlab > 0; m++) {
        const p = sciany[m]!;
        const q = sciany[(m + 1) % sciany.length]!;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const dl = Math.sqrt(dx * dx + dy * dy);
        const d = (dx * (ly - p.y) - dy * (lx - p.x)) / dl;
        if (d < wGlab) {
          wGlab = d;
          nx = dy / dl;
          ny = -dx / dl;
        }
      }
      if (wGlab <= 0) {
        luz[k] = 0;
        continue;
      }
      if (luz[k]! > wGlab) luz[k] = wGlab;
      let d = wGlab - luz[k]!;
      if (d <= 0) continue;
      if (d > z.najglebiej) {
        d = z.najglebiej;
        luz[k] = wGlab - d;
      }
      const gx = s.c[j]! * nx - s.s[j]! * ny;
      const gy = s.s[j]! * nx + s.c[j]! * ny;
      const rix = px - s.x[i]!;
      const riy = py - s.y[i]!;
      const rjx = px - s.x[j]!;
      const rjy = py - s.y[j]!;
      const vx = s.vx[i]! - s.om[i]! * riy - s.vx[j]! + s.om[j]! * rjy;
      const vy = s.vy[i]! + s.om[i]! * rix - s.vy[j]! - s.om[j]! * rjx;
      const N = Math.max(0, z.K * d - z.c * (vx * gx + vy * gy));
      const vt = vx * gy - vy * gx;
      const T = -Math.sign(vt) * Math.min(0.5 * N, z.c * Math.abs(vt));
      const fx = N * gx + T * gy;
      const fy = N * gy - T * gx;
      energia += (z.K * d * d) / 2;
      s.fx[i]! += fx;
      s.fy[i]! += fy;
      s.mz[i]! += rix * fy - riy * fx;
      s.fx[j]! -= fx;
      s.fy[j]! -= fy;
      s.mz[j]! -= rjx * fy - rjy * fx;
    }
  }
  return energia;
}

/** Część siły tłoka, gdy belka uciekła spod niego o `d`. Rama prasy jest sprężyną o skoku `suw`, nieskończonym dla stałej siły. */
const silaTloka = (suw: number, d: number): number => (suw === Infinity ? 1 : Math.min(1, Math.max(0, 1 - d / suw)));
const pracaTloka = (suw: number, d: number): number => (suw === Infinity || d <= 0 ? d : Math.min(d, suw) - Math.min(d, suw) ** 2 / (2 * suw));

const gasnie = (t: number): number => Math.max(0, 1 - t / CZAS_ODBICIA);

/** O ile opadł punkt części, m. */
function opuszczenie(s: Stan, i: number, x: number, y: number): number {
  const rx = x - s.cx[i]!;
  const ry = y - s.cy[i]!;
  return y - (s.y[i]! + s.s[i]! * rx + s.c[i]! * ry);
}

/**
 * Przez ostatnie 0,15 s nic nie przesunęło się o więcej niż 0,2% wysokości belki. Na początku belka rusza powoli, więc pierwszych chwil nie liczymy.
 * @param drga belka może kołysać się na sprężynie albo na przegubie i wrócić w to samo miejsce, więc patrzymy też w środek tego czasu
 */
function spoczywa(z: Zapis, klatka: number, { krok, naKlatke, h }: OpcjeCalkowania, drga: boolean): boolean {
  const okno = Math.ceil(0.15 / (krok * naKlatke));
  if (klatka < 3 * okno) return false;
  const b = klatka - 1;
  return (drga ? [b - okno, b - Math.round(0.7 * okno), b - Math.round(0.35 * okno)] : [b - okno]).every((a) => z.ruch.every((r) => Math.abs(r[4 * b]! - r[4 * a]!) + Math.abs(r[4 * b + 1]! - r[4 * a + 1]!) < 2e-3 * h
    && Math.abs(r[4 * b + 2]! - r[4 * a + 2]!) < 5e-4 && Math.abs(r[4 * b + 3]! - r[4 * a + 3]!) < 2e-4));
}
