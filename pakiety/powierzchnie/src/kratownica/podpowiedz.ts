/**
 * Kratownica na początek, z naprężeń sprężystej ściany. Ma być taka, jaką narysowałby ktoś po obejrzeniu trajektorii, i ma dać się poprawić.
 *
 * 1. Węzły kandydaci: podpory, wypadkowe obciążeń oraz środki stref ściskanych i rozciąganych w przekrojach ściany.
 * 2. Pręty kandydaci: wszystkie między nimi, które mieszczą się w betonie.
 * 3. Wybór: najmniejsza suma siła × długość, przy czym pręt niezgodny z kierunkiem naprężeń kosztuje więcej, a każdy pręt kosztuje też sam z siebie.
 *    To program liniowy, więc rozwiązanie jest najlepsze z możliwych i zawsze to samo.
 */
import { glowne, poleNaprezen, type PoleNaprezen } from '../pole.ts';
import { nitki } from '../linie.ts';
import { CIEZAR, type Kratownica, type Punkt, type Tarcza, type WezelKratownicy } from '../schemat.ts';
import { naKrawedzi, strona, wBetonie, zakresNaKrawedzi, type Krawedz } from '../siatka/index.ts';
import type { PoliczonaTarcza, StanTarczy } from '../tarcza.ts';
import type { RozkladReakcji } from '../mes/wspolne.ts';
import { rozwiazPelny } from '../mes/rownania.ts';
import { policzKratownice, wScianie } from './policz.ts';

/** O ile drożej kosztuje pręt w poprzek kierunku naprężeń. */
const KARA_ZA_KIERUNEK = 5;
/** Krzyżulec jest z betonu, który i tak tam jest, a ściąg z prętów, które trzeba dołożyć. */
const KOSZT_KRZYZULCA = 0.6;
/** O ile drożej kosztuje ściąg ukośny. Siatka w ścianie jest pozioma i pionowa. */
const KARA_ZA_UKOS = 4;
/** Koszt samego pręta, niezależny od siły, jako część kosztu przeniesienia całego obciążenia przez mniejszy wymiar ściany. Większy = mniej prętów. */
const KOSZT_PRETA = { tani: 0.1, drogi: 0.5 } as const;
/** Ile razy poprawiamy wybór, żeby koszt pręta nie zależał od jego siły. */
const POPRAWEK = 7;
/** Pręty słabsze niż ta część obciążenia odpadają, jeśli kratownica bez nich stoi. */
const ZA_SLABY = 0.03;
/** Ile równowagi wolno stracić na odrzuconych prętach, jako część obciążenia. Trochę mniej niż 1%, od którego kratownica dostaje uwagę. */
const DOKLADNIE = 0.008;
/** O ile drożej kosztuje reakcja inna niż w sprężystej ścianie. Bez tego kratownica ściany ciągłej rozpadłaby się na osobne przęsła. */
const KARA_ZA_REAKCJE = 4;
const NAJWIECEJ_WEZLOW = 70;

interface Kandydat extends Punkt {
  na: string[];
  waga: number;
  /** Reakcja sprężystej ściany, która przypada na ten węzeł, kN. */
  reakcja?: Punkt;
}

export function podpowiedzKratownice(w: PoliczonaTarcza, stan: StanTarczy, mnozniki: readonly number[]): Kratownica | null {
  const { dokument: p, siatka } = w;
  const pole = poleNaprezen(w, stan);
  const [xs, ys] = [p.obrys.map((n) => n.x), p.obrys.map((n) => n.y)];
  const wymiar = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  // Oś prętów leży w środku pasa o wysokości 0,12 mniejszego wymiaru, tak jak zaleca się zbroić belki-ściany.
  const glebokosc = Math.min(0.25, Math.max(0.06 * wymiar, (p.zbrojenie.otulina + p.zbrojenie.srednica) / 1000));
  const stale = wezlyStale(w, stan, mnozniki, pole, glebokosc, wymiar);
  if (stale.length < 2) return null;
  // Węzły ze stref naprężeń dają kratownicę bliższą trajektoriom, a węzły na liniach prętów prostszą. Która jest lepsza, zależy od miejsca otworu.
  const propozycje = ([[srodkiStref(p, pole, stale, glebokosc, wymiar), KOSZT_PRETA.tani], [naLiniachPretow(p, stale, glebokosc), KOSZT_PRETA.drogi]] as const).flatMap(([wolne, koszt]) => {
    const k = wybierzPrety(p, siatka.krawedzie, pole, [...stale, ...wolne], wymiar, mnozniki, koszt);
    if (!k) return [];
    // Węzły stałe stoją zawsze na początku, więc ich numery się nie zmieniają.
    const prosta = uprosc(p, siatka.krawedzie, pole, k, wymiar, mnozniki, new Map(stale.flatMap((v, i) => (v.reakcja ? [[`K${i + 1}`, v.reakcja] as const] : []))));
    return [{ k: prosta, ocena: ocen(p, mnozniki, prosta) }];
  });
  return propozycje.sort((a, b) => a.ocena - b.ocena)[0]?.k ?? null;
}

/** Każdy pręt waży w ocenie tyle, co ta część stali. Student ma zobaczyć drogę siły, a nie plątaninę. */
const WAGA_PRETA = 0.1;
/** Każda uwaga, na przykład o zbyt płaskim krzyżulcu, waży mniej niż pręt, więc rozstrzyga tylko między podobnymi. */
const WAGA_UWAGI = 0.03;
/** Stal i beton razem: krzyżulec z dużą siłą też jest gorszy, choć nie ma w nim stali. */
function ocen(p: Tarcza, mnozniki: readonly number[], k: Kratownica): number {
  const { prety, uwagi } = policzKratownice(p, mnozniki, k);
  const praca = prety.reduce((s, r) => s + Math.abs(r.N) * r.dlugosc * (r.N > 0 ? 1 : KOSZT_KRZYZULCA), 0);
  return praca * (1 + WAGA_PRETA * prety.length + WAGA_UWAGI * uwagi.length);
}

/** Węzły na przecięciach linii, wzdłuż których naprawdę kładzie się pręty: przy krawędziach ściany i wokół otworów, a do tego przez podpory i siły. */
function naLiniachPretow(p: Tarcza, stale: readonly Kandydat[], glebokosc: number): Kandydat[] {
  const linie = (os: 'x' | 'y'): number[] => {
    const obrys = [...new Set(p.obrys.map((n) => n[os]))].sort((a, b) => a - b);
    const otwory = p.otwory.map((o) => {
      const v = o.ksztalt === 'kolo' ? [o[os] - o.r, o[os] + o.r] : o.naroza.map((n) => n[os]);
      return [Math.min(...v), Math.max(...v)] as const;
    });
    const brzegi = [...obrys, ...otwory.flat()];
    // Do najbliższego równoległego brzegu: w nadprożu mieszczą się dwie linie, a nie jedna w środku.
    const odsun = (v: number, strona: 1 | -1): number => v + strona * Math.min(glebokosc, CZESC_PASA * Math.min(...brzegi.filter((q) => strona * (q - v) > 1e-6).map((q) => strona * (q - v))));
    const przy = [
      ...obrys.slice(0, -1).map((v) => odsun(v, 1)), ...obrys.slice(1).map((v) => odsun(v, -1)), ...otwory.flatMap(([a, b]) => [odsun(a, -1), odsun(b, 1)]),
    ];
    return [...stale.map((v) => v[os]), ...przy].reduce<number[]>((l, v) => (l.some((q) => Math.abs(q - v) < 0.3 * glebokosc) ? l : [...l, v]), []);
  };
  const y = linie('y');
  return linie('x').flatMap((a) => y.map((b): Kandydat => ({ x: a, y: b, na: [], waga: 0 })))
    .filter((q) => wBetonie(p, q) && stale.every((v) => Math.hypot(v.x - q.x, v.y - q.y) >= 0.3 * glebokosc)).slice(0, NAJWIECEJ_WEZLOW - stale.length);
}

/**
 * Im mniej węzłów, tym mniej prętów. Zdejmuje po jednym wolnym węźle i układa kratownicę z pozostałych, dopóki robi się lepsza.
 * Pierwszy wybór jest najlepszy przy wielu węzłach, a nie najprostszy.
 */
function uprosc(p: Tarcza, krawedzie: readonly Krawedz[], pole: PoleNaprezen, k: Kratownica, wymiar: number, mnozniki: readonly number[], reakcje: ReadonlyMap<string, Punkt>): Kratownica {
  const jako = (v: WezelKratownicy): Kandydat => { const r = reakcje.get(v.id); return { x: v.x, y: v.y, na: v.na ?? [], waga: 0, ...(r ? { reakcja: r } : {}) }; };
  let [obecna, najlepsza] = [k, ocen(p, mnozniki, k)];
  for (let poprawiona = true; poprawiona;) {
    poprawiona = false;
    const N = new Map(obecna.wezly.map((v) => [v.id, 0]));
    for (const r of policzKratownice(p, mnozniki, obecna).prety) for (const id of [r.od, r.do]) N.set(id, N.get(id)! + Math.abs(r.N));
    // Najpierw węzły, przez które przechodzi najmniej.
    for (const v of obecna.wezly.filter((q) => !q.na).sort((a, b) => N.get(a.id)! - N.get(b.id)!)) {
      const bez = wybierzPrety(p, krawedzie, pole, obecna.wezly.filter((q) => q !== v).map(jako), wymiar, mnozniki, KOSZT_PRETA.drogi, 3);
      const ocena = bez ? ocen(p, mnozniki, bez) : Infinity;
      if (!bez || ocena >= najlepsza) continue;
      [obecna, najlepsza, poprawiona] = [bez, ocena, true];
      break;
    }
  }
  return obecna;
}

function wybierzPrety(p: Tarcza, krawedzie: readonly Krawedz[], pole: PoleNaprezen, wezly: readonly Kandydat[], wymiar: number, mnozniki: readonly number[], kosztPreta: number, poprawek = POPRAWEK): Kratownica | null {
  const prety = mozliwePrety(p, krawedzie, pole, wezly, wymiar);
  // Obciążenia węzłów liczy ta sama funkcja, która potem policzy kratownicę.
  const robocza: Kratownica = { wezly: wezly.map((v, i) => ({ id: String(i), x: v.x, y: v.y, ...(v.na.length > 0 ? { na: v.na } : {}) })), prety: [{ id: 'x', od: '0', do: '1' }] };
  const sily = policzKratownice(p, mnozniki, robocza).wezly.map((v) => ({ x: v.sila.x - v.reakcja.x, y: v.sila.y - v.reakcja.y }));
  const trzymany = wezly.map((v) => {
    const podpory = p.podpory.filter((q) => v.na.includes(q.id));
    return [podpory.some((q) => q.x !== 'wolny'), podpory.some((q) => q.y !== 'wolny')] as const;
  });
  const calosc = sily.reduce((s, v) => s + Math.hypot(v.x, v.y), 0);
  if (calosc === 0) return null;
  const jednostkowe = sily.map((v, i) => ({ x: (v.x + (wezly[i]!.reakcja?.x ?? 0)) / calosc, y: (v.y + (wezly[i]!.reakcja?.y ?? 0)) / calosc }));
  // Koszt za sam pręt nie jest liniowy. Zastępuje go cena podzielona przez siłę z poprzedniego wyboru, więc słabe pręty drożeją i odpadają.
  const staly = (sila: number) => (kosztPreta * wymiar) / (sila + 0.02);
  let N = najtansza(prety, trzymany, jednostkowe, KARA_ZA_REAKCJE * wymiar, prety.map(() => staly(0.3)));
  for (let raz = 0; raz < poprawek && N; raz++) N = najtansza(prety, trzymany, jednostkowe, KARA_ZA_REAKCJE * wymiar, [...N].map((v) => staly(Math.abs(v))));
  if (!N) return null;
  const wybrane = N;
  for (const prog of [0.02, 0.005, 1e-4]) {
    const k = uporzadkuj(p, krawedzie, wezly, prety.filter((_, i) => Math.abs(wybrane[i]!) > prog));
    if (k && stoi(p, mnozniki, k, DOKLADNIE * calosc)) return bezSlabych(p, mnozniki, k, calosc);
  }
  return null;
}

const stoi = (p: Tarcza, mnozniki: readonly number[], k: Kratownica, brak: number): boolean => policzKratownice(p, mnozniki, k).wezly.every((v) => Math.hypot(v.brakuje.x, v.brakuje.y) <= brak);

/** Pręt, który kończy się w wolnym węźle sam, nic nie przenosi. Odpada razem z węzłem, a po nim może następny. */
function bezWiszacych(k: Kratownica): Kratownica {
  const ile = (id: string) => k.prety.filter((r) => r.od === id || r.do === id).length;
  const zbedne = new Set(k.wezly.filter((v) => !v.na && ile(v.id) < 2).map((v) => v.id));
  if (zbedne.size === 0) return k;
  return bezWiszacych({ wezly: k.wezly.filter((v) => !zbedne.has(v.id)), prety: k.prety.filter((r) => !zbedne.has(r.od) && !zbedne.has(r.do)) });
}

/** Zdejmuje po jednym najsłabsze pręty, dopóki reszta sama utrzymuje obciążenie. */
function bezSlabych(p: Tarcza, mnozniki: readonly number[], k: Kratownica, calosc: number): Kratownica {
  const potrzebne = new Set<string>();
  let obecna = k;
  for (;;) {
    const slaby = policzKratownice(p, mnozniki, obecna).prety.filter((r) => Math.abs(r.N) < ZA_SLABY * calosc && !potrzebne.has(r.id)).sort((a, b) => Math.abs(a.N) - Math.abs(b.N))[0];
    if (!slaby) return obecna;
    const bez = bezWiszacych({ ...obecna, prety: obecna.prety.filter((r) => r.id !== slaby.id) });
    if (bez.prety.length > 0 && stoi(p, mnozniki, bez, DOKLADNIE * calosc)) obecna = bez;
    else potrzebne.add(slaby.id);
  }
}

/** Punkt krawędzi przesunięty w głąb betonu. */
function wGlab(p: Tarcza, k: Krawedz, s: number, ile: number): Punkt {
  const q = naKrawedzi(k, s);
  const z = strona(p, k.id);
  return { x: q.x - (z * ile * (k.b.y - k.a.y)) / k.dlugosc, y: q.y + (z * ile * (k.b.x - k.a.x)) / k.dlugosc };
}

/** W wąskim pasie, na przykład w nadprożu, pręty leżą bliżej krawędzi, bo muszą się w nim zmieścić dwa pasy kratownicy. */
const CZESC_PASA = 0.2;
/** To samo, ale nie głębiej niż pozwala beton w tym miejscu. */
function podKrawedzia(p: Tarcza, k: Krawedz, s: number, ile: number): Punkt {
  const krok = ile / 8;
  let pas = krok;
  while (pas < ile / CZESC_PASA && wBetonie(p, wGlab(p, k, s, pas))) pas += krok;
  return wGlab(p, k, s, Math.min(ile, CZESC_PASA * pas));
}

/** Węzły, które muszą być: przy podporach i tam, gdzie działają wypadkowe obciążeń. */
function wezlyStale(w: PoliczonaTarcza, stan: StanTarczy, mnozniki: readonly number[], pole: PoleNaprezen, glebokosc: number, wymiar: number): Kandydat[] {
  const { dokument: p, siatka } = w;
  const wynik: Kandydat[] = [];
  const krawedz = (id: string) => siatka.krawedzie.find((k) => k.id === id)!;
  const dodaj = (q: Punkt, na: string[], reakcja?: Punkt) => {
    const blisko = wynik.find((v) => Math.hypot(v.x - q.x, v.y - q.y) < 0.6 * glebokosc);
    if (blisko) {
      blisko.na.push(...na.filter((v) => !blisko.na.includes(v)));
      if (reakcja) blisko.reakcja = { x: (blisko.reakcja?.x ?? 0) + reakcja.x, y: (blisko.reakcja?.y ?? 0) + reakcja.y };
    } else wynik.push({ ...q, na, waga: Infinity, ...(reakcja ? { reakcja } : {}) });
  };
  for (const v of p.podpory) {
    const k = krawedz(v.krawedz);
    const r = stan.reakcje.find((q) => q.idPodpory === v.id)!;
    if (v.rodzaj === 'slup') { dodaj(podKrawedzia(p, k, v.s, glebokosc), [v.id], { x: r.x, y: r.y }); continue; }
    // Nacisk prostopadły do krawędzi dzieli się na strefy o jednym znaku, a długa strefa na kawałki.
    const [nx, ny] = [(k.b.y - k.a.y) / k.dlugosc, (k.b.x - k.a.x) / k.dlugosc];
    const q = r.rozkladX.s.map((_, i) => r.rozkladX.q[i]! * nx - r.rozkladY.q[i]! * ny);
    const kawalki = srodkiKawalkow(r.rozkladX.s, q, wymiar / 2);
    const naPrzelomie = kawalki.slice(1).map((s, i) => (s + kawalki[i]!) / 2);
    kawalki.forEach((s, i) => {
      const [od, dokad] = [naPrzelomie[i - 1] ?? -Infinity, naPrzelomie[i] ?? Infinity];
      dodaj(podKrawedzia(p, k, s, glebokosc), [v.id], { x: calka(r.rozkladX, od, dokad), y: calka(r.rozkladY, od, dokad) });
    });
  }
  const m = new Map(p.przypadki.map((v, i) => [v.id, mnozniki[i]!]));
  const linie = nitki(w, stan, mnozniki, 60);
  for (const o of p.obciazenia) {
    if (m.get(o.przypadek) === 0) continue;
    const k = krawedz(o.krawedz);
    if (o.rodzaj === 'sila') { dodaj(podKrawedzia(p, k, o.s, glebokosc), [o.id]); continue; }
    const [od, dokad] = zakresNaKrawedzi(o, k.dlugosc);
    // Obciążenie dzieli się tam, gdzie sąsiednie nitki rozchodzą się do różnych podpór.
    const swoje = linie.filter((v) => v.idObciazenia === o.id);
    const s = swoje.map((v) => Math.hypot(v.punkty[0]! - k.a.x, v.punkty[1]! - k.a.y));
    const podzialy = [od, ...swoje.flatMap((v, i) => (i > 0 && v.idPodpory !== swoje[i - 1]!.idPodpory ? [(s[i]! + s[i - 1]!) / 2] : [])), dokad];
    // Pod obciążeniem rozłożonym krzyżulec wzdłuż krawędzi leży w środku swojej strefy ściskanej, a nie tuż pod powierzchnią.
    const wzdluzKrawedzi = Math.max(glebokosc, glebokoscStrefy(p, k, pole, (od + dokad) / 2, wymiar));
    const q = (t: number) => o.q + (((o.q2 ?? o.q) - o.q) * (t - od)) / (dokad - od);
    for (let i = 1; i < podzialy.length; i++) {
      const [a, b] = [podzialy[i - 1]!, podzialy[i]!];
      if (b - a < 0.02 * (dokad - od)) continue;
      for (const c of srodkiKawalkow([a, b], [q(a), q(b)], 1.2 * wymiar)) dodaj(podKrawedzia(p, k, c, wzdluzKrawedzi), [o.id]);
    }
  }
  if (p.przypadki.some((v, i) => v.ciezarWlasny && mnozniki[i] !== 0)) {
    const obciazone = wynik.filter((v) => v.na.some((id) => p.obciazenia.some((o) => o.id === id)));
    // Ciężar dochodzi do węzłów, które już coś niosą. Gdy nic nie stoi na ścianie, przejmują go podpory.
    for (const v of obciazone.length > 0 ? obciazone : wynik) v.na.push(CIEZAR);
  }
  return wynik;
}

const calka = ({ s, q }: RozkladReakcji, od: number, dokad: number): number => {
  let suma = 0;
  for (let i = 1; i < s.length; i++) {
    const [a, b] = [Math.max(od, s[i - 1]!), Math.min(dokad, s[i]!)];
    if (b <= a) continue;
    const w = (t: number) => q[i - 1]! + ((q[i]! - q[i - 1]!) * (t - s[i - 1]!)) / (s[i]! - s[i - 1]!);
    suma += ((w(a) + w(b)) / 2) * (b - a);
  }
  return suma;
};

/** Jak głęboko pod krawędzią leży środek strefy ściskanej wzdłuż niej. 0 = przy krawędzi beton nie jest ściskany. */
function glebokoscStrefy(p: Tarcza, k: Krawedz, pole: PoleNaprezen, s: number, wymiar: number): number {
  const [ux, uy] = [(k.b.x - k.a.x) / k.dlugosc, (k.b.y - k.a.y) / k.dlugosc];
  const dt = wymiar / 100;
  let [F, Ft] = [0, 0];
  for (let t = dt / 2; t < wymiar / 2; t += dt) {
    const q = wGlab(p, k, s, t);
    const v = pole(q.x, q.y);
    const sigma = v ? v[0] * ux * ux + v[1] * uy * uy + 2 * v[2] * ux * uy : 0;
    if (sigma >= 0) break;
    F += sigma;
    Ft += sigma * t;
  }
  return F < 0 ? Ft / F : 0;
}

/** Środki ciężkości wykresu: osobno dla każdego znaku, a kawałek dłuższy niż `najdluzszy` dzieli się na części o równych siłach. */
function srodkiKawalkow(s: ArrayLike<number>, q: ArrayLike<number>, najdluzszy: number): number[] {
  const PROBEK = 200;
  const [od, dokad] = [s[0]!, s[s.length - 1]!];
  const ds = (dokad - od) / PROBEK;
  const probki = Array.from({ length: PROBEK }, (_, i) => {
    const t = od + (i + 0.5) * ds;
    let j = 0;
    while (j < s.length - 2 && s[j + 1]! < t) j++;
    return { t, v: q[j]! + ((q[j + 1]! - q[j]!) * (t - s[j]!)) / (s[j + 1]! - s[j]!) };
  });
  const razem = probki.reduce((a, b) => a + Math.abs(b.v), 0);
  const strefy: (typeof probki)[] = [];
  for (const v of probki) { const ost = strefy.at(-1); if (ost && Math.sign(ost[0]!.v) === Math.sign(v.v)) ost.push(v); else strefy.push([v]); }
  return strefy.flatMap((strefa) => {
    const sila = strefa.reduce((a, b) => a + Math.abs(b.v), 0);
    if (sila < 0.03 * razem) return [];
    const ile = Math.max(1, Math.ceil((strefa.length * ds) / najdluzszy - 0.05));
    const czesci = Array.from({ length: ile }, () => ({ F: 0, Fs: 0 }));
    let dotad = 0;
    for (const v of strefa) {
      const c = czesci[Math.min(ile - 1, Math.floor(((dotad + Math.abs(v.v) / 2) / sila) * ile))]!;
      c.F += Math.abs(v.v);
      c.Fs += Math.abs(v.v) * v.t;
      dotad += Math.abs(v.v);
    }
    return czesci.map((c) => c.Fs / c.F);
  });
}

/** Środki stref ściskanych i rozciąganych w pionowych i poziomych przekrojach ściany. */
function srodkiStref(p: Tarcza, pole: PoleNaprezen, stale: readonly Kandydat[], glebokosc: number, wymiar: number): Kandydat[] {
  const otwory = p.otwory.map((o) => (o.ksztalt === 'kolo' ? { x0: o.x - o.r, x1: o.x + o.r, y0: o.y - o.r, y1: o.y + o.r }
    : { x0: Math.min(...o.naroza.map((n) => n.x)), x1: Math.max(...o.naroza.map((n) => n.x)), y0: Math.min(...o.naroza.map((n) => n.y)), y1: Math.max(...o.naroza.map((n) => n.y)) }));
  const znalezione: Kandydat[] = [];
  const osie = [
    { ciecia: [...stale.map((v) => v.x), ...otwory.flatMap((o) => [o.x0 - glebokosc, o.x1 + glebokosc])], naprezenie: 0, min: Math.min(...p.obrys.map((n) => n.x)), max: Math.max(...p.obrys.map((n) => n.x)), od: Math.min(...p.obrys.map((n) => n.y)), do: Math.max(...p.obrys.map((n) => n.y)), punkt: (c: number, t: number) => ({ x: c, y: t }) },
    { ciecia: [...stale.map((v) => v.y), ...otwory.flatMap((o) => [o.y0 - glebokosc, o.y1 + glebokosc])], naprezenie: 1, min: Math.min(...p.obrys.map((n) => n.y)), max: Math.max(...p.obrys.map((n) => n.y)), od: Math.min(...p.obrys.map((n) => n.x)), do: Math.max(...p.obrys.map((n) => n.x)), punkt: (c: number, t: number) => ({ x: t, y: c }) },
  ] as const;
  for (const os of osie) {
    const glowne_ = [...new Set(os.ciecia.filter((c) => c > os.min + 1e-3 && c < os.max - 1e-3).map((c) => Math.round(c * 200) / 200))].sort((a, b) => a - b);
    // Między odległymi przekrojami dokładamy pośrednie.
    const ciecia = glowne_.flatMap((c, i) => { const d = i > 0 ? c - glowne_[i - 1]! : 0; const n = Math.floor(d / (0.45 * wymiar)); return [...Array.from({ length: n }, (_, j) => c - (d * (j + 1)) / (n + 1)), c]; });
    const N = 120;
    const dt = (os.do - os.od) / N;
    for (const c of ciecia) {
      let strefa: { t: number; v: number }[] = [];
      const zamknij = () => {
        const F = strefa.reduce((s, q) => s + q.v, 0);
        if (strefa.length > 2 && F !== 0) {
          let t = strefa.reduce((s, q) => s + q.v * q.t, 0) / F;
          // Pręty leżą przy krawędzi, a nie w środku strefy rozciąganej.
          if (F > 0) {
            const [a, b] = [strefa[0]!, strefa.at(-1)!];
            const przyKrawedzi = a.v > b.v ? a.t - dt / 2 + glebokosc : b.t + dt / 2 - glebokosc;
            const wolna = os.punkt(c, a.v > b.v ? a.t - dt : b.t + dt);
            if (!wBetonie(p, wolna) && strefa.length * dt > glebokosc) t = przyKrawedzi;
          }
          const q = os.punkt(c, t);
          if (wBetonie(p, q)) znalezione.push({ ...q, na: [], waga: Math.abs(F * dt) });
        }
        strefa = [];
      };
      for (let i = 0; i < N; i++) {
        const t = os.od + (i + 0.5) * dt;
        const q = os.punkt(c, t);
        const s = pole(q.x, q.y);
        if (!s) { zamknij(); continue; }
        if (strefa.length > 0 && Math.sign(strefa[0]!.v) !== Math.sign(s[os.naprezenie])) zamknij();
        strefa.push({ t, v: s[os.naprezenie] });
      }
      zamknij();
    }
  }
  const odstep = 0.12 * wymiar;
  const najwieksza = Math.max(...znalezione.map((v) => v.waga), 0);
  const mocne = znalezione.filter((q) => q.waga > 0.05 * najwieksza).sort((a, b) => b.waga - a.waga);
  // Węzły blisko jednej linii stają na niej, bo wtedy ściąg wychodzi prosty. Linie wyznaczają najpierw węzły stałe, potem najmocniejsze strefy.
  const linie = { x: stale.map((v) => v.x), y: stale.map((v) => v.y) };
  const naLinii = (os: 'x' | 'y', v: number): number => {
    const l = linie[os].reduce((naj, q) => (Math.abs(q - v) < Math.abs(naj - v) ? q : naj), Infinity);
    if (Math.abs(l - v) < 0.6 * odstep) return l;
    linie[os].push(v);
    return v;
  };
  const wybrane: Kandydat[] = [];
  for (const v of mocne) {
    if (wybrane.length + stale.length >= NAJWIECEJ_WEZLOW) break;
    const naSiatce = { ...v, x: naLinii('x', v.x), y: naLinii('y', v.y) };
    const q = wBetonie(p, naSiatce) ? naSiatce : v;
    if ([...stale, ...wybrane].every((z) => Math.hypot(z.x - q.x, z.y - q.y) >= odstep)) wybrane.push(q);
  }
  return wybrane;
}

interface MozliwyPret { a: number; b: number; l: number; c: number; s: number; /** Koszt jednostki siły w ściągu i w krzyżulcu. */ ciag: number; scisk: number }

function mozliwePrety(p: Tarcza, krawedzie: readonly Krawedz[], pole: PoleNaprezen, wezly: readonly Kandydat[], wymiar: number): MozliwyPret[] {
  const wynik: MozliwyPret[] = [];
  let najwieksze = 0;
  for (const v of wezly) { const s = pole(v.x, v.y); if (s) { const g = glowne(...s); najwieksze = Math.max(najwieksze, g.s1 - g.s2); } }
  for (let a = 0; a < wezly.length; a++) for (let b = a + 1; b < wezly.length; b++) {
    const [A, B] = [wezly[a]!, wezly[b]!];
    const [dx, dy] = [B.x - A.x, B.y - A.y];
    const l = Math.hypot(dx, dy);
    const [c, s] = [dx / l, dy / l];
    // Pręt przez środek innego węzła to dwa krótsze pręty.
    const przezInny = wezly.some((q, i) => { if (i === a || i === b) return false; const t = (q.x - A.x) * c + (q.y - A.y) * s; return t > 0 && t < l && Math.abs((q.x - A.x) * s - (q.y - A.y) * c) < 0.02 * wymiar; });
    if (przezInny || !wScianie(p, krawedzie, A, B)) continue;
    const kat = Math.atan2(dy, dx);
    const N = Math.max(3, Math.min(12, Math.round(l / (0.1 * wymiar))));
    let [wzdluz1, wagi] = [0, 0];
    for (let i = 0; i < N; i++) {
      const t = (i + 0.5) / N;
      const v = pole(A.x + t * dx, A.y + t * dy);
      if (!v) continue;
      const g = glowne(...v);
      const waga = Math.min(1, (g.s1 - g.s2) / (0.3 * najwieksze));
      wzdluz1 += waga * Math.sin(kat - g.kat) ** 2;
      wagi += waga;
    }
    // Kara maleje tam, gdzie beton prawie nie pracuje i kierunek nic nie znaczy.
    const [ciag, scisk] = [wzdluz1 / N, (wagi - wzdluz1) / N];
    wynik.push({ a, b, l, c, s, ciag: l * (1 + KARA_ZA_KIERUNEK * ciag + KARA_ZA_UKOS * Math.abs(2 * c * s)), scisk: l * (KOSZT_KRZYZULCA + KARA_ZA_KIERUNEK * scisk) });
  }
  return wynik;
}

/** Program liniowy metodą punktu wewnętrznego (S. Mehrotra, 1992): siły w prętach w równowadze z obciążeniem o najmniejszym koszcie. */
function najtansza(prety: readonly MozliwyPret[], trzymany: readonly (readonly [boolean, boolean])[], sily: readonly Punkt[], kosztReakcji: number, staly: readonly number[]): Float64Array | null {
  const n = 2 * sily.length;
  // Równowaga węzła: suma N·(kierunek pręta od węzła) + siła = 0.
  const b = Float64Array.from(sily.flatMap((v) => [-v.x, -v.y]));
  // Podpora może oddać inną reakcję niż w ścianie. To jeszcze jeden pręt, tylko o jednym końcu.
  const podpory = trzymany.flatMap((v, i) => v.flatMap((t, k) => (t ? [2 * i + k] : [])));
  const m = prety.length + podpory.length;
  const kolumny: (readonly (readonly [number, number])[])[] = [...prety.map(({ a, b: d, c, s }) => [[2 * a, c], [2 * a + 1, s], [2 * d, -c], [2 * d + 1, -s]] as const), ...podpory.map((i) => [[i, 1]] as const)];
  const koszt = Float64Array.from({ length: 2 * m }, (_, i) => {
    const r = i % m;
    return r >= prety.length ? kosztReakcji : (i < m ? prety[r]!.ciag : prety[r]!.scisk) + staly[r]!;
  });
  /** A·x, gdzie druga połowa x to ściskanie. */
  const A = (x: Float64Array): Float64Array => { const y = new Float64Array(n); for (let r = 0; r < m; r++) { const v = x[r]! - x[m + r]!; for (const [i, c] of kolumny[r]!) y[i]! += c * v; } return y; };
  const At = (y: Float64Array): Float64Array => { const z = new Float64Array(2 * m); for (let r = 0; r < m; r++) { let s = 0; for (const [i, c] of kolumny[r]!) s += c * y[i]!; z[r] = s; z[m + r] = -s; } return z; };
  const M = (d: Float64Array): Float64Array => {
    const K = new Float64Array(n * n);
    for (let r = 0; r < m; r++) { const v = d[r]! + d[m + r]!; for (const [i, c] of kolumny[r]!) for (const [j, e] of kolumny[r]!) K[i * n + j]! += v * c * e; }
    let naj = 0;
    for (let i = 0; i < n; i++) naj = Math.max(naj, K[i * n + i]!);
    for (let i = 0; i < n; i++) K[i * n + i]! += 1e-12 * naj;
    return K;
  };
  let x = new Float64Array(2 * m).fill(1);
  let y = new Float64Array(n);
  let s = koszt.slice();
  for (let raz = 0; raz < 60; raz++) {
    const Ax = A(x);
    const Aty = At(y);
    const rp = b.map((v, i) => v - Ax[i]!);
    const rd = koszt.map((v, i) => v - Aty[i]! - s[i]!);
    const mi = x.reduce((a, v, i) => a + v * s[i]!, 0) / (2 * m);
    if (mi < 1e-9 && Math.hypot(...rp) < 1e-8) break;
    const d = x.map((v, i) => v / s[i]!);
    const K = M(d);
    // Pierwszy krok bez centrowania, drugi z poprawką. Macierz jest ta sama, ale rozkład powstaje w miejscu.
    const krok = (rxs: Float64Array): [Float64Array, Float64Array, Float64Array] | null => {
      const prawa = A(d.map((v, i) => v * (rd[i]! - rxs[i]! / x[i]!)));
      const dy = rozwiazPelny(K.slice(), n, rp.map((v, i) => v + prawa[i]!));
      if (!dy) return null;
      const Atdy = At(dy);
      const ds = rd.map((v, i) => v - Atdy[i]!);
      return [ds.map((v, i) => (rxs[i]! - x[i]! * v) / s[i]!), dy, ds];
    };
    const doBrzegu = (v: Float64Array, dv: Float64Array) => { let a = 1; for (let i = 0; i < v.length; i++) if (dv[i]! < 0) a = Math.min(a, -v[i]! / dv[i]!); return a; };
    const pierwszy = krok(x.map((v, i) => -v * s[i]!));
    if (!pierwszy) return null;
    const [dx0, , ds0] = pierwszy;
    const [a0, b0] = [doBrzegu(x, dx0), doBrzegu(s, ds0)];
    const mi0 = x.reduce((a, v, i) => a + (v + a0 * dx0[i]!) * (s[i]! + b0 * ds0[i]!), 0) / (2 * m);
    const sigma = (mi0 / mi) ** 3;
    const drugi = krok(x.map((v, i) => sigma * mi - v * s[i]! - dx0[i]! * ds0[i]!));
    if (!drugi) return null;
    const [dx, dy, ds] = drugi;
    const [ax, as] = [0.995 * doBrzegu(x, dx), 0.995 * doBrzegu(s, ds)];
    x = x.map((v, i) => v + ax * dx[i]!);
    y = y.map((v, i) => v + as * dy[i]!);
    s = s.map((v, i) => v + as * ds[i]!);
  }
  return Float64Array.from(prety, (_, r) => x[r]! - x[m + r]!);
}

/** Zostawia węzły, które coś łączą, a dwa pręty w jednej linii zamienia na jeden. */
function uporzadkuj(p: Tarcza, krawedzie: readonly Krawedz[], wezly: readonly Kandydat[], wybrane: readonly MozliwyPret[]): Kratownica | null {
  if (wybrane.length === 0) return null;
  let prety = wybrane.map(({ a, b }) => [a, b] as [number, number]);
  for (let i = 0; i < wezly.length; i++) {
    if (wezly[i]!.na.length > 0) continue;
    const swoje = prety.filter((r) => r.includes(i));
    if (swoje.length !== 2) continue;
    const [a, b] = swoje.map(([c, d]) => (c === i ? d : c)) as [number, number];
    const [A, B, C] = [wezly[a]!, wezly[b]!, wezly[i]!];
    const obok = Math.abs((C.x - A.x) * (B.y - A.y) - (C.y - A.y) * (B.x - A.x)) / Math.hypot(B.x - A.x, B.y - A.y) ** 2;
    if (obok < 0.02 && wScianie(p, krawedzie, A, B)) prety = [...prety.filter((r) => !r.includes(i)), [a, b]];
  }
  const uzyte = wezly.flatMap((v, i) => (v.na.length > 0 || prety.some((r) => r.includes(i)) ? [i] : []));
  const nazwa = new Map(uzyte.map((v, i) => [v, `K${i + 1}`]));
  const zaokraglij = (v: number) => Math.round(v * 1000) / 1000;
  return {
    wezly: uzyte.map((i): WezelKratownicy => ({ id: nazwa.get(i)!, x: zaokraglij(wezly[i]!.x), y: zaokraglij(wezly[i]!.y), ...(wezly[i]!.na.length > 0 ? { na: wezly[i]!.na } : {}) })),
    prety: prety.map(([a, b], i) => ({ id: `p${i + 1}`, od: nazwa.get(a)!, do: nazwa.get(b)! })),
  };
}
