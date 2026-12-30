/**
 * Symetryczna macierz układu w profilu: z każdego wiersza dolnego trójkąta trzymamy wyrazy od pierwszego niezerowego do przekątnej.
 * Rozkład LDLᵀ nie wychodzi poza profil, więc o czasie decyduje kolejność węzłów.
 */

export interface Profil {
  n: number;
  /** Kolumna pierwszego wyrazu każdego wiersza. */
  od: Int32Array;
  /** Gdzie w tablicy leżałby wyraz z kolumny zero: wyraz (i, j) ma adres `adres[i] + j`. */
  adres: Int32Array;
  dlugosc: number;
}

/** @param od pierwsza kolumna każdego wiersza, z którą jest on połączony */
export function profil(od: Int32Array): Profil {
  const n = od.length;
  const adres = new Int32Array(n);
  let dlugosc = 0;
  for (let i = 0; i < n; i++) {
    adres[i] = dlugosc - od[i]!;
    dlugosc += i - od[i]! + 1;
  }
  return { n, od, adres, dlugosc };
}

/** Dodaje macierz elementu. @param nr numer równania każdego stopnia swobody, -1 = ruch zablokowany */
export function dodajElement(K: Float64Array, { adres }: Profil, nr: Int32Array, od: number, k: Float64Array, m: number): void {
  for (let i = 0; i < m; i++) {
    const r = nr[od + i]!;
    if (r < 0) continue;
    for (let j = 0; j < m; j++) {
      const c = nr[od + j]!;
      if (c >= 0 && c <= r) K[adres[r]! + c]! += k[i * m + j]!;
    }
  }
}

/** Suma iloczynów wyrazów leżących po kolei. Cztery sumy naraz, bo jedna czekałaby na każde poprzednie dodawanie. */
function suma(K: Float64Array, a: number, b: number, ile: number): number {
  let [s0, s1, s2, s3] = [0, 0, 0, 0];
  const pelne = ile & ~3;
  let k = 0;
  for (; k < pelne; k += 4) {
    s0 += K[a + k]! * K[b + k]!;
    s1 += K[a + k + 1]! * K[b + k + 1]!;
    s2 += K[a + k + 2]! * K[b + k + 2]!;
    s3 += K[a + k + 3]! * K[b + k + 3]!;
  }
  for (; k < ile; k++) s0 += K[a + k]! * K[b + k]!;
  return s0 + s1 + (s2 + s3);
}

export interface Rozklad {
  profil: Profil;
  /** Pod przekątną L, a na niej to, co było w macierzy. */
  L: Float64Array;
  /** Odwrotności D. Zero w kolumnie, której nic nie podpiera. */
  odwrotnosci: Float64Array;
  /** Równania, w których z przekątnej nic nie zostało: ruchy bez oporu. */
  zerowe: number[];
}

/**
 * Rozkład w miejscu, `K` zostaje nadpisane.
 * @param wzorce sztywność, jakiej można się spodziewać w każdym równaniu. Sama przekątna nie wystarcza, bo gdy ruchu nic nie trzyma, też jest szumem
 * @param prog jaka część tej sztywności to jeszcze zero
 */
export function rozloz(K: Float64Array, p: Profil, wzorce: Float64Array, prog: number): Rozklad {
  const { n, od, adres } = p;
  const odwrotnosci = new Float64Array(n);
  const zerowe: number[] = [];
  for (let i = 0; i < n; i++) {
    const [oi, ai] = [od[i]!, adres[i]!];
    for (let j = oi + 1; j < i; j++) {
      const pocz = Math.max(oi, od[j]!);
      if (pocz < j) K[ai + j]! -= suma(K, ai + pocz, adres[j]! + pocz, j - pocz);
    }
    const pelna = K[ai + i]!;
    let d = pelna;
    for (let j = oi; j < i; j++) {
      const g = K[ai + j]!;
      const l = g * odwrotnosci[j]!;
      d -= l * g;
      K[ai + j] = l;
    }
    const zostalo = d / Math.max(pelna, wzorce[i]!);
    if (zostalo <= prog) zerowe.push(i);
    else odwrotnosci[i] = 1 / d;
  }
  return { profil: p, L: K, odwrotnosci, zerowe };
}

/**
 * Ile ujemnych wyrazów zostaje na przekątnej po rozkładzie, w miejscu. Tyle samo ujemnych wartości własnych ma macierz (Sylvester),
 * a gdy sztywność maleje od ściskania, tyle postaci wyboczenia układ ma już za sobą. Obok logarytm wartości bezwzględnej wyznacznika.
 */
export function ileUjemnych(K: Float64Array, p: Profil): { ujemne: number; logarytm: number } {
  const { n, od, adres } = p;
  const przekatna = new Float64Array(n);
  let [ujemne, logarytm] = [0, 0];
  for (let i = 0; i < n; i++) {
    const [oi, ai] = [od[i]!, adres[i]!];
    for (let j = oi + 1; j < i; j++) {
      const pocz = Math.max(oi, od[j]!);
      if (pocz < j) K[ai + j]! -= suma(K, ai + pocz, adres[j]! + pocz, j - pocz);
    }
    const pelna = K[ai + i]!;
    let d = pelna;
    for (let j = oi; j < i; j++) {
      const g = K[ai + j]!;
      d -= (g * g) / przekatna[j]!;
      K[ai + j] = g / przekatna[j]!;
    }
    // Zero na przekątnej to dokładnie siła krytyczna. Zaliczamy je do ujemnych i liczymy dalej.
    if (d <= 0) ujemne++;
    przekatna[i] = d === 0 ? -1e-14 * (Math.abs(pelna) || 1) : d;
    logarytm += Math.log(Math.abs(przekatna[i]!));
  }
  return { ujemne, logarytm };
}

/** Rozwiązuje układ w miejscu. */
export function rozwiaz({ profil: { n, od, adres }, L, odwrotnosci }: Rozklad, x: Float64Array): Float64Array {
  for (let i = 0; i < n; i++) {
    let s = x[i]!;
    for (let j = od[i]!, a = adres[i]!; j < i; j++) s -= L[a + j]! * x[j]!;
    x[i] = s;
  }
  for (let i = 0; i < n; i++) x[i]! *= odwrotnosci[i]!;
  cofnij({ n, od, adres }, L, x);
  return x;
}

function cofnij({ n, od, adres }: Pick<Profil, 'n' | 'od' | 'adres'>, L: Float64Array, x: Float64Array): void {
  for (let i = n - 1; i > 0; i--) {
    const v = x[i]!;
    if (v === 0) continue;
    for (let j = od[i]!, a = adres[i]!; j < i; j++) x[j]! -= L[a + j]! * v;
  }
}

/** Iloczyn macierzy układu i wektora. */
function razy({ n, od, adres }: Profil, K: Float64Array, x: Float64Array): Float64Array {
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = adres[i]!;
    let s = K[a + i]! * x[i]!;
    for (let j = od[i]!; j < i; j++) {
      s += K[a + j]! * x[j]!;
      y[j]! += K[a + j]! * x[i]!;
    }
    y[i]! += s;
  }
  return y;
}

/**
 * Baza ruchów, przy których układ nie stawia oporu. Mała liczba na przekątnej to dopiero podejrzenie, bo po drodze mogła się w niej zebrać
 * niedokładność. Dlatego dla każdego podejrzanego równania liczymy ruch, który przy nim najmniej kosztuje, a potem energię tych ruchów
 * z macierzy sprzed rozkładu.
 * @param rozklad z progiem, który wyłapuje podejrzane równania, @param prog jaka część zwykłej sztywności to jeszcze zero
 */
export function ruchyBezOporu(K: Float64Array, rozklad: Rozklad, wzorce: Float64Array, prog: number): Float64Array[] {
  const { profil: p, zerowe } = rozklad;
  if (zerowe.length === 0) return [];
  const X = zerowe.map((i) => {
    const x = new Float64Array(p.n);
    for (let r = 0; r < p.n; r++) {
      const [w, k] = r > i ? [r, i] : [i, r];
      if (k >= p.od[w]!) x[r] = -K[p.adres[w]! + k]!;
    }
    for (const z of zerowe) x[z] = 0;
    rozwiaz(rozklad, x);
    x[i] = 1;
    return x;
  });
  const KX = X.map((x) => razy(p, K, x));
  const iloczyn = (a: Float64Array, b: Float64Array, waga?: Float64Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * b[i]! * (waga ? waga[i]! : 1); return s; };
  // Zagadnienie własne A·c = λ·B·c, gdzie B mierzy wielkość ruchu, sprowadzone do zwykłego rozkładem B = R·Rᵀ.
  const n = X.length;
  const cholesky = X.map((x, i) => X.map((y, j) => (j <= i ? iloczyn(x, y, wzorce) : 0)));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = cholesky[i]![j]!;
      for (let k = 0; k < j; k++) s -= cholesky[i]![k]! * cholesky[j]![k]!;
      cholesky[i]![j] = i === j ? Math.sqrt(s) : s / cholesky[j]![j]!;
    }
  }
  /** Wiersze R⁻¹. */
  const odwrotna = X.map((_, i) => {
    const w = X.map(() => 0);
    w[i] = 1;
    for (let r = i; r < n; r++) {
      let s = r === i ? 1 : 0;
      for (let k = i; k < r; k++) s -= cholesky[r]![k]! * w[k]!;
      w[r] = s / cholesky[r]![r]!;
    }
    return w;
  });
  const A = X.map((x) => KX.map((y) => iloczyn(x, y)));
  const C = X.map((_, a) => X.map((__, b) => A.reduce((s, w, i) => s + w.reduce((t, v, j) => t + v * odwrotna[i]![a]! * odwrotna[j]![b]!, 0), 0)));
  const zloz = (c: readonly number[]): Float64Array => {
    const x = new Float64Array(p.n);
    c.forEach((v, k) => { for (let i = 0; i < p.n; i++) x[i]! += v * X[k]![i]!; });
    return x;
  };
  const miekkie = wlasne(C).filter(({ wartosc }) => wartosc < prog).map(({ wektor }) => X.map((_, i) => wektor.reduce((s, v, k) => s + v * odwrotna[i]![k]!, 0))).filter((c) => {
    // Długi łańcuch prętów też ma małą energię na wszystkie węzły razem, więc porównujemy ją z największym pojedynczym ruchem.
    const x = zloz(c);
    let naj = 0;
    for (let i = 0; i < x.length; i++) naj = Math.max(naj, wzorce[i]! * x[i]! * x[i]!);
    return iloczyn(x, razy(p, K, x)) < prog * naj;
  });
  return rozdziel(miekkie).map(zloz);
}

/** Ta sama przestrzeń, ale każdy wektor ma jedynkę tam, gdzie pozostałe mają zero. Ruchy różnych części konstrukcji przestają się mieszać. */
function rozdziel(wektory: number[][]): number[][] {
  const m = wektory.map((w) => [...w]);
  const zajete = new Set<number>();
  m.forEach((w, r) => {
    const g = w.reduce((naj, v, i) => (!zajete.has(i) && (naj < 0 || Math.abs(v) > Math.abs(w[naj]!)) ? i : naj), -1);
    zajete.add(g);
    const p = w[g]!;
    for (let j = 0; j < w.length; j++) w[j]! /= p;
    m.forEach((q, i) => { if (i !== r) { const c = q[g]!; for (let j = 0; j < q.length; j++) q[j]! -= c * w[j]!; } });
  });
  return m;
}

/** Wartości i wektory własne małej macierzy symetrycznej, metoda Jacobiego. */
export function wlasne(m: number[][]): { wartosc: number; wektor: number[] }[] {
  const n = m.length;
  const a = m.map((w) => [...w]);
  const v = a.map((_, i) => a.map((__, j) => Number(i === j)));
  for (let obieg = 0; obieg < 30; obieg++) {
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        if (a[p]![q] === 0) continue;
        const t = Math.atan2(2 * a[p]![q]!, a[q]![q]! - a[p]![p]!) / 2;
        const [c, s] = [Math.cos(t), Math.sin(t)];
        for (let k = 0; k < n; k++) [a[k]![p], a[k]![q]] = [c * a[k]![p]! - s * a[k]![q]!, s * a[k]![p]! + c * a[k]![q]!];
        for (let k = 0; k < n; k++) [a[p]![k], a[q]![k]] = [c * a[p]![k]! - s * a[q]![k]!, s * a[p]![k]! + c * a[q]![k]!];
        for (let k = 0; k < n; k++) [v[k]![p], v[k]![q]] = [c * v[k]![p]! - s * v[k]![q]!, s * v[k]![p]! + c * v[k]![q]!];
      }
    }
  }
  return a.map((_, i) => ({ wartosc: a[i]![i]!, wektor: v.map((w) => w[i]!) }));
}

/** Kolejność węzłów, przy której profil jest mały: odwrócona Cuthilla-McKee, z najlepszego z kilku początków. */
export function kolejnosc(sasiedzi: readonly (readonly number[])[]): Int32Array {
  const n = sasiedzi.length;
  const stopien = (i: number) => sasiedzi[i]!.length;
  /** Węzły w kolejności odległości od `start`, razem z najdalszą warstwą. */
  const obejdz = (start: number, zajete: Uint8Array): { lista: number[]; ostatnia: number } => {
    const lista = [start];
    zajete[start] = 1;
    let [poczatek, ostatnia] = [0, 0];
    while (poczatek < lista.length) {
      const koniec = lista.length;
      ostatnia = poczatek;
      for (; poczatek < koniec; poczatek++) {
        const nowe = sasiedzi[lista[poczatek]!]!.filter((j) => !zajete[j]);
        for (const j of nowe) zajete[j] = 1;
        lista.push(...nowe.sort((a, b) => stopien(a) - stopien(b)));
      }
    }
    return { lista, ostatnia };
  };
  const wielkosc = (lista: readonly number[]): number => {
    const miejsce = new Map(lista.map((v, i) => [v, i]));
    return lista.reduce((s, v, i) => s + i - sasiedzi[v]!.reduce((m, w) => Math.min(m, miejsce.get(w)!), i), 0);
  };
  const wynik: number[] = [];
  const widziane = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    if (widziane[s]) continue;
    let start = s;
    let naj: number[] | null = null;
    let najmniej = Infinity;
    for (let proba = 0; proba < 4; proba++) {
      const zajete = widziane.slice();
      const { lista, ostatnia } = obejdz(start, zajete);
      const odwrocona = lista.toReversed();
      const w = wielkosc(odwrocona);
      if (w < najmniej) [naj, najmniej] = [odwrocona, w];
      start = lista.slice(ostatnia).reduce((a, b) => (stopien(b) < stopien(a) ? b : a));
    }
    for (const v of naj!) widziane[v] = 1;
    wynik.push(...naj!);
  }
  return Int32Array.from(wynik);
}
