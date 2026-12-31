/**
 * Jak słup wygina się pod siłami. Kształt od obciążeń i postać wyboczenia liczy silnik układów, a tutaj są tylko składane: ugięcie sprężyste rośnie
 * o mnożnik 1/(1 − k/k_kr), a do tego dochodzi krzywizna, z którą słup wyszedł z budowy, w kształcie wyboczenia.
 */
import { osOdksztalcona, wyboczenie, zlozStany, type SlupUkladu } from '@strzemie/uklady';

/** Na tyle części dzieli się wysokość słupa. */
export const CZESCI = 24;

export interface Ksztalt {
  /** Mnożnik krytyczny sił zestawu. null = słup nie jest ściskany. */
  krytyczny: number | null;
  /** Przesunięcia osi w `CZESCI + 1` miejscach od dołu przy mnożniku `k`, m, bez powiększenia. */
  przy(k: number): Float32Array;
}

const pamiec = new WeakMap<SlupUkladu['rama'], Map<number, Ksztalt>>();
export function ksztalt(s: SlupUkladu, nr: number): Ksztalt {
  let wedlug = pamiec.get(s.rama);
  if (!wedlug) pamiec.set(s.rama, (wedlug = new Map<number, Ksztalt>()));
  let k = wedlug.get(nr);
  if (!k) wedlug.set(nr, (k = policz(s, nr)));
  return k;
}

/** Przesunięcia całego ciągu prętów słupa, liczone od jego podstawy, m. */
function osSlupa({ rama, prety }: SlupUkladu, wynik: Parameters<typeof osOdksztalcona>[0], stan: Parameters<typeof osOdksztalcona>[1]): Float32Array {
  const numery = prety.map((id) => rama.model.numerPreta.get(id)!);
  const dlugosci = numery.map((nr) => rama.model.prety[nr]!.L);
  const L = dlugosci.reduce((a, b) => a + b, 0);
  const GESTO = 48;
  const osie = numery.map((nr) => osOdksztalcona(wynik, stan, nr, GESTO));
  const wynikowe = new Float32Array(3 * (CZESCI + 1));
  for (let i = 0; i <= CZESCI; i++) {
    let x = (i / CZESCI) * L;
    let j = 0;
    while (j < dlugosci.length - 1 && x > dlugosci[j]! + 1e-9) x -= dlugosci[j++]!;
    const t = Math.min(Math.max((x / dlugosci[j]!) * GESTO, 0), GESTO);
    const a = Math.min(Math.floor(t), GESTO - 1);
    for (let os = 0; os < 3; os++) wynikowe[3 * i + os] = osie[j]![3 * a + os]! + (osie[j]![3 * (a + 1) + os]! - osie[j]![3 * a + os]!) * (t - a);
  }
  // Rama przesuwa też podstawę słupa z wyższego piętra, a na obrazie słup stoi w miejscu.
  const [x0, y0, z0] = wynikowe;
  for (let i = 0; i < wynikowe.length; i += 3) { wynikowe[i]! -= x0!; wynikowe[i + 1]! -= y0!; wynikowe[i + 2]! -= z0!; }
  return wynikowe;
}

function policz(s: SlupUkladu, nr: number): Ksztalt {
  const { rama, mnozniki, wynik } = s;
  const m = mnozniki[nr]!;
  const { mnoznik: krytyczny, postac } = wyboczenie(rama, m, { elementy: [] });
  const odSil = osSlupa(s, rama, zlozStany(rama.stany, m)).map((v) => v / 1000);
  const { kierunki } = wynik.zestawy[nr]!;
  const ei = Math.max(kierunki.pion.mimosrody.ei, kierunki.bok.mimosrody.ei) / 1000;
  let krzywo = new Float32Array(3 * (CZESCI + 1));
  if (postac) {
    const p = osSlupa(s, postac.wynik, postac.stan);
    const naj = Math.max(...p.map(Math.abs));
    // Postać nie ma znaku. Słup wygina się w tę stronę, w którą już ciągną go siły, a gdy nie ciągną, w prawo i ku patrzącemu.
    const wPoziomie = (f: (v: number, i: number) => number) => p.reduce((suma, v, i) => (i % 3 === 1 ? suma : suma + f(v, i)), 0);
    const [razem, sama, sily] = [wPoziomie((v, i) => v * odSil[i]!), Math.sqrt(wPoziomie((v) => v * v)), Math.sqrt(wPoziomie((_, i) => odSil[i]! ** 2))];
    const zgodnie = (Math.abs(razem) > 0.05 * sama * sily ? razem : wPoziomie((v) => v)) >= 0 ? 1 : -1;
    if (naj > 1e-9) krzywo = p.map((v) => (zgodnie * ei * v) / naj);
  }
  return {
    krytyczny,
    przy(k) {
      const razy = krytyczny === null ? 1 : 1 / Math.max(1 - k / krytyczny, 0.004);
      return odSil.map((v, i) => k * v * razy + krzywo[i]! * (razy - (krytyczny === null ? 0 : 1)));
    },
  };
}

/** Słup, który krzywi się pod siłami z zadania, ma na obrazie wychylenie najwyżej takiej części swojej wysokości. */
const NA_OBRAZIE = 0.03;
/** Powiększenie z szeregu 1, 2, 5, 10. Zależy od kształtu przy 100% sił, więc większe obciążenie zawsze wygląda na większe wygięcie. */
export function powiekszenie(k: Ksztalt, L: number): number {
  const p = k.przy(1);
  let naj = 0;
  for (let i = 0; i < p.length; i += 3) naj = Math.max(naj, Math.hypot(p[i]!, p[i + 2]!));
  if (naj < 1e-7) return 1;
  const chce = (NA_OBRAZIE * L) / naj;
  const rzad = 10 ** Math.floor(Math.log10(Math.max(chce, 1)));
  return Math.min(Math.max(1, ...[1, 2, 5].map((c) => c * rzad).filter((c) => c <= chce)), 200);
}
/** Dalej niż na tyle wysokości słup się na obrazie nie wychyla, bo wyszedłby poza ekran. Zbliża się do tej granicy coraz wolniej. */
const NAJDALEJ = 0.16;
export function naObrazie(p: Float32Array, skala: number, L: number): Float32Array {
  let naj = 0;
  for (let i = 0; i < p.length; i += 3) naj = Math.max(naj, Math.hypot(p[i]!, p[i + 2]!));
  const chce = naj * skala;
  const [prog, granica] = [0.5 * NAJDALEJ * L, NAJDALEJ * L];
  const ile = chce <= prog ? skala : ((prog + (granica - prog) * (1 - Math.exp(-(chce - prog) / (granica - prog)))) / naj);
  // Skrócenie słupa nie jest powiększane, bo wyglądałoby na zapadanie się w ziemię.
  return p.map((v, i) => (i % 3 === 1 ? v : v * ile));
}
